import { createRateLimiter } from '../lib/rateLimit.js';

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json',
  });

  response.end(JSON.stringify(data));
}

export function registerAuthRoutes(router, authService, requireUser) {
  const isLoginRateLimited = createRateLimiter({
    limit: 10,
    windowMs: 60 * 1000,
  });

  // Signup
  router.post('/api/auth/signup', async (request, response) => {
    const result = await authService.signup(request.body);
    sendJson(response, 201, result);
  });

  // Login with rate limiting
  router.post('/api/auth/login', async (request, response) => {
    const ip = request.socket.remoteAddress || 'unknown';

    if (isLoginRateLimited(ip)) {
      sendJson(response, 429, {
        error: {
          code: 'RATE_LIMITED',
          message: 'Too many login attempts. Please try again later.',
        },
      });
      return;
    }

    const result = await authService.login(request.body);
    sendJson(response, 200, result);
  });

  // Current user
  router.get('/api/auth/me', async (request, response) => {
    const user = requireUser(request);
    const currentUser = await authService.getCurrentUser(user.sub);

    sendJson(response, 200, { user: currentUser });
  });
}