import { requireUser, requireRole } from './guards.js';
import { registerAuthRoutes } from '../routes/auth.js';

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
  authService
) {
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

  // Attendees only: cancel their own booking
  router.post('/api/bookings/:reference/cancel', async (request, response, params) => {
    const user = requireRole(requireUser(request), 'attendee');

    const booking = await bookingService.cancel(
      params.reference,
      user.sub
    );

    sendJson(response, 200, booking);
  });
}
