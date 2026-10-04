import { readFile, writeFile } from 'node:fs/promises';

const assetUrl = new URL('../src/assets/kiku/kiku-message-vectors.svg', import.meta.url);
const bakedTextEffectIds = ['image_427', 'image_428', 'image_432', 'image_433', 'image_437', 'image_438'];

let svg = await readFile(assetUrl, 'utf8');

for (const id of bakedTextEffectIds) {
  const pattern = new RegExp(`<image\\s+id="${id}"[\\s\\S]*?\\/>`, 'g');
  const matches = svg.match(pattern);
  if (matches?.length !== 1) {
    throw new Error(`Expected exactly one Illustrator text-effect image for ${id}, found ${matches?.length ?? 0}`);
  }
  svg = svg.replace(pattern, '');
}

await writeFile(assetUrl, svg, 'utf8');
