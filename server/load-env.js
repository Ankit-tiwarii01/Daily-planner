import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

try {
  const source = readFileSync(resolve(process.cwd(), '.env'), 'utf8');
  for (const line of source.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match || process.env[match[1]] !== undefined) continue;
    process.env[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch { /* .env is optional; deployment environments can provide variables directly. */ }
