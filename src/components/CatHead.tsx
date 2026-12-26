import { memo, useId } from 'react';
import puppy from '../assets/pearl/puppy.svg?raw';
import kitten from '../assets/pearl/kitten.svg?raw';
import bunny from '../assets/pearl/bunny.svg?raw';
import bear from '../assets/pearl/bear.svg?raw';
import './pearlPets.css';

const portraits = [puppy, kitten, bunny, bear];

export const CatHead = memo(function CatHead({ viewerHash }: { viewerHash: number }) {
  const prefix = useId() + '-';
  const index = Math.imul(viewerHash, 0x9e3779b1) >>> 30;
  const svg = portraits[index].replace(/id="|url\(#/gu, marker => marker + prefix);

  return <div className="cat-head" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
});
