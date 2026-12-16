import * as L from './logic.js';
import { strings } from './strings.js';
import { drawDrink } from './drawn.js';
import { Stage } from './stage.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...children) => {
  const { data, attrs, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  Object.assign(node.dataset, data);
  for (const [k, v] of Object.entries(attrs ?? {})) node.setAttribute(k, v);
  node.append(...children.filter((c) => c != null && c !== false));
  return node;
};

/** replaceChildren, but empty slots are skipped instead of printed as "null". */
const fill = (node, ...children) => node.replaceChildren(...children.filter((c) => c != null && c !== false));

// Single-stroke menu illustrations. Labels carry the accessible names.
const icons = {
  black: '<path d="M3 7h14v4c0 4-2 6-6 6H9c-4 0-6-2-6-6zM17 8h2a3 3 0 0 1 0 6h-2M2 20h18"/>',
  milk: '<path d="M2 4l4 1h10l1 14c-2 2-10 2-13 0L5 8zM17 8h2a2 2 0 0 1 2 2l-1 5a2 2 0 0 1-2 1h-1M8 9l-1 7"/>',
  brewed: '<path d="M2 4h17l-6 11H8zM18 6h2c4 0 1 6-4 6M4 16h13M6 19l-1 2h11l-1-2M7 7l2 5m3-5-1 5"/>',
  globe: '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4" ry="9.5"/><path d="M3 12h18"/>',
  layers: '<path d="M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  play: '<path fill="currentColor" d="M6 4q0-2 2-1l13 8q1.5 1 0 2L8 21q-2 1-2-1z"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',
  replay: '<path d="M4 10a8.5 8.5 0 1 1 1 7M4 4v6h6"/>',
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.5" cy="6.6" r=".6"/>',
  location: '<path d="M20 10q0 4-8 12-8-8-8-12a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  share: '<path d="M7 7l5-5 5 5M12 2v13M7 10H4v11h16V10h-3"/>',
  tilt: '<rect x="7" y="4" width="10" height="16" rx="2" transform="rotate(-14 12 12)"/><path d="M3.5 14.5a10 10 0 0 1 0-5M20.5 9.5a10 10 0 0 1 0 5"/>',
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = icons[name] ?? '';
  return svg;
}

const scrollBehavior = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';

const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private browsing */ } },
};

const reviewing = new URLSearchParams(location.search).has('review'); // shows "owner to confirm" marks
let cafe, lang, state, dials, beanId, stage, user, expert;
const key = (name) => `coffee-explorer:${cafe.id}:${name}`;
const t = (text) => text?.[lang] ?? text?.[cafe.languages[0]] ?? '';
const ui = () => strings[lang] ?? strings.en;
const drink = () => L.byId(cafe, state.drink);
const parts = () => {
  const d = drink();
  return d.brew ? { coffee: Math.round((d.parts.coffee * L.brewTaste(d.brew, dials[d.id]).water) / L.brewTaste(d.brew, L.defaultDials(d.brew)).water) } : L.amounts(d, state.shots);
};

// ---------- start ----------

