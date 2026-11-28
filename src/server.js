import { createApp } from './http/app.js';
import { createRouter } from './http/router.js';
import { registerApiRoutes } from './http/routes.js';

import { createDatabase } from './db/connection.js';
import { createSQLiteRepository } from './repositories/sqlite.js';
import { createMockPaymentGateway } from './lib/mockPaymentGateway.js';

import { createEventService } from './services/eventService.js';
import { createBookingService } from './services/bookingService.js';
import { createAuthService } from './services/authService.js';

import { config } from './config.js';

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET must contain at least 32 characters');
}

const db = createDatabase();
const repository = createSQLiteRepository(db);
const paymentGateway = createMockPaymentGateway();

const eventService = createEventService(repository);
const bookingService = createBookingService(repository, paymentGateway);
const authService = createAuthService(repository);

const router = createRouter();

registerApiRoutes(
  router,
  eventService,
  bookingService,
  authService
);

const server = createApp({ router });

server.listen(config.port, () => {
  console.log(`Ticketing API running at http://localhost:${config.port}`);
});
