import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const KEY_LENGTH = 64;

export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('Password must be at least 8 characters long');
  }

  const salt = randomBytes(16).toString('hex');

  const hash = await scrypt(password, salt, KEY_LENGTH);

  return `${salt}:${hash.toString('hex')}`;
}

export async function verifyPassword(password, storedHash) {
  if (typeof password !== 'string' || typeof storedHash !== 'string') {
    return false;
  }

  const parts = storedHash.split(':');

  if (parts.length !== 2) {
    return false;
  }

  const [salt, originalHash] = parts;

  if (!/^[a-f0-9]{32}$/i.test(salt) ||
      !/^[a-f0-9]{128}$/i.test(originalHash)) {
    return false;
  }

  const originalBuffer = Buffer.from(originalHash, 'hex');
  const suppliedBuffer = await scrypt(password, salt, KEY_LENGTH);

  return timingSafeEqual(originalBuffer, suppliedBuffer);
}