async function start() {
  const response = await fetch(L.cafeFile(location.search), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Café file: ${response.status}`);
  cafe = await response.json();

  const wanted = store.get(key('lang')) ?? (navigator.languages ?? [navigator.language]).map((l) => l.slice(0, 2)).find((l) => cafe.languages.includes(l));
  lang = cafe.languages.includes(wanted) ? wanted : cafe.languages[0];
  user = store.get(key('user'), null) ?? { taps: 0, since: Date.now() };
  store.set(key('user'), user);
  expert = reviewing || !!store.get(key('expert'), false);
  dials = Object.fromEntries(cafe.drinks.filter((d) => d.brew).map((d) => [d.id, L.defaultDials(d.brew)]));
  beanId = cafe.beans[0]?.id;
  state = L.pick(cafe, location.hash.slice(1));

  for (const [name, value] of Object.entries(cafe.colors)) document.documentElement.style.setProperty(`--${name}`, value);
  document.querySelector('meta[name=theme-color]').content = cafe.colors.wall;

  stage = new Stage($('stage'), { onChange: renderStageControls });
  stage.setBackground(cafe.stage);

  $('langBtn').addEventListener('click', () => {
    lang = cafe.languages[(cafe.languages.indexOf(lang) + 1) % cafe.languages.length];
    store.set(key('lang'), lang);
    render();
  });
  $('langBtn').hidden = cafe.languages.length < 2;
  $('watchBtn').addEventListener('pointerenter', () => stage.warmNow(), { passive: true });
  $('watchBtn').addEventListener('touchstart', () => stage.warmNow(), { passive: true });
  $('watchBtn').addEventListener('click', () => {
    if (stage.playing) stage.stop();
    else { stage.play(); scrollTo({ top: 0, behavior: scrollBehavior() }); tapped(); }
  });
  $('viewBtn').addEventListener('click', () => { setView(stage.view === 'glass' ? 'cup' : 'glass'); tapped(); });
  $('tiltBtn').addEventListener('click', async () => {
    const res = await stage.toggleTilt();
    if (res === 'insecure') toast(ui().tiltHttps);
    else if (res === 'denied') toast(ui().tiltBlocked);
  });
  $('expertBtn').addEventListener('click', () => {
    expert = !expert;
    store.set(key('expert'), expert);
    render();
    tapped();
  });
  addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (id !== state.drink && L.byId(cafe, id)) set(L.pick(cafe, id));
  });
  setUpReview();
  render();
  $('app').removeAttribute('aria-busy');
  // Tile widths settle once the page is visible and the fonts are in, so bring the chosen one into view then.
  const showChosen = () => { const tile = $('tiles').querySelector('[aria-pressed=true]'); if (tile) reveal(tile, true); };
  requestAnimationFrame(showChosen);
  document.fonts?.ready.then(showChosen);
  stage.glance();
}

function set(next) {
  const moved = next.drink !== state.drink;
  state = next;
  if (moved) {
    history.replaceState(null, '', `#${state.drink}`);
    const title = $('drinkName').parentElement;
    title.classList.remove('is-switching');
    void title.offsetWidth;
    title.classList.add('is-switching');
  }
  render();
}

const move = (control, value) => { set(L.change(cafe, state, control, value)); tapped(); };
const setView = (view) => { stage.show(drink(), { parts: parts(), words: ui().part, view }); renderStageControls(); };

// ---------- draw the page ----------

function render() {
  const d = drink(), w = ui();
  document.documentElement.lang = lang;
  document.title = `${t(d.name)} | ${cafe.logo} ${t(cafe.appTitle)}`;
  $('logo').textContent = cafe.logo;
  $('appTitle').textContent = t(cafe.appTitle);
  fill($('langBtn'), icon('globe'), w.language);
  $('langBtn').setAttribute('aria-label', w.languageLabel);

  $('drinkName').textContent = t(d.name);
  const other = cafe.languages.find((l) => l !== lang);
  $('drinkAlt').textContent = other ? d.name[other] : '';
  $('langBtn').lang = other ?? lang;
  $('drinkAlt').lang = other ?? lang;
  $('served').hidden = !d.served;
  $('served').textContent = w.onMenu;
  $('app').toggleAttribute('data-expert', expert);
  $('expertBtn').setAttribute('aria-checked', expert);
  $('expertTitle').textContent = w.expert;
  $('expertHint').textContent = w.expertHint;
  $('expertDrawer').setAttribute('aria-hidden', !expert);
  $('expertDrawer').inert = !expert;

  stage.show(d, { parts: parts(), words: w.part, view: stage.view });
  renderStageControls();
  renderDoors();
  renderTiles();
  renderControls();
  renderAbout();
  renderBean();
  renderFooter();
  stage.warm();
}

function renderStageControls() {
  const w = ui(), { playing, step, clips } = stage;
  $('watchBtn').hidden = !stage.canWatch;
  const action = playing ? 'stop' : stage.watched ? 'replay' : 'watch';
  fill($('watchBtn'), icon(action === 'watch' ? 'play' : action), w[action]);
  $('watchBtn').dataset.state = playing ? 'playing' : stage.watched ? 'watched' : 'ready';
  $('viewBtn').hidden = playing;
  const cup = stage.view === 'glass';
  fill($('viewBtn'), icon(cup ? 'black' : drink().brew ? 'brewed' : 'layers'), cup ? w.cup : drink().brew ? w.brewer : w.glass);
  $('viewBtn').setAttribute('aria-pressed', stage.view === 'glass');
  const showTilt = !playing && stage.canTilt && (stage.needsTiltPermission || stage.tilt === 'on' || !isSecureContext);
  $('tiltBtn').hidden = !showTilt;
  if (showTilt) {
    fill($('tiltBtn'), icon('tilt'), el('span', { className: 'tilt-text', textContent: w.tilt }));
    $('tiltBtn').setAttribute('aria-label', w.tiltLabel);
    $('tiltBtn').setAttribute('aria-pressed', stage.tilt === 'on');
  }
  $('steps').hidden = !playing;
  $('steps').replaceChildren(...(playing ? [
    el('p', { className: 'step-name', textContent: t(clips[step]?.caption) }),
    el('div', { className: 'step-bars', attrs: { 'aria-hidden': 'true' } },
      ...clips.map((_, i) => el('i', { className: i < step ? 'is-done' : i === step ? 'is-now' : '' }))),
  ] : []));
}

