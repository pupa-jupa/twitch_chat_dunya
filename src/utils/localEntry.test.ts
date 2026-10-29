// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const launcher = readFileSync('index.html', 'utf8');

describe('local repository entry', () => {
  it('opens without requesting source modules and explains how to build the app', () => {
    const document = new DOMParser().parseFromString(launcher, 'text/html');
    expect(document.querySelectorAll('script[src], script[type="module"]')).toHaveLength(0);
    expect(document.body.textContent).toContain('npm ci');
    expect(document.body.textContent).toContain('npm run build');
    expect(document.querySelector('a[href="./dist/index.html"]')?.textContent).toContain('Открыть редактор');
  });

  it.each([
    'file:///E:/Projects/Twitch%20Chat/index.html?mode=overlay&channel=test_user&theme=kiku#chat',
    'https://example.test/nested/index.html?channel=test_user#settings',
  ])('preserves parameters and encoded directory names from %s', (url) => {
    const document = new DOMParser().parseFromString(launcher, 'text/html');
    for (const script of document.querySelectorAll('script:not([src]):not([type])')) {
      runInNewContext(script.textContent!, { document, window: { location: new URL(url) }, URL });
    }
    const link = document.querySelector<HTMLAnchorElement>('a[data-build-link]');
    expect(link).not.toBeNull();
    const target = new URL(link!.href);
    expect(target.pathname).toBe(new URL('dist/index.html', url).pathname);
    expect(target.search).toBe(new URL(url).search);
    expect(target.hash).toBe(new URL(url).hash);
  });
});
