
import { DomainError } from '../domain/errors.js';
import { newId, newReference } from '../domain/ids.js';
import { assertTransition } from '../domain/bookingStateMachine.js';
import { calculateRefund } from '../domain/refundPolicy.js';
import { createClock } from '../lib/clock.js';
import { createTicketToken } from '../lib/ticketToken.js';
import {
  requireQuantity,
  requireText,
} from '../domain/validation.js';
import { requireActor } from './eventService.js';

export function createBookingService(
  repository,
  paymentGateway,
  { clock = createClock(), waitlistService = null } = {}
) {
  function toPublicBooking(booking) {
    const { id, userId, chargeId, ...publicBooking } = booking;
    return publicBooking;
  }

  async function getOwnedBooking(reference, userId) {
    const booking = await repository.findBookingByReference(reference);

    if (!booking || booking.userId !== userId) {
      throw new DomainError('NOT_FOUND', 'Booking not found');
    }

    return booking;
  }

  async function releaseSeats(booking) {
    const tier = await repository.findTier(booking.tierId);

    if (!tier || tier.sold < booking.quantity) {
      return;
    }

    await repository.updateTier(tier.id, {
      sold: tier.sold - booking.quantity,
    });

    if (waitlistService) {
      await waitlistService.offerNext(booking.tierId);
    }
  }

  return {
    async book(input, userId) {
      const actorId = requireActor(userId);
      const quantity = requireQuantity(input.quantity);

      const event = await repository.findEvent(input.eventId);

      if (!event || event.status !== 'published') {
        throw new DomainError('NOT_FOUND', 'Published event not found');
      }

      const tier = await repository.findTier(input.tierId);

      if (!tier || tier.eventId !== event.id) {
        throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      }

      const reserved = await repository.reserveSeats(tier.id, quantity);

      if (!reserved) {
        throw new DomainError('SOLD_OUT', 'Not enough tickets available');
      }

      const reference = newReference();
      const totalCents = tier.priceCents * quantity;

      const booking = {
        id: newId(),
        reference,
        eventId: event.id,
        tierId: tier.id,
        eventTitle: event.title,
        tierName: tier.name,
        quantity,
        totalCents,
        refundAmountCents: 0,
        userId: actorId,
        status: 'pending',
        createdAt: clock.now().toISOString(),
      };

      await repository.insertBooking(booking);

      return toPublicBooking(booking);
    },
    async listBookingsForUser(userId) {
      const actorId = requireActor(userId);
      const bookings = await repository.listBookingsForUser(actorId);
      
      return bookings.map((booking) => ({
        ...toPublicBooking(booking),
        ...(booking.status === 'paid' && {
          ticketToken: createTicketToken(booking.reference),
        }),
      }));
    },

    async getBooking(reference, userId) {
      const actorId = requireActor(userId);
      const booking = await getOwnedBooking(reference, actorId);

      return toPublicBooking(booking);
    },

    async pay(reference, input, userId) {
      const actorId = requireActor(userId);
      const booking = await getOwnedBooking(reference, actorId);

      if (booking.status === 'expired') {
        throw new DomainError(
          'BOOKING_EXPIRED',
          'This booking has expired'
        );
      }

      assertTransition(booking.status, 'paid');

      const paymentToken = requireText(input.paymentToken, 'paymentToken');

      const result = await paymentGateway.charge({
        amountCents: booking.totalCents,
        paymentToken,
        idempotencyKey: booking.reference,
      });

      if (!result.success) {
        throw new DomainError('PAYMENT_DECLINED', 'Payment was declined');
      }

      const updated = await repository.updateBooking(reference, {
        status: 'paid',
        chargeId: result.chargeId,
        paidAt: clock.now().toISOString(),
      });

      return toPublicBooking(updated);
    },
    async previewCancellation(reference, userId) {
  const actorId = requireActor(userId);
  const booking = await getOwnedBooking(reference, actorId);

  if (booking.status === 'pending') {
    return {
      reference: booking.reference,
      status: booking.status,
      refundAmountCents: 0,
    };
  }

  if (booking.status === 'paid') {
    const event = await repository.findEvent(booking.eventId);

    if (!event) {
      throw new DomainError('NOT_FOUND', 'Event not found');
    }

    const refundAmountCents = calculateRefund({
      amountCents: booking.totalCents,
      startsAt: event.startsAt,
      now: clock.now(),
    });

    return {
      reference: booking.reference,
      status: booking.status,
      refundAmountCents,
    };
  }

  throw new DomainError(
    'INVALID_STATE',
    'This booking cannot be cancelled'
  );
},

    async cancel(reference, userId) {
      const actorId = requireActor(userId);
      const booking = await getOwnedBooking(reference, actorId);
      const now = clock.now();

      if (booking.status === 'pending') {
        assertTransition(booking.status, 'cancelled');

        const updated = await repository.updateBookingIfStatus(
          reference,
          'pending',
          {
            status: 'cancelled',
            cancelledAt: now.toISOString(),
          }
        );

        if (!updated) {
          throw new DomainError(
            'INVALID_STATE',
            'This booking has already been changed'
          );
        }

        await releaseSeats(booking);

        return toPublicBooking(updated);
      }

      if (booking.status === 'paid') {
        const event = await repository.findEvent(booking.eventId);

        if (!event) {
          throw new DomainError('NOT_FOUND', 'Event not found');
        }

        const refundAmountCents = calculateRefund({
          amountCents: booking.totalCents,
          startsAt: event.startsAt,
          now,
        });

        const nextStatus = refundAmountCents > 0
          ? 'refunded'
          : 'cancelled';

        assertTransition(booking.status, nextStatus);

        if (refundAmountCents > 0) {
          const refund = await paymentGateway.refund({
            chargeId: booking.chargeId,
            amountCents: refundAmountCents,
            idempotencyKey: `refund:${booking.reference}`,
          });

          if (!refund.success) {
            throw new DomainError(
              'REFUND_FAILED',
              'The payment refund could not be processed'
            );
          }
        }

        const updated = await repository.updateBookingIfStatus(
          reference,
          'paid',
          {
            status: nextStatus,
            refundAmountCents,
            refundedAt: refundAmountCents > 0
              ? now.toISOString()
              : null,
            cancelledAt: now.toISOString(),
          }
        );

        if (!updated) {
          throw new DomainError(
            'INVALID_STATE',
            'This booking has already been changed'
          );
        }

        await releaseSeats(booking);

        return toPublicBooking(updated);
      }

      throw new DomainError(
        'INVALID_STATE',
        'This booking cannot be cancelled'
      );
    },

    async expirePendingBookings({ holdMinutes = 15 } = {}) {
      const now = clock.now();
      const cutoff = new Date(
        now.getTime() - holdMinutes * 60 * 1000
      ).toISOString();

      const bookings = await repository.listExpiredPendingBookings(cutoff);
      let expiredCount = 0;

      for (const booking of bookings) {
        const updated = await repository.updateBookingIfStatus(
          booking.reference,
          'pending',
          { status: 'expired' }
        );

        if (!updated) continue;

        await releaseSeats(booking);
        expiredCount += 1;
      }

      return expiredCount;
    },
  };
}
