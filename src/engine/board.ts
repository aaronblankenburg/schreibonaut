import { BASE, BOTTOM, MID, TOP } from '../glyphs/build';
import type { Glyph, Pt } from '../glyphs/types';
import { bbox, dist } from './geom';
import type { Tracer } from './tracer';

interface Ink { pts: Pt[]; pen: string; alpha: number; fading: boolean; /** Mit dem Finger (oder Handballen) gezogen. */ touch: boolean }
interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; text?: string }

const ROCKET = '🚀';
/** 🚀 zeigt als Emoji nach rechts oben (−45°). */
const ROCKET_BASE_ANGLE = -Math.PI / 4;

export interface BoardHandlers {
  down?: (p: Pt) => void;
  move?: (p: Pt) => void;
  up?: () => void;
  /** Der Strich wurde abgebrochen (aufgelegte Hand, Stift übernimmt); seine Tinte ist schon entfernt. */
  cancel?: () => void;
}

/*
 * Stift-Modus: Sobald in dieser Sitzung einmal ein Stift die Schreibfläche berührt hat, zählt dort
 * nur noch der Stift – die aufgelegte Hand schreibt dann nicht mehr mit. Gilt bis zum Neustart der
 * App oder bis jemand das Stift-Zeichen auf der Fläche antippt.
 */
let penMode = false;
const penWatchers = new Set<() => void>();
export const isPenMode = () => penMode;
export function setPenMode(on: boolean) {
  if (penMode === on) return;
  penMode = on;
  for (const w of penWatchers) w();
}

/**
 * Zeichenfläche mit Lineatur, Vorlage, Tinte, Partikeln und Raketen-Animationen.
 * Alle öffentlichen Koordinaten sind Lineatur-Einheiten (siehe glyphs/build.ts).
 */
export class Board {
  readonly canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement = document.createElement('canvas');
  private W = 0; private H = 0; private dpr = 1;
  private s = 1; private ox = 0; private oy = 0; private anchorW = 0;
  private raf = 0;
  private ro: ResizeObserver;
  private pointerId: number | null = null;
  private pointerType = '';
  /** Anzahl der Tintenstriche beim Aufsetzen – alles danach gehört zum laufenden Strich. */
  private inksAtDown = 0;
  private penBadge: HTMLButtonElement;
  private limit = 0;

  glyph: Glyph | null = null;
  /** 'trace' = Vorlage mit Startpunkt/Pfeilen, 'ghost' = blasse Vorlage, 'none' = leere Lineatur */
  template: 'trace' | 'ghost' | 'none' = 'none';
  tracer: Tracer | null = null;
  pen = 'stern';
  inks: Ink[] = [];
  /** Schon geschriebene Zeichen eines Wortes: bleiben links stehen, während rechts weitergeschrieben wird. */
  private kept: Ink[] = [];
  /** Zum Schluss das ganze Wort zeigen statt des aktuellen Zeichens. */
  private overview = false;
  private widest = 0;
  private particles: Particle[] = [];
  private demo: { stroke: number; t: number } | null = null;
  private flip: { axis: 'x' | 'y'; t: number; cx: number; cy: number } | null = null;
  private pulseUntil = 0;
  private ghostAlpha = 0;
  handlers: BoardHandlers = {};
  inputEnabled = true;

  constructor(parent: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'board';
    parent.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;
    this.penBadge = document.createElement('button');
    this.penBadge.className = 'pen-badge';
    this.penBadge.textContent = '✏️ nur Stift';
    this.penBadge.setAttribute('aria-label', 'Nur der Stift schreibt. Antippen, um wieder mit dem Finger zu schreiben.');
    this.penBadge.onclick = () => setPenMode(false);
    parent.appendChild(this.penBadge);
    this.showPenMode();
    penWatchers.add(this.showPenMode);
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(this.canvas);
    this.resize();
    this.bindInput();
    const loop = (t: number) => { this.render(t); this.raf = requestAnimationFrame(loop); };
    this.raf = requestAnimationFrame(loop);
    if (import.meta.env.DEV) (window as unknown as { __board: Board }).__board = this; // für automatische Tests
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    penWatchers.delete(this.showPenMode);
    this.penBadge.remove();
    this.canvas.remove();
  }

