
import test from 'node:test';
import assert from 'node:assert/strict';

import { createBookingService } from '../src/services/bookingService.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createClock } from '../src/lib/clock.js';

const DAY = 24 * 60 * 60 * 1000;

async function createPaidBooking(daysUntilEvent) {
  const now = new Date('2027-01-01T12:00:00.000Z');

  const clock = createClock(() => now);
  const repository = createMemoryRepository();
  const paymentGateway = createMockPaymentGateway();

  const event = {
    id: 'event-1',
    title: 'Test Conference',
    city: 'Accra',
    venue: 'Test Venue',
    startsAt: new Date(now.getTime() + daysUntilEvent * DAY).toISOString(),
    organizerId: 'organizer-1',
    status: 'published',
    createdAt: now.toISOString(),
  };

  const tier = {
    id: 'tier-1',
    eventId: event.id,
    name: 'General Admission',
    priceCents: 10000,
    capacity: 10,
    sold: 0,
  };

  await repository.insertEvent(event);
  await repository.insertTier(tier);

  const service = createBookingService(
    repository,
    paymentGateway,
    { clock }
  );

  const booking = await service.book(
    {
      eventId: event.id,
      tierId: tier.id,
      quantity: 1,
    },
    'attendee-1'
  );

  await service.pay(
    booking.reference,
    { paymentToken: 'tok_success' },
    'attendee-1'
  );

  return {
    service,
    repository,
    paymentGateway,
    booking,
  };
}

test('cancelling a paid booking 7 days before the event gives a full refund', async () => {
  const { service, repository, paymentGateway, booking } =
    await createPaidBooking(7);

  const cancelled = await service.cancel(
    booking.reference,
    'attendee-1'
  );

  assert.equal(cancelled.status, 'refunded');
  assert.equal(cancelled.refundAmountCents, 10000);
  assert.equal(paymentGateway.refundCount, 1);

  const tier = await repository.findTier('tier-1');
  assert.equal(tier.sold, 0);
});

test('cancelling a paid booking 6 days before the event gives a 50% refund', async () => {
  const { service, paymentGateway, booking } =
    await createPaidBooking(6);

  const cancelled = await service.cancel(
    booking.reference,
    'attendee-1'
  );

  assert.equal(cancelled.status, 'refunded');
  assert.equal(cancelled.refundAmountCents, 5000);
  assert.equal(paymentGateway.refundCount, 1);
});

test('cancelling a paid booking 2 days before the event gives a 50% refund', async () => {
  const { service, booking } = await createPaidBooking(2);

  const cancelled = await service.cancel(
    booking.reference,
    'attendee-1'
  );

  assert.equal(cancelled.refundAmountCents, 5000);
});

test('cancelling a paid booking 1 day before the event gives no refund', async () => {
  const { service, repository, paymentGateway, booking } =
    await createPaidBooking(1);

  const cancelled = await service.cancel(
    booking.reference,
    'attendee-1'
  );

  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.refundAmountCents, 0);
  assert.equal(paymentGateway.refundCount, 0);

  const tier = await repository.findTier('tier-1');
  assert.equal(tier.sold, 0);
});

test('a paid booking cannot be cancelled twice', async () => {
  const { service, paymentGateway, booking } =
    await createPaidBooking(7);

  await service.cancel(booking.reference, 'attendee-1');

  await assert.rejects(
    service.cancel(booking.reference, 'attendee-1'),
    { code: 'INVALID_STATE' }
  );

  assert.equal(paymentGateway.refundCount, 1);
});

test('cancelling a pending booking releases its seats without a refund', async () => {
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

  const booking = await service.book(
    {
      eventId: 'event-1',
      tierId: 'tier-1',
      quantity: 2,
    },
    'attendee-1'
  );

  const cancelled = await service.cancel(
    booking.reference,
    'attendee-1'
  );

  assert.equal(cancelled.status, 'cancelled');

  const tier = await repository.findTier('tier-1');
  assert.equal(tier.sold, 0);
  assert.equal(paymentGateway.refundCount, 0);
});
