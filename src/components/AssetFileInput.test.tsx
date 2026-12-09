// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AssetFileInput, Field } from './ConfiguratorControls';

// Only browser I/O is controlled. React, DOM events, and the consumer's
// displayed asset remain real, including callbacks queued before cancellation.
class ControlledFileReader extends EventTarget {
  static instances: ControlledFileReader[] = [];
  result: string | ArrayBuffer | null = null;
  error: DOMException | null = null;
  readyState = 0;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  onloadend: (() => void) | null = null;
  file: Blob | null = null;

  constructor() {
    super();
    ControlledFileReader.instances.push(this);
  }

  readAsDataURL(file: Blob) {
    this.file = file;
    this.readyState = 1;
  }

  abort() {
    if (this.readyState !== 1) return;
    this.readyState = 2;
    this.result = null;
    this.onabort?.();
    this.onloadend?.();
  }

  fail() {
    this.readyState = 2;
    this.error = new DOMException('The selected file could not be read', 'NotReadableError');
    this.result = null;
    this.onerror?.();
    this.onloadend?.();
  }

  complete(result: string | ArrayBuffer | null) {
    this.readyState = 2;
    this.result = result;
    this.onload?.();
    this.onloadend?.();
  }
}

let waitForDecode = false;
const probes: ControlledImage[] = [];
class ControlledImage {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  canceled = false;
  set src(_value: string) {
    probes.push(this);
    if (!waitForDecode) queueMicrotask(() => this.onload?.());
  }
  removeAttribute() { this.canceled = true; }
}

const originalUrl = 'https://example.com/original.png';
const uploadedUrl = 'data:image/png;base64,bmV3';
let root: Root;
let container: HTMLDivElement;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('FileReader', ControlledFileReader);
  vi.stubGlobal('Image', ControlledImage);
  waitForDecode = false;
  probes.length = 0;
  ControlledFileReader.instances = [];
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

function Consumer({ manualUrl = originalUrl, showInput = true }: { manualUrl?: string; showInput?: boolean }) {
  const [uploaded, setUploaded] = useState<string | null>(null);
  const assetUrl = uploaded ?? manualUrl;
  return <>
    <output>{assetUrl}</output>
    {showInput && <Field label="Upload image"><AssetFileInput assetUrl={assetUrl} onLoad={setUploaded} /></Field>}
  </>;
}

async function mount(props: Parameters<typeof Consumer>[0] = {}) {
  await act(async () => root.render(<Consumer {...props} />));
}

function displayedAsset() {
  return container.querySelector('output')!.textContent;
}

function fileInput() {
  return container.querySelector<HTMLInputElement>('input[type="file"]')!;
}

async function choose(files: File[] | null) {
  Object.defineProperty(fileInput(), 'files', { configurable: true, value: files });
  await act(async () => fileInput().dispatchEvent(new Event('change', { bubbles: true })));
}

const image = () => new File(['image bytes'], 'asset.png', { type: 'image/png' });
const latestReader = () => ControlledFileReader.instances.at(-1)!;

