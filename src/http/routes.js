
import { requireUser, requireRole } from './guards.js';
import { registerAuthRoutes } from '../routes/auth.js';
import { createRateLimiter } from '../lib/rateLimit.js';

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
  });
  response.end(JSON.stringify(data));
}

function optionalUser(request) {
  if (!request.headers?.authorization) {
    return undefined;
  }

  return requireUser(request);
}

export function registerApiRoutes(
  router,
  eventService,
  bookingService,
  authService,
  waitlistService,
  checkinService
) {
  const isCheckinRateLimited = createRateLimiter({
    limit: 20,
    windowMs: 60 * 1000,
  });

  // Your existing routes continue below...

  // Signup, login and current-user routes
  registerAuthRoutes(router, authService, requireUser);

  // Organizers only: create events
  router.post('/api/events', async (request, response) => {
    const user = requireRole(requireUser(request), 'organizer');

    const event = await eventService.createEvent(
      request.body,
      user.sub
    );

    sendJson(response, 201, event);
  });

  // Public: search published events
  router.get('/api/events', async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const criteria = Object.fromEntries(url.searchParams.entries());

    if (criteria.maxPriceCents !== undefined) {
      criteria.maxPriceCents = Number(criteria.maxPriceCents);
    }

    if (criteria.onlyAvailable !== undefined) {
      criteria.onlyAvailable = criteria.onlyAvailable === 'true';
    }

    const events = await eventService.searchPublishedEvents(criteria);
    sendJson(response, 200, events);
  });

  // Public: view an event
  router.get('/api/events/:id', async (request, response, params) => {
    const user = optionalUser(request);

    const event = await eventService.getEvent(
      params.id,
      user?.sub
    );

    sendJson(response, 200, event);
  });

  // Organizers only: manage their events
  router.post('/api/events/:id/tiers', async (request, response, params) => {
    const user = requireRole(requireUser(request), 'organizer');

    const event = await eventService.addTier(
      params.id,
      request.body,
      user.sub
    );

    sendJson(response, 201, event);
  });

  router.post('/api/events/:id/publish', async (request, response, params) => {
    const user = requireRole(requireUser(request), 'organizer');

    const event = await eventService.publishEvent(
      params.id,
      user.sub
    );

    sendJson(response, 200, event);
  });

  router.post('/api/events/:id/unpublish', async (request, response, params) => {
    const user = requireRole(requireUser(request), 'organizer');

    const event = await eventService.unpublishEvent(
      params.id,
      user.sub
    );

    sendJson(response, 200, event);
  });

  // Attendees only: create bookings
  router.post('/api/bookings', async (request, response) => {
    const user = requireRole(requireUser(request), 'attendee');

    const booking = await bookingService.book(
      request.body,
      user.sub
    );

    sendJson(response, 201, booking);
  });

  // Attendees only: list their own bookings
  router.get('/api/bookings', async (request, response) => {
    const user = requireRole(requireUser(request), 'attendee');

    const bookings = await bookingService.listBookingsForUser(user.sub);

    sendJson(response, 200, { bookings });
  });

  // Attendees only: view one of their own bookings
  router.get('/api/bookings/:reference', async (request, response, params) => {
    const user = requireRole(requireUser(request), 'attendee');

    const booking = await bookingService.getBooking(
      params.reference,
      user.sub
    );

    sendJson(response, 200, booking);
  });

  // Attendees only: pay for their own booking
  router.post('/api/bookings/:reference/pay', async (request, response, params) => {
    const user = requireRole(requireUser(request), 'attendee');

    const booking = await bookingService.pay(
      params.reference,
      request.body,
      user.sub
    );

    sendJson(response, 200, booking);
  });

  // Attendees only: preview the refund before cancelling
router.get(
  '/api/bookings/:reference/refund-preview',
  async (request, response, params) => {
    const user = requireRole(requireUser(request), 'attendee');

    const preview = await bookingService.previewCancellation(
      params.reference,
      user.sub
    );

    sendJson(response, 200, preview);
  }
);

  // Attendees only: cancel their own booking
  router.post('/api/bookings/:reference/cancel', async (request, response, params) => {
    const user = requireRole(requireUser(request), 'attendee');

    const booking = await bookingService.cancel(
      params.reference,
      user.sub
    );

    sendJson(response, 200, booking);
  });

  // Attendees only: join a ticket tier's waitlist
  router.post('/api/tiers/:tierId/waitlist', async (request, response, params) => {
    const user = requireRole(requireUser(request), 'attendee');

    const entry = await waitlistService.joinWaitlist(
      params.tierId,
      request.body.quantity,
      user.sub
    );

    sendJson(response, 201, entry);
  });

  // Attendees only: view their own waitlist entries for a tier
  router.get('/api/tiers/:tierId/waitlist', async (request, response, params) => {
    const user = requireRole(requireUser(request), 'attendee');

    const entries = await waitlistService.getWaitlist(
      params.tierId,
      user.sub
    );

    sendJson(response, 200, { entries });
  });

  // Attendees only: accept their own waitlist offer
  router.post('/api/waitlist/:entryId/accept', async (request, response, params) => {
    const user = requireRole(requireUser(request), 'attendee');

    const booking = await waitlistService.acceptOffer(
      params.entryId,
      user.sub
    );

    sendJson(response, 201, booking);
  });
  
  // Staff only: check in a paid ticket
    router.post('/api/checkin', async (request, response) => {
    const ip = request.socket.remoteAddress || 'unknown';

    if (isCheckinRateLimited(ip)) {
      sendJson(response, 429, {
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many check-in attempts. Please try again later.',
        },
      });
      return;
    }

    requireRole(requireUser(request), 'staff');
    const result = await checkinService.checkIn({
      token: request.body.token,
      eventId: request.body.eventId,
    });

    sendJson(response, 200, result);
  });
}
