// Pure drink logic. No DOM here, so it can be tested with `npm test`.

/** The order parts sit in the glass, bottom to top. */
export const PART_ORDER = ['chocolate', 'water', 'tonic', 'coffee', 'milk', 'espresso', 'foam'];

export const drinkSide = (d) => d.side ?? (d.served ? 'both' : 'expert');

export const byId = (cafe, id) => cafe.drinks.find((d) => d.id === id);

const inGroup = (cafe, group) => cafe.drinks.filter((d) => d.group === group);

/** The stops on the milk scale: one per real drink, least milk first. */
export function milkStops(cafe, group) {
  return inGroup(cafe, group)
    .filter((d) => d.controls.milkStop != null && !d.controls.addIn)
    .sort((a, b) => a.controls.milkStop - b.controls.milkStop);
}

/** Add-ins offered in a group, in menu order. */
export function addIns(cafe, group) {
  return inGroup(cafe, group).map((d) => d.controls.addIn).filter(Boolean);
}

/** State for a drink picked directly from its tile. */
export function pick(cafe, id) {
  const d = byId(cafe, id) ?? byId(cafe, cafe.defaultDrink) ?? cafe.drinks[0];
  return {
    drink: d.id,
    group: d.group,
    shots: d.controls.shots ?? null,
    addIn: d.controls.addIn ?? null,
    milkStop: d.controls.milkStop ?? null,
    texture: d.controls.texture ?? null,
  };
}

const nearest = (list, stop) =>
  list.reduce((best, d) => {
    const gap = Math.abs(d.controls.milkStop - stop);
    const bestGap = Math.abs(best.controls.milkStop - stop);
    // On a tie, go to the milkier drink.
    return gap < bestGap || (gap === bestGap && d.controls.milkStop > best.controls.milkStop) ? d : best;
  });

/** Move one control. Every result is a real drink. */
export function change(cafe, state, control, value) {
  const group = inGroup(cafe, state.group);
  const stops = milkStops(cafe, state.group);

  switch (control) {
    case 'shots': {
      // With nothing added, single and double are two different drinks.
      const plain = !state.addIn && !stops.length && group.find((d) => !d.controls.addIn && d.controls.shots === value);
      return plain ? pick(cafe, plain.id) : { ...state, shots: value };
    }
    case 'addIn': {
      const turningOn = state.addIn !== value;
      if (turningOn) {
        const d = group.find((x) => x.controls.addIn === value);
        return d ? { ...pick(cafe, d.id), shots: state.shots ?? d.controls.shots } : state;
      }
      if (stops.length) return { ...pick(cafe, nearest(stops, state.milkStop).id), shots: state.shots };
      const plain = group.filter((d) => !d.controls.addIn);
      const match = plain.find((d) => d.controls.shots === state.shots) ?? plain[0];
      return match ? pick(cafe, match.id) : state;
    }
    case 'milkStop': {
      const d = stops.find((x) => x.controls.milkStop === value);
      return d ? pick(cafe, d.id) : state;
    }
    case 'texture': {
      if (state.texture === value) return state;
      const matches = stops.filter((d) => d.controls.texture === value);
      return matches.length ? pick(cafe, nearest(matches, state.milkStop).id) : state;
    }
    default:
      return state;
  }
}

/**
 * What is in the cup, in ml, for a number of shots.
 * "scale": everything grows together (a double cortado is twice the drink).
 * "fill": the cup stays the same size, so more espresso means less of the rest.
 */
export function amounts(drink, shots) {
  const parts = { ...drink.parts };
  const base = drink.controls?.shots;
  if (!base || !shots || shots === base || !parts.espresso) return parts;

  if (drink.onShots === 'fill') {
    const espresso = Math.round((parts.espresso * shots) / base);
    const filler = Object.keys(parts).filter((p) => p !== 'espresso').sort((a, b) => parts[b] - parts[a])[0];
    parts[filler] = Math.max(0, parts[filler] - (espresso - parts.espresso));
    parts.espresso = espresso;
    return parts;
  }
  for (const p of Object.keys(parts)) parts[p] = Math.round((parts[p] * shots) / base);
  return parts;
}

export const total = (parts) => Object.values(parts).reduce((sum, ml) => sum + ml, 0);

