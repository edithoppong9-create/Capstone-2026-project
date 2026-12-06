import { DomainError } from '../domain/errors.js';
import { verifyTicketToken } from '../lib/ticketToken.js';

export function createCheckinService(repository) {
  return {
    async checkIn({ token, eventId }) {
      let payload;

      try {
        payload = verifyTicketToken(token);
      } catch {
        throw new DomainError(
          'INVALID_TICKET',
          'This ticket is invalid or has been altered.'
        );
      }
      
      const event = await repository.findEvent(eventId);
      
      if (!event) {
        throw new DomainError(
          'NOT_FOUND',
          'The selected event could not be found.'
        );
      }

      const booking = await repository.findBookingByReference(
        payload.reference
      );

      if (!booking) {
        throw new DomainError(
          'INVALID_TICKET',
          'No booking was found for this ticket.'
        );
      }

      if (booking.eventId !== eventId) {
        throw new DomainError(
          'WRONG_EVENT',
          'This ticket belongs to a different event.'
        );
      }

      if (booking.status === 'checked_in') {
        throw new DomainError(
          'ALREADY_CHECKED_IN',
          'This ticket has already been scanned.',
          { checkedInAt: booking.checkedInAt }
        );
      }

      if (booking.status !== 'paid') {
        throw new DomainError(
          'INVALID_TICKET',
          'Only paid tickets can be checked in.'
        );
      }

      const checkedInAt = new Date().toISOString();

      const checkedInBooking = await repository.checkInBooking(
        booking.reference,
        checkedInAt
      );

      if (!checkedInBooking) {
        const latestBooking = await repository.findBookingByReference(
          booking.reference
        );

        if (latestBooking?.status === 'checked_in') {
          throw new DomainError(
            'ALREADY_CHECKED_IN',
            'This ticket has already been scanned.',
            { checkedInAt: latestBooking.checkedInAt }
          );
        }

        throw new DomainError(
          'INVALID_TICKET',
          'This ticket can no longer be checked in.'
        );
      }

      return {
        reference: checkedInBooking.reference,
        eventId: checkedInBooking.eventId,
        status: checkedInBooking.status,
        checkedInAt: checkedInBooking.checkedInAt,
      };
    },
  };
}
