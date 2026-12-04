import { say, stopSpeaking } from '../audio/speech';
import { sfx, vibrate } from '../audio/sfx';
import { wait } from '../engine/board';
import { addStars, completeMission, totalStars } from '../state/progress';
import { ask, h, overlay, pick, shuffle } from '../ui/dom';
import { back, DISMISS_EVENT, setLeaveGuard } from '../ui/router';
import { holdTimeLimit } from '../ui/timelimit';

type Kind = 'kreis' | 'dreieck' | 'quadrat' | 'rechteck' | 'viereck';
type Target = Kind;

const NAME: Record<Kind, { one: string; many: string }> = {
  kreis: { one: 'ein Kreis', many: 'Kreise' },
  dreieck: { one: 'ein Dreieck', many: 'Dreiecke' },
  quadrat: { one: 'ein Quadrat', many: 'Quadrate' },
  rechteck: { one: 'ein Rechteck', many: 'Rechtecke' },
  viereck: { one: 'ein Viereck', many: 'Vierecke' },
};
const COLORS = ['#ffd23f', '#ff5d73', '#4cc9f0', '#b5ff6b', '#c77dff', '#ff9f1c'];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

/** Gehört die Form zur gesuchten Art? Quadrate und Rechtecke sind auch Vierecke. */
const matches = (k: Kind, t: Target) => (t === 'viereck' ? k === 'quadrat' || k === 'rechteck' || k === 'viereck' : k === t);

function rotate(pts: [number, number][], deg: number): [number, number][] {
  const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return pts.map(([x, y]) => [50 + (x - 50) * c - (y - 50) * s, 50 + (x - 50) * s + (y - 50) * c]);
}

/** Zufällige Form als SVG (viewBox 0 0 100 100), in unterschiedlicher Größe und Drehung. */
function shapeSvg(k: Kind, color: string): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  let el: SVGElement;
  if (k === 'kreis') {
    el = document.createElementNS(ns, 'circle');
    el.setAttribute('cx', '50'); el.setAttribute('cy', '50'); el.setAttribute('r', String(rnd(28, 40)));
  } else {
    let pts: [number, number][];
    if (k === 'quadrat') { const s = rnd(26, 34); pts = [[50 - s, 50 - s], [50 + s, 50 - s], [50 + s, 50 + s], [50 - s, 50 + s]]; }
    else if (k === 'rechteck') { const w = rnd(36, 44), hh = w / rnd(1.7, 2.4); pts = [[50 - w, 50 - hh], [50 + w, 50 - hh], [50 + w, 50 + hh], [50 - w, 50 + hh]]; }
    else if (k === 'viereck') {
      pts = pick([
        [[30, 25], [70, 25], [88, 75], [12, 75]], // Trapez
        [[50, 10], [85, 50], [50, 90], [15, 50]], // Raute
        [[20, 30], [75, 15], [85, 80], [25, 70]], // schiefes Viereck
      ]) as [number, number][];
    } else {
      pts = pick([
        [[50, 12], [88, 80], [12, 80]],
        [[15, 15], [15, 85], [85, 85]],
        [[10, 75], [90, 75], [60, 20]],
      ]) as [number, number][];
    }
    pts = rotate(pts, k === 'quadrat' || k === 'rechteck' ? rnd(0, 45) : rnd(-30, 30));
    el = document.createElementNS(ns, 'polygon');
    el.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
  }
  el.setAttribute('fill', color);
  el.setAttribute('stroke', 'rgba(255,255,255,0.8)');
  el.setAttribute('stroke-width', '3');
  el.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(el);
  return svg;
}

/** n Vierecke, möglichst verschiedene (Quadrat, Rechteck, anderes Viereck). */
function vierecke(n: number): Kind[] {
  const kinds = shuffle(['quadrat', 'rechteck', 'viereck'] as Kind[]);
  return Array.from({ length: n }, (_, i) => kinds[i % kinds.length]);
}

const TARGETS: Target[] = ['kreis', 'dreieck', 'quadrat', 'rechteck', 'viereck'];

