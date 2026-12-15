import { praise, say, stopSpeaking } from '../audio/speech';
import { sfx, vibrate } from '../audio/sfx';
import { Board, isPenMode, wait } from '../engine/board';
import { analyze, classify, heightRatio, likelyOther, lineFit, sameShapePartner } from '../engine/recognize';
import { GLYPH_MAP, shortName } from '../glyphs/glyphs';
import type { Glyph, Pt } from '../glyphs/types';
import { addStars, completeMission, currentPen, record, settings, toleranceFactor, totalStars } from '../state/progress';
import { ask, glyphRange, glyphSvg, h, overlay } from '../ui/dom';
import { back, DISMISS_EVENT, setLeaveGuard } from '../ui/router';
import { holdTimeLimit } from '../ui/timelimit';

/** Ein Kästchen, in das ein Zeichen geschrieben wird. */
export interface Slot { glyph: Glyph; el: HTMLElement }

export interface Round {
  /** Aufgabe über der Schreibfläche (Bild, Zahlenreihe …); enthält die Kästchen. */
  prompt: HTMLElement;
  /** Kästchen in Schreibreihenfolge. */
  slots: Slot[];
  /** Ansage zur Aufgabe (wird vorgelesen, 🔊 wiederholt sie). */
  task: string;
  /** Läuft nach der Ansage, bevor geschrieben wird (z. B. Punktebild ausblenden). */
  start?: () => Promise<void>;
  /** Hilfe, wenn das Zeichen nicht erkannt wurde (ohne zu raten, was es sonst sein könnte). */
  wrong: () => string;
  /** Hilfe nach einer falschen Antwort (z. B. Punktebild nochmal zeigen). */
  retry?: () => Promise<void>;
  /** Nach der gelösten Runde (z. B. Rakete startet). */
  solved?: () => Promise<void>;
  /** Die Kästchen bilden ein Wort: Geschriebenes bleibt stehen, rechts daneben geht es weiter. */
  word?: boolean;
}

export interface GameConfig {
  title: string;
  rounds: Round[] | (() => Round[]);
  /** Zeichen, unter denen „Was hat er geschrieben?“ gesucht wird. */
  candidates: Glyph[] | (() => Glyph[]);
  /** Hinweis auf Groß-/Kleinschreibung geben (Wörter). */
  caseHints?: boolean;
  /** Text, wenn es keine Runden gibt. */
  empty?: string;
}


/** Leeres Kästchen für eine Lösung. */
export function slotEl(cls = ''): HTMLElement {
  return h('span', { class: `slot ${cls}` }, '?');
}

/** Kästchen mit dem richtigen Zeichen füllen. */
export function fillSlot(el: HTMLElement, gl: Glyph, range?: [number, number]) {
  el.replaceChildren(glyphSvg(gl, { color: 'currentColor', width: 6, range }));
  el.classList.add('filled');
  el.classList.remove('current');
}

/** Ziffern als Kästchen für eine Zahl 0–10 (10 = zwei Kästchen). */
export function numberGlyphs(n: number): Glyph[] {
  return String(n).split('').map((c) => GLYPH_MAP.get(c)!);
}

