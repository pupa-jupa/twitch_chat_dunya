import { memo, useId } from 'react';
import puppy from '../assets/pearl/puppy.svg?raw';
import kitten from '../assets/pearl/kitten.svg?raw';
import bunny from '../assets/pearl/bunny.svg?raw';
import bear from '../assets/pearl/bear.svg?raw';
import reindeer from '../assets/newyear/reindeer.svg?raw';
import penguin from '../assets/newyear/penguin.svg?raw';
import fox from '../assets/newyear/fox.svg?raw';
import polarBear from '../assets/newyear/polar-bear.svg?raw';
import type { OverlayConfig } from '../types/chat';
import './pearlPets.css';
import './newYear.css';

const portraits = {
  pearl: [puppy, kitten, bunny, bear],
  newyear: [reindeer, penguin, fox, polarBear],
};

export const CatHead = memo(function CatHead({ viewerHash, theme }: { viewerHash: number; theme: OverlayConfig['catTheme'] }) {
  const prefix = useId() + '-';
  const index = Math.imul(viewerHash, 0x9e3779b1) >>> 30;
  const svg = portraits[theme][index].replace(/id="|url\(#/gu, marker => marker + prefix);

  return <div className="cat-head" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
});