/** Formen-Jagd: alle Formen einer Art antippen (abschießen). */
export function shapeHunt(root: HTMLElement) {
  const releaseTime = holdTimeLimit();
  let alive = true;
  const rounds: Target[] = [...shuffle(TARGETS), pick(TARGETS)];
  const starCount = h('span', { class: 'star-count' }, `⭐ ${totalStars()}`);
  const task = h('div', { class: 'det-task' });
  const field = h('div', { class: 'det-field' });
  const bubble = h('div', { class: 'bubble' });
  const progress = h('div', { class: 'queue-dots' }, ...rounds.map(() => h('span', { class: 'qdot' })));
  root.append(h('div', { class: 'screen detective' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Zurück', onclick: back }, '←'),
      h('h2', {}, '🔺 Formen-Jagd'), starCount),
    progress, task, field, bubble));

  setLeaveGuard(async () => {
    void say('Willst du wirklich aufhören?');
    const leave = await ask(root, { emoji: '🔺', title: 'Wirklich aufhören?', no: 'Weiter spielen', yes: 'Aufhören', dismissEvent: DISMISS_EVENT });
    if (!leave) stopSpeaking();
    return leave;
  });

  function round(t: Target, idx: number): Promise<boolean> {
    // Bei „Rechteck“ keine Quadrate als Ablenkung (ein Quadrat ist auch ein Rechteck).
    const others = (['kreis', 'dreieck', 'quadrat', 'rechteck', 'viereck'] as Kind[])
      .filter((k) => !matches(k, t) && !(t === 'rechteck' && k === 'quadrat'));
    const nHit = Math.floor(rnd(2, 4.99));
    const kinds: Kind[] = t === 'viereck'
      ? shuffle([...vierecke(nHit), ...Array.from({ length: 6 - nHit }, () => pick(others))])
      : shuffle([...Array.from({ length: nHit }, () => t as Kind), ...Array.from({ length: 6 - nHit }, () => pick(others))]);
    const hits = kinds.filter((k) => matches(k, t)).length;
    task.textContent = `Schieß alle ${NAME[t].many} ab!`;
    void say(`Schieß alle ${NAME[t].many} ab!${t === 'viereck' ? ' Tipp: Alles mit vier Ecken.' : ''}`);
    bubble.textContent = t === 'viereck' ? 'Tipp: Alles mit vier Ecken ist ein Viereck.' : 'Tippe die richtigen Formen an!';
    let left = hits, clean = true;
    field.replaceChildren();
    return new Promise((resolve) => {
      kinds.forEach((k, i) => {
        const el = h('button', { class: 'shape-target', style: `--d:${(i * 0.37) % 2}s`, 'aria-label': NAME[k].one }, shapeSvg(k, pick(COLORS)));
        el.onclick = async () => {
          if (el.classList.contains('gone') || !alive) return;
          if (matches(k, t)) {
            el.classList.add('gone'); sfx.boom(); vibrate(30);
            if (--left === 0) {
              progress.children[idx]?.classList.add('done');
              bubble.textContent = clean ? 'Alle erwischt! Super!' : 'Alle erwischt!';
              sfx.success();
              await wait(1000);
              resolve(clean);
            }
          } else {
            clean = false;
            el.classList.remove('wobble'); void el.offsetWidth; el.classList.add('wobble');
            sfx.hint();
            const txt = `Das ist ${NAME[k].one}.`;
            bubble.textContent = txt;
            void say(txt);
          }
        };
        field.appendChild(el);
      });
    });
  }

  (async () => {
    let perfect = 0;
    for (let i = 0; i < rounds.length; i++) {
      if (!alive) return;
      if (await round(rounds[i], i)) perfect++;
    }
    if (!alive) return;
    setLeaveGuard(null);
    completeMission(perfect / rounds.length);
    const earned = perfect + 1;
    addStars(earned);
    starCount.textContent = `⭐ ${totalStars()}`;
    void say(`Super! ${earned} Sterne.`);
    await overlay(root, h('div', { class: 'finish' },
      h('div', { class: 'finish-rocket' }, '🔺'), h('h2', {}, 'Alle Formen erwischt!'), h('div', { class: 'finish-stars' }, `+${earned} ⭐`)));
    if (alive) back();
  })();

  return () => { alive = false; releaseTime(); stopSpeaking(); };
}
