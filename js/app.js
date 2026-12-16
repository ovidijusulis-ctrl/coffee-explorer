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
const fill = (node, ...children) => node.replaceChildren(...children.filter((c) => c != null && c !== false));

const icons = {
  drinks: '<path d="M4 8h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V8zm13 1h2a2.5 2.5 0 0 1 0 5h-2M3 21h17"/>',
  taste: '<path d="M12 3c4.4 0 7.5 3.6 7.5 9S16.4 21 12 21s-7.5-3.6-7.5-9S7.6 3 12 3z"/><path d="M12 3.5c-2.2 3.2 2.2 13.8 0 17"/>',
  cafe: '<path d="M4 10h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-9zM3 10l2-5h14l2 5M9 20v-6h6v6"/>',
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
  star: '<path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1-4.4-4.3 6.1-.9z"/>',
  tilt: '<rect x="7" y="4" width="10" height="16" rx="2" transform="rotate(-14 12 12)"/><path d="M3.5 14.5a10 10 0 0 1 0-5M20.5 9.5a10 10 0 0 1 0 5"/>',
  jar: '<rect x="7" y="4" width="10" height="2.4" rx="1"/><path d="M6 7h12v11.5a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 18.5V7z"/><path d="M8.5 13h7M8.5 16h5" opacity=".45"/>',
  aeropress: '<path d="M8 3h8v2H8zM10 5v6m4-6v6M7 11h10v8a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-8zM6 20h12"/>',
  check: '<path d="M5 12.5l4.2 4.2L19 7"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M7 10h10M7 14h6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = icons[name] ?? '';
  return svg;
}

const scrollBehavior = () => (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth');
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private browsing */ } },
};

const params = new URLSearchParams(location.search);
const reviewing = params.has('review');
let cafe, lang, state, stage, user;
let side = 'simple';     // 'simple' | 'expert'
let view = 'drinks';     // 'drinks' | 'taste' | 'cafe'
let scope = 'menu';      // 'menu' | 'guide'
let browseGroup = null;  // active filter tab in Coffee guide (does NOT hijack displayed drink)
let tasteTab = 'beans';  // 'beans' | 'lab' | 'brewing'
let beanVibe = 'all';
let openBean = null;
let openMethod = 'pour-over';
let roastPick = 'medium';
let processPick = 'washed';
let labDials = null;
let labBrew = null;
let activePreset = 'sweet';
let noticeKey = null;

const key = (name) => `coffee-explorer:${cafe.id}:${name}`;
const t = (text) => text?.[lang] ?? text?.[cafe.languages[0]] ?? '';
const ui = () => strings[lang] ?? strings.en;
const drink = () => L.byId(cafe, state.drink);
const isExpert = () => side === 'expert';
const allowedViews = () => cafe.sides?.[side]?.views ?? (isExpert() ? ['drinks', 'taste', 'cafe'] : ['drinks', 'cafe']);
const parts = () => {
  const d = drink();
  if (!d.brew) return L.amounts(d, state.shots);
  const ratio = labDials ? L.brewTaste(d.brew, labDials).water / L.brewTaste(d.brew, L.defaultDials(d.brew)).water : 1;
  return { coffee: Math.round(d.parts.coffee * ratio) };
};

// Arrow-key navigation helper for tablists & nav bars
function wireArrowKeys(container) {
  container.addEventListener('keydown', (e) => {
    const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!by) return;
    const btns = [...container.querySelectorAll('button:not([hidden])')];
    const idx = btns.indexOf(document.activeElement);
    if (idx < 0) return;
    e.preventDefault();
    const next = btns[(idx + by + btns.length) % btns.length];
    next.focus();
    next.click();
  });
}

// ---------- start ----------

