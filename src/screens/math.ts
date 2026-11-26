import { say } from '../audio/speech';
import { sfx } from '../audio/sfx';
import { wait } from '../engine/board';
import { byGroup, shortName, zahlwort } from '../glyphs/glyphs';
import { enabled } from '../state/progress';
import { h } from '../ui/dom';
import { back, go } from '../ui/router';
import { shapeHunt } from './shapes';
import { numberGlyphs, slotEl, writeGame, type Round, type Slot } from './writegame';

const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
const digits = () => enabled(byGroup('ziffern'));

/** Kästchen für eine Zahl (10 = zwei Kästchen nebeneinander). */
function numberCell(n: number): { cell: HTMLElement; slots: Slot[] } {
  const slots = numberGlyphs(n).map((g) => ({ glyph: g, el: slotEl('digit') }));
  return { cell: h('span', { class: 'num-cell gap' }, ...slots.map((s) => s.el)), slots };
}
const fixedCell = (n: number) => h('span', { class: 'num-cell' }, String(n));

// ───────────── Countdown: Zahlenreihe, Vorgänger, Nachfolger, Nachbarzahlen ─────────────
function countdownRound(): Round {
  const kind = Math.random();
  if (kind < 0.45) {
    // Rückwärts zählen wie beim Raketenstart
    const start = rnd(4, 10);
    const seq = [0, 1, 2, 3, 4].map((k) => start - k);
    const gap = rnd(1, 4);
    const nc = numberCell(seq[gap]);
    const rocket = h('span', { class: 'cd-rocket' }, '🚀');
    const row = h('div', { class: 'num-row' }, ...seq.map((n, i) => (i === gap ? nc.cell : fixedCell(n))), rocket);
    return {
      prompt: h('div', { class: 'math-prompt' }, row),
      slots: nc.slots,
      task: `Countdown! ${seq.slice(0, gap).map(zahlwort).join(', ')} … welche Zahl kommt jetzt?`,
      wrong: (got) => `Das ist ${shortName(got)}. Zähl nochmal rückwärts: ${seq.slice(0, gap).map(zahlwort).join(', ')} …`,
      solved: async () => { rocket.classList.add('launch'); sfx.whoosh(); await wait(900); },
    };
  }
  if (kind < 0.75) {
    // Vorwärts: Nachfolger
    const start = rnd(0, 6);
    const seq = [0, 1, 2, 3, 4].map((k) => start + k);
    const gap = rnd(1, 4);
    const nc = numberCell(seq[gap]);
    return {
      prompt: h('div', { class: 'math-prompt' }, h('div', { class: 'num-row' }, ...seq.map((n, i) => (i === gap ? nc.cell : fixedCell(n))))),
      slots: nc.slots,
      task: `Welche Zahl fehlt? ${seq.slice(0, gap).map(zahlwort).join(', ')} …`,
      wrong: (got) => `Das ist ${shortName(got)}. Zähl nochmal: ${seq.slice(0, gap).map(zahlwort).join(', ')} …`,
    };
  }
  // Nachbarzahlen: Vorgänger und Nachfolger
  const n = rnd(1, 9);
  const left = numberCell(n - 1), right = numberCell(n + 1);
  return {
    prompt: h('div', { class: 'math-prompt' },
      h('div', { class: 'num-row neighbors' }, left.cell, h('span', { class: 'num-cell center' }, String(n)), right.cell),
      h('div', { class: 'num-labels' }, h('span', {}, 'Vorgänger'), h('span', {}, ''), h('span', {}, 'Nachfolger'))),
    slots: [...left.slots, ...right.slots],
    task: `Wie heißen die Nachbarzahlen von ${zahlwort(n)}? Zuerst der Vorgänger, dann der Nachfolger.`,
    wrong: (got) => `Das ist ${shortName(got)}. Der Vorgänger ist eins weniger als ${zahlwort(n)}, der Nachfolger eins mehr.`,
  };
}

export const countdown = writeGame({
  title: '🚀 Countdown',
  candidates: digits,
  rounds: () => Array.from({ length: 5 }, countdownRound),
});

// ───────────── Blitzblick: Anzahl kurz sehen, Zahl schreiben ─────────────
/** Punktebild als SVG: Würfelbild (1–6) oder Zehnerfeld (2×5, Fünfer farbig gebündelt). */
function dotPicture(n: number): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const dot = (x: number, y: number, color: string) => {
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', String(x)); c.setAttribute('cy', String(y)); c.setAttribute('r', '8');
    c.setAttribute('fill', color);
    svg.appendChild(c);
  };
  if (n <= 6 && Math.random() < 0.5) {
    svg.setAttribute('viewBox', '0 0 80 80');
    svg.setAttribute('class', 'dots dice');
    const P: Record<number, [number, number][]> = {
      1: [[40, 40]], 2: [[20, 20], [60, 60]], 3: [[20, 20], [40, 40], [60, 60]],
      4: [[20, 20], [60, 20], [20, 60], [60, 60]], 5: [[20, 20], [60, 20], [40, 40], [20, 60], [60, 60]],
      6: [[20, 18], [60, 18], [20, 40], [60, 40], [20, 62], [60, 62]],
    };
    for (const [x, y] of P[n]) dot(x, y, '#ffd23f');
  } else {
    // Zehnerfeld: oben 5, unten 5 – erste Fünf rot, dann blau (wie im Mathebuch)
    svg.setAttribute('viewBox', '0 0 120 52');
    svg.setAttribute('class', 'dots field');
    for (let i = 0; i < 10; i++) {
      const x = 12 + (i % 5) * 24, y = 14 + Math.floor(i / 5) * 24;
      const r = document.createElementNS(ns, 'rect');
      r.setAttribute('x', String(x - 11)); r.setAttribute('y', String(y - 11));
      r.setAttribute('width', '22'); r.setAttribute('height', '22');
      r.setAttribute('fill', 'none'); r.setAttribute('stroke', 'rgba(160,175,255,0.45)');
      svg.appendChild(r);
      if (i < n) dot(x, y, i < 5 ? '#ff5d73' : '#4cc9f0');
    }
  }
  return svg;
}

