
import { verifyToken } from '../lib/token.js';
import { DomainError } from '../domain/errors.js';

export function requireUser(request) {
  const authorization = request.headers?.authorization;

  if (typeof authorization !== 'string') {
    throw new DomainError(
      'UNAUTHENTICATED',
      'You must log in to access this resource'
    );
  }

  const match = authorization.match(/^Bearer\s+(\S+)$/i);

  if (!match) {
    throw new DomainError(
      'UNAUTHENTICATED',
      'A valid bearer token is required'
    );
  }

  try {
    return verifyToken(match[1]);
  } catch {
    throw new DomainError(
      'UNAUTHENTICATED',
      'Your login token is invalid or expired'
    );
  }
}

export function requireRole(user, ...allowedRoles) {
  if (!user || !allowedRoles.includes(user.role)) {
    throw new DomainError(
      'FORBIDDEN',
      'You do not have permission to perform this action'
    );
  }

  return user;
}
