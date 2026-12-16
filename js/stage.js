import { drawDrink, drawnLabels } from './drawn.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
const SHIFT = 14; // how far the nearest layer moves, in px
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The counter: parallax background, the drink, and the clips of it being made. */
export class Stage {
  /** @param {HTMLElement} root @param {{onChange: () => void}} events */
  constructor(root, { onChange }) {
    this.root = root;
    this.onChange = onChange;
    this.scene = root.querySelector('[data-scene]');
    this.layersEl = root.querySelector('[data-layers]');
    this.vessels = [...root.querySelectorAll('[data-vessel]')];
    this.videos = [...root.querySelectorAll('video')];
    this.labels = root.querySelector('[data-labels]');
    this.view = 'cup';
    this.playing = false;
    this.step = -1;
    this.watched = false;
    this.run = 0;
    this.target = { x: 0, y: 0 };
    this.now = { x: 0, y: 0 };
    this.#motion();
  }

  async setBackground({ plate, layers = [], manifest } = {}) {
    const depths = layers.length ? layers : plate ? [{ src: plate, depth: 1 }] : [];
    this.layersEl.replaceChildren(...depths.map(({ src, depth }) => {
      const layer = Object.assign(document.createElement('div'), { className: 'layer' });
      layer.dataset.depth = depth;
      layer.style.setProperty('--depth', depth);
      const img = Object.assign(new Image(), { src, alt: '', decoding: 'async', draggable: false });
      img.addEventListener('error', () => layer.remove(), { once: true });
      layer.append(img);
      return layer;
    }));
    this.moving = [...this.layersEl.children, ...this.vessels];
    if (manifest && depths.length) this.manifest = await fetch(manifest).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    this.#label();
  }

  /** Put a drink on the counter. */
  show(drink, { parts, words, view = 'cup' }) {
    const same = this.drink?.id === drink.id && this.view === view;
    if (!same || this.playing) this.stop();
    if (this.drink?.id !== drink.id) this.watched = false;
    Object.assign(this, { drink, parts, words, view });
    this.root.dataset.view = view;
    this.root.dataset.cup = drink.cup;
    this.root.toggleAttribute('data-brew', !!drink.brew);
    this.#label();
    if (same && this.vessel?.childElementCount && !this.drawn) return;
    this.#swap(view === 'glass' ? drink.media?.glass : drink.media?.still);
  }

  get clips() { return this.drink?.media?.clips ?? []; }
  get canWatch() { return this.clips.length > 0; }

