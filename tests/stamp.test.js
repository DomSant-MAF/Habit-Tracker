import test from 'node:test';
import { execFileSync } from 'node:child_process';
test('sw.js is up to date (if this fails, run: npm run stamp)', () => {
  execFileSync(process.execPath, [new URL('../scripts/stamp.mjs', import.meta.url).pathname, '--check']);
});
