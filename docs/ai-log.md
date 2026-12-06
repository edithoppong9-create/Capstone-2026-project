# AI Log

## Build 1: Domain Core in the Terminal

### Entry 1 — Project setup

**What I asked:** I asked AI to guide me step by step in preparing my own repository for Build 1, following the tutor's instructions.

**What came back:** Guidance to create the required folders and configure `package.json` for ES modules, Node.js 22.13 or newer, and the `demo` and `benchmark` scripts.

**What was wrong:** The original `package.json` contained an Express dependency and repository details pointing to the tutor's repository. It also had a placeholder test script.

**What I changed:** I removed the unrelated practice files from my working folder, created `src/domain`, `scripts`, and `docs`, and updated `package.json` for my own capstone repository.

**Verification:** `npm run` lists the `demo` and `benchmark` scripts. The implementation and acceptance checks are still pending.

### Entry 2 — Build 1 implementation and checks

**What I asked:** I used AI guidance to implement the Build 1 domain core in my own repository, one file at a time.

**What came back:** Guidance and code for custom domain errors, ID and booking-reference generation, a linked-list FIFO queue, event and ticket-tier creation, ticket booking, booking lookup, cancellation, and waitlist entry. I also created a demo and a benchmark comparing `Map.get()` with `Array.find()`.

**What I changed:** I added `src/domain/errors.js`, `src/domain/ids.js`, `src/domain/waitlistQueue.js`, `src/domain/inventory.js`, `scripts/demo.js`, and `scripts/benchmark-lookup.js`.

**Verification:** `node --check src/domain/inventory.js` completed without a syntax error. `npm run demo` demonstrated a sold-out booking refusal, waitlist order, cancellation, and identification of the next person in line. `npm run benchmark` showed much faster lookup using `Map.get()` than `Array.find()` in the tested data sizes. Additional assertions passed for failed-booking inventory integrity, booking-reference lookup, ticket release after cancellation, rejection of double cancellation, and FIFO queue order.

**Final review:** Reviewed event and ticket-tier validation, booking limits, inventory protection after failed bookings, booking-reference lookup, cancellation and double-cancellation protection, FIFO queue behavior, and the queue's O(1) operations by code inspection. The demo and benchmark ran successfully. The pull request was merged into `main`, and the local repository is clean.

## Build 2 — Event search, sorting, and core tests

**What I asked:** I used AI guidance to add event search, filtering, sorting, event publishing, ticket-tier validation, and automated tests while preserving the existing demo.

**What came back:** A stable merge-sort implementation, event search and filtering, event creation and publishing functions, and Node.js tests.

**What I changed:** Added `src/domain/sorting.js`, `src/domain/eventSearch.js`, `test/eventSearch.test.js`, and `test/inventory.test.js`; updated `src/domain/inventory.js` and `package.json`; documented the backlog in `docs/user-stories.md`.

**Verification:** `npm test` passed 20 tests, and `npm run demo` completed successfully, demonstrating sold-out booking refusal, cancellation, and FIFO waitlist behavior.

**Remaining review:** Confirm the three S04 acceptance criteria from class and verify that all class requirements are satisfied before submitting Build 2.

## Build 3 — Architecture, state machine, and HTTP server

**What I asked:** I used AI guidance to implement the layered architecture, booking state machine, native HTTP server, router, and static file handling.

**What came back:** Architecture documentation and diagrams, booking-state transition rules, a method-and-path router with route parameters, a native Node.js HTTP server, configuration, and automated tests.

**What I changed:** Added `docs/architecture.md`, `src/domain/bookingStateMachine.js`, `src/http/router.js`, `src/http/app.js`, `src/config.js`, `src/server.js`, `public/index.html`, and Build 3 tests. Updated `package.json` with the start script.

**Verification:** `npm test` passed 36 tests. `npm start` served the health endpoint and static homepage. Manual checks confirmed malformed JSON returns 400, unknown API routes return 404, and an encoded path-traversal attempt is blocked with 403. `git diff --check` reported no whitespace errors.


## Build 4 — REST API and booking services

**What I asked:** I used AI guidance to build the REST API for the event ticketing system, connecting HTTP routes to services and the in-memory repository.

**What came back:** Guidance for implementing API routes, event and booking services, mock payment processing, request validation, consistent error responses, and API-level tests.

