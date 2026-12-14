import { praise, say, stopSpeaking } from '../audio/speech';
import { sfx, vibrate } from '../audio/sfx';
import { Board, isPenMode, wait } from '../engine/board';
import { analyze, lineFit, lineSpan, type Verdict } from '../engine/recognize';
import { Tracer } from '../engine/tracer';
import { describe, shortName } from '../glyphs/glyphs';
import type { Glyph, Pt } from '../glyphs/types';
import {
  addStars, awardStars, completeMission, currentPen, PENS, record, settings, stickerCount, STICKERS, toleranceFactor, totalStars,
} from '../state/progress';
import { ask, glyphSvg, h, overlay } from '../ui/dom';
import { DISMISS_EVENT, setLeaveGuard } from '../ui/router';
import { holdTimeLimit } from '../ui/timelimit';


class Exit extends Error {}

/**
 * Übungsablauf für eine Liste von Zeichen: erst nachspuren, dann frei schreiben.
 * Bei Spiegelung: Umklapp-Animation, Eselsbrücke, nochmal nachspuren, nochmal frei.
 */
export function practice(queue: Glyph[], onExit: () => void) {
  return (root: HTMLElement) => {
    const releaseTime = holdTimeLimit();
    let alive = true;
    const check = () => { if (!alive) throw new Exit(); };

    // ── Aufbau ──
    const starCount = h('span', { class: 'star-count' }, `⭐ ${totalStars()}`);
    const charBox = h('div', { class: 'char-box' });
    const dots = h('div', { class: 'queue-dots' }, ...queue.map(() => h('span', { class: 'qdot' })));
    const speakBtn = h('button', { class: 'icon-btn', 'aria-label': 'Nochmal vorlesen' }, '🔊');
    const top = h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Zurück', onclick: () => onExit() }, '←'),
      charBox, starCount, speakBtn);
    const stage = h('div', { class: 'stage' });
    const bubble = h('div', { class: 'bubble' });
    const btnClear = h('button', { class: 'btn' }, '↺ Nochmal');
    const btnHelp = h('button', { class: 'btn' }, '💡 Zeig mal');
    const btnDone = h('button', { class: 'btn primary' }, '✓ Fertig');
    const bottom = h('footer', { class: 'bottombar' }, btnClear, btnHelp, btnDone);
    root.append(h('div', { class: 'screen practice' }, top, dots, stage, bubble, bottom));

    // Mitten in der Übung: vor dem Verlassen nachfragen (←-Knopf und Zurück-Taste des Handys).
    setLeaveGuard(async () => {
      board.inputEnabled = false;
      void say('Willst du wirklich aufhören?');
      const leave = await ask(root, { emoji: '🚀', title: 'Wirklich aufhören?', no: 'Weiter üben', yes: 'Aufhören', dismissEvent: DISMISS_EVENT });
      board.inputEnabled = true;
      if (!leave) stopSpeaking();
      return leave;
    });

    const board = new Board(stage);
    board.sizeLimit = settings().writeSize;
    board.pen = currentPen();

    let lastSpoken = '';
    let lastSpokenAt = 0;
    /** Text anzeigen und vorlesen (gleiche Hinweise nicht im Sekundentakt wiederholen). */
    const tell = (text: string, opts: { speak?: boolean; force?: boolean } = {}) => {
      bubble.textContent = text;
      bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
      const now = Date.now();
      if (opts.speak === false) return Promise.resolve();
      if (!opts.force && text === lastSpoken && now - lastSpokenAt < 4000) return Promise.resolve();
      lastSpoken = text; lastSpokenAt = now;
      return say(text);
    };

    const setButtons = (mode: 'trace' | 'free' | 'busy') => {
      btnDone.hidden = mode !== 'free';
      btnClear.hidden = mode === 'busy';
      btnHelp.hidden = mode === 'busy';
    };

    let currentTask = '';
    speakBtn.onclick = () => { if (currentTask) void tell(currentTask, { force: true }); };

    // ── Schritt 1: Nachspuren ──
    async function traceStep(gl: Glyph, intro: string): Promise<number> {
      check();
      setButtons('busy');
      board.clearInks();
      board.template = 'trace';
      const tracer = new Tracer(gl, toleranceFactor());
      board.tracer = tracer;
      currentTask = intro;
      board.inputEnabled = false;
      void tell(intro);
      sfx.whoosh();
      await board.playDemo(0, Infinity, 1.1);
      check();
      board.inputEnabled = true;
      setButtons('trace');
      tell('Fang beim grünen Punkt an!', { speak: false });

      return new Promise<number>((resolve) => {
        const strokeFinished = (ev: 'strokeDone' | 'glyphDone') => {
          const end = board.inks[board.inks.length - 1]?.pts.at(-1);
          board.dropLastInk(); sfx.pop(); vibrate();
          if (end) board.burst(end, 12);
          if (ev === 'glyphDone') {
            board.handlers = {};
            resolve(tracer.slips);
          } else {
            tell(`Super! Jetzt Strich ${tracer.current + 1}.`, { speak: false });
          }
        };
        btnClear.onclick = () => { tracer.reset(); board.clearInks(); board.pulseStart(); };
        btnHelp.onclick = () => { if (!tracer.done) void board.playDemo(tracer.current, 1); };
        board.handlers = {
          down: (p: Pt) => {
            const ev = tracer.begin(p);
            if (ev === 'started') { board.beginInk(p); sfx.tap(); }
            else if (ev === 'wrongStart') {
              board.pulseStart(); sfx.hint();
              void tell(tracer.current === 0 ? 'Fang beim grünen Punkt an!' : `Jetzt Strich ${tracer.current + 1}: beim grünen Punkt anfangen!`);
            }
          },
          move: (p: Pt) => {
            const ev = tracer.move(p);
            if (ev === 'ignored') return;
            if (ev === 'started') { board.beginInk(p); return; } // ohne Absetzen weiter
            board.extendInk(p);
            if (ev === 'strokeDone' || ev === 'glyphDone') { strokeFinished(ev); return; }
            if (ev === 'offPath') {
              board.fadeLastInk(); sfx.hint(); board.pulseStart();
              void tell('Bleib auf der Raketenbahn! Nochmal vom grünen Punkt.');
            } else if (ev === 'wrongDirection') {
              board.fadeLastInk(); sfx.hint();
              void tell('Andersherum! Folge den Pfeilen.');
              void board.playDemo(tracer.current, 1);
            }
          },
          up: () => {
            const ev = tracer.end();
            if (ev === 'strokeDone' || ev === 'glyphDone') strokeFinished(ev);
            else if (ev === 'tooShort') {
              board.fadeLastInk(); sfx.hint(); board.pulseStart();
              void tell('Fast! Fahr bis zum Ende der Bahn.');
            }
          },
          cancel: () => tracer.abort(),
        };
      });
    }

    // ── Schritt 2: Frei schreiben ──
    async function freeStep(gl: Glyph, intro: string, keepInks = false): Promise<{ verdict: Verdict; helped: boolean; strokes: Pt[][] }> {
      check();
      if (!keepInks) board.clearInks();
      board.template = 'none';
      board.tracer = null;
      board.showGhost(false);
      setButtons('free');
      currentTask = intro;
      void tell(intro);
      let helped = false;
      const needed = gl.strokes.filter((s) => s.length > 1).length;

      return new Promise((resolve) => {
        let timer = 0;
        const finish = () => {
          clearTimeout(timer);
          const strokes = board.userStrokes();
          if (!strokes.length) { void tell(`Schreib mit dem ${isPenMode() ? 'Stift' : 'Finger'} auf die Linien!`); return; }
          board.handlers = {};
          resolve({ verdict: analyze(strokes, gl, { tolerance: toleranceFactor() }), helped, strokes });
        };
        btnDone.onclick = finish;
        btnClear.onclick = () => { clearTimeout(timer); board.clearInks(); };
        btnHelp.onclick = async () => {
          helped = true;
          board.inputEnabled = false;
          board.showGhost(true);
          await board.playDemo();
          await wait(500);
          board.showGhost(false);
          board.inputEnabled = true;
        };
        // Automatisch prüfen, wenn genug Striche da sind und kurz Pause ist.
        const pause = () => {
          const n = board.userStrokes().filter((s) => s.length > 2).length;
          if (n >= needed) timer = window.setTimeout(finish, 1500);
        };
        board.handlers = {
          down: (p) => { clearTimeout(timer); board.beginInk(p); },
          move: (p) => board.extendInk(p),
          up: pause,
          cancel: pause,
        };
      });
    }


    // ── Extra-Stern für die richtigen Linien ──
    let lineStars = 0;
    async function linesCheck(gl: Glyph, strokes: Pt[][]) {
      if (lineFit(strokes, gl, toleranceFactor()).ok) {
        lineStars++;
        addStars(1);
        starCount.textContent = `⭐ ${totalStars()}`;
        sfx.star();
        board.burst({ x: (gl.minX + gl.maxX) / 2, y: 30 }, 24);
        await tell('Und genau auf den Linien – ein Extra-Stern!');
        return;
      }
      // Zeigen, wo es sitzen soll: Vorlage blass über die eigene Schrift legen.
      const span = lineSpan(gl);
      const name = shortName(gl);
      board.showGhost(true);
      await tell(span
        ? `Tipp für einen Extra-Stern: ${name[0].toUpperCase()}${name.slice(1)} geht ${span}.`
        : 'Tipp für einen Extra-Stern: Schreib genau auf die Linien, so wie die Vorlage.');
      check();
      await wait(600);
      board.showGhost(false);
    }

    // ── Ablauf je Zeichen ──
    async function runGlyph(gl: Glyph): Promise<number> {
      const d = describe(gl);
      charBox.replaceChildren(glyphSvg(gl, { color: '#ffd23f', width: 6 }), h('span', { class: `char-emoji${gl.group === 'ziffern' ? ' count' : ''}` }, d.emoji), h('span', { class: 'char-word' }, d.word));
      board.setGlyph(gl);
      let mistakes = 0;

      const slips = await traceStep(gl, `Fahr ${d.spoken} mit dem ${isPenMode() ? 'Stift' : 'Finger'} nach!`);
      if (slips >= 2) mistakes += 0.5;
      check();
      board.celebrate(); sfx.star();
      await tell('Prima! Und jetzt ganz allein.');
      check();

      let attempts = 0;
      let unclearInRow = 0;
      let missingDots = false;
      for (;;) {
        attempts++;
        const { verdict, helped, strokes } = missingDots
          ? await freeStep(gl, gl.strokes.filter((s) => s.length === 1).length > 1 ? 'Fast! Es fehlen noch die zwei Pünktchen.' : 'Fast! Es fehlt noch der Punkt.', true)
          : await freeStep(gl, attempts === 1 ? `Jetzt schreib ${d.spoken} ganz allein!` : `Probier ${d.spoken} nochmal!`);
        missingDots = false;
        check();
        // Nur die Pünktchen fehlen: Schrift stehen lassen, Punkte ergänzen lassen.
        if (verdict.kind === 'dots') { missingDots = true; attempts--; sfx.hint(); continue; }
        if (helped) mistakes += 0.5;
        setButtons('busy');
        board.inputEnabled = false;

        if (verdict.kind !== 'empty') record(gl.char, verdict.kind === 'wrong' ? 'unclear' : verdict.kind);

        if (verdict.kind === 'ok') {
          board.celebrate(); sfx.success(); vibrate(40);
          dots.children[queue.indexOf(gl)]?.classList.add('done');
          await praise((t) => { bubble.textContent = t; });
          check();
          await linesCheck(gl, strokes);
          await wait(700);
          board.inputEnabled = true;
          return mistakes === 0 ? 3 : mistakes <= 1 ? 2 : 1;
        }

        mistakes++;
        sfx.hint();
        if (verdict.kind === 'mirrored' || verdict.kind === 'upsideDown') {
          unclearInRow = 0;
          await tell(verdict.kind === 'mirrored' ? 'Hoppla, das ist gespiegelt! Schau mal, so ist es richtig herum:' : 'Hoppla, das steht auf dem Kopf! Schau mal:');
          check();
          board.showGhost(true);
          await board.flipInks(verdict.kind === 'mirrored' ? 'x' : 'y');
          sfx.star();
          check();
          await tell(gl.hint, { force: true });
          check();
          await wait(600);
          board.showGhost(false);
          board.fadeAllInks();
          board.inputEnabled = true;
          await traceStep(gl, 'Lass es uns noch einmal zusammen nachfahren.');
          check();
          sfx.star();
        } else if (verdict.kind === 'direction' || verdict.kind === 'order') {
          unclearInRow = 0;
          const n = (verdict.stroke ?? 0) + 1;
          const msg = verdict.kind === 'direction'
            ? `Die Form ist super! Aber ${gl.strokes.length > 1 ? `Strich ${n} ` : ''}geht andersherum. Schau, wo die Rakete losfliegt:`
            : 'Die Form ist super! Aber die Reihenfolge stimmt noch nicht. Schau, wie die Rakete fliegt:';
          await tell(msg);
          check();
          board.fadeAllInks();
          board.showGhost(true);
          await board.playDemo();
          check();
          await wait(400);
          board.showGhost(false);
        } else {
          unclearInRow++;
          // Kein Raten, was es sonst sein könnte – die Erkennung liegt dann oft daneben.
          await tell(`Hmm, das konnte ich nicht erkennen. So geht ${d.spoken}:`);
          check();
          board.fadeAllInks();
          board.showGhost(true);
          await board.playDemo();
          check();
          await wait(400);
          board.showGhost(false);
          if (unclearInRow >= 2) {
            board.inputEnabled = true;
            await traceStep(gl, 'Wir fahren es nochmal zusammen nach.');
            unclearInRow = 0;
          }
        }
        board.inputEnabled = true;
        if (attempts >= 4) return 1; // nicht frustrieren – weiter geht's
      }
    }

    (async () => {
      const before = { stars: totalStars(), stickers: stickerCount() };
      let earned = 0;
      let flawless = 0;
      for (const gl of queue) {
        const stars = await runGlyph(gl);
        if (stars === 3) flawless++;
        awardStars(gl.char, stars);
        earned += stars;
        starCount.textContent = `⭐ ${totalStars()}`;
        check();
      }
      // Abschluss – jetzt darf ohne Rückfrage zurückgegangen werden.
      setLeaveGuard(null);
      completeMission(flawless / queue.length);
      board.celebrate(); sfx.success();
      const newSticker = stickerCount() > before.stickers ? STICKERS[stickerCount() - 1] : null;
      const newPen = PENS.find((p) => p.cost > before.stars && p.cost <= totalStars());
      const content = h('div', { class: 'finish' },
        h('div', { class: 'finish-rocket' }, '🚀'),
        h('h2', {}, 'Mission geschafft!'),
        h('div', { class: 'finish-stars' }, `+${earned + lineStars} ⭐`),
        lineStars ? h('p', {}, `davon ${lineStars} Linien-${lineStars === 1 ? 'Stern' : 'Sterne'} 📏`) : null,
        newSticker ? h('p', {}, 'Neuer Sticker: ', h('span', { class: 'big-emoji' }, newSticker)) : null,
        newPen ? h('p', {}, `Neuer Stift freigeschaltet: ${newPen.emoji} ${newPen.name}`) : null,
      );
      void say(`Mission geschafft! Du hast ${earned + lineStars} Sterne gesammelt.${newSticker ? ' Und einen neuen Sticker!' : ''}${newPen ? ` Und einen neuen Stift: ${newPen.name}!` : ''}`);
      await overlay(root, content);
      if (alive) onExit();
    })().catch((e) => { if (!(e instanceof Exit)) console.error(e); });

    return () => { alive = false; releaseTime(); stopSpeaking(); board.destroy(); };
  };
}


