import layers from '../assets/cat.svg?raw';

const coats = [
  ['#ffb399', '#934c40', '#522425'],
  ['#fff0df', '#565267', '#30233a'],
  ['#e6c7ff', '#8662a4', '#412554'],
  ['#ffe8a8', '#a87655', '#542b25'],
  ['#ffb6d2', '#af5278', '#651d41'],
  ['#bbdeff', '#486dae', '#162f5e'],
  ['#95fbd9', '#307a85', '#123d45'],
].map(([fur, shade, ink], index) => {
  const svg = layers.replace('<svg ', `<svg style="--fur:${fur};--shade:${shade};--ink:${ink}" `);
  return `.cat-coat-${index}, .cat-coat-${index} :is(.cat-face, .cat-eyes) {background-image:url("data:image/svg+xml,${encodeURIComponent(svg)}")}`;
});

export const catPalette = <style>{coats.join('')}</style>;

export function CatHead({ coat }: { coat: number }) {
  return (
    <div className={`cat-head cat-coat-${coat % coats.length}`} aria-hidden="true">
      <div className="cat-face"><div className="cat-eyes" /></div>
    </div>
  );
}
