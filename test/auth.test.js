import test, { beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { createDatabase } from '../src/db/connection.js';
import { createSQLiteRepository } from '../src/repositories/sqlite.js';
import { createEventService } from '../src/services/eventService.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createAuthService } from '../src/services/authService.js';
import { createRouter } from '../src/http/router.js';
import { registerApiRoutes } from '../src/http/routes.js';
import { createApp } from '../src/http/app.js';

let db;
let tempDir;
let server;
let baseUrl;

process.env.JWT_SECRET = 'test-secret-for-evently-auth-tests-123456';

async function request(url, options = {}) {
  const response = await fetch(`${baseUrl}${url}`, options);
  const data = await response.json();

  return {
    status: response.status,
    data,
  };
}

function jsonOptions(body, token) {
  const headers = {
    'Content-Type': 'application/json',
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return {
    headers,
    body: JSON.stringify(body),
  };
}

function createExpiredToken() {
  const now = Math.floor(Date.now() / 1000);

  const header = Buffer.from(
    JSON.stringify({ alg: 'HS256', typ: 'JWT' })
  ).toString('base64url');

  const payload = Buffer.from(
    JSON.stringify({
      sub: 'expired-user',
      email: 'expired@example.com',
      role: 'attendee',
      iat: now - 7200,
      exp: now - 3600,
    })
  ).toString('base64url');

  const unsignedToken = `${header}.${payload}`;

  const signature = createHmac('sha256', process.env.JWT_SECRET)
    .update(unsignedToken)
    .digest('base64url');

  return `${unsignedToken}.${signature}`;
}

beforeEach(async () => {
  tempDir = mkdtempSync(path.join(tmpdir(), 'evently-auth-test-'));

  db = createDatabase(path.join(tempDir, 'test.db'));

  const repository = createSQLiteRepository(db);
  const eventService = createEventService(repository);

  const paymentGateway = {
    async charge() {
      return {
        success: true,
        chargeId: 'test-charge',
      };
    },
  };

  const bookingService = createBookingService(
    repository,
    paymentGateway
  );

  const authService = createAuthService(repository);
  const router = createRouter();

  registerApiRoutes(
    router,
    eventService,
    bookingService,
    authService
  );

  server = createApp({ router });

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }

  if (db) {
    db.close();
  }

  if (tempDir) {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('users can sign up and log in', async () => {
  const signup = await request(
    '/api/auth/signup',
    {
      method: 'POST',
      ...jsonOptions({
        name: 'Test Attendee',
        email: 'attendee@example.com',
        password: 'TestPass123!',
        role: 'attendee',
      }),
    }
  );

  assert.equal(signup.status, 201);
  assert.equal(signup.data.user.email, 'attendee@example.com');
  assert.equal(signup.data.user.role, 'attendee');
  assert.equal(typeof signup.data.token, 'string');
  assert.equal('password' in signup.data.user, false);
  assert.equal('passwordHash' in signup.data.user, false);

  const login = await request(
    '/api/auth/login',
    {
      method: 'POST',
      ...jsonOptions({
        email: 'attendee@example.com',
        password: 'TestPass123!',
      }),
    }
  );

  assert.equal(login.status, 200);
  assert.equal(login.data.user.id, signup.data.user.id);
  assert.equal(typeof login.data.token, 'string');
});

test('wrong login credentials return INVALID_CREDENTIALS', async () => {
  await request(
    '/api/auth/signup',
    {
      method: 'POST',
      ...jsonOptions({
        name: 'Test Attendee',
        email: 'attendee@example.com',
        password: 'TestPass123!',
      }),
    }
  );

  const result = await request(
    '/api/auth/login',
    {
      method: 'POST',
      ...jsonOptions({
        email: 'attendee@example.com',
        password: 'WrongPass123!',
      }),
    }
  );

  assert.equal(result.status, 401);
  assert.equal(result.data.error.code, 'INVALID_CREDENTIALS');
});

test('invalid token is rejected', async () => {
  const result = await request(
    '/api/auth/me',
    {
      headers: {
        Authorization: 'Bearer invalid.token.value',
      },
    }
  );

  assert.equal(result.status, 401);
  assert.equal(result.data.error.code, 'UNAUTHENTICATED');
});

test('expired token is rejected', async () => {
  const token = createExpiredToken();

  const result = await request(
    '/api/auth/me',
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  assert.equal(result.status, 401);
  assert.equal(result.data.error.code, 'UNAUTHENTICATED');
});

test('attendees cannot create events', async () => {
  const signup = await request(
    '/api/auth/signup',
    {
      method: 'POST',
      ...jsonOptions({
        name: 'Test Attendee',
        email: 'attendee@example.com',
        password: 'TestPass123!',
        role: 'attendee',
      }),
    }
  );

  const result = await request(
    '/api/events',
    {
      method: 'POST',
      ...jsonOptions(
        {
          title: 'Test Event',
          city: 'Accra',
          venue: 'Test Venue',
          startsAt: '2027-01-15T10:00:00.000Z',
        },
        signup.data.token
      ),
    }
  );

  assert.equal(result.status, 403);
  assert.equal(result.data.error.code, 'FORBIDDEN');
});

test('attendees cannot read another attendee booking', async () => {
  const organizer = await request(
    '/api/auth/signup',
    {
      method: 'POST',
      ...jsonOptions({
        name: 'Test Organizer',
        email: 'organizer@example.com',
        password: 'OrganizerPass123!',
        role: 'organizer',
      }),
    }
  );

  const event = await request(
    '/api/events',
    {
      method: 'POST',
      ...jsonOptions(
        {
          title: 'Test Event',
          city: 'Accra',
          venue: 'Test Venue',
          startsAt: '2027-01-15T10:00:00.000Z',
        },
        organizer.data.token
      ),
    }
  );

  const eventId = event.data.event?.id || event.data.id;

  const tier = await request(
    `/api/events/${eventId}/tiers`,
    {
      method: 'POST',
      ...jsonOptions(
        {
          name: 'General Admission',
          priceCents: 5000,
          capacity: 10,
        },
        organizer.data.token
      ),
    }
  );

  const tierId = tier.data.tiers[0].id;
  const publish = await request(
    `/api/events/${eventId}/publish`,
    {
      method: 'POST',
      ...jsonOptions({}, organizer.data.token),
    }
  );

  assert.equal(publish.status, 200);

  const firstAttendee = await request(
    '/api/auth/signup',
    {
      method: 'POST',
      ...jsonOptions({
        name: 'First Attendee',
        email: 'first@example.com',
        password: 'FirstPass123!',
        role: 'attendee',
      }),
    }
  );

  const secondAttendee = await request(
    '/api/auth/signup',
    {
      method: 'POST',
      ...jsonOptions({
        name: 'Second Attendee',
        email: 'second@example.com',
        password: 'SecondPass123!',
        role: 'attendee',
      }),
    }
  );

  const booking = await request(
    '/api/bookings',
    {
      method: 'POST',
      ...jsonOptions(
        {
          eventId,
          tierId,
          quantity: 1,
        },
        firstAttendee.data.token
      ),
    }
  );
  assert.equal(booking.status, 201);

  const reference = booking.data.booking?.reference
    || booking.data.reference;

  const result = await request(
    `/api/bookings/${reference}`,
    {
      headers: {
        Authorization: `Bearer ${secondAttendee.data.token}`,
      },
    }
  );

  assert.equal(result.status, 404);
  assert.equal(result.data.error.code, 'NOT_FOUND');
});
test('attendees cannot check in tickets', async () => {
  const signup = await request(
    '/api/auth/signup',
    {
      method: 'POST',
      ...jsonOptions({
        name: 'Check-in Attendee',
        email: 'checkin-attendee@example.com',
        password: 'TestPass123!',
        role: 'attendee',
      }),
    }
  );

  const result = await request(
    '/api/checkin',
    {
      method: 'POST',
      ...jsonOptions(
        {
          token: 'not-a-real-ticket',
          eventId: 'test-event',
        },
        signup.data.token
      ),
    }
  );

  assert.equal(result.status, 403);
  assert.equal(result.data.error.code, 'FORBIDDEN');
});