/** Parts as a bottom-to-top list with each one's share of the drink. */
export function layers(parts) {
  const sum = total(parts) || 1;
  return PART_ORDER.filter((p) => parts[p] > 0).map((part) => ({ part, ml: parts[part], share: parts[part] / sum }));
}

export const defaultDials = (brew) =>
  Object.fromEntries(['ratio', 'grind', 'temp', 'time'].map((k) => [k, brew[k].default]));

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const offset = (dial, v) => {
  const span = v >= dial.default ? dial.max - dial.default : dial.default - dial.min;
  return span ? (v - dial.default) / span : 0;
};

/**
 * Where a brew lands, as a guide rather than a measurement.
 * extraction: -1 sour/under, +1 bitter/over. strength: -1 light, +1 strong.
 * Finer grind, hotter water and more time all extract more; less water is stronger.
 */
export function brewTaste(brew, dials) {
  const extraction = clamp(
    -0.5 * offset(brew.grind, dials.grind) + 0.35 * offset(brew.temp, dials.temp) + 0.45 * offset(brew.time, dials.time),
    -1, 1,
  );
  const strength = clamp(-0.85 * offset(brew.ratio, dials.ratio) + 0.2 * extraction, -1, 1);
  const x = extraction < -0.22 ? 'under' : extraction > 0.22 ? 'over' : 'balanced';
  const y = strength < -0.3 ? 'light' : strength > 0.3 ? 'strong' : 'medium';
  return { extraction, strength, x, y, water: Math.round(brew.dose * dials.ratio) };
}

export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/** Ask for a review only after real use, and not again too soon. */
export function shouldAskReview(rules, user, now) {
  if (!rules?.googlePlaceId || user.reviewed) return false;
  if (user.laterAt && now - user.laterAt < rules.waitDaysAfterLater * 864e5) return false;
  return user.taps >= rules.minTaps && now - user.since >= rules.minSeconds * 1000;
}

/** ?cafe=name loads cafes/name.json. Anything unusual falls back to cafe.json. */
export function cafeFile(search) {
  const name = new URLSearchParams(search).get('cafe');
  return name && /^[a-z0-9-]{1,40}$/.test(name) ? `cafes/${name}.json` : 'cafe.json';
}

/** Build a clean share URL that keeps ?cafe= (if any) and hash, but drops ?side and ?review. */
export function shareUrl({ origin, pathname, search = '', hash = '' }) {
  const cafeParam = new URLSearchParams(search).get('cafe');
  const qs = cafeParam && /^[a-z0-9-]{1,40}$/.test(cafeParam) ? `?cafe=${cafeParam}` : '';
  return `${origin}${pathname}${qs}${hash}`;
}

/** Resolve a URL hash into a valid destination + normalized canonical hash. */
export function resolveHash(cafe, raw) {
  const clean = (raw ?? '').replace(/^#/, '');
  const fallback = byId(cafe, cafe.defaultDrink) ?? cafe.drinks[0];
  if (!clean) return { view: 'drinks', drink: fallback.id, scope: fallback.served ? 'menu' : 'guide', valid: true, canonical: `#${fallback.id}` };
  if (clean === 'cafe') return { view: 'cafe', valid: true, canonical: '#cafe' };
  if (clean === 'taste' || clean.startsWith('taste/')) {
    const sub = clean.split('/')[1];
    if (!sub) return { view: 'taste', tasteTab: 'beans', side: 'expert', valid: true, canonical: '#taste/beans' };
    if (['beans', 'lab', 'brewing'].includes(sub)) return { view: 'taste', tasteTab: sub, side: 'expert', valid: true, canonical: `#taste/${sub}` };
    return { view: 'taste', tasteTab: 'beans', side: 'expert', valid: false, canonical: '#taste/beans' };
  }
  const found = byId(cafe, clean);
  if (found) {
    return {
      view: 'drinks',
      drink: found.id,
      scope: found.served ? 'menu' : 'guide',
      side: null,
      valid: true,
      canonical: `#${found.id}`,
    };
  }
  return { view: 'drinks', drink: fallback.id, scope: fallback.served ? 'menu' : 'guide', valid: false, canonical: `#${fallback.id}` };
}
