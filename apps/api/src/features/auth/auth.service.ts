import type { AppDeps } from '../../shared/deps';
import { invalidCredentials, unauthorized } from '../../shared/errors';
import { hashPassword, verifyPassword } from '../../shared/utils/password';
import { createSessionToken, type ManagerSession } from '../../shared/utils/session';
import { findManagerById, findManagerByUsername } from './auth.repository';

const HASH_FOR_UNKNOWN_USERS = hashPassword('never-a-real-password');

export async function login(deps: AppDeps, username: string, password: string) {
  const { db, config, clock, logger } = deps;
  const manager = await findManagerByUsername(db, username);
  // in case of an unknown username: we still compute a hash, so the response time reveals nothing
  const passwordIsValid = await verifyPassword(
    password,
    manager?.passwordHash ?? (await HASH_FOR_UNKNOWN_USERS),
  );

  if (!manager || !passwordIsValid) {
    logger.warn({ event: 'auth.login_failed', username }, 'Manager login failed');
    throw invalidCredentials();
  }

  const session = { managerId: manager.id, restaurantId: manager.restaurantId };
  const { token, expiresAt } = createSessionToken(session, config.SESSION_SECRET, clock.now());
  logger.info({ event: 'auth.login_succeeded', managerId: manager.id }, 'Manager logged in');
  return {
    token,
    expiresAt: expiresAt.toISOString(),
    restaurant: { slug: manager.restaurant.slug, name: manager.restaurant.name },
  };
}

export async function getLoggedInManager(deps: AppDeps, session: ManagerSession) {
  const manager = await findManagerById(deps.db, session.managerId);
  if (!manager) throw unauthorized();
  return {
    username: manager.username,
    restaurant: { slug: manager.restaurant.slug, name: manager.restaurant.name },
  };
}
