import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRefund } from '../src/domain/refundPolicy.js';

const now = new Date('2026-12-01T10:00:00.000Z');

test('gives a 100% refund exactly 7 days before the event', () => {
  const startsAt = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  assert.equal(
    calculateRefund({ amountCents: 10000, startsAt, now }),
    10000
  );
});

test('gives a 50% refund 6 days and 23 hours before the event', () => {
  const startsAt = new Date(now.getTime() + (7 * 24 - 1) * 60 * 60 * 1000);

  assert.equal(
    calculateRefund({ amountCents: 10000, startsAt, now }),
    5000
  );
});

test('gives a 50% refund exactly 2 days before the event', () => {
  const startsAt = new Date(now.getTime() + 2 * 24 * 60 * 60 * 1000);

  assert.equal(
    calculateRefund({ amountCents: 10000, startsAt, now }),
    5000
  );
});

test('gives no refund 1 day and 23 hours before the event', () => {
  const startsAt = new Date(now.getTime() + (2 * 24 - 1) * 60 * 60 * 1000);

  assert.equal(
    calculateRefund({ amountCents: 10000, startsAt, now }),
    0
  );
});

test('rounds a 50% refund down to whole cents', () => {
  const startsAt = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

  assert.equal(
    calculateRefund({ amountCents: 10001, startsAt, now }),
    5000
  );
});

test('rejects cancellation when the event has already started', () => {
  const startsAt = new Date(now.getTime() - 1000);

  assert.throws(
    () => calculateRefund({ amountCents: 10000, startsAt, now }),
    { code: 'EVENT_STARTED' }
  );
});

test('rejects an invalid refund amount', () => {
  assert.throws(
    () => calculateRefund({
      amountCents: -100,
      startsAt: '2026-12-10T10:00:00.000Z',
      now,
    }),
    { code: 'VALIDATION' }
  );
});