describe('AssetFileInput file read boundaries', () => {
  it('does not replace the last asset on an empty, unreadable or undecodable choice; a later valid choice succeeds', async () => {
    await mount();
    await choose([new File([], 'empty.png', { type: 'image/png' })]);
    expect(displayedAsset()).toBe(originalUrl);
    expect(container.querySelector('[role=status]')?.textContent).toContain('изображение');
    expect(fileInput().getAttribute('aria-describedby')).toBe(container.querySelector('[role=status]')?.id);
    expect(ControlledFileReader.instances).toHaveLength(0);
    await choose([image()]);
    await act(async () => latestReader().fail());
    expect(container.querySelector('[role=status]')?.textContent).toContain('прочитать');
    waitForDecode = true;
    await choose([image()]);
    await act(async () => latestReader().complete(uploadedUrl));
    await act(async () => probes.at(-1)!.onerror!());
    expect(displayedAsset()).toBe(originalUrl);
    expect(container.querySelector('[role=status]')?.textContent).toContain('изображение');
    await choose([image()]);
    await act(async () => latestReader().complete(uploadedUrl));
    await act(async () => probes.at(-1)!.onload!());
    expect(displayedAsset()).toBe(uploadedUrl);
    expect(container.querySelector('[role=status]')).toBeNull();
    expect(fileInput().hasAttribute('aria-describedby')).toBe(false);
  });

  it.each(['newer upload', 'clear', 'unmount', 'pagehide'])('discards both queued decode results after %s', async action => {
    waitForDecode = true;
    await mount();
    await choose([image()]);
    await act(async () => latestReader().complete(uploadedUrl));
    const first = probes.at(-1)!;
    const oldSuccess = first.onload!, oldFailure = first.onerror!;
    expect(displayedAsset()).toBe(originalUrl);
    if (action === 'newer upload') {
      await choose([image()]);
      await act(async () => latestReader().complete('data:image/gif;base64,bmV3'));
      await act(async () => probes.at(-1)!.onload!());
    } else if (action === 'clear') await mount({manualUrl: ''});
    else if (action === 'unmount') await mount({showInput: false});
    else await act(async () => { window.dispatchEvent(new Event('pagehide')); });
    expect(first.canceled).toBe(true);
    await act(async () => { oldFailure(); oldSuccess(); });
    expect(displayedAsset()).toBe(action === 'newer upload' ? 'data:image/gif;base64,bmV3' : action === 'clear' ? '' : originalUrl);
    expect(container.querySelector('[role=status]')).toBeNull();
  });

  it.each([null, []])('preserves the selected asset when the chooser returns %j', async files => {
    await mount();
    await choose(files);
    expect(displayedAsset()).toBe(originalUrl);
    expect(ControlledFileReader.instances).toHaveLength(0);
  });

  it('keeps a pending upload alive when the next chooser is canceled', async () => {
    await mount();
    await choose([image()]);
    const pending = latestReader();
    await choose([]);
    await act(async () => pending.complete(uploadedUrl));
    expect(displayedAsset()).toBe(uploadedUrl);
  });

  it('reads the first selected file and publishes its completed data URL', async () => {
    await mount();
    const first = image();
    await choose([first, new File(['ignored'], 'second.png')]);
    expect(latestReader().file).toBe(first);
    expect(displayedAsset()).toBe(originalUrl);
    await act(async () => latestReader().complete(uploadedUrl));
    expect(displayedAsset()).toBe(uploadedUrl);
    expect(fileInput().value).toBe('');
  });

  it.each(['error', 'abort', 'loadend'] as const)('preserves the asset after %s and accepts a retry of the same file', async terminal => {
    await mount();
    const file = image();
    await choose([file]);
    const failed = latestReader();
    const queuedLoad = failed.onload!;
    await act(async () => {
      if (terminal === 'error') failed.fail();
      else if (terminal === 'abort') failed.abort();
      else { failed.readyState = 2; failed.onloadend?.(); }
    });
    expect(displayedAsset()).toBe(originalUrl);
    await act(async () => { failed.result = 'data:image/png;base64,c3RhbGU='; queuedLoad(); });
    expect(displayedAsset()).toBe(originalUrl);
    await choose([file]);
    expect(latestReader()).not.toBe(failed);
    await act(async () => latestReader().complete(uploadedUrl));
    expect(displayedAsset()).toBe(uploadedUrl);
  });

  it.each([null, new ArrayBuffer(4)])('ignores a nonstring result %j and accepts a subsequent file', async result => {
    await mount();
    await choose([image()]);
    await act(async () => latestReader().complete(result));
    expect(displayedAsset()).toBe(originalUrl);
    await choose([new File(['replacement'], 'replacement.webp', { type: 'image/webp' })]);
    await act(async () => latestReader().complete(uploadedUrl));
    expect(displayedAsset()).toBe(uploadedUrl);
  });

  it('ignores the failed reader loadend after a newer selection has started', async () => {
    await mount();
    await choose([image()]);
    const failed = latestReader();
    const queuedEnd = failed.onloadend!;
    await act(async () => failed.fail());
    await choose([image()]);
    await act(async () => queuedEnd());
    await act(async () => latestReader().complete(uploadedUrl));
    expect(displayedAsset()).toBe(uploadedUrl);
  });

  it('does not let a failed reader overwrite a subsequently entered manual URL', async () => {
    await mount();
    await choose([image()]);
    const failed = latestReader();
    const queuedLoad = failed.onload!;
    await act(async () => failed.fail());
    await mount({ manualUrl: 'https://example.com/manual.webp' });
    await act(async () => { failed.result = uploadedUrl; queuedLoad(); });
    expect(displayedAsset()).toBe('https://example.com/manual.webp');
    await choose([image()]);
    await act(async () => latestReader().complete(uploadedUrl));
    expect(displayedAsset()).toBe(uploadedUrl);
  });

  it('ignores queued failure and load callbacks after the upload controls are removed and reopened', async () => {
    await mount();
    await choose([image()]);
    const oldReader = latestReader();
    const queuedLoad = oldReader.onload!;
    const queuedEnd = oldReader.onloadend!;
    await mount({ showInput: false });
    await mount();
    await choose([image()]);
    await act(async () => {
      oldReader.fail();
      oldReader.result = 'data:image/png;base64,c3RhbGU=';
      queuedLoad();
      queuedEnd();
    });
    expect(displayedAsset()).toBe(originalUrl);
    await act(async () => latestReader().complete(uploadedUrl));
    expect(displayedAsset()).toBe(uploadedUrl);
  });
});
