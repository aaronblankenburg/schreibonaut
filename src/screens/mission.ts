import { availableWords } from '../content/words';
import { byGroup, GLYPHS, UNITS } from '../glyphs/glyphs';
import { beginMission, enabled, missionStep, pickUnits } from '../state/progress';
import { nextReady } from '../state/mission';
import { back, go, type Screen } from '../ui/router';
import { detective } from './detective';
import { blitz, countdown, shakeBox } from './math';
import { practice } from './practice';
import { shapeHunt } from './shapes';
import { wordWorkshop } from './words';

interface Station { emoji: string; name: string; ready: () => boolean; screen: () => Screen }

const allDigits = () => enabled(byGroup('ziffern')).length === byGroup('ziffern').length;
const writing: Station = {
  emoji: '✏️', name: 'Schreiben üben',
  ready: () => pickUnits(UNITS, 1).length > 0,
  screen: () => practice(pickUnits(UNITS, 3), back),
};
const maths = (emoji: string, name: string, screen: Screen): Station => ({ emoji, name, ready: allDigits, screen: () => screen });

/**
 * Feste Reihenfolge der Mission: Jede Aufgabenart kommt einmal pro Durchgang dran,
 * das Schreiben-Üben als Kern der App zweimal.
 */
const STATIONS: Station[] = [
  writing,
  { emoji: '🔤', name: 'Wörter-Werkstatt', ready: () => availableWords().length > 0, screen: () => wordWorkshop },
  maths('🚀', 'Countdown', countdown),
  { emoji: '🔍', name: 'Spiegel-Detektiv', ready: () => enabled(GLYPHS).length > 0, screen: () => detective },
  writing,
  maths('⚡', 'Blitzblick', blitz),
  maths('📦', 'Krater-Schüttelbox', shakeBox),
  { emoji: '🔺', name: 'Formen-Jagd', ready: () => true, screen: () => shapeHunt },
];

/** Die Station, die als Nächstes dran ist. */
export function nextStation(): { step: number; station: Station } {
  const step = nextReady(missionStep(), STATIONS.map((s) => s.ready()))!; // Formen-Jagd geht immer
  return { step, station: STATIONS[step % STATIONS.length] };
}

/** Mission starten. Erst wenn die Station geschafft ist, rückt die Reihenfolge weiter. */
export function startMission() {
  const { step, station } = nextStation();
  beginMission(step);
  go(station.screen());
}
