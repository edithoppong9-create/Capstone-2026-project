import test from 'node:test';
import assert from 'node:assert/strict';

import { createCheckinService } from '../src/services/checkinService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createTicketToken } from '../src/lib/ticketToken.js';

process.env.TICKET_TOKEN_SECRET =
  'test-only-ticket-secret-at-least-32-characters-long';

async function setup() {
  const now = new Date('2027-01-01T12:00:00.000Z');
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

  const bookingService = createBookingService(
    repository,
    paymentGateway
  );

  const booking = await bookingService.book(
    {
      eventId: 'event-1',
      tierId: 'tier-1',
      quantity: 1,
    },
    'attendee-1'
  );

  await bookingService.pay(
    booking.reference,
    { paymentToken: 'tok_success' },
    'attendee-1'
  );

  const checkinService = createCheckinService(repository);
  const token = createTicketToken(booking.reference);

  return { repository, booking, checkinService, token };
}

test('a valid paid ticket can be checked in', async () => {
  const { repository, booking, checkinService, token } = await setup();

  const result = await checkinService.checkIn({
    token,
    eventId: 'event-1',
  });

  assert.equal(result.reference, booking.reference);
  assert.equal(result.status, 'checked_in');
  assert.ok(result.checkedInAt);

  const updated = await repository.findBookingByReference(
    booking.reference
  );

  assert.equal(updated.status, 'checked_in');
});

test('an edited ticket token is rejected', async () => {
  const { checkinService, token } = await setup();

  const editedToken = `${token}edited`;

  await assert.rejects(
    checkinService.checkIn({
      token: editedToken,
      eventId: 'event-1',
    }),
    {
      code: 'INVALID_TICKET',
    }
  );
});

test('a ticket cannot be checked in at a different event', async () => {
  const { repository, checkinService, token } = await setup();

  await repository.insertEvent({
    id: 'event-2',
    title: 'Another Conference',
    city: 'Kumasi',
    venue: 'Another Venue',
    startsAt: '2027-03-01T12:00:00.000Z',
    organizerId: 'organizer-2',
    status: 'published',
    createdAt: new Date().toISOString(),
  });

  await assert.rejects(
    checkinService.checkIn({
      token,
      eventId: 'event-2',
    }),
    {
      code: 'WRONG_EVENT',
    }
  );
});

test('a cancelled booking cannot be checked in', async () => {
  const { repository, booking, checkinService, token } = await setup();

  await repository.updateBooking(booking.reference, {
    status: 'cancelled',
  });

  await assert.rejects(
    checkinService.checkIn({
      token,
      eventId: 'event-1',
    }),
    {
      code: 'INVALID_TICKET',
    }
  );
});

test('a ticket cannot be checked in twice', async () => {
  const { booking, checkinService, token } = await setup();

  await checkinService.checkIn({
    token,
    eventId: 'event-1',
  });

  await assert.rejects(
    checkinService.checkIn({
      token,
      eventId: 'event-1',
    }),
    (error) => {
      assert.equal(error.code, 'ALREADY_CHECKED_IN');
      assert.ok(error.details.checkedInAt);
      return true;
    }
  );
});

test('only one of two simultaneous scans succeeds', async () => {
  const { checkinService, token } = await setup();

  const results = await Promise.allSettled([
    checkinService.checkIn({
      token,
      eventId: 'event-1',
    }),
    checkinService.checkIn({
      token,
      eventId: 'event-1',
    }),
  ]);

  const successful = results.filter(
    (result) => result.status === 'fulfilled'
  );

  const rejected = results.filter(
    (result) => result.status === 'rejected'
  );

  assert.equal(successful.length, 1);
  assert.equal(rejected.length, 1);
  assert.equal(rejected[0].reason.code, 'ALREADY_CHECKED_IN');
});