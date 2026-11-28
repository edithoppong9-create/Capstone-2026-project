
import { hashPassword, verifyPassword } from '../lib/password.js';
import { signToken } from '../lib/token.js';
import { newId } from '../domain/ids.js';
import { DomainError } from '../domain/errors.js';

const ALLOWED_ROLES = ['attendee', 'organizer', 'staff'];

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

export function createAuthService(repository) {
  return {
    async signup(input = {}) {
      const name = typeof input.name === 'string' ? input.name.trim() : '';
      const email = typeof input.email === 'string'
        ? input.email.trim().toLowerCase()
        : '';
      const password = input.password;
      const role = input.role ?? 'attendee';

      if (!name || !email || typeof password !== 'string') {
        throw new DomainError(
          'VALIDATION',
          'Name, email and password are required'
        );
      }

      if (password.length < 8) {
        throw new DomainError(
          'VALIDATION',
          'Password must be at least 8 characters long'
        );
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        throw new DomainError('VALIDATION', 'Enter a valid email address');
      }

      if (!ALLOWED_ROLES.includes(role)) {
        throw new DomainError('VALIDATION', 'Invalid account role');
      }

      const existingUser = await repository.findUserByEmail(email);

      if (existingUser) {
        throw new DomainError('EMAIL_TAKEN', 'Email is already registered');
      }

      const user = {
        id: newId(),
        name,
        email,
        role,
        passwordHash: await hashPassword(password),
      };

      await repository.insertUser(user);

      const token = signToken(user);

      return {
        user: publicUser(user),
        token,
      };
    },

    async login(input = {}) {
      const email = typeof input.email === 'string'
        ? input.email.trim().toLowerCase()
        : '';
      const password = input.password;

      const user = await repository.findUserByEmail(email);

      if (
        !user ||
        typeof user.passwordHash !== 'string' ||
        typeof password !== 'string' ||
        !(await verifyPassword(password, user.passwordHash))
      ) {
        throw new DomainError(
          'INVALID_CREDENTIALS',
          'Email or password is incorrect'
        );
      }

      const token = signToken(user);

      return {
        user: publicUser(user),
        token,
      };
    },

    async getCurrentUser(userId) {
      const user = await repository.findUserById(userId);

      if (!user) {
        throw new DomainError(
          'UNAUTHENTICATED',
          'User account could not be found'
        );
      }

      return publicUser(user);
    },
  };
}