async function start() {
  const response = await fetch(L.cafeFile(location.search), { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Café file: ${response.status}`);
  cafe = await response.json();

  const wanted = store.get(key('lang')) ?? (navigator.languages ?? [navigator.language]).map((l) => l.slice(0, 2)).find((l) => cafe.languages.includes(l));
  lang = cafe.languages.includes(wanted) ? wanted : cafe.languages[0];
  user = store.get(key('user'), null) ?? { taps: 0, since: Date.now() };
  store.set(key('user'), user);

  const urlSide = params.get('side');
  const defaultSide = cafe.sides?.default ?? 'simple';
  side = reviewing ? 'expert' : (['simple', 'expert'].includes(urlSide) ? urlSide : store.get(key('side'), defaultSide));
  if (!['simple', 'expert'].includes(side)) side = 'simple';

  const brewDrink = cafe.drinks.find((d) => d.brew);
  labBrew = brewDrink?.brew ?? {
    dose: 15,
    ratio: { min: 13, max: 19, step: 0.5, default: 16 },
    grind: { min: 1, max: 5, step: 1, default: 3 },
    temp: { min: 80, max: 98, step: 1, default: 92 },
    time: { min: 90, max: 270, step: 15, default: 165 },
  };
  const savedDials = store.get(key('labDials'), null);
  labDials = savedDials ? { ...L.defaultDials(labBrew), ...savedDials } : L.defaultDials(labBrew);
  activePreset = detectPreset(labDials);
  tasteTab = store.get(key('tasteTab'), 'beans');
  beanVibe = store.get(key('beanVibe'), 'all');
  openBean = store.get(key('openBean'), cafe.beans[0]?.id ?? null);

  state = L.pick(cafe, cafe.defaultDrink);
  browseGroup = state.group;
  scope = cafe.drinks.some((d) => d.served) ? 'menu' : 'guide';
  applyHash(location.hash, true);

  for (const [name, value] of Object.entries(cafe.colors)) document.documentElement.style.setProperty(`--${name}`, value);
  document.querySelector('meta[name=theme-color]').content = cafe.colors.wall;

  stage = new Stage($('stage'), { onChange: renderStageControls });
  stage.setMotionPref(store.get(key('motion'), true));
  stage.setBackground(cafe.stage);

  const toggleLang = () => {
    lang = cafe.languages[(cafe.languages.indexOf(lang) + 1) % cafe.languages.length];
    store.set(key('lang'), lang);
    clearNotice();
    $('toast').classList.remove('is-on');
    render();
  };
  $('langBtn').addEventListener('click', toggleLang);
  $('langBtnSub').addEventListener('click', toggleLang);
  $('langBtn').hidden = cafe.languages.length < 2;
  $('langBtnSub').hidden = cafe.languages.length < 2;

  $('watchBtn').addEventListener('pointerenter', () => stage.warmNow(), { passive: true });
  $('watchBtn').addEventListener('touchstart', () => stage.warmNow(), { passive: true });
  $('watchBtn').addEventListener('click', () => {
    if (stage.playing) stage.stop();
    else { stage.play(); scrollTo({ top: 0, behavior: scrollBehavior() }); tapped(); }
  });
  $('viewBtn').addEventListener('click', () => { setView(stage.view === 'glass' ? 'cup' : 'glass'); tapped(); });
  $('tiltBtn').addEventListener('click', () => {
    const p = stage.toggleTilt();
    store.set(key('motion'), stage.motionOn);
    p.then((res) => {
      store.set(key('motion'), stage.motionOn);
      if (res === 'insecure') toast(ui().tiltHttps);
      else if (res === 'denied') toast(ui().tiltBlocked);
    });
  });

  $('beansJump').addEventListener('click', () => navigate('taste', { sub: 'beans' }));
  $('labJump').addEventListener('click', () => navigate('taste', { sub: 'lab' }));
  $('baristaClose').addEventListener('click', () => $('baristaSheet').close());
  $('baristaSheet').addEventListener('click', (e) => { if (e.target === $('baristaSheet')) $('baristaSheet').close(); });

  setUpReview();
  for (const id of ['scopeBar', 'doors', 'tasteTabs', 'deskNav', 'bottomNav']) wireArrowKeys($(id));

  addEventListener('hashchange', () => {
    if (applyHash(location.hash, false)) render();
  });

  render();
  $('app').removeAttribute('aria-busy');
  const showChosen = () => { const tile = $('tiles').querySelector('[aria-pressed=true]'); if (tile) reveal(tile, true); };
  requestAnimationFrame(showChosen);
  document.fonts?.ready.then(showChosen);
  stage.setSuspended(view !== 'drinks');
  stage.glance();
}

function applyHash(raw, initial) {
  const res = L.resolveHash(cafe, raw);
  if (!res.valid) {
    history.replaceState(null, '', res.canonical);
    if (!initial) toast(ui().invalidLink);
    else setTimeout(() => toast(ui().invalidLink), 300);
  }
  if (res.view === 'taste') {
    if (!isExpert()) {
      side = 'expert';
      store.set(key('side'), side);
    }
    view = 'taste';
    tasteTab = res.tasteTab;
    store.set(key('tasteTab'), tasteTab);
    return true;
  }
  if (res.view === 'cafe') {
    view = 'cafe';
    return true;
  }
  view = 'drinks';
  state = L.pick(cafe, res.drink);
  browseGroup = state.group;
  scope = res.scope;
  if (res.side === 'expert' && !isExpert()) {
    side = 'expert';
    store.set(key('side'), side);
    noticeKey = 'switchedExpert';
  }
  return true;
}

function switchSide(nextSide) {
  if (side === nextSide) return;
  side = nextSide;
  store.set(key('side'), side);
  clearNotice();
  // Keep view valid for the chosen side
  if (!allowedViews().includes(view)) {
    view = 'drinks';
    history.replaceState(null, '', `#${state.drink}`);
  }
  if (side === 'simple') {
    scope = 'menu';
    if (L.drinkSide(drink()) === 'expert') {
      const firstServed = cafe.drinks.find((d) => d.id === cafe.defaultDrink && d.served) ?? cafe.drinks.find((d) => d.served);
      if (firstServed) {
        state = L.pick(cafe, firstServed.id);
        browseGroup = state.group;
        history.replaceState(null, '', `#${state.drink}`);
      }
    }
  }
  stage?.setSuspended(view !== 'drinks');
  render();
}

function navigate(nextView, { sub, replace = false } = {}) {
  if (nextView === 'taste' && !isExpert()) {
    side = 'expert';
    store.set(key('side'), side);
  }
  if (nextView === view && (!sub || sub === tasteTab)) return;
  if (view === 'drinks' && stage?.playing) stage.stop();
  view = nextView;
  if (sub) {
    tasteTab = sub;
    store.set(key('tasteTab'), tasteTab);
  }
  clearNotice();
  const hash = view === 'drinks' ? `#${state.drink}` : view === 'taste' ? `#taste/${tasteTab}` : '#cafe';
  if (replace) history.replaceState(null, '', hash);
  else history.pushState(null, '', hash);
  stage?.setSuspended(view !== 'drinks');
  render();
  scrollTo({ top: 0, behavior: 'instant' });
}

function set(next, { resetView = false, fromControl = false } = {}) {
  const moved = next.drink !== state.drink;
  state = next;
  if (moved) {
    browseGroup = state.group;
    if (resetView && stage) stage.view = 'cup';
    if (L.drinkSide(drink()) === 'expert' && !isExpert() && !fromControl) {
      side = 'expert';
      store.set(key('side'), side);
      noticeKey = 'switchedExpert';
    }
    history.replaceState(null, '', `#${state.drink}`);
    const title = $('drinkName').parentElement;
    title.classList.remove('is-switching');
    void title.offsetWidth;
    title.classList.add('is-switching');
  }
  render();
  tapped();
}

const move = (control, value) => set(L.change(cafe, state, control, value), { fromControl: true });
const setView = (cupView) => { stage.show(drink(), { parts: parts(), words: ui().part, view: cupView, shots: state.shots }); renderStageControls(); };
const clearNotice = () => { noticeKey = null; };

// ---------- render shell & destinations ----------

function render() {
  const d = drink(), w = ui();
  document.documentElement.lang = lang;
  const viewTitle = view === 'drinks' ? t(d.name) : view === 'taste' ? w.nav.taste : cafe.name;
  document.title = `${viewTitle} | ${cafe.logo} ${t(cafe.appTitle)}`;

  $('app').dataset.view = view;
  $('app').dataset.side = side;
  $('app').toggleAttribute('data-expert', isExpert());
  $('logo').textContent = cafe.logo;
  $('logoSub').textContent = cafe.logo;
  $('appTitle').textContent = t(cafe.appTitle);
  $('appTitleSub').textContent = t(cafe.appTitle);

  const other = cafe.languages.find((l) => l !== lang);
  for (const btn of [$('langBtn'), $('langBtnSub')]) {
    fill(btn, icon('globe'), w.language);
    btn.setAttribute('aria-label', w.languageLabel);
    btn.lang = other ?? lang;
  }

  renderSideSwitches();
  renderNav();

  $('sideNotice').hidden = !noticeKey;
  if (noticeKey) $('sideNotice').textContent = w[noticeKey] ?? '';

  $('viewDrinks').hidden = view !== 'drinks';
  $('viewTaste').hidden = view !== 'taste';
  $('viewCafe').hidden = view !== 'cafe';
  $('footer').hidden = view === 'cafe';

  if (view === 'drinks') {
    $('drinkName').textContent = t(d.name);
    $('drinkAlt').textContent = other ? d.name[other] : '';
    $('drinkAlt').lang = other ?? lang;
    stage.show(d, { parts: parts(), words: w.part, view: stage.view, shots: state.shots });
    renderStageControls();
    renderScope();
    renderDoors();
    renderTiles();
    renderDrinkCard();
    renderControls();
    renderExpert();
    stage.warm();
  } else if (view === 'taste') {
    renderTaste();
  } else {
    renderCafe();
  }

  renderReviewCard();
  renderFooter();
}

function renderSideSwitches() {
  const w = ui();
  const build = (box) => {
    box.setAttribute('aria-label', w.sideLabel);
    box.replaceChildren(...['simple', 'expert'].map((id) => el('button', {
      type: 'button',
      className: 'side-opt',
      attrs: { 'aria-pressed': side === id },
      onclick: () => switchSide(id),
    }, w.sides[id])));
  };
  build($('sideSwitch'));
  build($('sideSwitchSub'));
}

function renderNav() {
  const w = ui(), views = allowedViews();
  const hasBeansOrLab = cafe.beans.length > 0 || !!labBrew;
  const tabs = [
    views.includes('drinks') && { id: 'drinks', label: w.nav.drinks, icon: 'drinks' },
    views.includes('taste') && hasBeansOrLab && { id: 'taste', label: w.nav.taste, icon: 'taste' },
    views.includes('cafe') && { id: 'cafe', label: w.nav.cafe, icon: 'cafe' },
  ].filter(Boolean);

  const makeButtons = () => tabs.map((tab) => el('button', {
    type: 'button',
    className: 'nav-item',
    data: { nav: tab.id },
    attrs: { 'aria-current': tab.id === view ? 'page' : 'false' },
    onclick: () => navigate(tab.id),
  }, icon(tab.icon), el('span', { textContent: tab.label })));

  $('bottomNav').replaceChildren(...makeButtons());
  $('deskNav').replaceChildren(...makeButtons());
}

// ---------- VIEW 1: DRINKS ----------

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

  const showMotion = !playing && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('tiltBtn').hidden = !showMotion;
  if (showMotion) {
    fill($('tiltBtn'), icon('tilt'), el('span', { className: 'tilt-text', textContent: w.tilt }));
    $('tiltBtn').setAttribute('aria-label', w.tiltLabel);
    $('tiltBtn').setAttribute('aria-pressed', stage.motionOn);
  }
  $('steps').hidden = !playing;
  $('steps').replaceChildren(...(playing ? [
    el('p', { className: 'step-name', textContent: t(clips[step]?.caption) }),
    el('div', { className: 'step-bars', attrs: { 'aria-hidden': 'true' } },
      ...clips.map((_, i) => el('i', { className: i < step ? 'is-done' : i === step ? 'is-now' : '' }))),
  ] : []));
}

