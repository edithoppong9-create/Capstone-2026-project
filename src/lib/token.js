import {
  createHmac,
  timingSafeEqual,
} from 'node:crypto';

const TOKEN_LIFETIME_SECONDS = 60 * 60; // 1 hour

function getSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters');
  }

  return secret;
}

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function sign(value, secret) {
  return createHmac('sha256', secret)
    .update(value)
    .digest('base64url');
}

export function signToken(user) {
  const secret = getSecret();
  const now = Math.floor(Date.now() / 1000);

  const header = {
    alg: 'HS256',
    typ: 'JWT',
  };

  const payload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    iat: now,
    exp: now + TOKEN_LIFETIME_SECONDS,
  };

  const unsignedToken = `${encode(header)}.${encode(payload)}`;
  const signature = sign(unsignedToken, secret);

  return `${unsignedToken}.${signature}`;
}

export function verifyToken(token) {
  const secret = getSecret();

  if (typeof token !== 'string') {
    throw new Error('Invalid token');
  }

  const parts = token.split('.');

  if (parts.length !== 3) {
    throw new Error('Invalid token');
  }

  const [encodedHeader, encodedPayload, suppliedSignature] = parts;

  let header;
  let payload;

  try {
    header = JSON.parse(
      Buffer.from(encodedHeader, 'base64url').toString('utf8')
    );

    payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    );
  } catch {
    throw new Error('Invalid token');
  }

  if (header.alg !== 'HS256' || header.typ !== 'JWT') {
    throw new Error('Unsupported token algorithm');
  }

  const unsignedToken = `${encodedHeader}.${encodedPayload}`;
  const expectedSignature = sign(unsignedToken, secret);

  const expectedBuffer = Buffer.from(expectedSignature);
  const suppliedBuffer = Buffer.from(suppliedSignature);

  if (
    expectedBuffer.length !== suppliedBuffer.length ||
    !timingSafeEqual(expectedBuffer, suppliedBuffer)
  ) {
    throw new Error('Invalid token signature');
  }

  const now = Math.floor(Date.now() / 1000);

  if (
    typeof payload.sub !== 'string' ||
    typeof payload.email !== 'string' ||
    !['attendee', 'organizer', 'staff'].includes(payload.role) ||
    !Number.isInteger(payload.exp) ||
    payload.exp <= now
  ) {
    throw new Error('Invalid or expired token');
  }

  return payload;
}
