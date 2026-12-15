const COMMON = new Set([
  'password',
  'password1',
  'password12',
  'password123',
  'passw0rd',
  'p@ssw0rd',
  '12345678',
  '123456789',
  '1234567890',
  '11111111',
  '00000000',
  '87654321',
  '987654321',
  'qwerty123',
  'qwertyuiop',
  'asdfghjkl',
  '1q2w3e4r',
  'zaq12wsx',
  'qazwsxedc',
  'iloveyou',
  'abc12345',
  'letmein1',
  'letmein123',
  'welcome1',
  'welcome123',
  'admin123',
  'administrator',
  'changeme',
  'changeme123',
  'trustno1',
  'sunshine',
  'princess',
  'football',
  'baseball',
  'monkey123',
  'dragon123',
  'computer',
  'university',
  'student123',
  'labtwin',
  'labtwin123'
]);

export function passwordProblem(password, { email = '' } = {}) {
  if (typeof password !== 'string') return 'Password is required';
  if (password.length < 8 || password.length > 128) return 'Password must be 8-128 characters';
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return 'That password is too common. Choose something harder to guess';
  if (/^(.)\1+$/.test(password)) return 'Password must not be a single repeated character';
  const address = String(email).toLowerCase();
  const local = address.split('@')[0];
  if (address && (lower === address || (local.length >= 4 && lower.includes(local)))) return 'Password must not contain your email address';
  return null;
}
