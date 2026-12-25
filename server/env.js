/* Tiny .env loader (no dependencies). Real environment variables always win over the file. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
try {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../.env');
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i);
    if (!m || line.trim().startsWith('#')) continue;
    const v = m[2].replace(/^(['"])(.*)\1$/, '$2');
    if (v !== '' && process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
} catch { /* no .env file — fine */ }
