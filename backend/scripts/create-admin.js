import { connectDb, disconnectDb } from '../src/config/db.js';
import { User } from '../src/models/index.js';
import { hashPassword } from '../src/utils/security.js';
import { EMAIL_RE } from '../src/middleware/validate.js';
import { passwordProblem } from '../src/utils/password.js';
import { createPrompter } from './lib/prompt.js';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const next = argv[i + 1];
    args[argv[i].slice(2)] = next !== undefined && !next.startsWith('--') ? argv[++i] : '';
  }
  return args;
}

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

async function askPassword(prompter, email) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const password = await prompter.ask('Password (8-128 characters): ', { hidden: true });
    const problem = passwordProblem(password, { email });
    if (problem) {
      console.log(`${problem}.`);
      continue;
    }
    if (password === (await prompter.ask('Repeat password: ', { hidden: true }))) return password;
    console.log('The passwords did not match.');
  }
  return null;
}

async function saveAdmin({ email, name, password }, confirmReset) {
  const user = await User.findOne({ email });
  if (!user) {
    await User.create({ name, email, passwordHash: await hashPassword(password), role: 'admin' });
    return `Created admin ${email}.`;
  }
  if (confirmReset && !(await confirmReset(email))) return 'Nothing was changed.';
  Object.assign(user, { role: 'admin', active: true, passwordHash: await hashPassword(password) });
  user.tokenVersion += 1;
  await user.save();
  return `Updated ${email}: now an active admin. Its current sign-ins were ended.`;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const prompter = process.stdin.isTTY ? createPrompter() : null;
  if (!prompter && !(args.email && args.password))
    return fail('No terminal to ask questions in. Use a normal terminal, or pass --email and --password.');

  try {
    const email = (args.email || (await prompter.ask('Admin email: '))).trim().toLowerCase();
    const name = (args.name || (prompter ? await prompter.ask('Name [Administrator]: ') : '')).trim() || 'Administrator';
    if (!EMAIL_RE.test(email) || email.length > 160) return fail('That is not a valid email address.');
    if (name.length > 80) return fail('The name can be at most 80 characters.');

    if (args.password) console.warn('Warning: a password on the command line stays in shell history.');
    const password = args.password || (await askPassword(prompter, email));
    const problem = passwordProblem(password, { email });
    if (problem) return fail(`${problem}.`);

    try {
      await connectDb();
    } catch (err) {
      return fail(err.message);
    }
    try {
      const confirmReset =
        prompter &&
        (async (address) =>
          /^y(es)?$/i.test((await prompter.ask(`${address} already exists. Reset its password and make it admin? [y/N] `)).trim()));
      console.log(await saveAdmin({ email, name, password }, confirmReset));
    } finally {
      await disconnectDb();
    }
  } finally {
    prompter?.close();
  }
}

await main();
