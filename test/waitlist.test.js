
import test from 'node:test';
import assert from 'node:assert/strict';

import { createWaitlistService } from '../src/services/waitlistService.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createClock } from '../src/lib/clock.js';
import { DomainError } from '../src/domain/errors.js';

async function setup() {
  const now = new Date('2027-01-01T12:00:00.000Z');
  const clock = createClock(() => now);
  const repository = createMemoryRepository();

  await repository.insertEvent({
    id: 'event-1',
    title: 'Test Conference',
    city: 'Accra',
    venue: 'Test Venue',
    startsAt: '2027-02-01T12:00:00.000Z',
    organizerId: 'organizer-1',
    status: 'published',
    createdAt: now.toISOString(),
  });

  await repository.insertTier({
    id: 'tier-1',
    eventId: 'event-1',
    name: 'General Admission',
    priceCents: 10000,
    capacity: 2,
    sold: 2,
  });

  const service = createWaitlistService(
    repository,
    { clock, offerMinutes: 15 }
  );

  return { now, clock, repository, service };
}

async function join(service, userId, quantity = 1) {
  return service.joinWaitlist('tier-1', quantity, userId);
}

test('attendees can join a sold-out ticket tier', async () => {
  const { repository, service } = await setup();

  const entry = await join(service, 'attendee-1');

  assert.equal(entry.status, 'waiting');
  assert.equal(entry.userId, 'attendee-1');

  const saved = await repository.findWaitlistEntry(entry.id);
  assert.equal(saved.status, 'waiting');
});

test('attendees cannot join the same waitlist twice', async () => {
  const { service } = await setup();

  await join(service, 'attendee-1');

  await assert.rejects(
    () => join(service, 'attendee-1'),
    (error) => error instanceof DomainError &&
      error.code === 'ALREADY_ON_WAITLIST'
  );
});

test('attendees cannot join a waitlist when tickets are available', async () => {
  const { repository, service } = await setup();

  await repository.updateTier('tier-1', { sold: 1 });

  await assert.rejects(
    () => join(service, 'attendee-1'),
    (error) => error instanceof DomainError &&
      error.code === 'NOT_SOLD_OUT'
  );
});

test('waitlist offers go to the first attendee in FIFO order', async () => {
  const { repository, service } = await setup();

  const first = await join(service, 'attendee-1');
  await join(service, 'attendee-2');
  await join(service, 'attendee-3');

  await repository.updateTier('tier-1', { sold: 1 });

  const offer = await service.offerNext('tier-1');

  assert.equal(offer.id, first.id);
  assert.equal(offer.status, 'offered');
  assert.ok(offer.offerExpiresAt);
});

test('accepting an offer creates a pending booking', async () => {
  const { repository, service } = await setup();

  const entry = await join(service, 'attendee-1');

  await repository.updateTier('tier-1', { sold: 1 });
  await service.offerNext('tier-1');

  const booking = await service.acceptOffer(
    entry.id,
    'attendee-1'
  );

  assert.equal(booking.status, 'pending');
  assert.equal(booking.userId, undefined);
  assert.equal(booking.quantity, 1);
  assert.equal(booking.totalCents, 10000);

  const savedEntry = await repository.findWaitlistEntry(entry.id);
  assert.equal(savedEntry.status, 'accepted');

  const savedBooking = await repository.findBookingByReference(
    booking.reference
  );

  assert.equal(savedBooking.status, 'pending');
});

test('expired offers pass to the next attendee in FIFO order', async () => {
  const { now, repository, service } = await setup();

  const first = await join(service, 'attendee-1');
  const second = await join(service, 'attendee-2');

  await repository.updateTier('tier-1', { sold: 1 });
  await service.offerNext('tier-1');

  now.setTime(now.getTime() + 16 * 60 * 1000);

  const expiredCount = await service.expireOffers();

  const firstEntry = await repository.findWaitlistEntry(first.id);
  const secondEntry = await repository.findWaitlistEntry(second.id);

  assert.equal(expiredCount, 1);
  assert.equal(firstEntry.status, 'expired');
  assert.equal(secondEntry.status, 'offered');
});

test('attendees cannot accept another attendee’s offer', async () => {
  const { repository, service } = await setup();

  const entry = await join(service, 'attendee-1');

  await repository.updateTier('tier-1', { sold: 1 });
  await service.offerNext('tier-1');

  await assert.rejects(
    () => service.acceptOffer(entry.id, 'attendee-2'),
    (error) => error instanceof DomainError &&
      error.code === 'NOT_FOUND'
  );
});

test('accepting an expired offer returns OFFER_EXPIRED', async () => {
  const { now, repository, service } = await setup();

  const entry = await join(service, 'attendee-1');

  await repository.updateTier('tier-1', { sold: 1 });
  await service.offerNext('tier-1');

  now.setTime(now.getTime() + 16 * 60 * 1000);

  await assert.rejects(
    () => service.acceptOffer(entry.id, 'attendee-1'),
    (error) => error instanceof DomainError &&
      error.code === 'OFFER_EXPIRED'
  );

  const updated = await repository.findWaitlistEntry(entry.id);
  assert.equal(updated.status, 'expired');
});
