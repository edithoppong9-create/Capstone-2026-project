
function createApiError(code, message) {
  const error = new Error(message);
  error.code = code;
  return error;
}

async function request(path, options = {}) {
  const headers = {};

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  const token = localStorage.getItem('ticketing_token');

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(path, {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined
      ? undefined
      : JSON.stringify(options.body),
  });

  const responseText = await response.text();
  let data = null;

  if (responseText) {
    try {
      data = JSON.parse(responseText);
    } catch {
      throw createApiError(
        'INVALID_RESPONSE',
        'The server returned an invalid response'
      );
    }
  }

    if (!response.ok) {
    const error = createApiError(
      data?.error?.code || 'REQUEST_FAILED',
      data?.error?.message || 'Something went wrong'
    );

    error.checkedInAt = data?.error?.checkedInAt;

    throw error;
  }

  return data;
}

export async function listEvents(criteria = {}) {
  const {
    q = '',
    city = '',
    from,
    to,
    maxPriceCents,
    onlyAvailable,
    sortBy = 'date',
  } = criteria;

  if (typeof q !== 'string') {
    throw createApiError('VALIDATION', 'Search text must be a string');
  }

  if (typeof city !== 'string') {
    throw createApiError('VALIDATION', 'City must be a string');
  }

  if (!['date', 'price', 'availability'].includes(sortBy)) {
    throw createApiError('VALIDATION', 'Unknown sort option');
  }

  if (
    maxPriceCents !== undefined &&
    (!Number.isSafeInteger(maxPriceCents) || maxPriceCents < 0)
  ) {
    throw createApiError(
      'VALIDATION',
      'Maximum price must be a non-negative whole number'
    );
  }

  const params = new URLSearchParams();

  if (q.trim()) params.set('q', q.trim());
  if (city.trim()) params.set('city', city.trim());
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  if (maxPriceCents !== undefined) {
    params.set('maxPriceCents', String(maxPriceCents));
  }

  if (onlyAvailable === true) {
    params.set('onlyAvailable', 'true');
  }

  params.set('sort', sortBy);

  return request(`/api/events?${params.toString()}`);
}

export async function getEvent(id) {
  return request(`/api/events/${encodeURIComponent(id)}`);
}

export async function createBooking({ eventId, tierId, quantity }) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) {
    throw createApiError(
      'VALIDATION',
      'Quantity must be a whole number between 1 and 10'
    );
  }

  return request('/api/bookings', {
    method: 'POST',
    body: { eventId, tierId, quantity },
  });
}

export async function pay(reference, paymentToken) {
  return request(
    `/api/bookings/${encodeURIComponent(reference)}/pay`,
    {
      method: 'POST',
      body: { paymentToken },
    }
  );
}

export async function signup(details) {
  return request('/api/auth/signup', {
    method: 'POST',
    body: details,
  });
}

export async function login(credentials) {
  return request('/api/auth/login', {
    method: 'POST',
    body: credentials,
  });
}

export async function getCurrentUser() {
  return request('/api/auth/me');
}

export async function listMyBookings() {
  return request('/api/bookings');
}

export async function getBooking(reference) {
  return request(`/api/bookings/${encodeURIComponent(reference)}`);
}

export async function getRefundPreview(reference) {
  return request(
    `/api/bookings/${encodeURIComponent(reference)}/refund-preview`
  );
}

export async function cancelBooking(reference) {
  return request(
    `/api/bookings/${encodeURIComponent(reference)}/cancel`,
    { method: 'POST' }
  );
}

export async function joinWaitlist(tierId, quantity) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) {
    throw createApiError(
      'VALIDATION',
      'Quantity must be a whole number between 1 and 10'
    );
  }

  return request(
    `/api/tiers/${encodeURIComponent(tierId)}/waitlist`,
    {
      method: 'POST',
      body: { quantity },
    }
  );
}

export async function getMyWaitlist(tierId) {
  return request(
    `/api/tiers/${encodeURIComponent(tierId)}/waitlist`
  );
}

export async function acceptWaitlistOffer(entryId) {
  return request(
    `/api/waitlist/${encodeURIComponent(entryId)}/accept`,
    { method: 'POST' }
  );
}

export async function createEvent(details) {
  return request('/api/events', {
    method: 'POST',
    body: details,
  });
}

export async function addTicketTier(eventId, details) {
  return request(
    `/api/events/${encodeURIComponent(eventId)}/tiers`,
    {
      method: 'POST',
      body: details,
    }
  );
}

export async function publishEvent(eventId) {
  return request(
    `/api/events/${encodeURIComponent(eventId)}/publish`,
    { method: 'POST' }
  );
}

export async function unpublishEvent(eventId) {
  return request(
    `/api/events/${encodeURIComponent(eventId)}/unpublish`,
    { method: 'POST' }
  );
}

export async function checkInTicket(token, eventId) {
  return request('/api/checkin', {
    method: 'POST',
    body: { token, eventId },
  });
}