function renderScope() {
  const w = ui(), hasMenu = cafe.drinks.some((d) => d.served), hasGuideOnly = cafe.drinks.some((d) => !d.served);
  // Simple side shows the café's menu directly without tab clutter; Expert shows On the menu | Coffee guide.
  $('scopeBar').hidden = !isExpert() || !hasMenu || !hasGuideOnly;
  if ($('scopeBar').hidden) {
    if (!isExpert()) scope = 'menu';
    return;
  }
  const menuCount = cafe.drinks.filter((d) => d.served).length;
  const items = [
    ['menu', w.scope.menu, menuCount],
    ['guide', w.scope.guide, cafe.drinks.length],
  ];
  $('scopeBar').replaceChildren(...items.map(([id, label, count]) => el('button', {
    type: 'button',
    className: 'scope-btn',
    attrs: { role: 'tab', 'aria-selected': scope === id },
    onclick: () => {
      if (scope === id) return;
      scope = id;
      if (scope === 'guide') browseGroup = state.group;
      render();
    },
  }, el('span', { textContent: label }), el('small', { textContent: String(count) }))));
}

function renderDoors() {
  $('doors').hidden = !isExpert() || scope === 'menu';
  $('guideLegend').hidden = $('doors').hidden;
  if ($('doors').hidden) return;
  $('guideLegend').replaceChildren(el('i', { className: 'legend-dot', attrs: { 'aria-hidden': 'true' } }), ui().guideLegend);
  $('doors').replaceChildren(...cafe.groups.map((g) => {
    const on = g.id === browseGroup;
    return el('button', {
      type: 'button', className: 'door', data: { group: g.id },
      attrs: { role: 'tab', 'aria-selected': on, 'aria-controls': 'tiles', tabindex: on ? 0 : -1 },
      onclick: () => {
        // Filter visible tiles WITHOUT hijacking the currently displayed drink
        if (browseGroup === g.id) return;
        browseGroup = g.id;
        renderDoors();
        renderTiles();
      },
    }, icon(g.id), el('span', { className: 'door-name', textContent: t(g.name) }));
  }));
}