**What I changed:** Added and updated the HTTP routes, service and repository integration, mock payment gateway, API examples in `docs/api-examples.md`, and API-level tests.

**Verification:** `npm test` passed 36 tests. I tested the API endpoints, including event creation, ticket-tier creation, publishing, event search, booking, mock payment, and cancellation of unpaid bookings. The API returned consistent error responses for invalid requests.

**Final review:** Confirmed that the API worked with the in-memory repository and that the existing tests passed.

## Build 5 — SQLite, persistence, and the overselling fix

**What I asked:** I used AI guidance to migrate the ticketing system from in-memory storage to SQLite, reproduce the overselling problem, and fix it using an atomic database operation.

**What came back:** Guidance for creating the SQLite schema, database connection, SQLite repository, seed script, overselling demonstration, and automated test. I also received guidance on using a conditional SQL UPDATE to reserve seats safely.

**What I changed:** Added `src/db/schema.sql`, `src/db/connection.js`, `src/repositories/sqlite.js`, `scripts/seed.js`, `scripts/oversell-demo.js`, and `test/oversell.test.js`. Updated the booking service and memory repository to use the `reserveSeats` repository method. Updated `src/server.js` to use the SQLite repository.

**Verification:** Before the fix, the overselling demonstration showed 50 successful bookings for one available ticket. After the fix, only one booking succeeded and 49 failed with `SOLD_OUT`. The automated overselling test passed. `npm test` passed all 37 tests.

**Persistence check:** Started the API using SQLite, retrieved the seeded Accra Tech Conference event through the API, stopped and restarted the server, and retrieved the events again. The data remained available after the restart.

**What I learned:** A JavaScript lock variable is not a reliable database-level protection mechanism, especially when multiple server processes are involved. Checking ticket availability twice is also unsafe because another request can book the ticket between the check and the update. The capacity check and ticket reservation must happen together in one atomic SQL statement.

## Build 6 — Frontend on Mock Data

**What I asked:** I used AI guidance to build the frontend of my event ticketing application using HTML, CSS, and JavaScript, with mock data and a separate API module.

**What came back:** Guidance and code for creating the event listing page, event details page, reusable DOM helper, mock event data, API functions, search and filtering controls, ticket booking, checkout countdown, and mock payment processing.

**What I changed:** Added `public/event.html`, `public/css/styles.css`, `public/js/ui.js`, `public/js/mockData.js`, `public/js/api.js`, `public/js/pages/home.js`, and `public/js/pages/event.js`. Updated `public/index.html`.

**Verification:** Tested the homepage in the browser. Event search, city filtering, maximum-price filtering, and sorting worked correctly. Confirmed that event details displayed, sold-out VIP tickets were marked and disabled, and General Admission tickets could be booked.

**Booking and payment checks:** Successfully created a booking and displayed the booking summary and five-minute countdown. Tested a declined mock payment and confirmed that an error appeared and another attempt was allowed. Retried with the successful test card and received a payment confirmation with a booking reference.

**What I learned:** I learned how the frontend uses JavaScript modules to separate responsibilities, how DOM elements can be created safely using `textContent` and DOM methods, and how an API module can keep data access separate from page logic. I also learned how forms, event listeners, and asynchronous functions support the booking and payment process.

## Build 7 — Login, roles, private data, and connected frontend

**What I asked:** I used AI guidance to add user registration and login, password security, role-based access, private booking and event ownership checks, and connect the frontend to the real backend API.

**What came back:** Guidance for password hashing using Node.js crypto, signed authentication tokens, authentication routes and services, authorization guards, frontend session handling, login and signup forms, an attendee tickets page, and an organizer dashboard.

**What I changed:** Added `src/lib/password.js`, `src/lib/token.js`, `src/services/authService.js`, `src/routes/auth.js`, and `src/http/guards.js`. Updated the database schema and connection, SQLite repository, HTTP routes, application setup, server, booking service, and package configuration. Replaced the mock frontend API with real API requests and added `public/js/session.js`, `public/login.html`, `public/tickets.html`, `public/organizer.html`, and their JavaScript page files. Updated the homepage, event page, and stylesheet.

