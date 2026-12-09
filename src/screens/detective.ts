import { say, stopSpeaking } from '../audio/speech';
import { sfx, vibrate } from '../audio/sfx';
import { wait } from '../engine/board';
import { isSymmetric } from '../engine/recognize';
import { describe, GLYPHS } from '../glyphs/glyphs';
import type { Glyph } from '../glyphs/types';
import { addStars, completeMission, detectiveBest, pickMix, record, setDetectiveBest, totalStars } from '../state/progress';
import { ask, glyphSvg, h, overlay, shuffle } from '../ui/dom';
import { back, DISMISS_EVENT, setLeaveGuard } from '../ui/router';
import { holdTimeLimit } from '../ui/timelimit';

const ROUNDS = 6;

/** Mini-Spiel: richtig herum geschriebene Zeichen-Asteroiden abschießen, gespiegelte stehen lassen. */
export function detective(root: HTMLElement) {
  const releaseTime = holdTimeLimit();
  let alive = true;
  const candidates = GLYPHS.filter((g) => !isSymmetric(g));
  const targets: Glyph[] = pickMix(candidates, ROUNDS);

  const starCount = h('span', { class: 'star-count' }, `⭐ ${totalStars()}`);
  const task = h('div', { class: 'det-task' });
  const field = h('div', { class: 'det-field' });
  const bubble = h('div', { class: 'bubble' });
  const progress = h('div', { class: 'queue-dots' }, ...targets.map(() => h('span', { class: 'qdot' })));
  root.append(h('div', { class: 'screen detective' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Zurück', onclick: back }, '←'),
      h('h2', {}, '🔍 Spiegel-Detektiv'), starCount),
    progress, task, field, bubble));

  setLeaveGuard(async () => {
    void say('Willst du wirklich aufhören?');
    const leave = await ask(root, { emoji: '🕵️', title: 'Wirklich aufhören?', no: 'Weiter spielen', yes: 'Aufhören', dismissEvent: DISMISS_EVENT });
    if (!leave) stopSpeaking();
    return leave;
  });

  async function round(gl: Glyph, idx: number): Promise<boolean> {
    const d = describe(gl);
    // Die richtige Schreibweise wird nicht gezeigt – sonst müsste man nur vergleichen. Das Anlautbild
    // sagt, welches Zeichen gemeint ist (wichtig bei b/d und p/q, wo das Spiegelbild der andere
    // Buchstabe ist). Erst nach einem Fehlgriff erscheint das Vorbild als Hilfe.
    const announce = () => void say(`Schieß alle richtigen ab: ${d.spoken}. Gespiegelte bleiben stehen!`);
    const example = h('span', { class: 'det-example', hidden: true }, glyphSvg(gl, { color: '#ffd23f', width: 6 }));
    task.replaceChildren(
      h('span', {}, 'Schieß alle richtigen ab:'),
      h('button', { class: 'det-hint', 'aria-label': 'Aufgabe nochmal hören', onclick: announce }, d.emoji, h('span', { class: 'det-ear' }, '🔊')),
      example);
    announce();
    bubble.textContent = 'Tippe nur die richtig herum geschriebenen an!';

    const nOk = 3 + Math.floor(Math.random() * 2);
    const items = shuffle([...Array(nOk).fill(false), ...Array(6 - nOk).fill(true)] as boolean[]);
    let left = nOk;
    let clean = true;
    field.replaceChildren();

    return new Promise((resolve) => {
      items.forEach((mirrored, i) => {
        const rot = (Math.random() - 0.5) * 16;
        const el = h('button', {
          class: 'asteroid',
          style: `--d:${(i * 0.37) % 2}s; --r:${rot}deg`,
          'aria-label': mirrored ? 'gespiegelt' : 'richtig',
        }, glyphSvg(gl, { mirrored, color: '#ffffff', width: 6 }));
        el.onclick = async () => {
          if (el.classList.contains('gone') || !alive) return;
          if (!mirrored) {
            el.classList.add('gone'); sfx.boom(); vibrate(30);
            left--;
            if (left === 0) {
              progress.children[idx]?.classList.add('done');
              bubble.textContent = clean ? 'Alle erwischt! Super Detektiv!' : 'Alle erwischt!';
              sfx.success();
              await wait(1100);
              resolve(clean);
            }
          } else {
            clean = false;
            el.classList.remove('wobble'); void el.offsetWidth; el.classList.add('wobble');
            sfx.hint();
            record(gl.char, 'mirrored', false);
            example.hidden = false;
            bubble.textContent = 'Oh, der ist gespiegelt! Schau oben nach, wie es richtig aussieht.';
            void say('Der ist gespiegelt!');
          }
        };
        field.appendChild(el);
      });
    });
  }

  if (!targets.length) {
    bubble.textContent = 'Hier gibt es noch nichts zu entdecken. Im Elternbereich werden die Zeichen freigeschaltet, die schon dran waren.';
    setLeaveGuard(null);
    return () => { alive = false; releaseTime(); stopSpeaking(); };
  }

  (async () => {
    let perfect = 0;
    for (let i = 0; i < targets.length; i++) {
      if (!alive) return;
      if (await round(targets[i], i)) perfect++;
    }
    if (!alive) return;
    setLeaveGuard(null);
    completeMission(perfect / targets.length);
    addStars(perfect);
    setDetectiveBest(perfect);
    starCount.textContent = `⭐ ${totalStars()}`;
    void say(`Fall gelöst! ${perfect} Sterne.`);
    await overlay(root, h('div', { class: 'finish' },
      h('div', { class: 'finish-rocket' }, '🕵️'),
      h('h2', {}, 'Fall gelöst!'),
      h('div', { class: 'finish-stars' }, `+${perfect} ⭐`),
      h('p', { class: 'muted' }, `Bester Fall: ${detectiveBest()} von ${ROUNDS}`)));
    if (alive) back();
  })();

  return () => { alive = false; releaseTime(); stopSpeaking(); };
}
