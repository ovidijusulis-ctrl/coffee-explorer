import { drawDrink, drawnLabels } from './drawn.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
// Looking around: the cup is the pivot and stays put, and things slide further the further back they are.
const SWIPE = 0.5;   // share of the stage width a finger crosses to go from straight on to fully round
const STAND = 0.85;  // where the cup stands, as a share of the stage height
const FRAME = 1080;  // px of artwork in one stage width. Wider layers are extra room to look around in
const EDGE = 0.43;   // the far edge of the counter
const ORBIT_CACHE_LIMIT = 2; // cap decoded orbit frames in RAM (~80 MB max vs 450 MB unbounded)
const AMBIENT_IDLE_MS = 20000;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const slowNetwork = () => {
  const { saveData, effectiveType } = navigator.connection ?? {};
  return !!saveData || /2g/.test(effectiveType ?? '');
};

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
    this.shots = null;
    this.playing = false;
    this.step = -1;
    this.watched = false;
    this.run = 0;
    this.target = { x: 0, y: 0 };
    this.now = { x: 0, y: 0 };
    this.motionOn = false; // initialized cleanly by setMotionPref() so reload respects OFF
    this.suspended = false;
    this.inView = true;
    this.tilt = 'off'; // 'off' | 'on' | 'denied'
    this.firstOrbit = true;
    this.orbitCache = new Map();
    this.failedOrbits = new Set();
    this.rootW = root.clientWidth || 390;
    this.sceneW = this.scene.clientWidth || 390;
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        this.rootW = this.root.clientWidth || this.rootW;
        this.sceneW = this.scene.clientWidth || this.sceneW;
      });
      ro.observe(this.root);
      ro.observe(this.scene);
    }
    if (typeof IntersectionObserver !== 'undefined') {
      new IntersectionObserver(([entry]) => {
        this.inView = entry.isIntersecting;
        if (!this.inView) this.#stopAmbient();
        else if (this.motionOn && !this.suspended && !this.playing) this.#startAmbient();
      }, { threshold: 0.05 }).observe(this.root);
    }
    this.#motion();
  }

  async setBackground({ plate, layers = [], manifest } = {}) {
    const depths = layers.length ? layers : plate ? [{ src: plate, depth: 1 }] : [];
    this.layersEl.replaceChildren(...depths.map(({ src, depth }) => {
      const layer = Object.assign(document.createElement('div'), { className: 'layer' });
      layer.dataset.depth = depth;
      layer.style.setProperty('--depth', depth);
      const img = Object.assign(new Image(), { src, alt: '', decoding: 'async', draggable: false, fetchPriority: 'high' });
      img.addEventListener('error', () => layer.remove(), { once: true });
      img.addEventListener('load', () => {
        const wide = img.naturalWidth / FRAME;
        layer.dataset.wide = wide;
        Object.assign(layer.style, { width: `${wide * 100}%`, left: `${(1 - wide) * 50}%`, right: 'auto' });
        this.#look();
      }, { once: true });
      layer.append(img);
      return layer;
    }));
    this.#look();
    if (manifest && depths.length) this.manifest = await fetch(manifest).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    this.#label();
  }

  /** Put a drink on the counter. */
  show(drink, { parts, words, view = 'cup', shots = null }) {
    const same = this.drink?.id === drink.id && this.view === view;
    if (!same || this.playing) this.stop();
    if (this.drink?.id !== drink.id) this.watched = false;
    Object.assign(this, { drink, parts, words, view, shots });
    this.root.dataset.view = view;
    this.root.dataset.cup = drink.cup;
    this.root.toggleAttribute('data-brew', !!drink.brew);
    if (same && this.vessel?.childElementCount && !this.drawn) { this.#label(); return; }
    this.labels?.replaceChildren();
    this.#swap(view === 'glass' ? drink.media?.glass : drink.media?.still);
  }

  get clips() {
    const m = this.drink?.media;
    if (!m) return [];
    const raw = (this.view === 'glass' ? m.glassClips : m.cupClips) ?? m.clips ?? [];
    if (!raw.length || !this.shots) return raw;
    // Dynamically match Single vs Double shot pull when the opening clip is a shared shot pull.
    const want = this.shots === 2 ? 'double' : 'single';
    return raw.map((c, idx) => {
      if (idx !== 0) return c;
      if (/\/(single|double)\.mp4$/.test(c.src)) {
        return {
          ...c,
          src: c.src.replace(/(single|double)\.mp4$/, `${want}.mp4`),
          poster: c.poster?.replace(/(single|double)\.webp$/, `${want}.webp`),
          caption: want === 'double'
            ? { en: 'Pull a double shot', ja: 'ダブルショットを抽出' }
            : { en: 'Pull a single shot', ja: 'シングルショットを抽出' },
        };
      }
      if (/\/cup-(single|double)\.mp4$/.test(c.src)) {
        return {
          ...c,
          src: c.src.replace(/cup-(single|double)\.mp4$/, `cup-${want}.mp4`),
          poster: c.poster?.replace(/cup-(single|double)\.webp$/, `cup-${want}.webp`),
          caption: want === 'double'
            ? { en: 'Pull a double shot', ja: 'ダブルショットを抽出' }
            : { en: 'Pull a single shot', ja: 'シングルショットを抽出' },
        };
      }
      return c;
    });
  }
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
      this.#turnable(false);
      this.#label();
      // Gently warm the alternate glass view on normal connections so "See the layers" feels instant.
      const alt = this.view === 'cup' ? this.drink?.media?.glass : this.drink?.media?.still;
      if (alt && !slowNetwork()) {
        this._prefetched ??= new Set();
        if (!this._prefetched.has(alt)) {
          this._prefetched.add(alt);
          const warm = () => { const im = new Image(); im.decoding = 'async'; im.src = alt; };
          typeof requestIdleCallback === 'function' ? requestIdleCallback(warm, { timeout: 1200 }) : setTimeout(warm, 350);
        }
      }
    };
    if (!src) { fallback(); reveal(); return; }
    const img = Object.assign(new Image(), { alt: '', draggable: false, fetchPriority: 'high', src });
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
    this.labels.replaceChildren(...marks.map(({ part, x, y }, i) => {
      const el = Object.assign(document.createElement('span'), { className: 'layer-label', textContent: this.words[part] ?? part });
      el.dataset.side = x < .5 ? 'left' : 'right';
      el.style.setProperty('--anchor', x < .5 ? 1 - x : x);
      el.style.setProperty('--i', i);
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
    this.#stopAmbient();
    this.now = this.target = { x: 0, y: 0 };
    this.#look();

    // iOS Safari only grants playback permission to <video> elements touched inside the tap gesture.
    // Pre-assign both players synchronously and prime the second player if there are multiple clips.
    this.#load(this.videos[0], clips[0]);
    if (clips[1]) {
      this.#load(this.videos[1], clips[1]);
      this.videos[1].play().then(() => {
        if (this.step < 1) { this.videos[1].pause(); this.videos[1].currentTime = 0; }
      }, () => {});
    }

    let shown = null;
    let complete = true;

    for (let i = 0; i < clips.length && mine(); i++) {
      this.step = i;
      this.onChange();
      let video = this.videos[i % 2];
      this.#load(video, clips[i]);
      const slow = setTimeout(() => mine() && (this.root.dataset.waiting = ''), 250);
      let ok = await video.play().then(() => true, () => false);
      // Fallback: if iOS blocked the secondary video element, reuse the already-unlocked primary element.
      if (!ok && mine() && video !== this.videos[0]) {
        video = this.videos[0];
        this.#load(video, clips[i]);
        ok = await video.play().then(() => true, () => false);
      }
      clearTimeout(slow);
      if (!mine()) return;
      delete this.root.dataset.waiting;
      if (!ok) { complete = false; break; } // Blocked or failed to load: the still is already there.
      if (i === 0) await wait(still.matches ? 0 : 120);
      video.classList.add('is-on');
      if (shown && shown !== video) shown.classList.remove('is-on');
      shown = video;
      if (clips[i + 1]) {
        const nextVideo = this.videos[(i + 1) % 2];
        if (nextVideo !== video) this.#load(nextVideo, clips[i + 1]);
      }
      const endedCleanly = await this.#finished(video, mine);
      if (!endedCleanly) { complete = false; break; }
    }
    if (!mine()) return;
    this.watched = complete;
    this.view = 'cup';
    this.root.dataset.view = 'cup';
    this.stop();
  }

  #load(video, clip) {
    if (video.dataset.src === clip.src) {
      if (video.readyState >= 1) { try { video.currentTime = 0; } catch {} }
      return;
    }
    video.dataset.src = clip.src;
    video.preload = 'auto';
    if (clip.poster) video.poster = clip.poster;
    video.src = clip.src;
    video.load();
  }

  #finished(video, mine) {
    return new Promise((done) => {
      const bar = this.root.querySelector('.step-bars .is-now');
      const tick = () => {
        if (!mine()) return done(false);
        if (video.error) return done(false);
        if (video.ended) {
          if (bar) bar.style.setProperty('--progress', 1);
          return done(true);
        }
        if (bar) bar.style.setProperty('--progress', video.duration ? video.currentTime / video.duration : 0);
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
    for (const v of this.videos) { v.pause(); v.classList.remove('is-on'); }
    if (was) {
      const want = this.view === 'glass' ? this.drink.media?.glass : this.drink.media?.still;
      const shown = this.vessel?.querySelector('img')?.getAttribute('src');
      if (shown !== want) this.#swap(want);
      this.#label();
      this.onChange();
    }
  }

  /** Warm the first clip on intent (when pointer/touch approaches See it made). */
  warmNow() {
    if (slowNetwork() || !this.canWatch || this.playing) return;
    this.#load(this.videos[0], this.clips[0]);
  }

  /** Apply saved motion preference (defaults to ON unless user turned it off or reduced motion is set). */
  setMotionPref(enabled) {
    this.motionOn = !still.matches && enabled !== false;
    if (!this.motionOn) {
      this.#stopTilt();
      this.#stopAmbient();
      this.#aim(0, 0, 0.12);
    } else {
      if (this.canTilt && !this.needsTiltPermission && isSecureContext) this.#listenTilt(true);
      this.#startAmbient();
    }
    this.onChange();
  }

  /** Pause ambient/tilt animation while hidden (e.g. on Taste & Beans or Café views). */
  setSuspended(hidden) {
    this.suspended = hidden;
    if (hidden) this.#stopAmbient();
    else if (this.motionOn && !this.playing) this.#startAmbient();
  }

  // Looking around: move/tilt the phone, swipe the scene, or hover the stage. Scrolling adds a little height.
  #motion() {
    const clamp = (n) => Math.max(-1, Math.min(1, n));
    let drag = null, lastTap = 0;
    this.root.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button, a') || this.playing) return;
      const now = Date.now();
      if (now - lastTap < 320 && Math.abs(this.now.x) > 0.04) { this.#aim(0, this.target.y, 0.08); lastTap = 0; return; }
      lastTap = now;
      drag = { id: e.pointerId, from: e.clientX, x: this.now.x, last: e.clientX, speed: 0 };
      this.touched = true;
      this.#turnable(true); // user grabbed the cup — load full 17-frame orbit
    });
    // Desktop mouse parallax scoped strictly to the stage so hovering the right reading panel stays calm.
    this.root.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'mouse' && !drag && this.motionOn && !this.suspended && !this.playing) {
        this.touched = true;
        this.#turnable(true);
        const r = this.root.getBoundingClientRect();
        this.#aim(clamp(((e.clientX - r.left) / (r.width || 1)) * 2 - 1), this.target.y);
      }
    }, { passive: true });
    this.root.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && !drag && this.motionOn && !this.playing) this.#aim(0, this.target.y, 0.06);
    }, { passive: true });
    addEventListener('pointermove', (e) => {
      if (drag?.id === e.pointerId) {
        drag.speed = drag.speed * 0.6 + (e.clientX - drag.last) * 0.4;
        drag.last = e.clientX;
        this.#aim(clamp(drag.x + (e.clientX - drag.from) / (this.rootW * SWIPE)), this.target.y, 0.25);
      }
    }, { passive: true });
    // Let go and the view glides on a little, then stays where you left it.
    const drop = (e) => {
      if (drag?.id !== e.pointerId) return;
      this.#aim(clamp(this.target.x + (drag.speed * 5) / (this.rootW * SWIPE)), this.target.y, 0.07);
      drag = null;
    };
    addEventListener('pointerup', drop);
    addEventListener('pointercancel', drop);
    this._dragging = () => !!drag;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.#stopAmbient();
      else if (this.motionOn && !this.suspended && !this.playing) this.#startAmbient();
    });
    if (still.matches) return; // only move when the visitor moves it

    addEventListener('scroll', () => {
      if (this.motionOn && this.tilt !== 'on' && !this.suspended && this.inView) this.#aim(this.target.x, Math.min(1, scrollY / 400));
    }, { passive: true });
  }

  get canTilt() {
    return typeof DeviceOrientationEvent !== 'undefined' && (matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window);
  }

  get needsTiltPermission() {
    return typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function';
  }

  async #requestTilt() {
    try {
      const res = await DeviceOrientationEvent.requestPermission();
      if (res === 'granted') {
        this.motionOn = true;
        this.#listenTilt(false);
        return 'on';
      }
      this.tilt = 'denied';
      this.onChange();
      return 'denied';
    } catch {
      this.tilt = 'denied';
      this.onChange();
      return 'denied';
    }
  }

  /** Toggle motion ON/OFF (starts ON; tapping turns it off immediately, tapping again re-enables + requests phone tilt). */
  async toggleTilt() {
    if (this.motionOn) {
      this.motionOn = false;
      this.#stopTilt();
      this.#stopAmbient();
      this.#aim(0, 0, 0.12);
      this.onChange();
      return 'off';
    }
    this.motionOn = true;
    this.touched = false;
    if (this.canTilt && isSecureContext) {
      if (this.needsTiltPermission) {
        const res = await this.#requestTilt();
        if (res === 'on') return 'on';
      } else {
        this.#listenTilt(false);
      }
    }
    this.#startAmbient();
    this.onChange();
    return this.canTilt && !isSecureContext ? 'insecure' : 'on';
  }

  #startAmbient() {
    if (still.matches || !this.motionOn || this.suspended || !this.inView || this.ambientFrame || this.tilt === 'on' || this.touched) return;
    const t0 = performance.now();
    let lastTick = 0;
    const step = (now) => {
      this.ambientFrame = null;
      if (!this.motionOn || this.suspended || !this.inView || this.playing || this.tilt === 'on' || this.touched || document.hidden) return;
      if (now - t0 > AMBIENT_IDLE_MS) { this.#aim(0, this.target.y, 0.05); return; } // gently rest to save battery
      if (now - lastTick >= 32) { // ~30fps sway is indistinguishable and halves GPU work
        lastTick = now;
        const phase = ((now - t0) / 1000) * 0.52;
        this.#aim(Math.sin(phase) * 0.24, this.target.y, 0.04);
      }
      this.ambientFrame = requestAnimationFrame(step);
    };
    this.ambientFrame = requestAnimationFrame(step);
  }

  #stopAmbient() {
    if (this.ambientFrame) { cancelAnimationFrame(this.ambientFrame); this.ambientFrame = null; }
  }

  #listenTilt(passive) {
    if (this._onTilt) return;
    const clamp = (n) => Math.max(-1, Math.min(1, n));
    let baseX = null, baseY = null;
    if (!passive) { this.tilt = 'on'; this.#stopAmbient(); this.onChange(); }
    this._onTilt = ({ gamma, beta }) => {
      if (!this.motionOn || this.suspended || !this.inView || gamma == null || beta == null || this._dragging?.() || this.playing) return;
      if (this.tilt !== 'on') { this.tilt = 'on'; this.#stopAmbient(); this.onChange(); }
      this.touched = true;
      this.#turnable(true);
      // Match portrait or landscape so tilting the phone left/right always moves horizontally.
      const angle = ((screen.orientation?.angle ?? window.orientation ?? 0) + 360) % 360;
      const side = angle === 90 ? beta : angle === 270 ? -beta : gamma;
      const pitch = angle === 90 ? -gamma : angle === 270 ? gamma : beta;
      if (baseX == null) { baseX = Math.abs(side) < 20 ? side : 0; baseY = pitch; }
      baseY += (pitch - baseY) * 0.015; // gently adapts to how the phone is held
      // Window parallax: tilting the right edge away peeks from the left around the cup.
      const tx = clamp(-(side - baseX) / 16);
      const ty = clamp((pitch - baseY) / 18);
      this.#aim(tx, ty, 0.22);
    };
    addEventListener('deviceorientation', this._onTilt, { passive: true });
  }

  #stopTilt() {
    if (this._onTilt) { removeEventListener('deviceorientation', this._onTilt); this._onTilt = null; }
    this.tilt = 'off';
    this.onChange();
  }

  #aim(x, y, pace = 0.08) {
    this.target = { x, y };
    this.pace = pace;
    if (this.playing || this.frame) return;
    let last = performance.now();
    const ease = (now) => {
      this.frame = null;
      if (this.playing) return;
      // Frame-rate independent exponential smoothing (identical feel at 60 Hz and 120 Hz).
      const dt = Math.min(48, Math.max(4, now - last)) / 16.667;
      last = now;
      const k = 1 - Math.pow(1 - this.pace, dt);
      const dx = this.target.x - this.now.x, dy = this.target.y - this.now.y;
      if (Math.abs(dx) + Math.abs(dy) < 0.0008) {
        this.now = { x: this.target.x, y: this.target.y };
        this.#look();
        return;
      }
      this.now = { x: this.now.x + dx * k, y: this.now.y + dy * k };
      this.#look();
      this.frame = requestAnimationFrame(ease);
    };
    this.frame = requestAnimationFrame(ease);
  }

  #look() {
    const { x, y } = this.now, layers = [...this.layersEl.children];
    const outside = (this.rootW / (this.sceneW || 1) - 1) / 2; // stage beyond the scene, each side
    const wide = (el) => Number(el?.dataset.wide ?? 1.2);
    const spare = (el) => (wide(el) - 1) / 2 - outside;
    // Look as far as the artwork allows: a wider photo of the room means a bigger move.
    const back = layers[0], depthOf = (el) => Number(el.dataset.depth);
    const reach = back && depthOf(back) < 1 ? Math.min(0.44, Math.max(0.11, spare(back) / (1 - depthOf(back)))) : 0;
    const far = (el) => (1 - depthOf(el)) * reach; // how far it slides, as a share of the scene width
    // If a layer would run out, it grows a touch so its edge never shows. At rest it is exactly life-size.
    const cover = (el, move) => 1 + Math.max(0, Math.abs(x) * move + 0.004 - spare(el)) / (wide(el) / 2);
    for (const [i, el] of layers.entries()) {
      if (depthOf(el) < 1 || i === 0) {
        const move = far(el);
        el.style.transform = `translate3d(${((x * move * 100) / wide(el)).toFixed(3)}%, ${(y * move * 20).toFixed(3)}%, 0) scale(${cover(el, move).toFixed(4)})`;
        continue;
      }
      // The counter is a surface, not a card: its far edge travels with the bar behind it, and where the cup stands it holds still.
      const edge = far(layers[i - 1]), drop = (STAND - EDGE) / 0.8; // the scene is 4:5, so height is width / 0.8
      el.style.transformOrigin = `50% ${((STAND + 0.1) / 1.2) * 100}%`;
      el.style.transform = `skewX(${(-Math.atan((x * edge) / drop)).toFixed(5)}rad) scale(${cover(el, edge).toFixed(4)}, ${(1 - (y * edge * 0.25) / drop).toFixed(5)})`;
    }
    this.#turn(x);
  }

  // Two-stage LRU orbit loader: fetch the 4 center ambient frames first (~150 KB), outer 12 frames on first drag/tilt.
  async #turnable(full = false) {
    const { orbit } = this.drink?.media ?? {}, vessel = this.vessel;
    if (!orbit || this.view !== 'cup' || this.drawn || !vessel || slowNetwork() || this.failedOrbits.has(orbit.src)) return;
    const key = orbit.src, middle = (orbit.frames - 1) / 2;
    let entry = this.orbitCache.get(key);
    if (!entry) {
      entry = { frames: new Array(orbit.frames).fill(null), loadedCenter: false, loadedFull: false, loading: new Set() };
      this.orbitCache.set(key, entry);
      while (this.orbitCache.size > ORBIT_CACHE_LIMIT) {
        const oldest = this.orbitCache.keys().next().value;
        this.orbitCache.delete(oldest);
      }
    } else {
      // Refresh LRU order
      this.orbitCache.delete(key);
      this.orbitCache.set(key, entry);
    }

    const wantIndices = full
      ? Array.from({ length: orbit.frames }, (_, i) => i).filter((i) => i !== middle)
      : [middle - 2, middle - 1, middle + 1, middle + 2].filter((i) => i >= 0 && i < orbit.frames);

    const missing = wantIndices.filter((i) => !entry.frames[i] && !entry.loading.has(i));
    if (missing.length) {
      if (!full && !entry.loadedCenter) {
        const delay = this.firstOrbit ? 180 : 120;
        this.firstOrbit = false;
        await wait(delay);
        if (vessel !== this.vessel) return;
      }
      for (const i of missing) entry.loading.add(i);
      const results = await Promise.all(missing.map(async (i) => {
        try {
          const img = Object.assign(new Image(), { src: orbit.src.replace('##', String(i).padStart(2, '0')), decoding: 'async' });
          await img.decode();
          return [i, img];
        } catch {
          return [i, null];
        }
      }));
      let okCount = 0;
      for (const [i, img] of results) {
        entry.loading.delete(i);
        if (img) { entry.frames[i] = img; okCount++; }
      }
      if (!okCount && !entry.frames.some(Boolean)) {
        this.failedOrbits.add(key);
        this.orbitCache.delete(key);
        return;
      }
      if (!full) entry.loadedCenter = true;
      else entry.loadedFull = true;
    }

    if (vessel !== this.vessel) return;
    const stillImg = vessel.querySelector('img');
    if (!stillImg?.isConnected) return;
    let canvas = vessel.querySelector('canvas');
    if (!canvas) {
      const sample = entry.frames.find(Boolean);
      if (!sample) return;
      canvas = Object.assign(document.createElement('canvas'), { width: sample.naturalWidth, height: sample.naturalHeight, hidden: true });
      vessel.append(canvas);
    }
    this.orbit = { vessel, still: stillImg, canvas, frames: entry.frames, at: -1 };
    this.#turn(this.now.x);
  }

  #turn(x) {
    const o = this.orbit;
    if (!o || o.vessel !== this.vessel || !o.canvas.isConnected) return;
    const middle = (o.frames.length - 1) / 2, at = Math.round(middle + x * middle);
    if (at === o.at) return;
    o.at = at;
    const frame = at !== middle ? o.frames[at] : null;
    if (frame) {
      const ctx = o.canvas.getContext('2d');
      ctx.clearRect(0, 0, o.canvas.width, o.canvas.height);
      ctx.drawImage(frame, 0, 0);
      o.canvas.hidden = false;
      o.still.style.visibility = 'hidden';
    } else {
      o.canvas.hidden = true; // straight on (or outer frame still loading), show the full-size still
      o.still.style.visibility = '';
    }
  }
}
