import { User } from '../models/index.js';
import { hashPassword, newTemporaryPassword } from '../utils/security.js';
import { notFound, unprocessable } from '../utils/errors.js';

export const listUsers = () => User.find().sort({ createdAt: 1 });

export const listTechnicians = () => User.find({ active: true, role: { $in: ['technician', 'admin'] } }).sort({ name: 1 });

export async function changeAccess(actorId, userId, { role, active }) {
  const user = await User.findById(userId);
  if (!user) throw notFound('User not found');
  if (role === undefined && active === undefined) throw unprocessable('Nothing to change');

  const losingAdmin = user.role === 'admin' && ((role && role !== 'admin') || active === false);
  if (losingAdmin) {
    if (String(user._id) === actorId) throw unprocessable('You cannot remove your own admin access');
    const otherAdmins = await User.countDocuments({ role: 'admin', active: true, _id: { $ne: user._id } });
    if (otherAdmins === 0) throw unprocessable('At least one active admin is required');
  }

  // Old tokens stop matching tokenVersion, so a new role or status applies at once.
  if (role !== undefined && role !== user.role) {
    user.role = role;
    user.tokenVersion += 1;
  }
  if (active !== undefined && active !== user.active) {
    user.active = active;
    user.tokenVersion += 1;
  }
  await user.save();
  return user;
}

export async function issueTemporaryPassword(actorId, userId) {
  const user = await User.findById(userId);
  if (!user) throw notFound('User not found');
  if (String(user._id) === actorId) throw unprocessable('Use Change password in Settings to change your own password');
  const temporaryPassword = newTemporaryPassword();
  user.passwordHash = await hashPassword(temporaryPassword);
  user.mustChangePassword = true;
  user.tokenVersion += 1;
  await user.save();
  return temporaryPassword;
}
