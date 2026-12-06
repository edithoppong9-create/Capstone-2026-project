# Build 9 Security Checklist

## Ticket Security
- [x] Ticket tokens use HMAC-SHA256 signatures.
- [x] Ticket tokens contain no personal information.
- [x] Ticket tokens use a separate secret from login JWTs.
- [x] Invalid or edited ticket tokens are rejected.

## Check-in Security
- [x] Only staff can check in tickets.
- [x] Only paid bookings can be checked in.
- [x] Tickets for another event are rejected.
- [x] Duplicate scans are rejected.
- [x] Simultaneous scans allow only one successful check-in.
- [x] Check-in time is recorded.

## Application Security
- [x] Content Security Policy is configured.
- [x] X-Content-Type-Options is enabled.
- [x] Referrer-Policy is configured.
- [x] Login attempts are rate-limited.
- [x] Check-in attempts are rate-limited.

## Secrets and Automation
- [x] Real secrets are stored in .env.
- [x] .env.example contains placeholders only.
- [x] GitHub Actions CI workflow is configured.
- [ ] All tests pass in GitHub Actions.
