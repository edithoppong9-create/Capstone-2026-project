
import { DomainError } from '../domain/errors.js';
import { newId, newReference } from '../domain/ids.js';
import { createClock } from '../lib/clock.js';
import { requireActor } from './eventService.js';

export function createWaitlistService(
  repository,
  { clock = createClock(), offerMinutes = 15 } = {}
) {
  async function releaseOfferedSeats(entry) {
    const tier = await repository.findTier(entry.tierId);

    if (!tier || tier.sold < entry.quantity) return;

    await repository.updateTier(tier.id, {
      sold: tier.sold - entry.quantity,
    });
  }

  async function offerNext(tierId) {
    const entries = await repository.listWaitlistEntriesForTier(tierId);

    const nextEntry = entries.find(
      (entry) => entry.status === 'waiting'
    );

    if (!nextEntry) return null;

    const reserved = await repository.reserveSeats(
      tierId,
      nextEntry.quantity
    );

    if (!reserved) return null;

    const now = clock.now();

    return repository.updateWaitlistEntry(nextEntry.id, {
      status: 'offered',
      offeredAt: now.toISOString(),
      offerExpiresAt: new Date(
        now.getTime() + offerMinutes * 60 * 1000
      ).toISOString(),
    });
  }

  return {
    async joinWaitlist(tierId, quantity, userId) {
      const actorId = requireActor(userId);
      const tier = await repository.findTier(tierId);

      if (!tier) {
        throw new DomainError('NOT_FOUND', 'Ticket tier not found');
      }

      if (tier.sold < tier.capacity) {
        throw new DomainError(
          'NOT_SOLD_OUT',
          'This ticket tier still has available tickets'
        );
      }

      if (!Number.isSafeInteger(quantity) || quantity < 1) {
        throw new DomainError(
          'VALIDATION',
          'Quantity must be a positive whole number'
        );
      }

      const existing = await repository.findActiveWaitlistEntry(
        tierId,
        actorId
      );

      if (existing) {
        throw new DomainError(
          'ALREADY_ON_WAITLIST',
          'You are already on this waitlist'
        );
      }

      const entry = {
        id: newId(),
        tierId,
        userId: actorId,
        quantity,
        status: 'waiting',
        createdAt: clock.now().toISOString(),
      };

      await repository.insertWaitlistEntry(entry);

      return entry;
    },

    async getWaitlist(tierId, userId) {
      const actorId = requireActor(userId);
      const entries = await repository.listWaitlistEntriesForTier(tierId);

      return entries
        .filter((entry) => entry.userId === actorId)
        .map(({ userId: ignored, ...entry }) => entry);
    },

    async offerNext(tierId) {
      return offerNext(tierId);
    },

    async acceptOffer(entryId, userId) {
      const actorId = requireActor(userId);
      const entry = await repository.findWaitlistEntry(entryId);

      if (!entry || entry.userId !== actorId) {
        throw new DomainError('NOT_FOUND', 'Waitlist offer not found');
      }

      if (entry.status !== 'offered') {
        throw new DomainError(
          'INVALID_STATE',
          'This waitlist entry has no active offer'
        );
      }

      const now = clock.now();

      if (new Date(entry.offerExpiresAt).getTime() <= now.getTime()) {
        const expired = await repository.updateWaitlistEntryIfStatus(
          entry.id,
          'offered',
          { status: 'expired' }
        );

        if (expired) {
          await releaseOfferedSeats(entry);
          await offerNext(entry.tierId);
        }

        throw new DomainError(
          'OFFER_EXPIRED',
          'This waitlist offer has expired'
        );
      }

      const tier = await repository.findTier(entry.tierId);
      const event = tier
        ? await repository.findEvent(tier.eventId)
        : null;

      if (!tier || !event) {
        throw new DomainError(
          'NOT_FOUND',
          'Event or ticket tier not found'
        );
      }

      const booking = {
        id: newId(),
        reference: newReference(),
        eventId: event.id,
        tierId: tier.id,
        eventTitle: event.title,
        tierName: tier.name,
        quantity: entry.quantity,
        totalCents: tier.priceCents * entry.quantity,
        refundAmountCents: 0,
        userId: actorId,
        status: 'pending',
        createdAt: now.toISOString(),
      };

      const updated = await repository.updateWaitlistEntryIfStatus(
        entry.id,
        'offered',
        { status: 'accepted' }
      );

      if (!updated) {
        throw new DomainError(
          'INVALID_STATE',
          'This waitlist offer has already been used'
        );
      }

      await repository.insertBooking(booking);

      const { id, userId: ignored, ...publicBooking } = booking;

      return publicBooking;
    },

    async expireOffers() {
      const now = clock.now();
      const entries = await repository.listAllWaitlistEntries();
      const tiersToProcess = new Set();
      let expiredCount = 0;

      for (const entry of entries) {
        if (
          entry.status !== 'offered' ||
          !entry.offerExpiresAt ||
          new Date(entry.offerExpiresAt).getTime() > now.getTime()
        ) {
          continue;
        }

        const updated = await repository.updateWaitlistEntryIfStatus(
          entry.id,
          'offered',
          { status: 'expired' }
        );

        if (!updated) continue;

        await releaseOfferedSeats(entry);
        tiersToProcess.add(entry.tierId);
        expiredCount += 1;
      }

      for (const tierId of tiersToProcess) {
        await offerNext(tierId);
      }

      return expiredCount;
    },
  };
}

