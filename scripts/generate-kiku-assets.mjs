import { readFile, writeFile } from 'node:fs/promises';
import {
  extractSvgDocument,
  findElementMarkupByAttribute,
  retainElementsByReferences,
  removeElementsByReferences,
} from './kiku-svg-extractor.mjs';

const sourceUrl = new URL('../src/assets/kiku/kiku-message-vectors.svg', import.meta.url);
const outputBaseUrl = new URL('../src/assets/kiku/kiku-message-base.svg', import.meta.url);
const outputPawsUrl = new URL('../src/assets/kiku/kiku-message-paws.svg', import.meta.url);
const outputFlowersUrl = new URL('../src/assets/kiku/kiku-message-flowers.svg', import.meta.url);
// The lower-right ornament consists of leaves/stems plus two blossoms per
// template. Keep their original ancestors so Illustrator blend opacity survives.
const flowerClipIds = [
  'clip_195', 'clip_208', 'clip_241', 'clip_245', 'clip_306', 'clip_310', 'clip_311', 'clip_317', 'clip_321', 'clip_322',
  'clip_248', 'clip_257', 'clip_260', 'clip_263', 'clip_349', 'clip_351', 'clip_352', 'clip_358', 'clip_360', 'clip_361',
  'clip_266', 'clip_275', 'clip_278', 'clip_283', 'clip_367', 'clip_369', 'clip_370', 'clip_376', 'clip_378', 'clip_379',
];

const originalNameplateClipIds = [
  'clip_124', 'clip_128', 'clip_130',
  'clip_154', 'clip_158', 'clip_160',
  'clip_182', 'clip_186', 'clip_188',
];
const pawGlowClipIds = ['clip_328', 'clip_385', 'clip_406'];
const pawArtClipIds = ['clip_332', 'clip_333', 'clip_389', 'clip_390', 'clip_408', 'clip_409'];
const removedOutlineClipIds = ['clip_212', 'clip_216', 'clip_223', 'clip_225', 'clip_232', 'clip_234'];
const removedOutlineMaskIds = ['mask_217', 'mask_220', 'mask_226', 'mask_229', 'mask_235', 'mask_238'];
const originalNameplateOutlineTransforms = [
  'matrix(1,0,0,-1,375.0084,358.8686)',
  'matrix(1,0,0,-1,375.0084,478.21418)',
  'matrix(1,0,0,-1,375.0084,608.7543)',
];

const source = await readFile(sourceUrl, 'utf8');
const baseHiddenSelectors = [
  ...removedOutlineClipIds.map(id => `[clip-path="url(#${id})"]`),
  ...removedOutlineMaskIds.map(id => `[mask="url(#${id})"]`),
  ...originalNameplateClipIds.map(id => `[clip-path="url(#${id})"]`),
  ...pawGlowClipIds.map(id => `[clip-path="url(#${id})"]`),
  ...pawArtClipIds.map(id => `[clip-path="url(#${id})"]`),
  ...originalNameplateOutlineTransforms.map(
    transform => `path[transform="${transform}"][stroke-width=".25"]`,
  ),
];
const pawVisibleSelectors = pawArtClipIds.map(id => `[clip-path="url(#${id})"]`);
const chatLayer = findElementMarkupByAttribute(source, 'inkscape:label', 'ЧАТ');
// Keep the complete Illustrator blend group around the paws. Hidden siblings
// affect subpixel blend rounding even though they do not paint directly.
const pawLayer = retainElementsByReferences(chatLayer, { clipIds: ['clip_286'] });
const baseStyle = `<style>${baseHiddenSelectors.join(',')}{display:none!important}</style>`;
const pawSelectorsWithDescendants = pawVisibleSelectors.flatMap(selector => [selector, `${selector} *`]);
const pawStyle = `<style>svg&gt;:not(defs):not(style){visibility:hidden!important}defs,defs *,${pawSelectorsWithDescendants.join(',')}{visibility:visible!important}</style>`;
const baseOutput = extractSvgDocument(source, removeElementsByReferences(chatLayer, { clipIds: flowerClipIds })).replace('<defs>', `${baseStyle}<defs>`);
const pawOutput = extractSvgDocument(source, pawLayer).replace('<defs>', `${pawStyle}<defs>`);
const flowerOutput = extractSvgDocument(source, retainElementsByReferences(chatLayer, { clipIds: flowerClipIds }));

await writeFile(outputBaseUrl, baseOutput, 'utf8');
await writeFile(outputPawsUrl, pawOutput, 'utf8');
await writeFile(outputFlowersUrl, flowerOutput, 'utf8');

const sourceBytes = Buffer.byteLength(source);
const outputBytes = Buffer.byteLength(baseOutput) + Buffer.byteLength(pawOutput) + Buffer.byteLength(flowerOutput);
process.stdout.write(`Kiku SVG assets: ${sourceBytes} source bytes -> ${outputBytes} optimized bytes\n`);
