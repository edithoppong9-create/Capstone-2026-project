
import test from 'node:test';
import assert from 'node:assert/strict';

import { createBookingService } from '../src/services/bookingService.js';
import { createWaitlistService } from '../src/services/waitlistService.js';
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
    capacity: 1,
    sold: 0,
  });

  const waitlistService = createWaitlistService(repository, {
    clock,
    offerMinutes: 15,
  });

  const bookingService = createBookingService(
    repository,
    paymentGateway,
    { clock, waitlistService }
  );

  return {
    now,
    repository,
    waitlistService,
    bookingService,
  };
}

async function createBookingAndWaitlist(context) {
  const booking = await context.bookingService.book(
    {
      eventId: 'event-1',
      tierId: 'tier-1',
      quantity: 1,
    },
    'attendee-booking'
  );

  const entry = await context.waitlistService.joinWaitlist(
    'tier-1',
    1,
    'attendee-waiting'
  );

  return { booking, entry };
}

test('cancelling a pending booking offers the released seat to the waitlist', async () => {
  const context = await setup();
  const { booking, entry } = await createBookingAndWaitlist(context);

  await context.bookingService.cancel(
    booking.reference,
    'attendee-booking'
  );

  const updatedEntry = await context.repository.findWaitlistEntry(entry.id);
  const tier = await context.repository.findTier('tier-1');

  assert.equal(updatedEntry.status, 'offered');
  assert.equal(tier.sold, 1);
});

test('cancelling a paid booking offers the released seat to the waitlist', async () => {
  const context = await setup();
  const { booking, entry } = await createBookingAndWaitlist(context);

  await context.bookingService.pay(
    booking.reference,
    { paymentToken: 'tok_success' },
    'attendee-booking'
  );

  const cancelledBooking = await context.bookingService.cancel(
    booking.reference,
    'attendee-booking'
  );

  const updatedEntry = await context.repository.findWaitlistEntry(entry.id);
  const tier = await context.repository.findTier('tier-1');

  assert.equal(cancelledBooking.status, 'refunded');
  assert.equal(cancelledBooking.refundAmountCents, 10000);
  assert.equal(updatedEntry.status, 'offered');
  assert.equal(tier.sold, 1);
});

test('expiring a pending booking offers the released seat to the waitlist', async () => {
  const context = await setup();
  const { booking, entry } = await createBookingAndWaitlist(context);

  context.now.setTime(context.now.getTime() + 16 * MINUTE);

  const expiredCount = await context.bookingService.expirePendingBookings();

  const updatedBooking = await context.repository.findBookingByReference(
    booking.reference
  );
  const updatedEntry = await context.repository.findWaitlistEntry(entry.id);
  const tier = await context.repository.findTier('tier-1');

  assert.equal(expiredCount, 1);
  assert.equal(updatedBooking.status, 'expired');
  assert.equal(updatedEntry.status, 'offered');
  assert.equal(tier.sold, 1);
});

test('expiring an unpaid waitlist booking offers the seat to the next person', async () => {
  const context = await setup();

  const originalBooking = await context.bookingService.book(
    {
      eventId: 'event-1',
      tierId: 'tier-1',
      quantity: 1,
    },
    'attendee-original'
  );

  const firstEntry = await context.waitlistService.joinWaitlist(
    'tier-1',
    1,
    'attendee-first'
  );

  const secondEntry = await context.waitlistService.joinWaitlist(
    'tier-1',
    1,
    'attendee-second'
  );

  await context.bookingService.cancel(
    originalBooking.reference,
    'attendee-original'
  );

  const firstOffer = await context.repository.findWaitlistEntry(firstEntry.id);
  assert.equal(firstOffer.status, 'offered');

  const acceptedBooking = await context.waitlistService.acceptOffer(
    firstEntry.id,
    'attendee-first'
  );

  context.now.setTime(context.now.getTime() + 16 * MINUTE);

  const expiredCount = await context.bookingService.expirePendingBookings();

  const updatedBooking = await context.repository.findBookingByReference(
    acceptedBooking.reference
  );

  const updatedFirstEntry = await context.repository.findWaitlistEntry(
    firstEntry.id
  );

  const updatedSecondEntry = await context.repository.findWaitlistEntry(
    secondEntry.id
  );

  const tier = await context.repository.findTier('tier-1');

  assert.equal(expiredCount, 1);
  assert.equal(updatedBooking.status, 'expired');
  assert.equal(updatedFirstEntry.status, 'accepted');
  assert.equal(updatedSecondEntry.status, 'offered');
  assert.equal(tier.sold, 1);
});

