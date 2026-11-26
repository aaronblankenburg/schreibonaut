import type { Glyph } from '../glyphs/types';

type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown> & { class?: string; style?: string; onclick?: (e: MouseEvent) => void };

/** Kleiner DOM-Helfer: h('div', { class: 'x' }, 'Text', h('span', {}, '…')) */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else if (k === 'class') el.className = String(v);
    else if (k === 'style') el.setAttribute('style', String(v));
    else if (k in el && typeof v !== 'string') (el as unknown as Record<string, unknown>)[k] = v;
    else el.setAttribute(k, String(v));
  }
  for (const c of children) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

/** Zeichen als SVG aus den Strichdaten (gleiche Form wie beim Schreiben). */
export function glyphSvg(gl: Glyph, opts: { mirrored?: boolean; color?: string; width?: number; lines?: boolean; range?: [number, number] } = {}): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const pad = 6;
  const [y0, y1] = opts.range ?? glyphRange([gl]);
  const x0 = gl.minX - pad, x1 = gl.maxX + pad;
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `${x0} ${y0} ${x1 - x0} ${y1 - y0}`);
  svg.setAttribute('class', 'glyph-svg');
  const g = document.createElementNS(ns, 'g');
  if (opts.mirrored) g.setAttribute('transform', `translate(${gl.minX + gl.maxX} 0) scale(-1 1)`);
  const color = opts.color ?? 'currentColor';
  const width = opts.width ?? 5;
  if (opts.lines) {
    for (const y of [0, 30, 60, 90]) {
      if (y < y0 || y > y1) continue;
      const l = document.createElementNS(ns, 'line');
      l.setAttribute('x1', String(x0)); l.setAttribute('x2', String(x1));
      l.setAttribute('y1', String(y)); l.setAttribute('y2', String(y));
      l.setAttribute('stroke', 'rgba(160,175,255,0.35)'); l.setAttribute('stroke-width', y === 60 ? '1.4' : '0.8');
      svg.appendChild(l);
    }
  }
  for (const s of gl.strokes) {
    if (s.length === 1) {
      const c = document.createElementNS(ns, 'circle');
      c.setAttribute('cx', String(s[0].x)); c.setAttribute('cy', String(s[0].y));
      c.setAttribute('r', String(width * 0.6)); c.setAttribute('fill', color);
      g.appendChild(c);
      continue;
    }
    const p = document.createElementNS(ns, 'polyline');
    p.setAttribute('points', s.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' '));
    p.setAttribute('fill', 'none'); p.setAttribute('stroke', color);
    p.setAttribute('stroke-width', String(width));
    p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round');
    g.appendChild(p);
  }
  svg.appendChild(g);
  return svg;
}

/** Gemeinsamer senkrechter Bildausschnitt, damit groß und klein im richtigen Größenverhältnis stehen. */
export function glyphRange(gls: Glyph[]): [number, number] {
  const ys = gls.flatMap((g) => g.strokes.flat().map((p) => p.y));
  const top = Math.min(...ys), bottom = Math.max(...ys);
  return [top < -2 ? -14 : top < 25 ? -4 : 22, bottom > 62 ? 94 : 66];
}

export const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
export function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

export function starsText(n: number, max = 3) {
  return '★'.repeat(n) + '☆'.repeat(Math.max(0, max - n));
}

/** Kindgerechte Ja/Nein-Frage als Overlay. Gibt true zurück, wenn „yes“ gewählt wurde. */
export function ask(root: HTMLElement, opts: { emoji: string; title: string; yes: string; no: string; dismissEvent?: string }): Promise<boolean> {
  return new Promise((res) => {
    const done = (v: boolean) => {
      ov.remove();
      if (opts.dismissEvent) window.removeEventListener(opts.dismissEvent, onDismiss);
      res(v);
    };
    const onDismiss = () => done(false);
    const ov = h('div', { class: 'overlay' },
      h('div', { class: 'overlay-card' },
        h('div', { class: 'finish-rocket' }, opts.emoji),
        h('h2', {}, opts.title),
        h('button', { class: 'btn big primary', onclick: () => done(false) }, opts.no),
        h('button', { class: 'btn big', onclick: () => done(true) }, opts.yes)));
    if (opts.dismissEvent) window.addEventListener(opts.dismissEvent, onDismiss);
    root.appendChild(ov);
  });
}

/** Overlay mit Inhalt; resolve beim Klick auf den Knopf. */
export function overlay(root: HTMLElement, content: Node, button = 'Weiter 🚀'): Promise<void> {
  return new Promise((res) => {
    const ov = h('div', { class: 'overlay' },
      h('div', { class: 'overlay-card' }, content,
        h('button', { class: 'btn big primary', onclick: () => { ov.remove(); res(); } }, button)));
    root.appendChild(ov);
  });
}