function renderDoors() {
  $('doors').replaceChildren(...cafe.groups.map((g) => {
    const on = g.id === state.group;
    return el('button', {
      type: 'button', className: 'door', data: { group: g.id }, attrs: { role: 'tab', 'aria-selected': on, 'aria-controls': 'tiles', tabindex: on ? 0 : -1 },
      onclick: () => openDoor(g.id),
      onkeydown: (e) => {
        const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!by) return;
        const groups = cafe.groups.map((x) => x.id);
        openDoor(groups[(groups.indexOf(g.id) + by + groups.length) % groups.length]);
        $('doors').querySelector('[aria-selected=true]').focus();
      },
    }, icon(g.id), el('span', { className: 'door-name', textContent: t(g.name) }), el('span', { className: 'door-hint', textContent: t(g.hint) }));
  }));
}

const lastIn = {};
function openDoor(group) {
  if (group === state.group) return;
  lastIn[state.group] = state.drink;
  const list = cafe.drinks.filter((d) => d.group === group);
  set(L.pick(cafe, lastIn[group] ?? (list.find((d) => d.id === cafe.defaultDrink) ?? list[0]).id));
  tapped();
}

let tilesFor;
function renderTiles() {
  const list = cafe.drinks.filter((d) => d.group === state.group);
  const now = `${state.group}:${lang}`;
  const fresh = tilesFor !== now;
  if (fresh) {
    tilesFor = now;
    const other = cafe.languages.find((l) => l !== lang);
    $('tiles').dataset.count = list.length;
    $('tiles').replaceChildren(...list.map((d) => {
      const pic = el('span', { className: 'tile-pic' });
      const draw = () => { pic.innerHTML = drawDrink(d, d.parts); };
      if (d.media?.thumb) {
        const img = el('img', { src: d.media.thumb, alt: '', loading: 'lazy', decoding: 'async', width: 120, height: 120 });
        img.addEventListener('error', draw, { once: true });
        pic.append(img);
      } else draw();
      return el('button', { type: 'button', className: 'tile', data: { drink: d.id, served: d.served }, onclick: () => { set(L.pick(cafe, d.id)); tapped(); } },
        pic, el('span', { className: 'tile-name', textContent: t(d.name) }), other && el('span', { className: 'tile-alt', lang: other, textContent: d.name[other] }));
    }));
  }
  for (const tile of $('tiles').children) {
    const on = tile.dataset.drink === state.drink;
    tile.setAttribute('aria-pressed', on);
    if (on) reveal(tile, fresh);
  }
}

/** Keep the chosen tile in view without scrolling the page itself. */
function reveal(tile, fresh) {
  const box = tile.parentElement;
  if (box.scrollWidth <= box.clientWidth) return;
  box.scrollTo({ left: tile.offsetLeft - (box.clientWidth - tile.offsetWidth) / 2, behavior: fresh ? 'instant' : scrollBehavior() });
}

const segmented = (label, options, current, onPick) => el('div', { className: 'control', attrs: { role: 'group', 'aria-label': label } },
  el('span', { className: 'control-label', textContent: label }),
  el('div', { className: 'segments' }, ...options.map(([value, text]) =>
    el('button', { type: 'button', textContent: text, attrs: { 'aria-pressed': value === current }, data: { value }, onclick: () => onPick(value) }))));

