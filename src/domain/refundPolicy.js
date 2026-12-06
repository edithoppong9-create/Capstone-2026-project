import { DomainError } from './errors.js';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

export function calculateRefund({ amountCents, startsAt, now }) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
    throw new DomainError('VALIDATION', 'Invalid refund amount');
  }

  const eventTime = new Date(startsAt).getTime();
  const currentTime = new Date(now).getTime();

  if (!Number.isFinite(eventTime) || !Number.isFinite(currentTime)) {
    throw new DomainError('VALIDATION', 'Invalid event or current date');
  }

  const timeUntilEvent = eventTime - currentTime;

  if (timeUntilEvent <= 0) {
    throw new DomainError(
      'EVENT_STARTED',
      'The event has already started'
    );
  }

  if (timeUntilEvent >= 7 * DAY_IN_MS) {
    return amountCents;
  }

  if (timeUntilEvent >= 2 * DAY_IN_MS) {
    return Math.floor(amountCents * 0.5);
  }

  return 0;
}