  #swap(src) {
    const next = this.vessels.find((v) => v !== this.vessel);
    const fallback = () => {
      next.innerHTML = drawDrink(this.drink, this.parts, this.view);
      const mark = next.querySelector('.cup-mark');
      if (mark) mark.textContent = this.root.querySelector('.logo').textContent;
      this.drawn = true;
    };
    const turn = (this.turn = (this.turn ?? 0) + 1);
    const reveal = () => {
      if (turn !== this.turn) return;
      this.vessel?.classList.remove('is-on');
      next.classList.add('is-on');
      this.vessel = next;
      this.#label();
    };
    if (!src) { fallback(); reveal(); return; }
    const img = Object.assign(new Image(), { alt: '', draggable: false, src });
    img.decode().then(() => { if (turn === this.turn) { next.replaceChildren(img); this.drawn = false; reveal(); } },
      () => { if (turn === this.turn) { fallback(); reveal(); } });
  }

  /** Name each layer beside the glass, where the render says they are. */
  #label() {
    if (!this.labels) return;
    let marks = [];
    if (this.view === 'glass' && this.words && !this.drink.brew) {
      marks = this.drawn ? drawnLabels(this.parts) : this.manifest?.[this.drink.id]?.labels ?? drawnLabels(this.parts, true);
    }
    this.labels.replaceChildren(...marks.map(({ part, x, y }) => {
      const el = Object.assign(document.createElement('span'), { className: 'layer-label', textContent: this.words[part] ?? part });
      el.dataset.side = x < .5 ? 'left' : 'right';
      el.style.setProperty('--anchor', x < .5 ? 1 - x : x);
      el.style.top = `${y * 100}%`;
      return el;
    }));
  }

  /** Play every clip in order, then come back to the finished drink. */
  async play() {
    if (!this.canWatch) return;
    this.stop();
    const run = ++this.run;
    const mine = () => run === this.run;
    const { clips } = this;
    this.playing = true;
    this.root.dataset.playing = '';
    this.#set(0, 0);
    let shown = null;
    let complete = true;

    for (let i = 0; i < clips.length && mine(); i++) {
      this.step = i;
      this.onChange();
      const video = this.videos[i % 2];
      this.#load(video, clips[i]);
      const slow = setTimeout(() => mine() && (this.root.dataset.waiting = ''), 250);
      const ok = await video.play().then(() => true, () => false);
      clearTimeout(slow);
      if (!mine()) return;
      delete this.root.dataset.waiting;
      if (!ok) { complete = false; break; } // Blocked or failed to load: the still is already there.
      if (i === 0) await wait(still.matches ? 0 : 120);
      video.classList.add('is-on');
      shown?.classList.remove('is-on');
      shown = video;
      if (clips[i + 1]) this.#load(this.videos[(i + 1) % 2], clips[i + 1]);
      await this.#finished(video, mine);
    }
    if (!mine()) return;
    this.watched = complete;
    this.view = 'cup';
    this.root.dataset.view = 'cup';
    this.stop();
  }

  #load(video, clip) {
    if (video.dataset.src === clip.src) { video.currentTime = 0; return; }
    video.dataset.src = clip.src;
    video.preload = 'auto';
    if (clip.poster) video.poster = clip.poster;
    video.src = clip.src;
  }

  #finished(video, mine) {
    return new Promise((done) => {
      const tick = () => {
        if (!mine() || video.ended || video.error) return done();
        this.root.style.setProperty('--progress', video.duration ? video.currentTime / video.duration : 0);
        requestAnimationFrame(tick);
      };
      tick();
    });
  }

  stop() {
    this.run++;
    const was = this.playing;
    this.playing = false;
    this.step = -1;
    delete this.root.dataset.playing;
    delete this.root.dataset.waiting;
    this.root.style.setProperty('--progress', 0);
    for (const v of this.videos) { v.pause(); v.classList.remove('is-on'); }
    if (was) {
      this.#swap(this.view === 'glass' ? this.drink.media?.glass : this.drink.media?.still);
      this.#label();
      this.onChange();
    }
  }

  /** Fetch the first clip early, unless the visitor is saving data. */
  warm() {
    const { saveData, effectiveType } = navigator.connection ?? {};
    if (saveData || /2g/.test(effectiveType ?? '') || !this.canWatch || this.playing) return;
    this.#load(this.videos[0], this.clips[0]);
  }

  // Gentle depth: scroll everywhere, tilt where the phone allows it without asking, pointer on computers.
  #motion() {
    addEventListener('scroll', () => this.#aim(this.target.x, Math.min(1, scrollY / 400)), { passive: true });
    addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse') this.#aim((e.clientX / innerWidth) * 2 - 1, this.target.y);
    }, { passive: true });
    if (typeof DeviceOrientationEvent !== 'undefined' && !DeviceOrientationEvent.requestPermission) {
      let level = null;
      addEventListener('deviceorientation', ({ gamma, beta }) => {
        if (gamma == null) return;
        level ??= beta;
        level += (beta - level) * 0.02; // however the phone is held becomes "level"
        this.#aim(Math.max(-1, Math.min(1, gamma / 22)), Math.max(-1, Math.min(1, (beta - level) / 22)));
      }, { passive: true });
    }
  }

  #aim(x, y) {
    this.target = { x, y };
    if (still.matches || this.playing || this.frame) return;
    const ease = () => {
      this.frame = null;
      if (this.playing) return;
      const dx = this.target.x - this.now.x, dy = this.target.y - this.now.y;
      if (Math.abs(dx) + Math.abs(dy) < 0.002) return;
      this.#set(this.now.x + dx * 0.08, this.now.y + dy * 0.08);
      this.frame = requestAnimationFrame(ease);
    };
    this.frame = requestAnimationFrame(ease);
  }

  #set(x, y) {
    this.now = { x, y };
    for (const el of this.moving ?? []) {
      const d = Number(el.dataset.depth ?? 1) * SHIFT;
      el.style.transform = `translate3d(${(-x * d).toFixed(2)}px, ${(-y * d * 0.6).toFixed(2)}px, 0)`;
    }
  }
}
