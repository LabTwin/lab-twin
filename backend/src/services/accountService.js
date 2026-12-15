import { User } from '../models/index.js';
import { hashPassword, verifyPassword } from '../utils/security.js';
import { passwordProblem } from '../utils/password.js';
import { conflict, unauthorized, unprocessable } from '../utils/errors.js';

// Checked when the email is unknown, so response time does not reveal which accounts exist.
const DUMMY_HASH = await hashPassword('labtwin-dummy-password');

export async function registerAccount({ name, email, password }) {
  const problem = passwordProblem(password, { email });
  if (problem) throw unprocessable(problem);
  if (await User.exists({ email })) throw conflict('An account with that email already exists');
  return User.create({ name, email, passwordHash: await hashPassword(password), role: 'viewer' });
}

export async function authenticate(email, password) {
  const user = await User.findOne({ email }).select('+passwordHash');
  const passwordMatches = await verifyPassword(user ? user.passwordHash : DUMMY_HASH, password);
  if (!user || !passwordMatches || !user.active) throw unauthorized('Incorrect email or password');
  await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } });
  return user;
}

export async function changeOwnPassword(userId, currentPassword, newPassword) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!(await verifyPassword(user.passwordHash, currentPassword))) throw unprocessable('Your current password is not correct');
  const problem = passwordProblem(newPassword, { email: user.email });
  if (problem) throw unprocessable(problem);
  if (newPassword === currentPassword) throw unprocessable('Choose a password that is different from the current one');
  user.passwordHash = await hashPassword(newPassword);
  // Signs out every other device; the caller issues this one a fresh session.
  user.tokenVersion += 1;
  user.mustChangePassword = false;
  await user.save();
  return user;
}

export const revokeAllSessions = (userId) => User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });

export const findAccount = (userId) => User.findById(userId);
