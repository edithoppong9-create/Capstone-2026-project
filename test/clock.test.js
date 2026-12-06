import test from 'node:test';
import assert from 'node:assert/strict';
import { createClock } from '../src/lib/clock.js';

test('uses the current time by default', () => {
  const clock = createClock();
  const currentTime = new Date();

  assert.ok(Math.abs(clock.now().getTime() - currentTime.getTime()) < 1000);
});

test('uses a controllable time in tests', () => {
  let testTime = new Date('2026-12-01T10:00:00.000Z');
  const clock = createClock(() => testTime);

  assert.equal(clock.now().toISOString(), '2026-12-01T10:00:00.000Z');

  testTime = new Date('2026-12-02T10:00:00.000Z');

  assert.equal(clock.now().toISOString(), '2026-12-02T10:00:00.000Z');
});

test('returns a separate Date object each time', () => {
  const clock = createClock(() => new Date('2026-12-01T10:00:00.000Z'));

  const firstTime = clock.now();
  firstTime.setFullYear(2000);

  assert.equal(clock.now().toISOString(), '2026-12-01T10:00:00.000Z');
});