function blitzRound(): Round {
  const n = rnd(1, 10);
  const pic = h('div', { class: 'blitz-pic' }, dotPicture(n));
  const cover = h('div', { class: 'blitz-cover' }, '☁️ Wie viele waren es?');
  const nc = numberCell(n);
  const show = async (ms: number) => { cover.hidden = true; await wait(ms); cover.hidden = false; };
  cover.hidden = true;
  return {
    prompt: h('div', { class: 'math-prompt blitz' }, h('div', { class: 'blitz-box' }, pic, cover), h('div', { class: 'num-row' }, nc.cell)),
    slots: nc.slots,
    task: 'Blitzblick! Schau genau hin, wie viele Punkte es sind.',
    start: async () => { await wait(1600); cover.hidden = false; void say('Wie viele waren es? Schreib die Zahl.'); },
    wrong: (got) => `Das ist ${shortName(got)}. Schau nochmal ganz genau hin!`,
    retry: () => show(1600),
    solved: async () => { cover.hidden = true; },
  };
}

export const blitz = writeGame({
  title: '⚡ Blitzblick',
  candidates: digits,
  rounds: () => Array.from({ length: 5 }, blitzRound),
});

// ───────────── Krater-Schüttelbox: Zahlen zerlegen ─────────────
function shakeRound(): Round {
  const total = rnd(3, 10);
  const seen = rnd(0, total - 1);
  const hidden = total - seen;
  const star = () => h('span', { class: 'box-star' }, '⭐');
  const lid = h('div', { class: 'box-lid' }, '?');
  const hiddenStars = h('div', { class: 'box-half hidden-half' }, ...Array.from({ length: hidden }, star), lid);
  const nc = numberCell(hidden);
  return {
    prompt: h('div', { class: 'math-prompt' },
      h('div', { class: 'shake-box' },
        h('div', { class: 'box-label' }, `In der Box: ${total}`),
        h('div', { class: 'box-halves' }, h('div', { class: 'box-half' }, ...Array.from({ length: seen }, star)), hiddenStars)),
      h('div', { class: 'num-row' }, h('span', { class: 'num-cell' }, String(seen)), h('span', { class: 'op' }, '+'), nc.cell, h('span', { class: 'op' }, '='), h('span', { class: 'num-cell' }, String(total)))),
    slots: nc.slots,
    task: `In der Box sind ${zahlwort(total)} Sterne. ${zahlwort(seen)} siehst du. Wie viele sind unter dem Deckel?`,
    wrong: (got) => `Das ist ${shortName(got)}. ${zahlwort(seen)} und wie viele sind zusammen ${zahlwort(total)}? Zähl weiter!`,
    solved: async () => { lid.classList.add('open'); sfx.star(); await wait(900); },
  };
}

export const shakeBox = writeGame({
  title: '📦 Krater-Schüttelbox',
  candidates: digits,
  rounds: () => Array.from({ length: 5 }, shakeRound),
});

// ───────────── Menü ─────────────
export function mathStation(root: HTMLElement) {
  const tile = (emoji: string, name: string, info: string, screen: Parameters<typeof go>[0]) =>
    h('button', { class: 'planet', style: '--c:#f4a259', onclick: () => { sfx.tap(); go(screen); } },
      h('span', { class: 'planet-emoji' }, emoji), h('span', { class: 'planet-name' }, name), h('span', { class: 'planet-stars' }, info));
  root.append(h('div', { class: 'screen' },
    h('header', { class: 'topbar' }, h('button', { class: 'icon-btn', 'aria-label': 'Zurück', onclick: back }, '←'), h('h2', {}, '🔢 Mathe-Station')),
    h('div', { class: 'planets' },
      tile('🚀', 'Countdown', 'Zahlenreihe, Vorgänger, Nachfolger', countdown),
      tile('⚡', 'Blitzblick', 'Punkte sehen, Zahl schreiben', blitz),
      tile('📦', 'Krater-Schüttelbox', 'Zahlen zerlegen bis 10', shakeBox),
      tile('🔺', 'Formen-Jagd', 'Kreis, Dreieck, Quadrat, Rechteck', shapeHunt))));
}
