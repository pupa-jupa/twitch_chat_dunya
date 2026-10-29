import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const checker = fileURLToPath(new URL('../../scripts/check-build.mjs', import.meta.url));
const directories: string[] = [];
const standalone = '<!doctype html><div id="root"></div><style>.app{background:url(data:image/png;base64,AA==)}</style><script type="module">console.log("app")</script>';

function check(html: string, extraFiles: string[] = []) {
  const directory = mkdtempSync(join(tmpdir(), 'twitch-standalone-'));
  directories.push(directory);
  writeFileSync(join(directory, 'index.html'), html);
  for (const name of extraFiles) writeFileSync(join(directory, name), '');
  return () => execFileSync(process.execPath, [checker, directory], { encoding: 'utf8', stdio: 'pipe' });
}

afterEach(() => {
  for (const directory of directories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe('standalone build contract', () => {
  it('accepts inline code, CSS and images with documented external font resources', () => {
    expect(check(standalone.replace('.app{', '@import url(https://fonts.googleapis.com/css2?family=Roboto);.app{'))()).toContain('Standalone HTML OK');
  });

  it.each([
    ['source entry', '<div id="root"></div><script type="module" src="/src/main.tsx"></script>'],
    ['external bundle', standalone + '<script src="./assets/app.js"></script>'],
    ['linked CSS', standalone + '<link rel="stylesheet" href="./assets/app.css">'],
    ['module preload', standalone + '<link rel="modulepreload" href="./assets/chunk.js">'],
    ['local image', standalone + '<img src="./assets/skin.png">'],
    ['local CSS resource', standalone + '<style>@font-face{src:url(./font.woff2)}</style>'],
    ['quoted CSS import', standalone + '<style>@import "./missing.css";</style>'],
    ['inline CSS resource', standalone + '<div style="background:url(./missing.png)"></div>'],
    ['module dependency', standalone + '<script type="module">import "./missing.js";</script>'],
    ['dynamic module dependency', standalone + '<script type="module">import("./missing.js");</script>'],
    ['re-export dependency', standalone + '<script type="module">export { value } from "./missing.js";</script>'],
    ['missing application', '<!doctype html><h1>Launch page</h1>'],
  ])('rejects %s', (_, html) => {
    expect(check(html)).toThrow(/Standalone HTML invalid/);
  });

  it('rejects a build that still needs extra files', () => {
    expect(check(standalone, ['app.js'])).toThrow(/Standalone HTML invalid/);
  });

  it('does not mistake import.meta, strings or comments for module dependencies', () => {
    expect(check(standalone + '<script type="module">console.log(import.meta.url, "import from module"); /* import "./unused.js" */</script>')()).toContain('Standalone HTML OK');
  });
});
