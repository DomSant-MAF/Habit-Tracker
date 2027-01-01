// Lists the app's files in sw.js with a version, so installed copies notice each update.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = new URL('../docs/', import.meta.url);
const files = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter(f => f.isFile() && f.name !== 'sw.js' && !f.name.startsWith('.'))
  .map(f => relative(fileURLToPath(root), join(f.parentPath, f.name)).replaceAll('\\', '/')).sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(new URL(f, root)));
const sw = readFileSync(new URL('sw.js', root), 'utf8');
const next = sw
  .replace(/^const VERSION = .*$/m, `const VERSION = '${hash.digest('hex').slice(0, 12)}';`)
  .replace(/^const FILES = .*$/m, `const FILES = ${JSON.stringify(files)};`);
if (process.argv.includes('--check')) process.exit(next === sw ? 0 : 1);
writeFileSync(new URL('sw.js', root), next);
