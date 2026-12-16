import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const files = ['cafe.json', ...readdirSync(new URL('cafes/', root)).filter((f) => f.endsWith('.json')).map((f) => `cafes/${f}`)];
const KB = 1024;

for (const file of files) {
  test(`${file}: every listed picture and clip exists and is small enough for mobile data`, () => {
    const cafe = JSON.parse(readFileSync(new URL(file, root)));
    const check = (path, max) => {
      if (!path) return;
      assert.ok(!/^(\/|https?:)/.test(path), `${path} must be relative, or it breaks on GitHub Pages`);
      const url = new URL(path, root);
      assert.ok(existsSync(url), `${path} is missing`);
      assert.ok(statSync(url).size <= max * KB, `${path} is ${Math.round(statSync(url).size / KB)} KB, limit ${max} KB`);
    };
    check(cafe.stage.plate, 300);
    cafe.stage.layers.forEach((l) => check(l.src, 300));
    for (const { id, media } of cafe.drinks) {
      if (!media) continue;
      check(media.still, 220);
      check(media.glass, 220);
      check(media.thumb, 40);
      if (media.orbit) {
        for (let i = 0; i < media.orbit.frames; i++) {
          check(media.orbit.src.replace('##', String(i).padStart(2, '0')), 45);
        }
      }
      const clipLists = [media.clips, media.cupClips, media.glassClips].filter(Boolean);
      for (const clips of clipLists) {
        for (const clip of clips) {
          check(clip.src, 1000);
          check(clip.poster, 200);
          cafe.languages.forEach((l) => assert.ok(clip.caption?.[l], `${id}: ${clip.src} needs a caption in ${l}`));
        }
      }
    }
  });
}