let controlsFor;
function renderControls() {
  const box = $('controls'), w = ui(), d = drink();
  const kind = cafe.groups.find((g) => g.id === state.group).controls;
  box.dataset.kind = kind;
  if (kind === 'brew') return renderBrew(box, d, w);

  // Dragging the milk scale must not rebuild the slider under the finger.
  const now = `${kind}:${lang}`;
  const slider = box.querySelector('.scale input');
  const primary = [];
  const advanced = [];
  if (kind === 'milk') primary.push(slider && controlsFor === now ? slider.closest('.scale') : milkScale(w));
  if (kind === 'milk') advanced.push(segmented(w.texture, [['silky', w.silky], ['foam', w.foam]], state.texture, (v) => move('texture', v)));
  (kind === 'milk' ? advanced : primary).push(segmented(w.shots, [[1, w.single], [2, w.double]], state.shots, (v) => move('shots', v)));
  const extras = L.addIns(cafe, state.group);
  if (extras.length) (kind === 'milk' ? advanced : primary).push(el('div', { className: 'control', attrs: { role: 'group', 'aria-label': w.addIns } },
    el('span', { className: 'control-label', textContent: w.addIns }),
    el('div', { className: 'chips' }, ...extras.map((x) => el('button', { type: 'button', textContent: w[x], data: { value: x }, attrs: { 'aria-pressed': state.addIn === x }, onclick: () => move('addIn', x) })))));
  const items = [...primary];
  if (advanced.length) {
    const sub = el('div', { className: 'expert-sub', attrs: { 'aria-hidden': !expert } }, el('div', { className: 'expert-sub-inner' }, ...advanced));
    sub.inert = !expert;
    items.push(sub);
  }
  controlsFor = now;
  keepFocus(box, () => {
    // Re-inserting a live range, even the same DOM node, cancels the drag.
    if (slider && items[0]?.contains(slider)) {
      while (box.lastChild !== items[0]) box.lastChild.remove();
      box.append(...items.slice(1));
    } else box.replaceChildren(...items);
  });

  const scale = box.querySelector('.scale');
  if (scale) {
    const input = scale.querySelector('input'), stops = L.milkStops(cafe, state.group);
    const at = stops.findIndex((s) => s.controls.milkStop === state.milkStop);
    input.value = at;
    input.setAttribute('aria-valuetext', t(d.name));
    scale.style.setProperty('--at', at / Math.max(1, stops.length - 1));
    scale.querySelectorAll('.stop').forEach((s, i) => s.setAttribute('aria-pressed', i === at));
  }
}

function milkScale(w) {
  const stops = L.milkStops(cafe, state.group);
  const other = cafe.languages.find((l) => l !== lang);
  const input = el('input', { type: 'range', min: 0, max: stops.length - 1, step: 1, attrs: { 'aria-label': w.milk } });
  input.addEventListener('input', () => {
    const { milkStop } = stops[input.value].controls;
    if (milkStop !== state.milkStop || state.addIn) set(L.change(cafe, state, 'milkStop', milkStop));
  });
  input.addEventListener('change', tapped);
  const scale = el('div', { className: 'scale control' },
    el('div', { className: 'scale-head' }, el('span', { className: 'control-label', textContent: w.milk }), el('span', { className: 'scale-ends', textContent: `${w.lessMilk} → ${w.moreMilk}` })),
    el('div', { className: 'track' }, el('div', { className: 'ticks' }, ...stops.map(() => el('i'))), input),
    el('div', { className: 'stops' }, ...stops.map((s, i) => el('button', { type: 'button', className: 'stop', tabIndex: -1,
      onclick: () => { input.value = i; move('milkStop', s.controls.milkStop); },
    }, el('span', { textContent: t(s.shortName ?? s.name) }),
    other && el('span', { lang: other, textContent: (s.shortName ?? s.name)[other] })))));
  scale.style.setProperty('--count', stops.length);
  return scale;
}

/** Rebuilding a group of buttons must not drop keyboard focus. */
function keepFocus(box, rebuild) {
  const buttons = () => [...box.querySelectorAll('button')];
  const active = document.activeElement, at = box.contains(active) ? buttons().indexOf(active) : -1;
  const wasSlider = active?.type === 'range' && box.contains(active);
  rebuild();
  if (wasSlider) active.focus({ preventScroll: true });
  else if (at >= 0) buttons()[at]?.focus({ preventScroll: true });
}

