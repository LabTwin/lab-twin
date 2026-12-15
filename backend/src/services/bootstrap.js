import { User } from '../models/index.js';
import { config } from '../config/env.js';
import { hashPassword } from '../utils/security.js';
import { logger } from '../utils/logger.js';
import { EMAIL_RE } from '../middleware/validate.js';
import { passwordProblem } from '../utils/password.js';

export async function ensureAdmin() {
  const { email, password, name } = config.admin;
  if (await User.exists({ role: 'admin' })) {
    if (password) logger.warn('ADMIN_PASSWORD is still set in .env. Remove it so no password stays in a file.');
    return;
  }
  if (!email || !password) {
    logger.warn('No admin account exists. Set ADMIN_EMAIL and ADMIN_PASSWORD in .env, or run: npm run create-admin');
    return;
  }
  if (!EMAIL_RE.test(email)) return logger.error('ADMIN_EMAIL is not a valid e-mail address; admin was not created.');
  const problem = passwordProblem(password, { email });
  if (problem) return logger.error(`ADMIN_PASSWORD was rejected (${problem}); admin was not created.`);

  await User.create({ name, email, passwordHash: await hashPassword(password), role: 'admin' });
  logger.info(`Created admin account ${email}. Remove ADMIN_PASSWORD from .env now.`);
}
