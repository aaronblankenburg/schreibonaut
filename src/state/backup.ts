/*
 * Sichern und Übertragen: Einstellungen (mit Tonaufnahmen) und Lernfortschritt lassen sich getrennt
 * als Datei exportieren und auf einem anderen Gerät wieder einlesen.
 */
export type BackupKind = 'einstellungen' | 'lernfortschritt';

export const KIND_NAME: Record<BackupKind, string> = {
  einstellungen: 'Einstellungen & Aufnahmen',
  lernfortschritt: 'Lernfortschritt',
};

/** Welche Felder des Speicherstands zu welcher Datei gehören. Die heutige Übungszeit gehört zu keiner. */
export const FIELDS: Record<BackupKind, readonly string[]> = {
  einstellungen: ['settings', 'voices', 'sounds'],
  lernfortschritt: ['stats', 'totalStars', 'pen', 'detectiveBest', 'days', 'missionStep', 'stations', 'lastStation', 'sinceExtra', 'bonusFrom'],
};

export interface Backup {
  app: 'schreibonaut';
  kind: BackupKind;
  v: 1;
  exported: string;
  data: Record<string, unknown>;
}

/** Die Felder einer Art aus dem Speicherstand herausziehen. */
export function makeBackup(kind: BackupKind, save: object, now = new Date()): Backup {
  const data: Record<string, unknown> = {};
  for (const f of FIELDS[kind]) {
    const v = (save as Record<string, unknown>)[f];
    if (v !== undefined) data[f] = v;
  }
  return { app: 'schreibonaut', kind, v: 1, exported: now.toISOString(), data };
}

export const backupFileName = (kind: BackupKind, now = new Date()) =>
  `schreibonaut-${kind}-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.json`;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
// Manche Geräte kennzeichnen reine Tonaufnahmen als video/webm oder video/mp4.
const isClip = (v: unknown) => typeof v === 'string' && /^data:(audio|video)\//.test(v);

/** Grundform der Felder prüfen – eine kaputte Datei soll den Speicherstand nicht zerstören. */
const CHECK: Record<string, (v: unknown) => boolean> = {
  settings: (v) => isObj(v) && (v.locked === undefined || Array.isArray(v.locked)),
  voices: (v) => Array.isArray(v) && v.every(isClip),
  sounds: (v) => isObj(v) && Object.values(v).every(isClip),
  stats: isObj,
  totalStars: (v) => typeof v === 'number',
  pen: (v) => typeof v === 'string',
  detectiveBest: (v) => typeof v === 'number',
  days: isObj,
  missionStep: (v) => typeof v === 'number',
  stations: isObj,
  lastStation: (v) => typeof v === 'string',
  sinceExtra: (v) => typeof v === 'number',
  bonusFrom: (v) => typeof v === 'number',
};

/** Liest eine Export-Datei. Passt sie nicht (zur erwarteten Art), kommt eine Meldung für die Eltern zurück. */
export function parseBackup(text: string, expected: BackupKind): Backup | { error: string } {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return { error: 'Die Datei lässt sich nicht lesen.' }; }
  if (!isObj(raw) || raw.app !== 'schreibonaut' || !isObj(raw.data)) return { error: 'Das ist keine Schreibonaut-Datei.' };
  if (raw.kind !== 'einstellungen' && raw.kind !== 'lernfortschritt') return { error: 'Das ist keine Schreibonaut-Datei.' };
  if (raw.v !== 1) return { error: 'Die Datei stammt aus einer neueren Version der App.' };
  if (raw.kind !== expected) return { error: `Das ist eine Datei mit „${KIND_NAME[raw.kind]}“, nicht mit „${KIND_NAME[expected]}“.` };
  const data: Record<string, unknown> = {};
  for (const f of FIELDS[expected]) {
    const v = raw.data[f];
    if (v === undefined) continue;
    if (!CHECK[f](v)) return { error: 'Die Datei ist beschädigt.' };
    data[f] = v;
  }
  if (!Object.keys(data).length) return { error: 'Die Datei ist leer.' };
  return { app: 'schreibonaut', kind: expected, v: 1, exported: typeof raw.exported === 'string' ? raw.exported : '', data };
}

/**
 * Setzt die Felder einer Datei in den Speicherstand ein: Alles, was zu dieser Art gehört, wird
 * ersetzt (fehlende Felder fallen auf den Ausgangswert zurück), der Rest bleibt unberührt.
 */
export function applyBackup<T extends object>(save: T, fresh: T, b: Backup): T {
  const out = { ...save } as Record<string, unknown>;
  for (const f of FIELDS[b.kind]) {
    const v = b.data[f] ?? (fresh as Record<string, unknown>)[f];
    if (v === undefined) delete out[f]; else out[f] = v;
  }
  if (b.kind === 'einstellungen') out.settings = { ...(fresh as Record<string, unknown>).settings as object, ...(b.data.settings as object) };
  return out as T;
}
