import readline from 'node:readline';
import { Writable } from 'node:stream';

export function createPrompter() {
  let muted = false;
  const output = new Writable({
    write(chunk, _enc, done) {
      if (!muted) process.stdout.write(chunk);
      done();
    }
  });
  const rl = readline.createInterface({ input: process.stdin, output, terminal: true });

  return {
    ask(question, { hidden = false } = {}) {
      return new Promise((resolve) => {
        rl.question(question, (answer) => {
          muted = false;
          if (hidden) process.stdout.write('\n');
          resolve(answer);
        });
        muted = hidden;
      });
    },
    close: () => rl.close()
  };
}