let tilesFor;
function renderTiles() {
  const list = scope === 'menu'
    ? cafe.drinks.filter((d) => L.drinkSide(d) === 'both')
    : cafe.drinks.filter((d) => d.group === (browseGroup ?? state.group));
  const now = `${scope}:${scope === 'menu' ? 'all' : browseGroup}:${lang}`;
  const fresh = tilesFor !== now;
  if (fresh) {
    tilesFor = now;
    const other = cafe.languages.find((l) => l !== lang);
    const w = ui();
    $('tiles').dataset.count = list.length;
    $('tiles').dataset.scope = scope;
    $('tiles').replaceChildren(...list.map((d) => {
      const pic = el('span', { className: 'tile-pic' });
      const draw = () => { pic.innerHTML = drawDrink(d, d.parts); };
      if (d.media?.thumb) {
        const img = el('img', { src: d.media.thumb, alt: '', loading: 'lazy', decoding: 'async', width: 120, height: 120 });
        img.addEventListener('error', draw, { once: true });
        pic.append(img);
      } else draw();
      const accessible = d.served ? `${t(d.name)} (${w.servedTag})` : t(d.name);
      return el('button', {
        type: 'button',
        className: 'tile',
        data: { drink: d.id, served: d.served },
        attrs: { 'aria-label': accessible },
        onclick: () => set(L.pick(cafe, d.id), { resetView: true }),
      },
      d.served && el('i', { className: 'tile-dot', attrs: { 'aria-hidden': 'true' } }),
      pic,
      el('span', { className: 'tile-name', textContent: t(d.name) }),
      other && el('span', { className: 'tile-alt', lang: other, textContent: d.name[other] }));
    }));
  }
  for (const tile of $('tiles').children) {
    const on = tile.dataset.drink === state.drink;
    tile.setAttribute('aria-pressed', on);
    if (on) reveal(tile, fresh);
  }
}

function reveal(tile, fresh) {
  const box = tile.parentElement;
  if (box.scrollWidth <= box.clientWidth) return;
  box.scrollTo({ left: tile.offsetLeft - (box.clientWidth - tile.offsetWidth) / 2, behavior: fresh ? 'instant' : scrollBehavior() });
}

function renderDrinkCard() {
  const d = drink(), w = ui(), now = parts(), list = L.layers(now);
  const served = $('served');
  served.dataset.served = d.served ? 'true' : 'false';
  fill(served, d.served ? icon('check') : null, d.served ? w.servedTag : w.guideOnly);

  const tags = d.serving ?? [];
  $('servingInline').hidden = !tags.length;
  $('servingInline').textContent = tags.map((tag) => w.serving[tag] ?? tag).join(' · ');

  $('line').textContent = t(d.line);

  // Three beginner-friendly 5-dot taste gauges
  const prof = d.profile;
  $('profile').hidden = !prof;
  if (prof) {
    $('profile').replaceChildren(...['coffee', 'milk', 'sweet'].map((k) => {
      const n = Math.max(0, Math.min(5, prof[k] ?? 0));
      return el('div', { className: 'gauge' },
        el('span', { className: 'gauge-label', textContent: w.profile[k] }),
        el('div', { className: 'gauge-dots', attrs: { 'aria-hidden': 'true' } },
          ...Array.from({ length: 5 }, (_, i) => el('i', { className: i < n ? 'is-on' : '' }))),
        el('span', { className: 'gauge-val', textContent: w.levels[k][n] }),
      );
    }));
  }

  // Visual "What's inside" bar — matches glass layer order, crisp visible foam, clean total
  const totalLabel = d.brew ? w.inCup(L.total(now)) : `${w.about} ${L.total(now)} ml`;
  fill($('visualInside'),
    el('div', { className: 'visual-inside-head' }, el('span', { textContent: w.inside }), el('span', { className: 'visual-total', textContent: totalLabel })),
    el('div', { className: 'bar', attrs: { 'aria-hidden': 'true' } }, ...list.map(({ part, share }) => {
      const piece = el('i', { className: `part-${part}` });
      piece.style.flexGrow = share;
      return piece;
    })),
    el('ul', { className: 'parts parts-simple' }, ...list.map(({ part, ml }) =>
      el('li', {}, el('i', { className: `dot part-${part}` }), w.part[part], el('b', { textContent: `${ml} ml` })))),
  );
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

  $('compareWrap').hidden = kind === 'brew';
  if (kind === 'brew') { controlsFor = null; box.replaceChildren(); return; }

  const now = `${kind}:${lang}`;
  const slider = box.querySelector('.scale input');
  const primary = [];
  if (kind === 'milk') primary.push(slider && controlsFor === now ? slider.closest('.scale') : milkScale(w));
  primary.push(segmented(w.shots, [[1, w.single], [2, w.double]], state.shots, (v) => move('shots', v)));
  const extras = L.addIns(cafe, state.group);
  if (extras.length) primary.push(el('div', { className: 'control', attrs: { role: 'group', 'aria-label': w.addIns } },
    el('span', { className: 'control-label', textContent: w.addIns }),
    el('div', { className: 'chips' }, ...extras.map((x) => el('button', { type: 'button', textContent: w[x], data: { value: x }, attrs: { 'aria-pressed': state.addIn === x }, onclick: () => move('addIn', x) })))));

  controlsFor = now;
  keepFocus(box, () => {
    if (slider && primary[0]?.contains(slider)) {
      while (box.lastChild !== primary[0]) box.lastChild.remove();
      box.append(...primary.slice(1));
    } else box.replaceChildren(...primary);
  });

  const scale = box.querySelector('.scale');
  if (scale) {
    const input = scale.querySelector('input'), stops = L.milkStops(cafe, state.group);
    const at = stops.findIndex((s) => s.controls.milkStop === state.milkStop);
    input.value = at;
    input.setAttribute('aria-valuetext', t(d.name));
    scale.style.setProperty('--at', at / Math.max(1, stops.length - 1));
    // Never falsely highlight "Caffè Latte" stop while Mocha (+ Chocolate) is active
    scale.querySelectorAll('.stop').forEach((s, i) => s.setAttribute('aria-pressed', !state.addIn && i === at));
  }
}

function milkScale(w) {
  const stops = L.milkStops(cafe, state.group);
  const other = cafe.languages.find((l) => l !== lang);
  const input = el('input', { type: 'range', min: 0, max: stops.length - 1, step: 1, attrs: { 'aria-label': w.milk } });
  input.addEventListener('input', () => {
    const { milkStop } = stops[input.value].controls;
    if (milkStop !== state.milkStop || state.addIn) set(L.change(cafe, state, 'milkStop', milkStop), { fromControl: true });
  });
  const scale = el('div', { className: 'scale control' },
    el('div', { className: 'scale-head' }, el('span', { className: 'control-label', textContent: w.milk }), el('span', { className: 'scale-ends', textContent: `${w.lessMilk} → ${w.moreMilk}` })),
    el('div', { className: 'track' }, el('div', { className: 'ticks' }, ...stops.map(() => el('i'))), input),
    el('div', { className: 'stops' }, ...stops.map((s, i) => el('button', {
      type: 'button',
      className: s.served ? 'stop' : 'stop is-guide',
      tabIndex: -1,
      onclick: () => { input.value = i; move('milkStop', s.controls.milkStop); },
    },
    el('span', { textContent: t(s.shortName ?? s.name) }),
    other && el('span', { lang: other, textContent: (s.shortName ?? s.name)[other] })))));
  scale.style.setProperty('--count', stops.length);
  return scale;
}

