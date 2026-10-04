import { describe, expect, it } from 'vitest';
// The extractor is a build-time ESM script shared with the asset generator.
// @ts-expect-error JavaScript build utility intentionally has no runtime types.
import {
  createTargetLayeredSvg,
  extractSvgDocument,
  findElementMarkupByAttribute,
  removeElementsByOpenTagFragments,
  removeElementsByReferences,
  retainElementsByReferences,
  selectElementsByReferences,
} from '../../scripts/kiku-svg-extractor.mjs';

describe('Kiku SVG extraction', () => {
  it('keeps href and url dependencies transitively while dropping unrelated definitions', () => {
    const source = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
      <defs>
        <clipPath id="clip_a"><use href="#shape_b" /></clipPath>
        <path id="shape_b" d="M0 0H10V10Z" filter="url(#filter_c)" />
        <filter id="filter_c"><feGaussianBlur stdDeviation="1.25" /></filter>
        <mask id="unused"><rect width="10" height="10" /></mask>
      </defs>
      <g id="source-art"><path data-part="base" clip-path="url(#clip_a)" d="M1 2L3 4" /></g>
    </svg>`;
    const visible = '<path data-part="base" clip-path="url(#clip_a)" d="M1 2L3 4" />';

    const result = extractSvgDocument(source, visible);

    expect(result).toContain('id="clip_a"');
    expect(result).toContain('id="shape_b"');
    expect(result).toContain('id="filter_c"');
    expect(result).not.toContain('id="unused"');
    expect(result).toContain('stdDeviation="1.25"');
    expect(result).toContain('d="M1 2L3 4"');
  });

  it('removes hidden Illustrator subtrees without rewriting retained geometry', () => {
    const markup = '<g opacity=".880005"><g clip-path="url(#clip_keep)"><path d="M.1 .2H3" /></g><g clip-path="url(#clip_remove)"><path d="M9 9H10" /></g><g mask="url(#mask_remove)"><image href="data:image/png;base64,AAAA" /></g></g>';

    const result = removeElementsByReferences(markup, {
      clipIds: ['clip_remove'],
      maskIds: ['mask_remove'],
    });

    expect(result).toContain('<path d="M.1 .2H3" />');
    expect(result).not.toContain('clip_remove');
    expect(result).not.toContain('mask_remove');
    expect(result).toContain('opacity=".880005"');
  });

  it('selects exact Illustrator subtrees for a dedicated asset', () => {
    const markup = '<g><g clip-path="url(#clip_paw)"><image id="paw" href="#image_paw" /></g><g clip-path="url(#clip_other)"><path d="M0 0" /></g></g>';

    const result = selectElementsByReferences(markup, { clipIds: ['clip_paw'] });

    expect(result).toContain('id="paw"');
    expect(result).toContain('href="#image_paw"');
    expect(result).not.toContain('clip_other');
  });

  it('finds a labeled layer and removes exact path signatures', () => {
    const markup = '<g><g inkscape:label="&#x0427;&#x0410;&#x0422;"><path transform="matrix(1,0,0,-1,1,2)" stroke-width=".25" d="M0 0" /><path transform="matrix(1,0,0,-1,3,4)" d="M1 1" /></g></g>';
    const layer = findElementMarkupByAttribute(markup, 'inkscape:label', 'ЧАТ');
    const result = removeElementsByOpenTagFragments(layer, [
      ['transform="matrix(1,0,0,-1,1,2)"', 'stroke-width=".25"'],
    ]);

    expect(result).not.toContain('d="M0 0"');
    expect(result).toContain('d="M1 1"');
  });

  it('adds target-selectable base and paw modes without rewriting Illustrator markup', () => {
    const source = '<svg viewBox="0 0 10 10"><defs></defs><g><path clip-path="url(#clip_hidden)" d="M.2 .3H4"/><g clip-path="url(#clip_paw)"><path d="M5 5"/></g></g></svg>';
    const result = createTargetLayeredSvg(source, {
      baseHiddenSelectors: ['[clip-path="url(#clip_hidden)"]'],
      pawVisibleSelectors: ['[clip-path="url(#clip_paw)"]'],
    });

    expect(result).toContain('id="kiku-base-mode"');
    expect(result).toContain('id="kiku-paw-mode"');
    expect(result).toContain('#kiku-base-mode:target');
    expect(result).toContain('#kiku-paw-mode:target');
    expect(result).toContain('d="M.2 .3H4"');
    expect(result).toContain('d="M5 5"');
  });

  it('retains the original ancestor chain around selected artwork', () => {
    const markup = '<g id="outer"><g opacity=".75"><g clip-path="url(#clip_paw)"><path d="M5 5"/></g><g clip-path="url(#clip_other)"><path d="M0 0"/></g></g></g>';
    const result = retainElementsByReferences(markup, { clipIds: ['clip_paw'] });

    expect(result).toContain('<g id="outer">');
    expect(result).toContain('<g opacity=".75">');
    expect(result).toContain('clip_paw');
    expect(result).not.toContain('clip_other');
  });
});
