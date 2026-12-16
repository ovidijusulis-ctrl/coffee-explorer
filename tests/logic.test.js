import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import * as L from '../js/logic.js';

const load = (f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url)));
const files = ['cafe.json', ...readdirSync(new URL('../cafes/', import.meta.url)).filter((f) => f.endsWith('.json')).map((f) => `cafes/${f}`)];
const cafe = load('cafe.json');
const go = (id, ...moves) => moves.reduce((s, [c, v]) => L.change(cafe, s, c, v), L.pick(cafe, id));

for (const file of files) {
  test(`${file}: complete in every language, and every drink is usable`, () => {
    const c = load(file);
    const hasText = (t, where) => c.languages.forEach((l) => assert.ok(t?.[l], `${where} is missing ${l}`));
    assert.equal(new Set(c.drinks.map((d) => d.id)).size, c.drinks.length, 'duplicate drink id');
    assert.ok(L.byId(c, c.defaultDrink));
    c.groups.forEach((g) => { hasText(g.name, g.id); assert.ok(c.drinks.some((d) => d.group === g.id), `${g.id} is empty`); });
    for (const d of c.drinks) {
      ['name', 'line', 'tip'].forEach((k) => hasText(d[k], `${d.id}.${k}`));
      assert.ok(c.groups.some((g) => g.id === d.group), `${d.id} has an unknown group`);
      assert.equal(typeof d.served, 'boolean');
      assert.ok(Object.keys(d.parts).every((p) => L.PART_ORDER.includes(p)), `${d.id} has an unknown part`);
      for (const shots of [1, 2]) {
        const parts = L.amounts(d, shots);
        assert.ok(Object.values(parts).every((ml) => ml >= 0), `${d.id} goes negative`);
        assert.ok(Math.abs(L.layers(parts).reduce((s, l) => s + l.share, 0) - 1) < 1e-9);
      }
      if (d.brew) {
        const t = L.brewTaste(d.brew, L.defaultDials(d.brew));
        assert.deepEqual([t.x, t.y], ['balanced', 'medium'], `${d.id} defaults should taste balanced`);
      }
    }
    assert.ok(c.sides?.default && ['simple', 'expert'].includes(c.sides.default), `${file}: sides.default missing`);
    assert.ok(Array.isArray(c.sides?.simple?.views) && Array.isArray(c.sides?.expert?.views), `${file}: sides views missing`);
    c.beans.forEach((b) => {
      ['origin', 'process', 'notes', 'text'].forEach((k) => hasText(b[k], `${b.id}.${k}`));
      assert.ok('region' in b && 'producer' in b && 'altitude' in b && 'variety' in b && Array.isArray(b.brewWith), `${b.id}: structured bean fields missing`);
    });
  });
}

test('the eleven active drinks, and served drinks include pour-over', () => {
  assert.equal(cafe.drinks.length, 11);
  assert.deepEqual(cafe.drinks.filter((d) => d.served).map((d) => d.id), ['espresso', 'americano', 'espresso-tonic', 'cortado', 'latte', 'mocha', 'pour-over']);
});

test('espresso controls land on real drinks', () => {
  assert.equal(go('espresso', ['shots', 2]).drink, 'doppio');
  assert.equal(go('doppio', ['shots', 1]).drink, 'espresso');
  assert.equal(go('espresso', ['addIn', 'hotWater']).drink, 'americano');
  assert.equal(go('espresso', ['addIn', 'hotWater']).shots, 1, 'adding water keeps the shots you chose');
  assert.equal(go('espresso', ['addIn', 'hotWater'], ['addIn', 'tonic']).drink, 'espresso-tonic');
  assert.equal(go('americano', ['addIn', 'hotWater']).drink, 'doppio');
  assert.equal(go('americano', ['shots', 1]).drink, 'americano');
});

test('the milk scale runs least to most and every stop is a real drink', () => {
  const stops = L.milkStops(cafe, 'milk');
  assert.deepEqual(stops.map((d) => d.id), ['macchiato', 'cortado', 'flat-white', 'cappuccino', 'latte']);
  stops.forEach((d) => assert.equal(go('latte', ['milkStop', d.controls.milkStop]).drink, d.id));
});

test('texture and chocolate move to the nearest real drink', () => {
  assert.equal(go('latte', ['texture', 'foam']).drink, 'cappuccino');
  assert.equal(go('cappuccino', ['texture', 'silky']).drink, 'latte');
  assert.equal(go('cortado', ['texture', 'foam']).drink, 'macchiato');
  assert.equal(go('macchiato', ['texture', 'silky']).drink, 'cortado');
  assert.equal(go('flat-white', ['texture', 'foam']).drink, 'cappuccino');
  assert.equal(go('flat-white', ['addIn', 'chocolate']).drink, 'mocha');
  assert.equal(go('mocha', ['addIn', 'chocolate']).drink, 'latte');
  assert.equal(go('mocha', ['milkStop', 1]).drink, 'cortado');
});

