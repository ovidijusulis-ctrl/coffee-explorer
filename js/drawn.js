import { layers } from './logic.js';

// A drawn cutaway of a drink, used wherever a photo-real render does not exist yet.
const SHAPES = {
  'espresso-cup': { w: 46, h: 40, taper: 8, handle: true },
  'the-cup': { w: 78, h: 50, taper: 18, handle: true },
  'cortado-glass': { w: 44, h: 52, taper: 4 },
  tumbler: { w: 66, h: 56, taper: 14 },
  'tall-glass': { w: 46, h: 86, taper: 4 },
};
let uid = 0;

export function drawDrink(drink, parts) {
  const { w, h, taper, handle } = SHAPES[drink.cup] ?? SHAPES['the-cup'];
  const id = `cup${++uid}`;
  const left = 50 - w / 2, right = 50 + w / 2, bottom = 100, top = bottom - h, r = 7;
  const body = `M${left} ${top} L${left + taper} ${bottom - r} Q${left + taper + 1} ${bottom} ${left + taper + r} ${bottom} L${right - taper - r} ${bottom} Q${right - taper - 1} ${bottom} ${right - taper} ${bottom - r} L${right} ${top} Z`;
  const fill = h * 0.86;
  let y = bottom;
  const bands = layers(parts).map(({ part, share }) => {
    const band = share * fill;
    y -= band;
    return `<rect class="part-${part}" x="0" y="${y.toFixed(2)}" width="100" height="${(band + 0.4).toFixed(2)}"/>`;
  }).join('');
  const ice = drink.ice ? `<g class="part-ice"><rect x="36" y="${top + 16}" width="13" height="13" rx="2.5" transform="rotate(-12 42 ${top + 22})"/><rect x="50" y="${top + 28}" width="13" height="13" rx="2.5" transform="rotate(14 56 ${top + 34})"/></g>` : '';
  const loop = handle ? `<path class="cup-line" d="M${right - 2} ${top + h * 0.16} q17 -2 14 ${h * 0.24} q-3 ${h * 0.2} -${taper * 0.55 + 12} ${h * 0.22}"/>` : '';
  return `<svg class="drawn" viewBox="0 0 112 108" aria-hidden="true" focusable="false"><clipPath id="${id}"><path d="${body}"/></clipPath>${loop}<g clip-path="url(#${id})"><rect class="cup-inside" width="112" height="108"/>${bands}${ice}</g><path class="cup-line" d="${body}"/></svg>`;
}