const show = {
  ratio: (v) => `1:${v}`, temp: (v) => `${v}°C`, time: (v) => L.clock(v),
  grind: (v, w, dial) => w.grinds[Math.round(((v - dial.min) / (dial.max - dial.min)) * (w.grinds.length - 1))],
};

function renderBrew(box, d, w) {
  const now = `brew:${d.id}:${lang}`;
  if (controlsFor !== now || !box.childElementCount) {
    controlsFor = now;
    const inner = el('div', { className: 'expert-sub-inner' },
      el('div', { className: 'brew-head' },
        el('h2', { textContent: w.brew }),
        el('button', { type: 'button', className: 'reset', textContent: w.reset, onclick: () => { dials[d.id] = L.defaultDials(d.brew); render(); } })),
      el('div', { className: 'dials' }, ...['ratio', 'grind', 'temp', 'time'].map((name) => {
        const dial = d.brew[name];
        const input = el('input', { type: 'range', min: dial.min, max: dial.max, step: dial.step, data: { dial: name }, attrs: { 'aria-label': w[name] } });
        input.addEventListener('input', () => { dials[d.id] = { ...dials[d.id], [name]: Number(input.value) }; renderBrewState(box, d, w); renderAbout(); });
        input.addEventListener('change', tapped);
        return el('label', { className: 'dial' }, el('span', { className: 'dial-name', textContent: w[name] }), el('output', { className: 'dial-value' }), input);
      })),
      el('div', { className: 'taste' },
        el('div', { className: 'taste-map', attrs: { 'aria-hidden': 'true' } },
          ...Object.entries(w.axis).map(([side, text]) => el('span', { className: `axis axis-${side}`, textContent: text })), el('i', { className: 'taste-zone' }), el('i', { className: 'taste-dot' })),
        el('div', { className: 'taste-words', attrs: { 'aria-live': 'polite' } }, el('p', { className: 'taste-name' }), el('p', { className: 'taste-fix' }), el('p', { className: 'taste-dose' }))),
    );
    box.replaceChildren(el('div', { className: 'expert-sub' }, inner));
  }
  const sub = box.querySelector('.expert-sub');
  if (sub) { sub.setAttribute('aria-hidden', !expert); sub.inert = !expert; }
  renderBrewState(box, d, w);
}

function renderBrewState(box, d, w) {
  const taste = L.brewTaste(d.brew, dials[d.id]);
  for (const input of box.querySelectorAll('input[data-dial]')) {
    const name = input.dataset.dial, dial = d.brew[name], v = dials[d.id][name];
    input.value = v;
    input.style.setProperty('--at', (v - dial.min) / (dial.max - dial.min));
    const text = show[name](v, w, dial);
    input.setAttribute('aria-valuetext', text);
    input.closest('.dial').querySelector('output').textContent = text;
  }
  const map = box.querySelector('.taste-map');
  map.style.setProperty('--x', taste.extraction);
  map.style.setProperty('--y', taste.strength);
  box.querySelector('.taste').dataset.zone = taste.x === 'balanced' && taste.y === 'medium' ? 'sweet' : taste.x;
  box.querySelector('.taste-name').textContent = w.taste[`${taste.x}-${taste.y}`];
  box.querySelector('.taste-fix').textContent = taste.x === 'balanced' ? w.fix[taste.y] : w.fix[taste.x];
  box.querySelector('.taste-dose').textContent = w.dose(d.brew.dose, taste.water);
}

function renderAbout() {
  const d = drink(), w = ui(), now = parts(), list = L.layers(now);
  $('line').textContent = t(d.line);
  $('tip').replaceChildren(el('strong', { textContent: w.guide }), ` ${t(d.tip)}`);
  fill($('inside'),
    el('div', { className: 'inside-head' }, el('h2', { textContent: w.inside }), el('span', { className: 'inside-total', textContent: `${w.about} ${L.total(now)} ml` })),
    el('div', { className: 'bar', attrs: { 'aria-hidden': 'true' } }, ...list.map(({ part, share }) => {
      const piece = el('i', { className: `part-${part}` });
      piece.style.flexGrow = share;
      return piece;
    })),
    el('ul', { className: 'parts' }, ...list.map(({ part, ml }) => el('li', {}, el('i', { className: `dot part-${part}` }), w.part[part], el('b', { textContent: `${ml} ml` })))),
    el('p', { className: 'note', textContent: w.guideNote }),
    reviewing && !cafe.ownerConfirmed ? el('p', { className: 'confirm', textContent: `${w.confirm}: ${d.source}` }) : null,
  );
}

