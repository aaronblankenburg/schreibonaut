import { availableWords } from '../content/words';
import { say } from '../audio/speech';
import { GLYPHS } from '../glyphs/glyphs';
import { enabled } from '../state/progress';
import { h, shuffle } from '../ui/dom';
import { slotEl, writeGame, type Round } from './writegame';

export const wordWorkshop = writeGame({
  title: '🔤 Wörter-Werkstatt',
  caseHints: true,
  candidates: () => enabled(GLYPHS.filter((g) => g.group === 'buchstaben')),
  empty: 'Für die Wörter-Werkstatt sind noch zu wenige Buchstaben freigeschaltet. Das geht im Elternbereich.',
  rounds: () => shuffle(availableWords()).slice(0, 5).map(({ w, glyphs }): Round => {
    const slots = glyphs.map((g) => ({ glyph: g, el: slotEl('letter') }));
    const prompt = h('div', { class: 'word-prompt' },
      h('button', { class: 'word-pic', 'aria-label': `${w.word} – nochmal hören`, onclick: () => void say(w.syllables.replace(/-/g, ' – ')) }, w.emoji),
      h('div', { class: 'slots' }, ...slots.map((s) => s.el)));
    return {
      prompt,
      slots,
      word: true,
      task: `Schreib: ${w.word}`,
      wrong: () => `Hör nochmal genau: ${w.syllables.replace(/-/g, ' – ')}`,
    };
  }),
});