test('no sequence of controls can reach a broken state', () => {
  const moves = [['shots', 1], ['shots', 2], ['addIn', 'hotWater'], ['addIn', 'tonic'], ['addIn', 'chocolate'], ['texture', 'foam'], ['texture', 'silky'], ...[0, 1, 2, 3, 4].map((n) => ['milkStop', n])];
  const seen = new Set();
  const queue = cafe.drinks.map((d) => L.pick(cafe, d.id));
  while (queue.length) {
    const s = queue.pop();
    const key = JSON.stringify(s);
    if (seen.has(key)) continue;
    seen.add(key);
    const d = L.byId(cafe, s.drink);
    assert.equal(d.group, s.group);
    assert.equal(d.controls.addIn ?? null, s.addIn);
    assert.equal(d.controls.milkStop ?? null, s.milkStop);
    moves.forEach(([c, v]) => queue.push(L.change(cafe, s, c, v)));
  }
  assert.ok(seen.size > 12 && seen.size < 60);
});

test('shots change the amounts sensibly', () => {
  const ml = (id, n) => L.amounts(L.byId(cafe, id), n);
  assert.deepEqual(ml('latte', 2), { milk: 156, espresso: 60, foam: 24 }, 'same cup, less milk');
  assert.deepEqual(ml('mocha', 1), { chocolate: 48, milk: 138, espresso: 30, foam: 24 }, 'consistent 30 ml single');
  assert.deepEqual(ml('cappuccino', 1), { milk: 30, espresso: 30, foam: 30 }, 'equal thirds on single too');
  assert.deepEqual(ml('cortado', 2), { milk: 60, espresso: 60 });
  assert.deepEqual(ml('americano', 1), { water: 90, espresso: 30 });
  assert.equal(L.total(ml('flat-white', 1)), 150);
});

test('brewing moves the taste the right way', () => {
  const { brew } = L.byId(cafe, 'pour-over');
  const at = (o) => L.brewTaste(brew, { ...L.defaultDials(brew), ...o });
  assert.equal(at({}).water, 240);
  assert.equal(at({ grind: 5, temp: 80 }).x, 'under');
  assert.equal(at({ grind: 1, time: 270 }).x, 'over');
  assert.equal(at({ ratio: 13 }).y, 'strong');
  assert.equal(at({ ratio: 19 }).y, 'light');
  assert.equal(L.clock(165), '2:45');
});

test('review prompt timing', () => {
  const r = cafe.review, t0 = 1e12, u = (o) => ({ taps: 3, since: t0, ...o });
  assert.equal(L.shouldAskReview(r, u(), t0 + 30000), true);
  assert.equal(L.shouldAskReview(r, u(), t0 + 29999), false);
  assert.equal(L.shouldAskReview(r, u({ taps: 2 }), t0 + 60000), false);
  assert.equal(L.shouldAskReview(r, u({ reviewed: true }), t0 + 60000), false);
  assert.equal(L.shouldAskReview(r, u({ laterAt: t0 }), t0 + 13 * 864e5), false);
  assert.equal(L.shouldAskReview(r, u({ laterAt: t0 }), t0 + 15 * 864e5), true);
  assert.equal(L.shouldAskReview({ googlePlaceId: null }, u(), t0 + 60000), false);
});

test('only safe café names are loaded', () => {
  assert.equal(L.cafeFile(''), 'cafe.json');
  assert.equal(L.cafeFile('?cafe=example'), 'cafes/example.json');
  for (const bad of ['../secret', 'https://x.y/z', 'a/b', 'A', '']) assert.equal(L.cafeFile(`?cafe=${encodeURIComponent(bad)}`), 'cafe.json');
});

test('deep links resolve served, guide, taste, and invalid hashes cleanly', () => {
  assert.deepEqual(L.resolveHash(cafe, '#latte'), { view: 'drinks', drink: 'latte', scope: 'menu', side: null, valid: true, canonical: '#latte' });
  assert.deepEqual(L.resolveHash(cafe, '#doppio'), { view: 'drinks', drink: 'doppio', scope: 'guide', side: null, valid: true, canonical: '#doppio' });
  assert.deepEqual(L.resolveHash(cafe, '#nonsense-drink'), { view: 'drinks', drink: 'latte', scope: 'menu', valid: false, canonical: '#latte' });
  assert.deepEqual(L.resolveHash(cafe, '#taste/lab'), { view: 'taste', tasteTab: 'lab', side: 'expert', valid: true, canonical: '#taste/lab' });
  assert.deepEqual(L.resolveHash(cafe, '#taste/nonsense'), { view: 'taste', tasteTab: 'beans', side: 'expert', valid: false, canonical: '#taste/beans' });
  assert.deepEqual(L.resolveHash(cafe, '#cafe'), { view: 'cafe', valid: true, canonical: '#cafe' });
});

test('shareUrl strips internal params like ?side and ?review while keeping ?cafe and hash', () => {
  assert.equal(L.shareUrl({ origin: 'https://a.test', pathname: '/coffee/', search: '?side=expert&review=1', hash: '#latte' }), 'https://a.test/coffee/#latte');
  assert.equal(L.shareUrl({ origin: 'https://a.test', pathname: '/coffee/', search: '?cafe=example&review=1', hash: '#cafe' }), 'https://a.test/coffee/?cafe=example#cafe');
  assert.equal(L.shareUrl({ origin: 'https://a.test', pathname: '/', search: '?cafe=../bad', hash: '#mocha' }), 'https://a.test/#mocha');
});