function renderExpert() {
  const d = drink(), w = ui(), now = parts(), list = L.layers(now);
  const kind = cafe.groups.find((g) => g.id === state.group).controls;
  $('expertDrawer').setAttribute('aria-hidden', !isExpert());
  $('expertDrawer').inert = !isExpert();
  if (!isExpert()) return;

  // Section 1: Milk texture (Expert fine-tuning)
  const fine = [];
  if (kind === 'milk') {
    fine.push(segmented(w.texture, [['silky', w.silky], ['foam', w.foam]], state.texture, (v) => move('texture', v)));
  }
  $('expertControlsCard').hidden = !fine.length;
  $('expertControlsTitle').textContent = w.expertAdjust;
  if (fine.length) keepFocus($('expertControls'), () => $('expertControls').replaceChildren(...fine));

  // Section 1b: Brew dials directly on brewed drink pages in Expert mode
  $('expertBrewCard').hidden = !d.brew;
  if (d.brew) renderInlineBrew($('expertBrewCard'), d.brew, w);

  // Section 2: Exact recipe + intensity note (milk-sweetness note ONLY when drink has milk)
  const hasMilk = (now.milk ?? 0) > 0 || (now.foam ?? 0) > 0;
  const totalMl = L.total(now);
  const totalText = d.brew ? w.inCup(totalMl) : `${w.about} ${totalMl} ml`;
  fill($('inside'),
    el('div', { className: 'inside-head' }, el('h3', { className: 'section-eyebrow', textContent: w.expertRecipe }), el('span', { className: 'inside-total', textContent: totalText })),
    el('ul', { className: 'parts' }, ...list.map(({ part, ml }) => {
      const share = list.length > 1 && totalMl > 0 ? ` · ${Math.round((ml / totalMl) * 100)}%` : '';
      return el('li', {}, el('i', { className: `dot part-${part}` }), w.part[part], el('b', { textContent: `${ml} ml${share}` }));
    })),
    d.brew && el('p', { className: 'note', textContent: w.dose(d.brew.dose, L.brewTaste(d.brew, labDials).water) }),
    el('p', { className: 'note', textContent: w.guideNote }),
    d.profile && el('p', { className: 'note', textContent: hasMilk ? w.profileNote : w.profileNoteNoMilk }),
    reviewing && !cafe.ownerConfirmed ? el('p', { className: 'confirm', textContent: `${w.confirm}: ${d.source}` }) : null,
  );

  $('tip').replaceChildren(el('strong', { textContent: w.guide }), ` ${t(d.tip)}`);
  $('beansJump').textContent = w.openBeans;
  $('labJump').textContent = w.openLab;
}

let inlineBrewKey = null;
function renderInlineBrew(box, brew, w) {
  const k = `${drink().id}:${lang}`;
  if (inlineBrewKey !== k || !box.childElementCount) {
    inlineBrewKey = k;
    const ends = { ratio: w.ratioEnds, grind: w.grindEnds, temp: w.tempEnds, time: w.timeEnds };
    box.replaceChildren(
      el('div', { className: 'inside-head' },
        el('h3', { className: 'section-eyebrow', textContent: w.brew }),
        el('button', { type: 'button', className: 'reset', textContent: w.reset, onclick: () => { labDials = L.defaultDials(brew); activePreset = 'sweet'; store.set(key('labDials'), labDials); render(); } })),
      el('div', { className: 'lab-dials' }, ...['ratio', 'grind', 'temp', 'time'].map((name) => {
        const dial = brew[name];
        const input = el('input', { type: 'range', min: dial.min, max: dial.max, step: dial.step, data: { dial: name }, attrs: { 'aria-label': w[name] } });
        input.addEventListener('input', () => {
          labDials = { ...labDials, [name]: Number(input.value) };
          activePreset = detectPreset(labDials);
          store.set(key('labDials'), labDials);
          updateDialGroup(box, brew, w);
          renderDrinkCard();
          renderExpert();
        });
        return el('div', { className: 'dial lab-dial' },
          el('span', { className: 'dial-name', textContent: w[name] }),
          el('output', { className: 'dial-value' }),
          input,
          el('span', { className: 'dial-ends', attrs: { 'aria-hidden': 'true' } }, el('small', { textContent: ends[name][0] }), el('small', { textContent: ends[name][1] })));
      })),
      el('p', { className: 'lab-fix inline-taste', id: 'inlineTaste' }),
    );
  }
  updateDialGroup(box, brew, w);
  const taste = L.brewTaste(brew, labDials);
  const line = $('inlineTaste');
  if (line) line.textContent = `${w.taste[`${taste.x}-${taste.y}`]} — ${taste.x === 'balanced' ? w.fix[taste.y] : w.fix[taste.x]}`;
}

function keepFocus(box, rebuild) {
  const buttons = () => [...box.querySelectorAll('button')];
  const active = document.activeElement, at = box.contains(active) ? buttons().indexOf(active) : -1;
  const wasSlider = active?.type === 'range' && box.contains(active);
  rebuild();
  if (wasSlider) active.focus({ preventScroll: true });
  else if (at >= 0) buttons()[at]?.focus({ preventScroll: true });
}

// ---------- VIEW 2: TASTE & BEANS ----------

function renderTaste() {
  const w = ui();
  $('tasteHead').textContent = w.tasteHead;
  $('tasteSub').textContent = w.tasteSub;

  const tabs = [
    cafe.beans.length > 0 && ['beans', w.tasteTabs.beans],
    ['lab', w.tasteTabs.lab],
    ['brewing', w.tasteTabs.brewing],
  ].filter(Boolean);
  if (!tabs.some(([id]) => id === tasteTab)) tasteTab = tabs[0][0];

  $('tasteTabs').replaceChildren(...tabs.map(([id, label]) => el('button', {
    type: 'button',
    className: 'subtab',
    attrs: { role: 'tab', 'aria-selected': tasteTab === id },
    onclick: () => {
      tasteTab = id;
      store.set(key('tasteTab'), tasteTab);
      history.replaceState(null, '', `#taste/${tasteTab}`);
      renderTaste();
    },
  }, label)));

  $('paneBeans').hidden = tasteTab !== 'beans';
  $('paneLab').hidden = tasteTab !== 'lab';
  $('paneBrewing').hidden = tasteTab !== 'brewing';

  if (tasteTab === 'beans') renderBeansPane();
  else if (tasteTab === 'lab') renderLabPane();
  else renderBrewingPane();
}

