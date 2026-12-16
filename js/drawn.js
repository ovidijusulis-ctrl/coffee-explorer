import { layers } from './logic.js';

// The drawings share a square artboard and a baseline. Scope the paint
// servers to one drawing so the same cup can sit on stage and in the menu.
let serial = 0;

const ellipse = (x, y, rx, ry, color) =>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}"/>`;
const path = (d, fill, stroke = 'none', width = 1) =>
  `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;

function surface(drink) {
  const coffee = drink.brew || drink.parts.water;
  const light = drink.parts.milk || drink.parts.foam;
  let design = '';
  if (drink.id === 'macchiato') {
    design = path('M83 86C71 59 118 56 144 71Q162 82 146 92C123 106 79 96 83 86', '#fff7e5');
  } else if (drink.id === 'cappuccino') {
    design = ellipse(120, 79, 69, 33, 'url(#foam)') +
      path('M63 78Q89 42 157 62Q100 51 63 78', '#fffdf1');
  } else if (light) {
    const heart = 'M0 35C-85 7-62-50-19-28Q-3-18 0-4Q5-19 22-27C68-47 79 8 0 35';
    design = `<g transform="translate(120 81) scale(1 .76)">` +
      [1.21, 1.11, .95, .82, .72, .56, .47].map((s, i) =>
        `<g transform="scale(${s})">${path(heart, i % 2 ? (drink.parts.chocolate ? '#6f391b' : '#c2864d') : '#fff6df')}</g>`).join('') +
      path('M0 -10Q-5 12 0 43Q4 14 0 -10', '#fff6df') + '</g>';
  } else {
    design = path('M57 75Q86 41 154 54C116 51 72 81 57 75', '#ffffff20') +
      path('M143 109Q169 104 183 89', 'none', '#ffdc8950', 2);
  }
  const base = coffee ? '#341611' : light ? '#a86432' : '#703211';
  return ellipse(120, 81, 81, 40, 'url(#rim)') +
    ellipse(120, 83, 75, 35, coffee ? '#843b15' : '#e2a457') +
    ellipse(120, 82, drink.id === 'espresso' ? 66 : 72, 33, base) +
    ellipse(120, 81, 72, 33, 'url(#crema)') + design +
    [[71,94,1.4],[67,91,1],[165,62,1.6],[169,66,1],[172,65,.65],[151,107,1.1]].map(
      ([x,y,r]) => ellipse(x,y,r,r*.7,'#f8d79b99')).join('');
}

function porcelain(drink) {
  const grey = drink.cup === 'tumbler';
  const saucer = grey ? '' :
    ellipse(120, 164, 111, 60, '#aba49a') + ellipse(120, 161, 112, 60, 'url(#rim)') +
    ellipse(120, 160, 107, 56, 'url(#saucer)') + ellipse(117, 161, 65, 30, '#76615154') +
    path('M189 96C242 51 255 115 206 129L177 143', 'none', 'url(#cup)', 14) +
    path('M196 91Q223 72 229 91', 'none', '#fffef4', 3);
  const body = grey ? 'M39 81L35 141Q38 161 74 193C99 208 141 208 166 193Q202 161 205 141L201 81Z'
    : 'M39 81C39 133 59 187 120 187S201 133 201 81Z';
  return `<g transform="${drink.cup === 'espresso-cup' ? 'translate(32 62) scale(.73)' : ''}">` +
    saucer + path(body, grey ? 'url(#slate)' : 'url(#cup)') + surface(drink) +
    path('M184 111Q185 132 169 156Q182 130 179 116', '#ffffff66') +
    (grey ? '' : '<text class="cup-mark" x="120" y="159" text-anchor="middle" font-size="12" letter-spacing="2" fill="#34322e"/>') + '</g>';
}

const liquids = {
  chocolate: '#381b15', milk: '#dba576', foam: '#fff5dd', espresso: '#773816',
  water: '#a95227', tonic: '#efc46a', coffee: '#462014',
};

// Label positions in the same 4:5 coordinates as the rendered glass.
// Give even the thinnest cap enough space to read.
export function drawnLabels(parts, rendered = false) {
  let y = 208, previous = 250;
  const bands = layers(parts);
  if (rendered && parts.milk && parts.espresso) {
    // In the rendered pour the espresso floats over the milk. The manifest
    // supersedes these estimates once the measured anchors are available.
    const i = bands.findIndex(({ part }) => part === 'espresso');
    [bands[i], bands[i + 1]] = [bands[i + 1], bands[i]];
  }
  return bands.map(({ part, share }) => {
    const middle = Math.min(previous - 34, y - share * 73);
    previous = middle;
    y -= share * 146;
    return { part, x: .69, y: rendered ? .39 + middle * .0019 : .397 + middle * .528 / 240 };
  });
}

function glass(drink, parts, cutaway) {
  let y = 208;
  const bands = layers(parts).map(({ part, share }) => {
    const h = 146 * share;
    y -= h;
    return `<rect x="58" y="${y}" width="124" height="${h + 2}" fill="${liquids[part]}"/>` +
      ellipse(120, y, 62, 15, part === 'espresso' ? '#ca7930' : liquids[part]);
  }).join('');
  const ice = drink.ice ? [97, 142, 118].map((x,i) =>
    `<rect x="${x-20}" y="${88+i*27}" width="40" height="40" rx="7" transform="rotate(${i===1?23:-17} ${x} ${108+i*27})" fill="#fff9" stroke="white"/>`).join('') : '';
  return `<g transform="${!cutaway && drink.cup === 'cortado-glass' ? 'translate(12 63) scale(.9 .7)' : ''}">
    <clipPath id="inside">${path('M60 52L76 194Q120 221 164 194L180 52Z','#fff')}</clipPath>
    ${path('M55 52L71 210Q120 238 169 210L185 52Z','url(#glass)','#fff9',2)}
    ${ellipse(120,52,65,19,'#ffe8')}
    <g clip-path="url(#inside)">${bands + ice}</g>
    ${ellipse(120,63,59,15,parts.foam ? '#fff5dd' : '#ca7930')}
    ${path('M55 52Q120 89 185 52L169 210Q120 238 71 210Z','url(#glass)')}
    ${path('M65 72L75 173M173 84L164 173','none','#fff9',3)}
    ${path('M56 52C56 27 184 27 184 52S56 77 56 52Z','none','#fffd',2)}
  </g>`;
}

function brewer(press) {
  const top = press ?
    path('M85 12h70v12h-6v75H91V24h-6Z','url(#slate)') +
    [37,52,67,82].map(y=>path(`M92 ${y}h13`,'none','#fff9',2)).join('') :
    path('M172 45Q217 31 194 65Q180 82 147 78','none','#e8dacc',8) +
    path('M43 36L102 101H138L197 36Z','url(#cup)') + ellipse(120,36,77,18,'#fff8ec') +
    ellipse(120,37,63,12,'#673119') +
    [-2,-1,0,1,2].map(i=>path(`M${120+22*i} 56l${-14*i} 39`,'none','#a3897055',3)).join('');
  return path('M163 124C225 100 219 188 178 177','none','#2e2927',10) +
    path('M78 107L50 100L77 127L56 190Q50 225 120 225T184 190L163 127V107Z','url(#glass)','#fff9',2) +
    path('M71 161L61 191Q57 220 120 220T179 191L169 161Z','#412015') +
    ellipse(120,161,49,17,'#86401b') + ellipse(120,161,45,14,'#502310') +
    path('M89 134L71 194','none','#fff8',4) + path('M77 115H163','none','#272627',12) +
    top + ellipse(120,101,58,6,'#31312e');
}

export function drawDrink(drink, parts, view = 'cup') {
  const cutaway = view === 'glass';
  const clear = cutaway || drink.cup?.endsWith('glass');
  const drawing = cutaway && drink.brew ? brewer(drink.id === 'aeropress')
    : clear ? glass(drink, parts, cutaway) : porcelain(drink);
  const paint = (name, colors, type = 'linearGradient') =>
    `<${type} id="${name}">${colors.map((color, i) =>
      `<stop offset="${i / (colors.length - 1)}" stop-color="${color}"/>`).join('')}</${type}>`;
  const svg = `<svg class="drawn" viewBox="0 0 240 240" aria-hidden="true" focusable="false">
    <defs>
      ${paint('cup', ['#bebbb4','#e5e2dd','#fffdf7','#fffef7','#e2ded6'])}
      ${paint('slate', ['#3b3d40','#737477','#96999b','#62666c'])}
      ${paint('glass', ['#ffffffa8','#ffffff35','#221a141c','#42291e09','#fff6','#ffffff16'])}
      ${paint('saucer', ['#59554e','#b4afa9','#f6f3eb'],'radialGradient')}
      ${paint('rim', ['#f9f5ee','#ded8cf','#fffff8'])}
      ${paint('crema', ['#fec97400','#fcce7600','#ffba513f'],'radialGradient')}
      ${paint('foam', ['#fffdf5','#fff3d9','#f8dbad'],'radialGradient')}
      ${paint('shadow', ['#130b08ba','#25160950','#25160900'],'radialGradient')}
    </defs>
    ${ellipse(114,207,clear?83:117,32,'url(#shadow)')}
    ${drawing}
  </svg>`;
  const prefix = `draw${++serial}-`;
  return svg.replaceAll('id="', `id="${prefix}`).replaceAll('url(#', `url(#${prefix}`);
}
