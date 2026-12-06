
import test from 'node:test';
import assert from 'node:assert/strict';

import { createBookingService } from '../src/services/bookingService.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createClock } from '../src/lib/clock.js';

const MINUTE = 60 * 1000;

async function setup() {
  const now = new Date('2027-01-01T12:00:00.000Z');
  const clock = createClock(() => now);
  const repository = createMemoryRepository();
  const paymentGateway = createMockPaymentGateway();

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
    capacity: 10,
    sold: 0,
  });

  const service = createBookingService(
    repository,
    paymentGateway,
    { clock }
  );

  return { now, clock, repository, paymentGateway, service };
}

test('old pending bookings expire', async () => {
  const { now, repository, service } = await setup();

  const booking = await service.book(
    { eventId: 'event-1', tierId: 'tier-1', quantity: 1 },
    'attendee-1'
  );

  now.setTime(now.getTime() + 16 * MINUTE);

  const expiredCount = await service.expirePendingBookings();

  const updated = await repository.findBookingByReference(booking.reference);

  assert.equal(expiredCount, 1);
  assert.equal(updated.status, 'expired');
});

test('expiring a pending booking releases its reserved seats', async () => {
  const { now, repository, service } = await setup();

  await service.book(
    { eventId: 'event-1', tierId: 'tier-1', quantity: 2 },
    'attendee-1'
  );

  now.setTime(now.getTime() + 16 * MINUTE);

  await service.expirePendingBookings();

  const tier = await repository.findTier('tier-1');
  assert.equal(tier.sold, 0);
});

test('recent pending bookings do not expire', async () => {
  const { repository, service } = await setup();

  const booking = await service.book(
    { eventId: 'event-1', tierId: 'tier-1', quantity: 1 },
    'attendee-1'
  );

  const expiredCount = await service.expirePendingBookings();

  const unchanged = await repository.findBookingByReference(booking.reference);

  assert.equal(expiredCount, 0);
  assert.equal(unchanged.status, 'pending');
});

test('paid bookings are not expired', async () => {
  const { now, repository, service } = await setup();

  const booking = await service.book(
    { eventId: 'event-1', tierId: 'tier-1', quantity: 1 },
    'attendee-1'
  );

  await service.pay(
    booking.reference,
    { paymentToken: 'tok_success' },
    'attendee-1'
  );

  now.setTime(now.getTime() + 16 * MINUTE);

  const expiredCount = await service.expirePendingBookings();

  const unchanged = await repository.findBookingByReference(booking.reference);

  assert.equal(expiredCount, 0);
  assert.equal(unchanged.status, 'paid');

  const tier = await repository.findTier('tier-1');
  assert.equal(tier.sold, 1);
});