function renderBeansPane() {
  const w = ui(), other = cafe.languages.find((l) => l !== lang);
  const vibes = ['all', 'fruity', 'sweet', 'rich'];
  const filtered = beanVibe === 'all' ? cafe.beans : cafe.beans.filter((b) => (b.vibes ?? []).includes(beanVibe));
  // If previously expanded bean is hidden by the new filter, collapse cleanly to first match
  if (openBean && !filtered.some((b) => b.id === openBean)) {
    openBean = filtered[0]?.id ?? null;
    store.set(key('openBean'), openBean);
  }

  const filterBar = el('div', { className: 'vibe-bar', attrs: { role: 'group', 'aria-label': w.notes } },
    ...vibes.map((v) => el('button', {
      type: 'button',
      className: 'vibe-chip',
      attrs: { 'aria-pressed': beanVibe === v },
      onclick: () => { beanVibe = v; store.set(key('beanVibe'), beanVibe); renderBeansPane(); },
    }, w.vibes[v])));

  const cards = el('div', { className: 'jar-grid' }, ...filtered.map((b) => {
    const isOpen = openBean === b.id;
    const primaryNotes = t(b.notes).slice(0, 3);
    const tint = (b.vibes ?? []).includes('fruity') ? 'fruity' : (b.vibes ?? []).includes('rich') ? 'rich' : 'sweet';
    const showBadge = b.badge && (!b.badgeUnconfirmed || cafe.ownerConfirmed || reviewing);
    const metaRows = [
      b.region && [w.beanFields.region, b.region],
      b.producer && [w.beanFields.producer, b.producer],
      b.altitude && [w.beanFields.altitude, b.altitude],
      b.variety && [w.beanFields.variety, b.variety],
      b.brewWith?.length && [w.beanFields.brewWith, b.brewWith.map((id) => t(L.byId(cafe, id)?.name) || id).join(', ')],
    ].filter(Boolean);

    return el('article', { className: `jar-card jar-${tint}`, data: { open: isOpen } },
      el('button', {
        type: 'button',
        className: 'jar-head',
        attrs: { 'aria-expanded': isOpen },
        onclick: () => { openBean = isOpen ? null : b.id; store.set(key('openBean'), openBean); renderBeansPane(); },
      },
      el('span', { className: 'jar-icon', attrs: { 'aria-hidden': 'true' } }, icon('jar')),
      el('div', { className: 'jar-meta' },
        el('div', { className: 'jar-top' },
          el('h3', { textContent: t(b.origin) }),
          showBadge && el('span', { className: 'jar-badge', textContent: t(b.badge) })),
        el('p', { className: 'jar-farm', textContent: b.farm }),
        el('ul', { className: 'jar-notes' }, ...primaryNotes.map((n) => el('li', { textContent: n })))),
      el('i', { className: 'jar-chev', attrs: { 'aria-hidden': 'true' } })),
      el('div', { className: 'jar-body', attrs: { 'aria-hidden': !isOpen } },
        el('div', { className: 'jar-body-inner' },
          el('p', { className: 'jar-specs', textContent: [t(b.process), b.roast && t(b.roast)].filter(Boolean).join(' · ') }),
          el('p', { className: 'jar-text', textContent: t(b.text) }),
          metaRows.length > 0 && el('dl', { className: 'bean-dl' }, ...metaRows.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })])),
          reviewing && !b.ownerConfirmed ? el('p', { className: 'confirm', textContent: w.confirm }) : null,
          el('button', {
            type: 'button',
            className: 'barista-btn',
            onclick: () => showBaristaCard(b, other),
          }, icon('card'), w.showBarista))),
    );
  }));

  fill($('paneBeans'), filterBar, cards, el('p', { className: 'quiet-note', textContent: w.beansRotating }));
}

function showBaristaCard(bean, other) {
  const w = ui();
  $('baristaPrompt').textContent = w.baristaPrompt;
  $('baristaOrigin').textContent = `${t(bean.origin)} — ${bean.farm}`;
  $('baristaAlt').textContent = other ? `${bean.origin[other]} · ${bean.process[other]}` : '';
  $('baristaAlt').lang = other ?? lang;
  $('baristaMeta').textContent = [t(bean.process), bean.roast && t(bean.roast)].filter(Boolean).join(' · ');
  $('baristaNotes').replaceChildren(...t(bean.notes).map((n) => el('li', { textContent: n })));
  $('baristaClose').textContent = w.close;
  $('baristaSheet').showModal();
}

const showDial = {
  ratio: (v) => `1:${v}`, temp: (v) => `${v}°C`, time: (v) => L.clock(v),
  grind: (v, w, dial) => w.grinds[Math.round(((v - dial.min) / (dial.max - dial.min)) * (w.grinds.length - 1))],
};

const PRESETS = {
  sour: { ratio: 16.5, grind: 5, temp: 84, time: 105 },
  bitter: { ratio: 14, grind: 1, temp: 97, time: 255 },
};
function detectPreset(dials) {
  const eq = (a, b) => ['ratio', 'grind', 'temp', 'time'].every((k) => a[k] === b[k]);
  if (eq(dials, PRESETS.sour)) return 'sour';
  if (eq(dials, PRESETS.bitter)) return 'bitter';
  if (labBrew && eq(dials, L.defaultDials(labBrew))) return 'sweet';
  return null;
}

function updateDialGroup(box, brew, w) {
  for (const input of box.querySelectorAll('input[data-dial]')) {
    const name = input.dataset.dial, dial = brew[name], v = labDials[name];
    input.value = v;
    input.style.setProperty('--at', (v - dial.min) / (dial.max - dial.min));
    const text = showDial[name](v, w, dial);
    input.setAttribute('aria-valuetext', text);
    input.closest('.dial').querySelector('output').textContent = text;
  }
}