/** Ein Spiel aus mehreren Runden, in denen Zeichen in Kästchen geschrieben werden. */
export function writeGame(cfg: GameConfig) {
  return (root: HTMLElement) => {
    const releaseTime = holdTimeLimit();
    let alive = true;
    const check = () => { if (!alive) throw new Exit(); };
    const rounds = typeof cfg.rounds === 'function' ? cfg.rounds() : cfg.rounds;
    const candidates = typeof cfg.candidates === 'function' ? cfg.candidates() : cfg.candidates;

    const starCount = h('span', { class: 'star-count' }, `⭐ ${totalStars()}`);
    const speakBtn = h('button', { class: 'icon-btn', 'aria-label': 'Nochmal vorlesen' }, '🔊');
    const promptBox = h('div', { class: 'prompt' });
    const dots = h('div', { class: 'queue-dots' }, ...rounds.map(() => h('span', { class: 'qdot' })));
    const stage = h('div', { class: 'stage' });
    const bubble = h('div', { class: 'bubble' });
    const btnClear = h('button', { class: 'btn' }, '↺ Nochmal');
    const btnHelp = h('button', { class: 'btn' }, '💡 Zeig mal');
    const btnDone = h('button', { class: 'btn primary' }, '✓ Fertig');
    root.append(h('div', { class: 'screen practice writegame' },
      h('header', { class: 'topbar' },
        h('button', { class: 'icon-btn', 'aria-label': 'Zurück', onclick: back }, '←'),
        h('h2', {}, cfg.title), starCount, speakBtn),
      dots, promptBox, stage, bubble,
      h('footer', { class: 'bottombar' }, btnClear, btnHelp, btnDone)));

    if (!rounds.length) {
      bubble.textContent = cfg.empty ?? 'Hier gibt es gerade nichts zu tun.';
      void say(bubble.textContent);
      btnClear.hidden = btnHelp.hidden = btnDone.hidden = true;
      return () => { alive = false; stopSpeaking(); };
    }

    const board = new Board(stage);
    board.sizeLimit = settings().writeSize;
    board.pen = currentPen();

    setLeaveGuard(async () => {
      board.inputEnabled = false;
      void say('Willst du wirklich aufhören?');
      const leave = await ask(root, { emoji: '🚀', title: 'Wirklich aufhören?', no: 'Weiter', yes: 'Aufhören', dismissEvent: DISMISS_EVENT });
      board.inputEnabled = true;
      if (!leave) stopSpeaking();
      return leave;
    });

    let task = '';
    speakBtn.onclick = () => { if (task) void say(task); };
    const tell = (text: string, speak = true) => {
      bubble.textContent = text;
      bubble.classList.remove('pop'); void bubble.offsetWidth; bubble.classList.add('pop');
      return speak ? say(text) : Promise.resolve();
    };

    /** Wartet, bis das Kind ein Zeichen geschrieben hat (Pause oder „Fertig“). */
    function waitForWriting(gl: Glyph): Promise<'done'> {
      const needed = gl.strokes.filter((s) => s.length > 1).length;
      return new Promise((resolve) => {
        let timer = 0;
        const finish = () => {
          clearTimeout(timer);
          if (!board.userStrokes().length) { void tell(`Schreib mit dem ${isPenMode() ? 'Stift' : 'Finger'} auf die Linien!`); return; }
          board.handlers = {};
          resolve('done');
        };
        btnDone.onclick = finish;
        btnClear.onclick = () => { clearTimeout(timer); board.clearInks(); };
        btnHelp.onclick = async () => {
          helped = true;
          board.inputEnabled = false;
          board.showGhost(true);
          await board.playDemo();
          await wait(400);
          board.showGhost(false);
          board.inputEnabled = true;
        };
        const pause = () => {
          const n = board.userStrokes().filter((s) => s.length > 2).length;
          if (n >= needed) timer = window.setTimeout(finish, 1300);
        };
        board.handlers = {
          down: (p) => { clearTimeout(timer); board.beginInk(p); },
          move: (p) => board.extendInk(p),
          up: pause,
          cancel: pause,
        };
      });
    }

    let helped = false;

    /** Ein Kästchen beschreiben lassen, bis es stimmt. Gibt die Anzahl der Fehler zurück. */
    async function writeSlot(slot: Slot, round: Round, range?: [number, number]): Promise<number> {
      const gl = slot.glyph;
      const next = round.slots[round.slots.indexOf(slot) + 1]?.glyph;
      /** Zeichen fertig: im Wort bleibt es stehen, das nächste beginnt mit etwas Abstand rechts daneben. */
      const settle = (strokes: Pt[][] | null) => {
        if (!round.word) { board.clearInks(); return; }
        const right = Math.max(gl.maxX, ...(strokes ?? []).flat().map((p) => p.x));
        board.keepInks(next ? right + LETTER_GAP - next.minX : 0, strokes ? undefined : gl);
      };
      slot.el.classList.add('current');
      board.setGlyph(gl);
      board.tracer = null;
      board.template = 'none';
      board.clearInks();
      let mistakes = 0;
      for (let attempt = 1; ; attempt++) {
        check();
        helped = false;
        board.inputEnabled = true;
        // Nach mehreren Versuchen hilft eine blasse Vorlage.
        board.template = attempt > 3 ? 'ghost' : 'none';
        await waitForWriting(gl);
        check();
        if (helped) mistakes += 0.5;
        board.inputEnabled = false;
        const strokes = board.userStrokes();
        const tol = toleranceFactor();
        const v = analyze(strokes, gl, { tolerance: tol });

        let caseMsg: string | null = null;
        if ((v.kind === 'ok' || v.kind === 'order' || v.kind === 'direction') && cfg.caseHints) {
          const partner = GLYPH_MAP.get(gl.char === gl.char.toUpperCase() ? gl.char.toLowerCase() : gl.char.toUpperCase());
          if (partner && partner !== gl && sameShapePartner(gl, partner)) {
            const r = heightRatio(strokes, gl);
            if (gl.char === gl.char.toUpperCase() && r < 0.62) caseMsg = caseHint(gl);
            if (gl.char !== gl.char.toUpperCase() && r > 1.55) caseMsg = caseHint(gl);
          }
        }

        if ((v.kind === 'ok' || v.kind === 'order' || v.kind === 'direction') && !caseMsg) {
          record(gl.char, v.kind);
          fillSlot(slot.el, gl, range);
          sfx.pop(); vibrate();
          board.burst({ x: (gl.minX + gl.maxX) / 2, y: 40 }, 18);
          // Extra-Stern, wenn es genau auf den Linien sitzt.
          if (lineFit(strokes, gl, tol).ok) {
            lineStars++;
            slot.el.classList.add('on-lines');
            sfx.star();
            void tell('Genau auf den Linien: Extra-Stern! ⭐', false);
            await wait(500);
          }
          settle(strokes);
          return mistakes;
        }

        // Nur die Pünktchen fehlen: Schrift stehen lassen, Punkte ergänzen lassen.
        if (v.kind === 'dots') {
          sfx.hint();
          await tell(gl.strokes.filter((s) => s.length === 1).length > 1 ? 'Fast! Es fehlen noch die zwei Pünktchen.' : 'Fast! Es fehlt noch der Punkt.');
          attempt--;
          continue;
        }

        mistakes++;
        sfx.hint();
        if (v.kind === 'mirrored' || v.kind === 'upsideDown') {
          record(gl.char, v.kind);
          await tell(v.kind === 'mirrored' ? 'Hoppla, das ist gespiegelt! So ist es richtig herum:' : 'Hoppla, das steht auf dem Kopf!');
          check();
          board.showGhost(true);
          await board.flipInks(v.kind === 'mirrored' ? 'x' : 'y');
          check();
          await tell(gl.hint);
          check();
          board.showGhost(false);
          board.fadeAllInks();
        } else {
          record(gl.char, 'unclear');
          // Groß statt klein (oder umgekehrt) sagen wir dazu – sonst raten wir nicht, was es sein könnte.
          const other = caseMsg ? null : v.kind === 'wrong' && v.other ? v.other : likelyOther(classify(strokes, uniq([...candidates, gl])), gl, tol);
          if (caseMsg) await tell(caseMsg);
          else if (other && other.char.toLowerCase() === gl.char.toLowerCase()) await tell(caseHint(gl));
          else {
            await tell(`Das konnte ich nicht erkennen. ${round.wrong()}`);
            check();
            if (round.retry) await round.retry();
          }
          check();
          board.fadeAllInks();
        }
        if (attempt >= 6) {
          // Nicht frustrieren: Lösung zeigen und weiter.
          await tell(`Das ist ${shortName(gl)}. Schau, so geht es:`);
          board.showGhost(true);
          await board.playDemo();
          board.showGhost(false);
          fillSlot(slot.el, gl, range);
          board.clearInks();
          settle(null);
          return mistakes;
        }
        if (attempt === 3) void tell('Ich helfe dir ein bisschen.', false);
      }
    }

    let lineStars = 0;
    (async () => {
      let perfect = 0;
      for (let i = 0; i < rounds.length; i++) {
        const round = rounds[i];
        promptBox.replaceChildren(round.prompt);
        task = round.task;
        board.inputEnabled = false;
        await tell(round.task);
        check();
        if (round.start) await round.start();
        check();
        let mistakes = 0;
        const range = glyphRange(round.slots.map((s) => s.glyph));
        board.uniformWidth = round.word ? Math.max(...round.slots.map((s) => s.glyph.maxX - s.glyph.minX)) : 0;
        for (const slot of round.slots) mistakes += await writeSlot(slot, round, range);
        check();
        if (round.word) board.showKept(); // das ganze Wort in der eigenen Handschrift
        if (mistakes === 0) perfect++;
        dots.children[i]?.classList.add('done');
        board.celebrate(); sfx.success();
        if (round.solved) await round.solved();
        await praise((t) => { void tell(t, false); });
        await wait(round.word ? 1500 : 500);
        check();
        board.clearKept();
      }
      setLeaveGuard(null);
      completeMission(perfect / rounds.length);
      const earned = perfect + 1 + lineStars;
      addStars(earned);
      starCount.textContent = `⭐ ${totalStars()}`;
      void say(`Geschafft! Du hast ${earned} Sterne gesammelt.`);
      await overlay(root, h('div', { class: 'finish' },
        h('div', { class: 'finish-rocket' }, '🚀'),
        h('h2', {}, 'Geschafft!'),
        h('div', { class: 'finish-stars' }, `+${earned} ⭐`),
        lineStars ? h('p', {}, `davon ${lineStars} Linien-${lineStars === 1 ? 'Stern' : 'Sterne'} 📏`) : null));
      if (alive) back();
    })().catch((e) => { if (!(e instanceof Exit)) console.error(e); });

    return () => { alive = false; releaseTime(); stopSpeaking(); board.destroy(); };
  };
}

class Exit extends Error {}

/** Abstand zwischen zwei Buchstaben eines Wortes (Lineatur-Einheiten). */
const LETTER_GAP = 8;

const uniq = <T,>(a: T[]) => [...new Set(a)];

function caseHint(gl: Glyph): string {
  return gl.char === gl.char.toUpperCase()
    ? `Hier brauchst du ${shortName(gl)}. Namenwörter fangen groß an – bis unters Dach!`
    : `Hier brauchst du ${shortName(gl)}.`;
}