function renderBean() {
  const box = $('bean'), w = ui(), bean = cafe.beans.find((b) => b.id === beanId);
  box.hidden = !drink().brew || !bean;
  if (box.hidden) return;
  keepFocus(box, () => fill(box,
    cafe.beans.length > 1 ? el('div', { className: 'bean-pick', attrs: { role: 'group', 'aria-label': w.beans } }, el('h2', { textContent: w.beans }),
      el('div', { className: 'bean-list' }, ...cafe.beans.map((b) => el('button', { type: 'button', attrs: { 'aria-pressed': b.id === beanId }, onclick: () => { beanId = b.id; renderBean(); tapped(); } },
        el('b', { textContent: t(b.origin) }), el('span', { textContent: t(b.process) }))))) : null,
    el('article', { className: 'bean-card', data: { bean: bean.id } },
      el('h3', { textContent: t(bean.origin) }),
      el('p', { className: 'bean-farm', textContent: [bean.farm, t(bean.process), bean.roast && t(bean.roast)].filter(Boolean).join(' · ') }),
      el('ul', { className: 'bean-notes', attrs: { 'aria-label': w.notes } }, ...t(bean.notes).map((n) => el('li', { textContent: n }))),
      el('p', { className: 'bean-text', textContent: t(bean.text) }),
      reviewing && !cafe.ownerConfirmed ? el('p', { className: 'confirm', textContent: w.confirm }) : null),
  ));
}

function renderFooter() {
  const w = ui(), { instagram, maps, website } = cafe.links;
  const link = (href, name, text) => (href ? el('a', { className: `link link-${name}`, href, target: '_blank', rel: 'noopener' }, icon(name === 'website' ? 'globe' : name), text) : null);
  $('story').textContent = t(cafe.story);
  fill($('links'),
    link(instagram, 'instagram', w.instagram), link(maps, 'location', w.location), link(website, 'website', w.website),
    el('button', { type: 'button', className: 'link link-share', onclick: share }, icon('share'), w.share));
  $('credit').textContent = t(cafe.credit);
  $('reviewTitle').textContent = w.reviewTitle;
  $('reviewText').textContent = w.reviewText(cafe.name);
  $('reviewGo').textContent = w.reviewGo;
  $('reviewLater').textContent = w.later;
}

// ---------- share and review ----------

async function share() {
  const url = location.href, title = `${cafe.logo} ${t(cafe.appTitle)}`;
  try {
    if (navigator.share) await navigator.share({ title, text: ui().shareText(t(drink().name), cafe.name), url });
    else { await navigator.clipboard.writeText(url); toast(ui().copied); }
  } catch { /* closed the share sheet */ }
}

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('is-on'), 2200);
}

let asked = false;
function tapped() {
  user.taps++;
  store.set(key('user'), user);
  setTimeout(askReview, 900);
}

function askReview() {
  // Never interrupt a clip or an open sheet.
  if (asked || stage.playing || $('reviewSheet').open || !L.shouldAskReview(cafe.review, user, Date.now())) return;
  asked = true;
  $('reviewSheet').showModal();
}

function setUpReview() {
  const sheet = $('reviewSheet');
  const done = (change) => { Object.assign(user, change); store.set(key('user'), user); sheet.close(); };
  $('reviewGo').href = `https://search.google.com/local/writereview?placeid=${encodeURIComponent(cafe.review?.googlePlaceId ?? '')}`;
  $('reviewGo').addEventListener('click', () => done({ reviewed: true }));
  $('reviewLater').addEventListener('click', () => done({ laterAt: Date.now() }));
  sheet.addEventListener('cancel', () => done({ laterAt: Date.now() }));
  sheet.addEventListener('click', (e) => { if (e.target === sheet) done({ laterAt: Date.now() }); });
}

start().catch((error) => {
  console.error(error);
  const w = strings[(navigator.language ?? 'en').startsWith('ja') ? 'ja' : 'en'];
  document.documentElement.lang = w === strings.ja ? 'ja' : 'en';
  $('app').removeAttribute('aria-busy');
  $('app').replaceChildren(el('div', { className: 'load-error' }, el('p', { textContent: w.loadError }), el('button', { type: 'button', textContent: w.retry, onclick: () => location.reload() })));
});