let labLang = null;
function renderLabPane() {
  const w = ui(), box = $('paneLab');
  if (labLang !== lang || !box.childElementCount) {
    labLang = lang;
    const presetDefs = [
      ['sour', w.presets.sour, PRESETS.sour],
      ['sweet', w.presets.sweet, L.defaultDials(labBrew)],
      ['bitter', w.presets.bitter, PRESETS.bitter],
    ];
    const ends = { ratio: w.ratioEnds, grind: w.grindEnds, temp: w.tempEnds, time: w.timeEnds };

    box.replaceChildren(
      el('div', { className: 'lab-result', id: 'labResult' },
        el('div', { className: 'lab-result-head' },
          el('div', {},
            el('h3', { className: 'lab-taste-name', id: 'labTasteName' }),
            el('p', { className: 'lab-dose', id: 'labDose' })),
          el('button', { type: 'button', className: 'reset', textContent: w.reset, onclick: () => { labDials = L.defaultDials(labBrew); activePreset = 'sweet'; store.set(key('labDials'), labDials); updateLabState(); } })),
        el('div', { className: 'lab-scales' },
          el('div', { className: 'lab-scale' },
            el('div', { className: 'lab-scale-labels' }, el('span', { textContent: w.axis.under }), el('strong', { textContent: w.axis.sweet }), el('span', { textContent: w.axis.over })),
            el('div', { className: 'lab-meter', id: 'meterExt' }, el('i', { className: 'meter-sweet' }), el('i', { className: 'meter-dot' }))),
          el('div', { className: 'lab-scale' },
            el('div', { className: 'lab-scale-labels' }, el('span', { textContent: w.axis.light }), el('span', { textContent: w.axis.strong })),
            el('div', { className: 'lab-meter', id: 'meterStr' }, el('i', { className: 'meter-sweet' }), el('i', { className: 'meter-dot' })))),
        el('p', { className: 'lab-fix', id: 'labFix' })),

      el('div', { className: 'lab-presets' },
        el('span', { className: 'section-eyebrow', textContent: w.presetsTitle }),
        el('div', { className: 'preset-row', id: 'presetRow' }, ...presetDefs.map(([id, label, vals]) => el('button', {
          type: 'button', className: 'preset-btn', data: { preset: id }, attrs: { 'aria-pressed': activePreset === id },
          onclick: () => { labDials = { ...vals }; activePreset = id; store.set(key('labDials'), labDials); updateLabState(); },
        }, label)))),

      el('div', { className: 'lab-dials' }, ...['ratio', 'grind', 'temp', 'time'].map((name) => {
        const dial = labBrew[name];
        const input = el('input', { type: 'range', min: dial.min, max: dial.max, step: dial.step, data: { dial: name }, attrs: { 'aria-label': w[name] } });
        input.addEventListener('input', () => {
          labDials = { ...labDials, [name]: Number(input.value) };
          activePreset = detectPreset(labDials);
          store.set(key('labDials'), labDials);
          updateLabState();
        });
        // Use <div> instead of <label> wrapping ends/output so screen readers announce clean aria-label + aria-valuetext without duplicate text
        return el('div', { className: 'dial lab-dial' },
          el('span', { className: 'dial-name', textContent: w[name] }),
          el('output', { className: 'dial-value' }),
          input,
          el('span', { className: 'dial-ends', attrs: { 'aria-hidden': 'true' } }, el('small', { textContent: ends[name][0] }), el('small', { textContent: ends[name][1] })));
      })),

      el('p', { className: 'quiet-note', textContent: w.labNote }),

      el('section', { className: 'meet-bean' },
        el('h3', { className: 'subhead', textContent: w.meetBeanTitle }),
        el('p', { className: 'meet-sub', textContent: w.meetBeanSub }),
        el('div', { className: 'meet-group' },
          el('span', { className: 'section-eyebrow', textContent: w.roastTitle }),
          el('div', { className: 'segments', id: 'roastSeg' }, ...w.roasts.map((r) => el('button', {
            type: 'button', data: { id: r.id }, attrs: { 'aria-pressed': roastPick === r.id },
            onclick: () => { roastPick = r.id; updateMeetBean(); },
          }, r.name))),
          el('div', { className: 'meet-card', id: 'roastCard' })),
        el('div', { className: 'meet-group' },
          el('span', { className: 'section-eyebrow', textContent: w.processTitle }),
          el('div', { className: 'segments', id: 'procSeg' }, ...w.processes.map((pr) => el('button', {
            type: 'button', data: { id: pr.id }, attrs: { 'aria-pressed': processPick === pr.id },
            onclick: () => { processPick = pr.id; updateMeetBean(); },
          }, pr.name))),
          el('div', { className: 'meet-card', id: 'procCard' }))),
    );
  }
  updateLabState();
  updateMeetBean();
}

function updateLabState() {
  const w = ui(), box = $('paneLab'), taste = L.brewTaste(labBrew, labDials);
  updateDialGroup(box, labBrew, w);
  $('presetRow')?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.preset === activePreset));
  const sweet = taste.x === 'balanced' && taste.y === 'medium';
  $('labResult').dataset.zone = sweet ? 'sweet' : taste.x;
  $('labTasteName').textContent = w.taste[`${taste.x}-${taste.y}`];
  $('labFix').textContent = taste.x === 'balanced' ? w.fix[taste.y] : w.fix[taste.x];
  $('labDose').textContent = w.dose(labBrew.dose, taste.water);
  $('meterExt').style.setProperty('--pos', `${50 + taste.extraction * 44}%`);
  $('meterStr').style.setProperty('--pos', `${50 + taste.strength * 44}%`);
}

function updateMeetBean() {
  const w = ui();
  const r = w.roasts.find((x) => x.id === roastPick) ?? w.roasts[0];
  const pr = w.processes.find((x) => x.id === processPick) ?? w.processes[0];
  $('roastSeg')?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === roastPick));
  $('procSeg')?.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === processPick));
  fill($('roastCard'), el('strong', { textContent: r.feel }), el('p', { textContent: r.text }));
  fill($('procCard'), el('strong', { textContent: pr.feel }), el('p', { textContent: pr.text }));
}

