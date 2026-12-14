import { expect, it } from 'vitest';
import { applyBackup, backupFileName, makeBackup, parseBackup } from '../src/state/backup';

const clip = 'data:audio/webm;base64,AAAA';
const fresh = () => ({ v: 1, stats: {}, totalStars: 0, pen: 'stern', settings: { tolerance: 'normal', speech: true, writeSize: 0 }, voices: [] as string[], detectiveBest: 0 });
const used = () => ({
  ...fresh(),
  stats: { a: { tries: 5, ok: 4 } }, totalStars: 17, pen: 'laser', detectiveBest: 6,
  settings: { tolerance: 'streng', speech: false, writeSize: 120 },
  voices: [clip], sounds: { n: clip }, days: { '2026-12-01': { tries: 3 } }, missionStep: 4,
  usage: { day: '2026-12-14', ms: 60000 },
});

it('Einstellungen und Lernfortschritt werden getrennt exportiert', () => {
  const s = makeBackup('einstellungen', used()), p = makeBackup('lernfortschritt', used());
  expect(Object.keys(s.data).sort()).toEqual(['settings', 'sounds', 'voices']);
  expect(Object.keys(p.data).sort()).toEqual(['days', 'detectiveBest', 'missionStep', 'pen', 'stats', 'totalStars']);
  expect(backupFileName('lernfortschritt', new Date(2026, 11, 4))).toBe('schreibonaut-lernfortschritt-2026-12-04.json');
});

it('Export und Import ergeben denselben Stand, die andere Hälfte bleibt unberührt', () => {
  const file = JSON.stringify(makeBackup('einstellungen', used()));
  const b = parseBackup(file, 'einstellungen');
  if ('error' in b) throw new Error(b.error);
  const target = { ...fresh(), totalStars: 3, usage: { day: 'x', ms: 1 } };
  const got = applyBackup(target, fresh(), b) as ReturnType<typeof used>;
  expect(got.settings).toEqual(used().settings);
  expect(got.voices).toEqual([clip]);
  expect(got.sounds).toEqual({ n: clip });
  expect(got.totalStars).toBe(3);
  expect(got.usage).toEqual({ day: 'x', ms: 1 });

  const pb = parseBackup(JSON.stringify(makeBackup('lernfortschritt', used())), 'lernfortschritt');
  if ('error' in pb) throw new Error(pb.error);
  const got2 = applyBackup({ ...fresh(), voices: [clip], stations: { x: [1] } } as ReturnType<typeof fresh>, fresh(), pb) as ReturnType<typeof used> & { stations?: unknown };
  expect(got2.totalStars).toBe(17);
  expect(got2.stats).toEqual(used().stats);
  expect(got2.pen).toBe('laser');
  expect(got2.voices).toEqual([clip]);
  expect(got2.settings).toEqual(fresh().settings);
  expect(got2.stations).toBeUndefined(); // nicht in der Datei: wird nicht mit dem alten Stand vermischt
});

it('fehlende Einstellungen einer älteren Datei bekommen den Ausgangswert', () => {
  const b = parseBackup(JSON.stringify({ app: 'schreibonaut', kind: 'einstellungen', v: 1, data: { settings: { speech: false } } }), 'einstellungen');
  if ('error' in b) throw new Error(b.error);
  expect(applyBackup(used(), fresh(), b).settings).toEqual({ tolerance: 'normal', speech: false, writeSize: 0 });
});

it('fremde, falsche und kaputte Dateien werden abgelehnt', () => {
  const err = (t: string, k: 'einstellungen' | 'lernfortschritt' = 'einstellungen') => (parseBackup(t, k) as { error: string }).error;
  expect(err('kein json')).toBe('Die Datei lässt sich nicht lesen.');
  expect(err('{"foo":1}')).toBe('Das ist keine Schreibonaut-Datei.');
  expect(err('[1,2]')).toBe('Das ist keine Schreibonaut-Datei.');
  expect(err(JSON.stringify(makeBackup('lernfortschritt', used())))).toContain('nicht mit „Einstellungen & Aufnahmen“');
  expect(err(JSON.stringify({ ...makeBackup('einstellungen', used()), v: 2 }))).toContain('neueren Version');
  expect(err(JSON.stringify({ app: 'schreibonaut', kind: 'einstellungen', v: 1, data: { settings: {}, voices: ['javascript:alert(1)'] } }))).toBe('Die Datei ist beschädigt.');
  expect(err(JSON.stringify({ app: 'schreibonaut', kind: 'lernfortschritt', v: 1, data: { totalStars: 'viele' } }), 'lernfortschritt')).toBe('Die Datei ist beschädigt.');
  expect(err(JSON.stringify({ app: 'schreibonaut', kind: 'lernfortschritt', v: 1, data: {} }), 'lernfortschritt')).toBe('Die Datei ist leer.');
});
