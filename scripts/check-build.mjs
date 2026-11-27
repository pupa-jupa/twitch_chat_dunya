import { fileURLToPath } from 'node:url';
import { validateStandaloneBuild } from './standalone-build-validator.mjs';

const directory = process.argv[2] ?? fileURLToPath(new URL('../dist/', import.meta.url));

try {
  const index = await validateStandaloneBuild(directory);
  console.log('Standalone HTML OK: ' + index);
} catch (error) {
  console.error('Standalone HTML invalid: ' + error.message);
  process.exitCode = 1;
}
