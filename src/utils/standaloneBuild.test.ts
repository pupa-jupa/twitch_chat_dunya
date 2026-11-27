import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { validateStandaloneBuild } from '../../scripts/standalone-build-validator.mjs';

const checker = fileURLToPath(new URL('../../scripts/check-build.mjs', import.meta.url));
const directories: string[] = [];
const standalone = '<!doctype html><div id="root"></div><style>.app{background:url(data:image/png;base64,AA==)}</style><script type="module">console.log("app")</script>';

function fixture(html: string, extraFiles: string[] = []) {
  const directory = mkdtempSync(join(tmpdir(), 'twitch-standalone-'));
  directories.push(directory);
  writeFileSync(join(directory, 'index.html'), html);
  for (const name of extraFiles) writeFileSync(join(directory, name), '');
  return directory;
}

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe('standalone build contract', () => {
  it('accepts inline code, CSS and images with documented external font resources', async () => {
    const directory = fixture(standalone.replace('.app{', '@import url(https://fonts.googleapis.com/css2?family=Roboto);.app{'));
    await expect(validateStandaloneBuild(directory)).resolves.toBe(join(directory, 'index.html'));
  });

  it.each([
    ['source entry', '<div id="root"></div><script type="module" src="/src/main.tsx"></script>', 'Missing application root or inline application module'],
    ['external bundle', standalone + '<script src="./assets/app.js"></script>', 'JavaScript and CSS must be inlined'],
    ['linked CSS', standalone + '<link rel="stylesheet" href="./assets/app.css">', 'JavaScript and CSS must be inlined'],
    ['module preload', standalone + '<link rel="modulepreload" href="./assets/chunk.js">', 'JavaScript and CSS must be inlined'],
    ['local image', standalone + '<img src="./assets/skin.png">', 'Local resource was not inlined: ./assets/skin.png'],
    ['local CSS resource', standalone + '<style>@font-face{src:url(./font.woff2)}</style>', 'Local CSS resource was not inlined: ./font.woff2'],
    ['quoted CSS import', standalone + '<style>@import "./missing.css";</style>', 'Local CSS resource was not inlined: ./missing.css'],
    ['inline CSS resource', standalone + '<div style="background:url(./missing.png)"></div>', 'Local CSS resource was not inlined: ./missing.png'],
    ['module dependency', standalone + '<script type="module">import "./missing.js";</script>', 'Module dependencies must be inlined'],
    ['dynamic module dependency', standalone + '<script type="module">import("./missing.js");</script>', 'Module dependencies must be inlined'],
    ['re-export dependency', standalone + '<script type="module">export { value } from "./missing.js";</script>', 'Module dependencies must be inlined'],
    ['missing application', '<!doctype html><h1>Launch page</h1>', 'Missing application root or inline application module'],
  ])('rejects %s', async (_, html, message) => {
    await expect(validateStandaloneBuild(fixture(html))).rejects.toThrow(message);
  });

  it('rejects a build that still needs extra files', async () => {
    await expect(validateStandaloneBuild(fixture(standalone, ['app.js']))).rejects.toThrow('Expected exactly one dist/index.html');
  });

  it('does not mistake import.meta, strings or comments for module dependencies', async () => {
    const directory = fixture(standalone + '<script type="module">console.log(import.meta.url, "import from module"); /* import "./unused.js" */</script>');
    await expect(validateStandaloneBuild(directory)).resolves.toBe(join(directory, 'index.html'));
  });

  it('prints the standalone verdict and returns the corresponding CLI exit code', () => {
    const directory = fixture(standalone);
    const success = spawnSync(process.execPath, [checker, directory], { encoding: 'utf8' });
    expect(success.status).toBe(0);
    expect(success.stdout.trim()).toBe(`Standalone HTML OK: ${join(directory, 'index.html')}`);
    expect(success.stderr).toBe('');

    writeFileSync(join(directory, 'index.html'), '<h1>Launch page</h1>');
    const failure = spawnSync(process.execPath, [checker, directory], { encoding: 'utf8' });
    expect(failure.status).toBe(1);
    expect(failure.stdout).toBe('');
    expect(failure.stderr.trim()).toBe('Standalone HTML invalid: Missing application root or inline application module');
  });
});