  private showPenMode = () => { this.penBadge.hidden = !penMode; };

  /**
   * Obergrenze für die Schriftgröße: Höhe eines Großbuchstabens in Bildschirm-Pixeln
   * (0 = so groß, wie die Fläche es hergibt).
   */
  set sizeLimit(px: number) {
    if (px === this.limit) return;
    this.limit = px;
    if (!this.W) return;
    this.computeScale();
    this.layoutGlyph();
    this.paintBackground();
  }

  // ── Koordinaten ──
  toPx = (p: Pt): Pt => ({ x: this.ox + p.x * this.s, y: this.oy + p.y * this.s });
  toUnit = (p: Pt): Pt => ({ x: (p.x - this.ox) / this.s, y: (p.y - this.oy) / this.s });
  get scale() { return this.s; }

  private resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.W = r.width; this.H = r.height;
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    this.anchorW = Math.min(this.W * 0.17, 80);
    this.computeScale();
    this.layoutGlyph();
    this.paintBackground();
  }

  /** Maßstab: Höhe −16 … 98 Einheiten muss passen, und die Breite des Zeichens (breite wie W, M). */
  private computeScale() {
    let gw = Math.max(this.glyph ? this.glyph.maxX - this.glyph.minX : 30, this.widest);
    if (this.overview) { const b = this.keptBox(); if (b) gw = b.max - b.min; }
    this.s = Math.min(this.H / 116, (this.W - this.anchorW - 16) / Math.max(60, gw + 14));
    if (this.limit > 0) this.s = Math.min(this.s, this.limit / (BASE - TOP));
    this.oy = (this.H - 114 * this.s) / 2 + 16 * this.s;
  }

  private layoutGlyph() {
    const cx = this.anchorW + (this.W - this.anchorW) / 2;
    const g = this.glyph;
    const mid = g ? (g.minX + g.maxX) / 2 : 15;
    this.ox = cx - mid * this.s;
    const box = this.keptBox();
    if (!box) return;
    const left = this.anchorW + 8, right = this.W - 8;
    if (this.overview || !g) { this.ox = (left + right) / 2 - ((box.min + box.max) / 2) * this.s; return; }
    // Wort: das bisher Geschriebene und das nächste Zeichen zusammen in die Mitte – passt das nicht
    // mehr, rückt das Wort nach links aus dem Bild und das nächste Zeichen steht rechts.
    const end = g.maxX + 7, width = (end - box.min) * this.s;
    this.ox = width <= right - left ? left + (right - left - width) / 2 - box.min * this.s : right - end * this.s;
  }

  private keptBox(): { min: number; max: number } | null {
    if (!this.kept.length) return null;
    let min = Infinity, max = -Infinity;
    for (const k of this.kept) for (const p of k.pts) { min = Math.min(min, p.x); max = Math.max(max, p.x); }
    return { min, max };
  }

  private relayout() {
    if (!this.W) return;
    const before = this.s;
    this.computeScale();
    this.layoutGlyph();
    if (this.s !== before) this.paintBackground();
  }

  /** Alle Zeichen eines Wortes im selben Maßstab schreiben: Breite des breitesten Zeichens (0 = aus). */
  set uniformWidth(units: number) { this.widest = units; this.relayout(); }

  /**
   * Das eben geschriebene Zeichen stehen lassen und Platz für das nächste machen: `advance` ist der
   * Abstand vom Ursprung dieses Zeichens zum Ursprung des nächsten (in Einheiten). Mit `template`
   * bleibt statt der Schrift blass die Vorlage stehen (wenn das Zeichen gezeigt werden musste).
   */
  keepInks(advance: number, template?: Glyph) {
    const fresh: Ink[] = template
      ? template.strokes.map((pts) => ({ pts: pts.map((p) => ({ ...p })), pen: this.pen, alpha: 0.45, fading: false, touch: false }))
      : this.inks.filter((i) => !i.fading).map((i) => ({ ...i, alpha: 1 }));
    this.kept.push(...fresh);
    for (const k of this.kept) for (const p of k.pts) p.x -= advance;
    this.inks = [];
  }
  /** Das ganze Wort zeigen (verkleinert, falls es sonst nicht ins Bild passt). */
  showKept() { this.overview = true; this.glyph = null; this.relayout(); }
  clearKept() { this.kept = []; this.overview = false; this.relayout(); }

  setGlyph(g: Glyph | null) {
    const before = this.s;
    this.glyph = g;
    if (this.W) this.computeScale();
    this.layoutGlyph();
    if (this.W && this.s !== before) this.paintBackground();
  }

  private paintBackground() {
    const b = this.bg;
    b.width = this.canvas.width; b.height = this.canvas.height;
    const c = b.getContext('2d')!;
    c.scale(this.dpr, this.dpr);
    const grad = c.createLinearGradient(0, 0, 0, this.H);
    grad.addColorStop(0, '#0b1026'); grad.addColorStop(1, '#1b1446');
    c.fillStyle = grad; c.fillRect(0, 0, this.W, this.H);
    // Sterne (deterministisch, damit sie beim Drehen nicht springen)
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 90; i++) {
      c.globalAlpha = 0.25 + rnd() * 0.6;
      c.fillStyle = rnd() > 0.85 ? '#ffe9a8' : '#ffffff';
      c.beginPath(); c.arc(rnd() * this.W, rnd() * this.H, rnd() * 1.4 + 0.3, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    // Lineatur („Häuschen“: Dach, Haus, Keller)
    const x0 = this.anchorW * 0.75, x1 = this.W - 8;
    const y = (u: number) => this.oy + u * this.s;
    const zone = (a: number, bb: number, col: string) => { c.fillStyle = col; c.fillRect(x0, y(a), x1 - x0, y(bb) - y(a)); };
    zone(TOP, MID, 'rgba(76, 201, 240, 0.07)');
    zone(MID, BASE, 'rgba(255, 210, 63, 0.11)');
    zone(BASE, BOTTOM, 'rgba(120, 220, 140, 0.07)');
    for (const [u, w, col] of [[TOP, 1.5, '#7f8bd6'], [MID, 1.5, '#7f8bd6'], [BASE, 3, '#b6bff5'], [BOTTOM, 1.5, '#7f8bd6']] as const) {
      c.strokeStyle = col; c.lineWidth = w; c.globalAlpha = 0.8;
      c.beginPath(); c.moveTo(x0, y(u)); c.lineTo(x1, y(u)); c.stroke();
    }
    c.globalAlpha = 1;
  }

  // ── Eingabe ──
  private bindInput() {
    const el = this.canvas;
    const pos = (e: PointerEvent): Pt => {
      const r = el.getBoundingClientRect();
      return this.toUnit({ x: e.clientX - r.left, y: e.clientY - r.top });
    };
    /** Laufenden Strich verwerfen, ohne ihn zu werten. */
    const abort = () => {
      if (this.pointerId === null) return;
      try { el.releasePointerCapture(this.pointerId); } catch { /* schon losgelassen */ }
      this.pointerId = null;
      this.inks.length = Math.min(this.inks.length, this.inksAtDown);
      this.handlers.cancel?.();
    };
    el.addEventListener('pointerdown', (e) => {
      if (!this.inputEnabled) return;
      const pen = e.pointerType === 'pen';
      if (penMode && e.pointerType === 'touch') return; // aufgelegte Hand
      if (this.pointerId !== null) {
        // Die Hand lag schon auf, jetzt kommt der Stift: Er übernimmt.
        if (pen && this.pointerType !== 'pen') abort(); else return;
      }
      if (pen && !penMode) {
        setPenMode(true);
        // Was die Hand in diesem Versuch schon hinterlassen hat, verschwindet.
        this.inks = this.inks.filter((i) => !i.touch);
      }
      e.preventDefault();
      this.pointerId = e.pointerId;
      this.pointerType = e.pointerType;
      this.inksAtDown = this.inks.length;
      try { el.setPointerCapture(e.pointerId); } catch { /* Zeiger schon weg */ }
      this.demo = null;
      this.handlers.down?.(pos(e));
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.pointerId) return;
      e.preventDefault();
      const evs = e.getCoalescedEvents?.() ?? [e];
      for (const ce of evs.length ? evs : [e]) this.handlers.move?.(pos(ce));
    });
    el.addEventListener('pointerup', (e) => {
      if (e.pointerId !== this.pointerId) return;
      this.pointerId = null;
      this.handlers.up?.();
    });
    // Vom System abgebrochen (z. B. als Handballen erkannt): nicht als Strich werten.
    el.addEventListener('pointercancel', (e) => { if (e.pointerId === this.pointerId) abort(); });
  }

  // ── Tinte ──
  beginInk(p: Pt) { this.inks.push({ pts: [p], pen: this.pen, alpha: 1, fading: false, touch: this.pointerType === 'touch' }); }
  extendInk(p: Pt) {
    const ink = this.inks[this.inks.length - 1];
    if (!ink) return;
    const last = ink.pts[ink.pts.length - 1];
    if (dist(last, p) < 0.4) return;
    ink.pts.push(p); // bewusst ohne Funkenspur – die lenkt beim Schreiben ab
  }
  /** Letzten Strich sanft ausblenden (z. B. wenn er nicht gezählt hat). */
  fadeLastInk() { const i = this.inks[this.inks.length - 1]; if (i) i.fading = true; }
  fadeAllInks() { for (const i of this.inks) i.fading = true; }
  clearInks() { this.inks = []; }
  dropLastInk() { this.inks.pop(); }
  userStrokes(): Pt[][] { return this.inks.filter((i) => !i.fading).map((i) => i.pts); }

  pulseStart(ms = 1600) { this.pulseUntil = performance.now() + ms; }
  showGhost(on: boolean) { this.ghostAlpha = on ? 1 : 0; }

  // ── Animationen ──
  /** Striche in der aktuell verwendeten Schreibweise (beim Nachspuren ggf. eine Variante). */
  private get strokes(): Pt[][] {
    return this.tracer ? this.tracer.strokePoints : this.glyph?.strokes ?? [];
  }

  /** Die Rakete fliegt die Striche vor (ab Strich `from`, nur `count` Striche). */
  async playDemo(from = 0, count = Infinity, speed = 1): Promise<void> {
    const all = this.strokes;
    if (!all.length) return;
    const until = Math.min(all.length, from + count);
    for (let k = from; k < until; k++) {
      const s = all[k];
      const len = s.length;
      const dur = len < 2 ? 350 : Math.min(2200, 500 + len * 22) / speed;
      const start = performance.now();
      this.demo = { stroke: k, t: 0 };
      await new Promise<void>((res) => {
        const step = () => {
          if (!this.demo || this.demo.stroke !== k) return res(); // unterbrochen
          this.demo.t = Math.min(1, (performance.now() - start) / dur);
          if (this.demo.t >= 1) return res();
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
      if (!this.demo) return;
      await wait(180);
    }
    this.demo = null;
  }
  stopDemo() { this.demo = null; }

  /** Spiegel-Animation: die Schrift des Kindes klappt richtig herum. */
  flipInks(axis: 'x' | 'y', dur = 1100): Promise<void> {
    const pts = this.inks.filter((i) => !i.fading).flatMap((i) => i.pts);
    if (!pts.length) return Promise.resolve();
    const b = bbox(pts);
    this.flip = { axis, t: 0, cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2 };
    const start = performance.now();
    return new Promise((res) => {
      const step = () => {
        if (!this.flip) return res();
        this.flip.t = Math.min(1, (performance.now() - start) / dur);
        if (this.flip.t >= 1) {
          // Endzustand übernehmen
          const { cx, cy } = this.flip;
          for (const ink of this.inks) ink.pts = ink.pts.map((p) => axis === 'x' ? { x: 2 * cx - p.x, y: p.y } : { x: p.x, y: 2 * cy - p.y });
          this.flip = null;
          return res();
        }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  burst(p: Pt, n = 26, colors = ['#ffd23f', '#ff5d73', '#4cc9f0', '#b5ff6b', '#ffffff']) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 4;
      this.particles.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 40 + Math.random() * 30, color: colors[i % colors.length], size: 2 + Math.random() * 3 });
    }
  }

  celebrate() {
    for (let k = 0; k < 14; k++) {
      const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 5;
      this.particles.push({ x: 15, y: 30, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, life: 0, max: 70, color: '#fff', size: 0, text: ['⭐', '🌟', '✨', '💫'][k % 4] });
    }
    this.burst({ x: 15, y: 30 }, 50);
  }

  // ── Zeichnen ──
  private render(time: number) {
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.bg, 0, 0);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    c.lineCap = 'round'; c.lineJoin = 'round';

    this.drawAnchor(time);
    if (this.glyph) {
      if (this.template === 'trace') this.drawTraceTemplate(time);
      if (this.template === 'ghost' || this.ghostAlpha > 0) this.drawGhost();
    }
    this.drawInks(time);
    this.drawDemo();
    this.drawParticles();
  }

  private path(pts: Pt[]) {
    const c = this.ctx;
    c.beginPath();
    pts.forEach((p, i) => { const q = this.toPx(p); if (i) c.lineTo(q.x, q.y); else c.moveTo(q.x, q.y); });
  }

  private drawAnchor(time: number) {
    // Die Rakete parkt immer links und zeigt nach rechts → (Leserichtung).
    const c = this.ctx;
    const y = this.oy + 45 * this.s + Math.sin(time / 600) * 3;
    const x = this.anchorW * 0.45;
    const size = Math.min(this.anchorW * 0.75, 48, Math.max(18, 70 * this.s));
    c.save();
    c.translate(x, y);
    // Abgasstrahl
    c.globalAlpha = 0.5 + Math.sin(time / 90) * 0.15;
    c.fillStyle = '#ff9f1c';
    c.beginPath(); c.ellipse(-size * 0.55, 0, size * 0.25, size * 0.1, 0, 0, Math.PI * 2); c.fill();
    c.globalAlpha = 1;
    c.rotate(-ROCKET_BASE_ANGLE);
    c.font = `${size}px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(ROCKET, 0, 0);
    c.restore();
  }

  private drawTraceTemplate(time: number) {
    const c = this.ctx, t = this.tracer, strokes = this.strokes;
    const cur = t ? t.current : 0;
    const road = 7.5 * this.s;
    // „Straße“ für alle Striche
    for (const s of strokes) {
      if (s.length === 1) {
        const q = this.toPx(s[0]);
        c.fillStyle = 'rgba(255,255,255,0.12)';
        c.beginPath(); c.arc(q.x, q.y, road * 0.6, 0, Math.PI * 2); c.fill();
        continue;
      }
      c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = road;
      this.path(s); c.stroke();
    }
    strokes.forEach((s, i) => {
      if (i < cur) {
        // fertig: goldene Spur
        c.save(); c.shadowColor = '#ffd23f'; c.shadowBlur = 10;
        c.strokeStyle = '#ffd23f'; c.fillStyle = '#ffd23f'; c.lineWidth = 3.4 * this.s;
        if (s.length === 1) { const q = this.toPx(s[0]); c.beginPath(); c.arc(q.x, q.y, 2.2 * this.s, 0, Math.PI * 2); c.fill(); }
        else { this.path(s); c.stroke(); }
        c.restore();
      } else if (i === cur) {
        // aktuell: gestrichelte Mittellinie + Pfeile
        c.save();
        c.setLineDash([2 * this.s, 2.5 * this.s]);
        c.strokeStyle = 'rgba(255,255,255,0.85)'; c.lineWidth = 1.2 * this.s;
        if (s.length > 1) { this.path(s); c.stroke(); }
        c.restore();
        this.drawArrows(s);
        // bereits geschaffter Teil
        if (t && t.active && t.progress > 0) {
          c.save(); c.strokeStyle = 'rgba(255,210,63,0.55)'; c.lineWidth = 3.4 * this.s;
          this.path(s.slice(0, t.progress + 1)); c.stroke(); c.restore();
        }
      } else {
        c.save(); c.setLineDash([1.5 * this.s, 3 * this.s]);
        c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 1 * this.s;
        if (s.length > 1) { this.path(s); c.stroke(); }
        c.restore();
      }
    });
    // Startpunkt des aktuellen Strichs
    const s = strokes[cur];
    if (s && !(t && t.active)) {
      const q = this.toPx(s[0]);
      const pulsing = performance.now() < this.pulseUntil;
      const r = (pulsing ? 3.6 + Math.sin(time / 80) * 1.2 : 3 + Math.sin(time / 300) * 0.4) * this.s;
      c.save();
      c.shadowColor = '#3ddc84'; c.shadowBlur = pulsing ? 25 : 12;
      c.fillStyle = '#3ddc84';
      c.beginPath(); c.arc(q.x, q.y, r, 0, Math.PI * 2); c.fill();
      c.shadowBlur = 0;
      c.fillStyle = '#0b1026';
      c.font = `bold ${Math.round(3.6 * this.s)}px system-ui, sans-serif`;
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(String(cur + 1), q.x, q.y + 0.2 * this.s);
      c.restore();
    }
  }

  private drawArrows(s: Pt[]) {
    if (s.length < 2) return;
    const c = this.ctx;
    const every = 13; // Einheiten
    let acc = 6;
    c.save();
    c.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 1; i < s.length; i++) {
      acc += dist(s[i - 1], s[i]);
      if (acc >= every && i < s.length - 2) {
        acc = 0;
        const a = this.toPx(s[i - 1]), b = this.toPx(s[Math.min(s.length - 1, i + 1)]);
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        const q = this.toPx(s[i]);
        const L = 1.8 * this.s;
        c.beginPath();
        c.moveTo(q.x + Math.cos(ang) * L, q.y + Math.sin(ang) * L);
        c.lineTo(q.x + Math.cos(ang + 2.5) * L, q.y + Math.sin(ang + 2.5) * L);
        c.lineTo(q.x + Math.cos(ang - 2.5) * L, q.y + Math.sin(ang - 2.5) * L);
        c.closePath(); c.fill();
      }
    }
    c.restore();
  }

  private drawGhost() {
    const g = this.glyph!, c = this.ctx;
    c.save();
    c.globalAlpha = 0.35 * (this.template === 'ghost' ? 1 : this.ghostAlpha);
    c.strokeStyle = '#9fb3ff'; c.fillStyle = '#9fb3ff'; c.lineWidth = 3 * this.s;
    c.setLineDash([2 * this.s, 2 * this.s]);
    for (const s of g.strokes) {
      if (s.length === 1) { const q = this.toPx(s[0]); c.beginPath(); c.arc(q.x, q.y, 2 * this.s, 0, Math.PI * 2); c.fill(); }
      else { this.path(s); c.stroke(); }
    }
    c.restore();
  }

  private drawInks(time: number) {
    const c = this.ctx;
    this.inks = this.inks.filter((i) => i.alpha > 0.02);
    for (const k of this.kept) { c.save(); c.globalAlpha = k.alpha; this.drawPenStroke(k, time); c.restore(); }
    for (const ink of this.inks) {
      if (ink.fading) ink.alpha *= 0.9;
      c.save();
      c.globalAlpha = ink.alpha;
      if (this.flip) {
        const f = this.flip;
        const k = Math.cos(Math.PI * easeInOut(f.t)); // 1 → −1
        const ctr = this.toPx({ x: f.cx, y: f.cy });
        c.translate(ctr.x, ctr.y);
        if (f.axis === 'x') c.scale(k, 1); else c.scale(1, k);
        c.translate(-ctr.x, -ctr.y);
      }
      this.drawPenStroke(ink, time);
      c.restore();
    }
  }

  private drawPenStroke(ink: Ink, time: number) {
    const c = this.ctx, s = this.s, pts = ink.pts;
    // Schlanke Linie: wächst mit der Schrift, wird aber nie dicker als ein Filzstift.
    const w = Math.max(2.5, Math.min(2.2 * s, 7));
    if (pts.length === 1) {
      const q = this.toPx(pts[0]);
      c.fillStyle = penColor(ink.pen, 0, time);
      c.beginPath(); c.arc(q.x, q.y, w * 0.6, 0, Math.PI * 2); c.fill();
      return;
    }
    if (ink.pen === 'regenbogen' || ink.pen === 'feuer' || ink.pen === 'galaxie') {
      c.lineWidth = w;
      for (let i = 1; i < pts.length; i++) {
        const col = penColor(ink.pen, i, time);
        c.strokeStyle = col;
        const a = this.toPx(pts[i - 1]), b = this.toPx(pts[i]);
        c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      }
      return;
    }
    const col = penColor(ink.pen, 0, time);
    c.strokeStyle = col; c.lineWidth = w;
    this.path(pts); c.stroke();
    if (ink.pen === 'komet' || ink.pen === 'laser') {
      c.strokeStyle = '#ffffff'; c.lineWidth = w * 0.3;
      this.path(pts); c.stroke();
    }
  }

  private drawDemo() {
    const d = this.demo;
    if (!d) return;
    const s = this.strokes[d.stroke];
    if (!s) return;
    const c = this.ctx;
    const n = s.length;
    const idx = Math.min(n - 1, Math.floor(easeInOut(d.t) * (n - 1)));
    // Spur hinter der Rakete
    if (n > 1) {
      c.save(); c.strokeStyle = 'rgba(255, 159, 28, 0.85)'; c.lineWidth = 2.6 * this.s;
      c.shadowColor = '#ff9f1c'; c.shadowBlur = 14;
      this.path(s.slice(0, idx + 1)); c.stroke(); c.restore();
    }
    const p = this.toPx(s[idx]);
    const nxt = this.toPx(s[Math.min(n - 1, idx + 2)]), prv = this.toPx(s[Math.max(0, idx - 2)]);
    const ang = n > 1 ? Math.atan2(nxt.y - prv.y, nxt.x - prv.x) : 0;
    c.save();
    c.translate(p.x, p.y);
    c.rotate(ang - ROCKET_BASE_ANGLE);
    const size = Math.max(26, 9 * this.s);
    c.font = `${size}px system-ui, "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(ROCKET, 0, 0);
    c.restore();
    if (Math.random() < 0.6) this.particles.push({ x: s[idx].x, y: s[idx].y, vx: (Math.random() - 0.5) * 0.4, vy: (Math.random() - 0.5) * 0.4, life: 0, max: 22, color: Math.random() < 0.5 ? '#ffd23f' : '#ff7b00', size: 2.5 });
  }

  private drawParticles() {
    const c = this.ctx;
    this.particles = this.particles.filter((p) => p.life < p.max);
    for (const p of this.particles) {
      p.life++;
      p.x += p.vx * 0.35; p.y += p.vy * 0.35;
      p.vy += 0.03;
      const a = 1 - p.life / p.max;
      const q = this.toPx(p);
      c.globalAlpha = a;
      if (p.text) {
        c.font = `${Math.round(5 * this.s)}px system-ui, sans-serif`;
        c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(p.text, q.x, q.y);
      } else {
        c.fillStyle = p.color;
        c.beginPath(); c.arc(q.x, q.y, p.size * (0.4 + a * 0.6), 0, Math.PI * 2); c.fill();
      }
    }
    c.globalAlpha = 1;
  }
}

function penColor(pen: string, i: number, time: number): string {
  switch (pen) {
    case 'regenbogen': return `hsl(${(i * 7 + time / 20) % 360} 95% 65%)`;
    case 'feuer': return `hsl(${20 + 22 * Math.sin(i / 4 + time / 150)} 100% ${55 + 10 * Math.sin(i / 3)}%)`;
    case 'komet': return '#7fd8ff';
    case 'laser': return '#39ff14';
    case 'galaxie': return `hsl(${250 + 50 * Math.sin(i / 6 + time / 400)} 90% 70%)`;
    default: return '#ffd23f';
  }
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
export const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
