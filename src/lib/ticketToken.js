import {
  createHmac,
  timingSafeEqual,
} from 'node:crypto';

function getSecret() {
  const secret = process.env.TICKET_TOKEN_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      'TICKET_TOKEN_SECRET must contain at least 32 characters'
    );
  }

  return secret;
}

function sign(value) {
  return createHmac('sha256', getSecret())
    .update(value)
    .digest('base64url');
}

export function createTicketToken(bookingReference) {
  if (
    typeof bookingReference !== 'string' ||
    !bookingReference.trim()
  ) {
    throw new Error('A valid booking reference is required');
  }

  const payload = {
    reference: bookingReference,
    issuedAt: Math.floor(Date.now() / 1000),
  };

  const encodedPayload = Buffer
    .from(JSON.stringify(payload))
    .toString('base64url');

  const signature = sign(encodedPayload);

  return `${encodedPayload}.${signature}`;
}

export function verifyTicketToken(token) {
  if (typeof token !== 'string') {
    throw new Error('Invalid ticket token');
  }

  const parts = token.split('.');

  if (parts.length !== 2) {
    throw new Error('Invalid ticket token');
  }

  const [encodedPayload, suppliedSignature] = parts;

  const expectedSignature = sign(encodedPayload);

  const expectedBuffer = Buffer.from(expectedSignature);
  const suppliedBuffer = Buffer.from(suppliedSignature);

  if (
    expectedBuffer.length !== suppliedBuffer.length ||
    !timingSafeEqual(expectedBuffer, suppliedBuffer)
  ) {
    throw new Error('Invalid ticket signature');
  }

  let payload;

  try {
    payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    );
  } catch {
    throw new Error('Invalid ticket payload');
  }

  if (
    typeof payload.reference !== 'string' ||
    !payload.reference.trim() ||
    !Number.isInteger(payload.issuedAt) ||
    payload.issuedAt <= 0
  ) {
    throw new Error('Invalid ticket payload');
  }

  return payload;
}
