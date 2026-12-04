import { availableWords } from '../content/words';
import { byGroup, GLYPHS, UNITS } from '../glyphs/glyphs';
import { beginMission, enabled, lastStation, missionStep, pickUnits, settings, sinceExtra, stationScores } from '../state/progress';
import { nextReady, pickExtra, weakest } from '../state/mission';
import { back, go, type Screen } from '../ui/router';
import { detective } from './detective';
import { blitz, countdown, shakeBox } from './math';
import { practice } from './practice';
import { shapeHunt } from './shapes';
import { wordWorkshop } from './words';

interface Station { id: string; emoji: string; name: string; ready: () => boolean; screen: () => Screen }

const allDigits = () => enabled(byGroup('ziffern')).length === byGroup('ziffern').length;
const writing: Station = {
  id: 'schreiben', emoji: '✏️', name: 'Schreiben üben',
  ready: () => pickUnits(UNITS, 1).length > 0,
  screen: () => practice(pickUnits(UNITS, 3), back),
};
const maths = (id: string, emoji: string, name: string, screen: Screen): Station => ({ id, emoji, name, ready: allDigits, screen: () => screen });

/**
 * Feste Reihenfolge der Mission: Jede Aufgabenart kommt einmal pro Durchgang dran,
 * das Schreiben-Üben als Kern der App zweimal.
 */
const STATIONS: Station[] = [
  writing,
  { id: 'woerter', emoji: '🔤', name: 'Wörter-Werkstatt', ready: () => availableWords().length > 0, screen: () => wordWorkshop },
  maths('countdown', '🚀', 'Countdown', countdown),
  { id: 'detektiv', emoji: '🔍', name: 'Spiegel-Detektiv', ready: () => enabled(GLYPHS).length > 0, screen: () => detective },
  writing,
  maths('blitz', '⚡', 'Blitzblick', blitz),
  maths('box', '📦', 'Krater-Schüttelbox', shakeBox),
  { id: 'formen', emoji: '🔺', name: 'Formen-Jagd', ready: () => true, screen: () => shapeHunt },
];
const readyIds = () => STATIONS.filter((s) => s.ready()).map((s) => s.id);
const byId = (id: string) => STATIONS.find((s) => s.id === id)!;

/**
 * Die Station, die als Nächstes dran ist: normalerweise die nächste in der Reihenfolge,
 * gelegentlich (wenn im Elternbereich eingeschaltet) eine Zusatzrunde der schwächsten Station.
 */
export function nextStation(): { step: number | null; station: Station } {
  const step = nextReady(missionStep(), STATIONS.map((s) => s.ready()))!; // Formen-Jagd geht immer
  const regular = STATIONS[step % STATIONS.length];
  const extra = settings().repeatWeak
    ? pickExtra({ scores: stationScores(), ready: readyIds(), last: lastStation(), next: regular.id, sinceExtra: sinceExtra() })
    : null;
  return extra ? { step: null, station: byId(extra) } : { step, station: regular };
}

/** Mission starten. Erst wenn die Station geschafft ist, rückt die Reihenfolge weiter. */
export function startMission() {
  const { step, station } = nextStation();
  beginMission({ id: station.id, step });
  go(station.screen());
}

/** Für den Elternbereich: welche Station gerade als schwächste gilt. */
export function weakStationInfo(): string {
  const w = weakest(stationScores(), readyIds());
  if (!w) return 'Zurzeit liegt keine Station deutlich zurück (oder es gibt noch zu wenige Ergebnisse).';
  const s = byId(w.id);
  return `Gerade am schwächsten: ${s.emoji} ${s.name} – zuletzt ${Math.round(w.avg * 100)} % der Runden fehlerfrei.`;
}
