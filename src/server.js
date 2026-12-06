
import { createApp } from './http/app.js';
import { createRouter } from './http/router.js';
import { registerApiRoutes } from './http/routes.js';

import { createDatabase } from './db/connection.js';
import { createSQLiteRepository } from './repositories/sqlite.js';
import { createMockPaymentGateway } from './lib/mockPaymentGateway.js';

import { createEventService } from './services/eventService.js';
import { createBookingService } from './services/bookingService.js';
import { createWaitlistService } from './services/waitlistService.js';
import { createAuthService } from './services/authService.js';
import { createCheckinService } from './services/checkinService.js';

import { config } from './config.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must contain at least 32 characters');
}

const db = createDatabase();
const repository = createSQLiteRepository(db);
const paymentGateway = createMockPaymentGateway();

const eventService = createEventService(repository);

const waitlistService = createWaitlistService(repository);

const bookingService = createBookingService(
  repository,
  paymentGateway,
  { waitlistService }
);

const authService = createAuthService(repository);

const checkinService = createCheckinService(repository);

const router = createRouter();

registerApiRoutes(
  router,
  eventService,
  bookingService,
  authService,
  waitlistService,
  checkinService
);

const server = createApp({ router });

async function runMaintenance() {
  await bookingService.expirePendingBookings();
  await waitlistService.expireOffers();
}

server.listen(config.port, () => {
  console.log(`Ticketing API running at http://localhost:${config.port}`);

  runMaintenance().catch(console.error);

  setInterval(() => {
    runMaintenance().catch(console.error);
  }, 60 * 1000);
});