**Verification:** Tested signup, login, duplicate email handling, incorrect passwords, valid tokens, invalid tokens, and expired tokens. Confirmed that an attendee cannot create events and that one attendee cannot access another attendee's booking. Also checked that one organizer cannot modify another organizer's event.

**Automated tests:** Added `test/auth.test.js`. The authentication tests passed, and `npm test` passed all 43 tests with no failures.

**Browser checks:** Created an organizer account and an attendee account through the website. Used the organizer dashboard to create and publish MedLab Ghana Conference 2027 at Korle Bu Teaching Hospital and add a General Admission ticket type. Logged in as an attendee, booked a ticket, completed the mock payment, and confirmed that the paid booking appeared under My Tickets. The booking reference was `WTBAXM5K`.

**What I learned:** I learned how passwords can be hashed instead of stored as plain text, how signed tokens are used to identify logged-in users, and why the backend must check user roles and ownership. I also learned how the frontend can store a login session and communicate with a real API instead of relying on mock data.

## Build 8 — Refunds, waitlist, booking expiry, and maintenance

**What I asked:** I used AI guidance to implement refund calculations, booking cancellation, FIFO waitlist offers, offer expiry, unpaid booking expiry, and the frontend changes required for these features.

**What came back:** Guidance for implementing refund policies, releasing reserved seats, offering available tickets to the next attendee, accepting waitlist offers, expiring unpaid bookings, and displaying refund information and waitlist offers in the frontend.

**What I changed:** Updated the booking and waitlist services, refund policy, booking state management, database repositories, HTTP routes, server maintenance job, and frontend API and page files. Added and updated automated tests for refunds, cancellations, waitlist processing, and booking expiry.

**Verification:** `npm test` passed all 76 tests with no failures. The tests covered full and partial refunds, no-refund boundaries, cancelling a booking twice, FIFO waitlist ordering, expired offers passing to the next attendee, and unpaid booking expiry.

**Browser checks:** Created a test event with one ticket available. One attendee booked and paid for the ticket, while a second attendee joined the waitlist. After the first attendee cancelled and received a refund, the available ticket was offered to the second attendee. The second attendee accepted the offer, received a booking reference, and successfully completed the mock payment.

**Maintenance check:** Confirmed that the server runs the booking and waitlist expiry tasks at startup and repeats them every 60 seconds.

**What I learned:** I learned how refund rules can be calculated using the time remaining before an event, how released tickets can be offered in FIFO order, and how timed offers and unpaid bookings can be expired automatically. I also learned how automated tests and browser checks help verify that different parts of a booking system work together.
## Build 9 — Signed tickets, staff check-in, and security

**What I asked:** I used AI guidance to implement signed ticket tokens, staff check-in, protection against forged and repeated scans, security headers, rate limiting, and automated CI testing.

**What came back:** Guidance for creating HMAC-SHA256 ticket tokens, verifying ticket authenticity, recording check-in times, preventing duplicate check-ins, restricting check-in to staff, adding security headers and rate limits, and configuring GitHub Actions.

**What I changed:** Added `src/lib/ticketToken.js`, `src/services/checkinService.js`, `src/http/securityHeaders.js`, and `src/lib/rateLimit.js`. Updated the database schema and connection, repositories, booking service, HTTP routes, authentication routes, server, and frontend. Added a staff check-in page, displayed signed ticket codes on the attendee tickets page, added `.env.example`, `docs/security-checklist.md`, and `.github/workflows/ci.yml`.

**Verification:** `npm test` passed all 88 tests. Tests cover valid, edited, and forged ticket tokens, wrong-event check-in, cancelled bookings, duplicate check-ins, simultaneous check-in attempts, and access restrictions for attendees. Also checked the frontend JavaScript files with `node --check`.

**What AI got wrong:** The instructions expected a vendored QR library at `public/js/qr.js`, but that file was not present in the supplied course repository or the project files we checked. Rather than inventing a QR encoder or adding an outside dependency, I kept the signed ticket code and staff paste-in check-in workflow. QR image generation and camera scanning remain incomplete.

**What I learned:** I learned how HMAC signatures can help detect altered ticket data, why secrets must be kept separate, how database updates can prevent two simultaneous check-ins, and how security headers, rate limits, and automated tests help protect an application. I also learned to verify that required files and tools actually exist instead of assuming AI instructions are always correct.
