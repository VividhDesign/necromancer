#!/usr/bin/env node
// Kiro pre-tool-use hook: blocks writes of secrets. Reads the tool call from stdin and scans all of it.
// Exit 0 = allow. Exit 2 with the reason on stderr = block.
const END = `(["'\\s]|$)`;
const BAD_PATHS = [
  new RegExp(`(^|[/"'])\\.env(\\.(?!example)[A-Za-z0-9_-]+)?${END}`, 'm'),
  new RegExp(`\\.pem${END}`, 'm'),
  new RegExp(`\\.key${END}`, 'm'),
  new RegExp('id' + '_rsa'),
  new RegExp('/\\.aws/'),
  new RegExp('deploy' + '\\.env'),
  new RegExp('secrets' + '\\.env'),
  new RegExp('judge' + '-login'),
];
const BAD_CONTENT = [
  ['AWS access key', new RegExp('A[KS]' + 'IA[0-9A-Z]{16}')],
  ['GitHub token', new RegExp('gh' + 'p_[A-Za-z0-9]{36}')],
  ['GitHub fine-grained token', new RegExp('github' + '_pat_[A-Za-z0-9_]{40,}')],
  ['private key', new RegExp('-----BEGIN [A-Z ]*PRIV' + 'ATE KEY-----')],
  ['AWS secret', new RegExp('aws_secret_' + 'access_key\\s*=')],
];

export function verdict(input) {
  for (const re of BAD_PATHS) if (re.test(input)) return `blocked: writing to a secret file (${re})`;
  for (const [name, re] of BAD_CONTENT) if (re.test(input)) return `blocked: content looks like a ${name}`;
  return null;
}

async function main() {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;
  const v = verdict(input);
  if (v) { process.stderr.write(v + '\n'); process.exit(2); }
  process.exit(0);
}

import { fileURLToPath } from 'node:url';
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
