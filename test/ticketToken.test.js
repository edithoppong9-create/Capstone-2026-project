import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createTicketToken,
  verifyTicketToken,
} from '../src/lib/ticketToken.js';

process.env.TICKET_TOKEN_SECRET =
  'test-only-ticket-secret-at-least-32-characters-long';

test('valid ticket tokens can be created and verified', () => {
  const token = createTicketToken('EVT-BOOKING-001');

  const payload = verifyTicketToken(token);

  assert.equal(payload.reference, 'EVT-BOOKING-001');
  assert.ok(Number.isInteger(payload.issuedAt));
});

test('edited ticket tokens are rejected', () => {
  const token = createTicketToken('EVT-BOOKING-002');

  const editedToken = `${token.slice(0, -1)}x`;

  assert.throws(
    () => verifyTicketToken(editedToken),
    /Invalid ticket signature/
  );
});

test('forged ticket tokens are rejected', () => {
  assert.throws(
    () => verifyTicketToken('forged.ticket.token'),
    /Invalid ticket token/
  );
});

test('ticket tokens with missing booking references are rejected', () => {
  assert.throws(
    () => createTicketToken(''),
    /booking reference is required/
  );
});

test('ticket tokens with invalid formats are rejected', () => {
  assert.throws(
    () => verifyTicketToken('not-a-valid-token'),
    /Invalid ticket token/
  );
});