function renderBrewingPane() {
  const w = ui();
  const methodIcon = { 'pour-over': 'brewed', espresso: 'black', milk: 'milk', aeropress: 'aeropress' };
  // Consistent single-open accordion matching Beans
  fill($('paneBrewing'),
    el('p', { className: 'brew-intro', textContent: w.brewingIntro }),
    el('div', { className: 'method-list' }, ...w.methods.map((m) => {
      const isOpen = openMethod === m.id;
      return el('article', { className: 'method-card', data: { open: isOpen } },
        el('button', {
          type: 'button',
          className: 'method-btn',
          attrs: { 'aria-expanded': isOpen },
          onclick: () => { openMethod = isOpen ? null : m.id; renderBrewingPane(); },
        },
        el('span', { className: 'method-ico', attrs: { 'aria-hidden': 'true' } }, icon(methodIcon[m.id] ?? 'brewed')),
        el('div', { className: 'method-head' },
          el('strong', { textContent: m.name }),
          el('span', { className: m.general ? 'method-tag is-guide' : 'method-tag', textContent: m.tag })),
        el('i', { className: 'jar-chev', attrs: { 'aria-hidden': 'true' } })),
        el('div', { className: 'jar-body', attrs: { 'aria-hidden': !isOpen } },
          el('div', { className: 'method-body' },
            el('p', {}, el('b', { textContent: `${w.howItWorks}: ` }), m.how),
            el('p', {}, el('b', { textContent: `${w.inTheCup}: ` }), m.cup))));
    })));
}

// ---------- VIEW 3: CAFÉ GUIDE ----------

function renderCafe() {
  const w = ui(), s = cafe.store ?? {}, { instagram, maps, website } = cafe.links;
  const link = (href, name, text) => (href ? el('a', { className: `link link-${name}`, href, target: '_blank', rel: 'noopener' }, icon(name === 'website' ? 'globe' : name), text) : null);
  const reviewHref = cafe.review?.googlePlaceId
    ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(cafe.review.googlePlaceId)}`
    : null;
  const visibleDiscover = (s.discover ?? []).filter((item) => !item.unconfirmed || cafe.ownerConfirmed || reviewing);

  fill($('cafeGuide'),
    el('header', { className: 'cafe-hero' },
      el('p', { className: 'cafe-mark', textContent: cafe.name }),
      el('h2', { className: 'editorial-title', textContent: t(s.headline) || t(cafe.story) }),
      s.lead && el('p', { className: 'cafe-lead', textContent: t(s.lead) })),

    (s.address || s.hours) && el('section', { className: 'cafe-block' },
      el('h3', { className: 'section-eyebrow', textContent: w.cafeHours }),
      el('div', { className: 'paper-card hours-card' },
        s.address && el('p', { className: 'hours-row' }, icon('location'), el('span', { textContent: t(s.address) })),
        s.hours && el('p', { className: 'hours-row' }, icon('clock'), el('span', { textContent: t(s.hours) })))),

    s.behind?.length && el('section', { className: 'cafe-block' },
      el('h3', { className: 'section-eyebrow', textContent: w.cafeBehind }),
      el('div', { className: 'cafe-cards' }, ...s.behind.map((item) => el('article', { className: 'paper-card' },
        el('h4', { textContent: t(item.title) }),
        el('p', { textContent: t(item.text) }))))),

    s.howToOrder?.length && el('section', { className: 'cafe-block' },
      el('h3', { className: 'section-eyebrow', textContent: w.cafeOrder }),
      el('ul', { className: 'order-list' }, ...s.howToOrder.map((line) => el('li', { textContent: t(line) })))),

    visibleDiscover.length > 0 && el('section', { className: 'cafe-block' },
      el('h3', { className: 'section-eyebrow', textContent: w.cafeDiscover }),
      el('div', { className: 'cafe-cards' }, ...visibleDiscover.map((item) => el('article', { className: 'paper-card' },
        el('h4', { textContent: t(item.title) }),
        el('p', { textContent: t(item.text) }),
        item.unconfirmed && reviewing ? el('p', { className: 'confirm', textContent: w.confirm }) : null)))),

    el('section', { className: 'cafe-block cafe-visit' },
      el('h3', { className: 'section-eyebrow', textContent: w.cafeVisit }),
      el('div', { className: 'links' },
        link(maps, 'location', w.location),
        link(instagram, 'instagram', w.instagram),
        link(website, 'website', w.website),
        el('button', { type: 'button', className: 'link link-share', onclick: share }, icon('share'), w.share)),
      reviewHref && el('a', { className: 'review-link', href: reviewHref, target: '_blank', rel: 'noopener' }, icon('star'), w.reviewGo),
      el('p', { className: 'credit', textContent: t(cafe.credit) })),
  );
}

function renderFooter() {
  $('story').textContent = t(cafe.story);
  $('credit').textContent = t(cafe.credit);
}

// ---------- share & gentle review prompt ----------

async function share() {
  const url = location.href, title = `${cafe.logo} ${t(cafe.appTitle)}`;
  try {
    if (navigator.share) await navigator.share({ title, text: ui().shareText(t(drink().name), cafe.name), url });
    else { await navigator.clipboard.writeText(url); toast(ui().copied); }
  } catch { /* closed share sheet */ }
}

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  $('toast').classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('is-on'), 2400);
}

function tapped() {
  user.taps++;
  store.set(key('user'), user);
  setTimeout(renderReviewCard, 900);
}

function renderReviewCard() {
  const card = $('reviewCard');
  const show = !stage?.playing && L.shouldAskReview(cafe.review, user, Date.now());
  card.hidden = !show;
  if (!show) return;
  const w = ui();
  $('reviewTitle').textContent = w.reviewTitle;
  $('reviewText').textContent = w.reviewText(cafe.name);
  $('reviewGo').textContent = w.reviewGo;
  $('reviewLater').textContent = w.later;
}

function setUpReview() {
  $('reviewGo').href = `https://search.google.com/local/writereview?placeid=${encodeURIComponent(cafe.review?.googlePlaceId ?? '')}`;
  $('reviewGo').addEventListener('click', () => {
    user.reviewed = true;
    store.set(key('user'), user);
    $('reviewCard').hidden = true;
  });
  $('reviewLater').addEventListener('click', () => {
    user.laterAt = Date.now();
    store.set(key('user'), user);
    $('reviewCard').hidden = true;
  });
}

start().catch((error) => {
  console.error(error);
  const w = strings[(navigator.language ?? 'en').startsWith('ja') ? 'ja' : 'en'];
  document.documentElement.lang = w === strings.ja ? 'ja' : 'en';
  $('app').removeAttribute('aria-busy');
  $('app').replaceChildren(el('div', { className: 'load-error' }, el('p', { textContent: w.loadError }), el('button', { type: 'button', textContent: w.retry, onclick: () => location.reload() })));
});
