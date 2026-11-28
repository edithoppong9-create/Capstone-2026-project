
function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json',
  });

  response.end(JSON.stringify(data));
}

export function registerAuthRoutes(router, authService, requireUser) {
  router.post('/api/auth/signup', async (request, response) => {
    const result = await authService.signup(request.body);
    sendJson(response, 201, result);
  });

  router.post('/api/auth/login', async (request, response) => {
    const result = await authService.login(request.body);
    sendJson(response, 200, result);
  });

  router.get('/api/auth/me', async (request, response) => {
    const user = requireUser(request);
    const currentUser = await authService.getCurrentUser(user.sub);

    sendJson(response, 200, { user: currentUser });
  });
}
