import { audioSession, playable, toWav } from '../audio/clips';
import { germanVoices, LAUT_BUCHSTABEN, onVoicesChanged, playClip, say, speechLog } from '../audio/speech';
import { ANLAUT, GLYPH_MAP, GLYPHS, GROUP_INFO, letterUnitsInCourseOrder, unitsOf } from '../glyphs/glyphs';
import type { Group } from '../glyphs/types';
import {
  allStats, giveTime, isUnlocked, remainingToday, resetAll, usedToday, setUnitUnlocked, settings, updateSettings, voices, setVoices, sounds, setSound, exportBackup, importBackup, type Tolerance,
} from '../state/progress';
import { backupFileName, KIND_NAME, parseBackup, type BackupKind } from '../state/backup';
import { ask, glyphSvg, h, starsText } from '../ui/dom';
import { back, go, replace } from '../ui/router';
import { remainingText, setTimePaused } from '../ui/timelimit';
import { legal } from './legal';
import { weakStationInfo } from './mission';
import { trends } from './trends';

/** Meldung nach einem Import – übersteht das Neuzeichnen des Elternbereichs. */
let importNote = '';

/** Einfache Sperre: eine Rechenaufgabe, die Erstklässler noch nicht lösen. */
export function parentsGate(root: HTMLElement) {
  const a = 6 + Math.floor(Math.random() * 4), b = 6 + Math.floor(Math.random() * 4);
  const input = h('input', { type: 'number', inputmode: 'numeric', class: 'gate-input', 'aria-label': 'Ergebnis' });
  const msg = h('p', { class: 'muted' }, ' ');
  const submit = () => {
    if (Number(input.value) === a * b) replace(parents);
    else { msg.textContent = 'Leider falsch.'; input.value = ''; }
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  root.append(h('div', { class: 'screen gate' },
    h('header', { class: 'topbar' }, h('button', { class: 'icon-btn', 'aria-label': 'Zurück', onclick: back }, '←'), h('h2', {}, 'Für Eltern')),
    h('p', {}, `Bitte lösen: ${a} × ${b} = ?`), input,
    h('button', { class: 'btn big primary', onclick: submit }, 'Öffnen'), msg));
  input.focus();
  setTimePaused(true);
  return () => setTimePaused(false);
}

export function parents(root: HTMLElement) {
  const st = settings();
  const section = (title: string, ...c: (Node | null)[]) => h('section', { class: 'card' }, h('h3', {}, title), ...c);

  // ── Statistik ──
  const rows = GLYPHS.map((g) => ({ g, s: allStats()[g.char] })).filter((r) => r.s && r.s.tries > 0)
    .sort((x, y) => y.s.trouble - x.s.trouble || y.s.mirrored - x.s.mirrored);
  const table = rows.length
    ? h('table', { class: 'stats' },
      h('thead', {}, h('tr', {}, ...['', 'Richtig', 'Gespiegelt', 'Strichfolge', 'Sterne'].map((t) => h('th', {}, t)))),
      h('tbody', {}, ...rows.map(({ g, s }) => h('tr', { class: s.trouble >= 2 ? 'warn' : '' },
        h('td', { class: 'big-char' }, g.char), h('td', {}, `${s.ok} von ${s.tries}`), h('td', {}, s.mirrored),
        h('td', {}, s.order + s.direction), h('td', { class: 'stars-cell' }, starsText(s.stars))))))
    : h('p', { class: 'muted' }, 'Noch keine Übungen.');

  // ── Einstellungen ──
  const tolSel = h('select', { onchange: (e: Event) => updateSettings({ tolerance: (e.target as HTMLSelectElement).value as Tolerance }) },
    ...(['leicht', 'normal', 'streng'] as Tolerance[]).map((t) => h('option', { value: t, selected: st.tolerance === t }, t)));
  const toggle = (label: string, value: boolean, set: (v: boolean) => void) =>
    h('label', { class: 'toggle' }, h('input', { type: 'checkbox', checked: value, onchange: (e: Event) => set((e.target as HTMLInputElement).checked) }), label);

  // ── Freigeschaltete Zeichen (was in der Schule schon dran war) ──
  const unlockSection = (g: Group) => {
    // Buchstaben in der Reihenfolge der Fibel (PASSWORT LUPE), Ziffern 0–9.
    const units = g === 'buchstaben' ? letterUnitsInCourseOrder() : unitsOf(g);
    const grid = h('div', { class: 'unlock-grid' });
    const nextBtn = h('button', { class: 'btn primary next-letter' });
    const render = () => {
      const next = units.find((u) => !u.every(isUnlocked));
      nextBtn.hidden = g !== 'buchstaben' || !next;
      if (next) {
        nextBtn.textContent = `＋ Neu in der Schule: ${next.map((x) => x.char).join(' ')}`;
        nextBtn.onclick = () => { setUnitUnlocked(next, true); render(); };
      }
      renderGrid();
    };
    const renderGrid = () => grid.replaceChildren(...units.map((u) => {
      const on = u.every(isUnlocked);
      return h('button', {
        class: `unlock${on ? ' on' : ''}`, 'aria-pressed': String(on),
        onclick: () => { setUnitUnlocked(u, !on); render(); },
      }, u.map((x) => x.char).join(''));
    }));
    render();
    const all = (on: boolean) => { for (const u of units) setUnitUnlocked(u, on); render(); };
    return h('div', { class: 'unlock-block' },
      h('div', { class: 'unlock-head' }, h('strong', {}, `${GROUP_INFO[g].planet} ${g === 'ziffern' ? 'Ziffern' : 'Buchstaben'}`),
        h('button', { class: 'btn small', onclick: () => all(true) }, 'Alle'),
        h('button', { class: 'btn small', onclick: () => all(false) }, 'Keine')),
      grid, nextBtn);
  };

  // ── Vorlese-Stimme ──
  const voiceSel = h('select', {
    onchange: (e: Event) => { updateSettings({ voiceName: (e.target as HTMLSelectElement).value }); void say('Hallo! So klinge ich. Schreib mit mir!'); },
  });
  const noVoice = h('p', { class: 'muted', hidden: true }, 'Auf diesem Gerät gibt es keine deutsche Stimme, die ohne Internet läuft – deshalb wird nichts vorgelesen. Eine Stimme lässt sich in den Geräte-Einstellungen unter „Sprachausgabe“ installieren.');
  const fillVoices = () => {
    const vs = germanVoices();
    noVoice.hidden = vs.length > 0;
    voiceSel.replaceChildren(h('option', { value: '' }, 'Automatisch (beste)'),
      ...vs.map((v) => h('option', { value: v.name, selected: settings().voiceName === v.name }, v.name)));
  };
  fillVoices();
  onVoicesChanged(fillVoices);

  // ── Eigene Stimme ──
  const voiceList = h('div', { class: 'voice-list' });
  const renderVoices = () => {
    voiceList.replaceChildren(...voices().map((v, i) => h('div', { class: 'voice' },
      h('button', { class: 'btn', onclick: () => void playClip(v) }, `▶ Lob ${i + 1}`),
      h('button', { class: 'btn', onclick: () => { setVoices(voices().filter((_, k) => k !== i)); renderVoices(); } }, '🗑'))));
  };
  renderVoices();
  const recBtn = h('button', { class: 'btn primary' }, '🎙 Lob aufnehmen (3 Sek.)');
  const recMsg = h('small', { class: 'muted' });
  recBtn.onclick = async () => {
    if (voices().length >= 5) { recMsg.textContent = 'Maximal 5 Aufnahmen.'; return; }
    recBtn.disabled = true;
    const r = await recordClip(3000, () => { recMsg.textContent = 'Aufnahme läuft … jetzt loben!'; });
    recBtn.disabled = false;
    if (typeof r !== 'string') { recMsg.textContent = r.error; return; }
    setVoices([...voices(), r]); renderVoices(); recMsg.textContent = 'Gespeichert!';
  };

  // ── Laute selbst aufnehmen ──
  let current = LAUT_BUCHSTABEN[0];
  const soundGrid = h('div', { class: 'unlock-grid' });
  const soundTitle = h('strong', {});
  const soundMsg = h('small', { class: 'muted' });
  const soundRec = h('button', { class: 'btn primary' }, '🎙 Aufnehmen');
  const soundDel = h('button', { class: 'btn', 'aria-label': 'Aufnahme löschen' }, '🗑');
  const soundPlay = h('button', { class: 'btn', onclick: () => void say(current) }, '▶ Anhören');
  const renderSounds = () => {
    const rec = sounds();
    soundGrid.replaceChildren(...LAUT_BUCHSTABEN.map((c) => h('button', {
      class: `unlock${c in rec ? ' on' : ''}${c === current ? ' current' : ''}`,
      'aria-label': `Laut ${c}${c in rec ? ', aufgenommen' : ''}`,
      onclick: () => { current = c; soundMsg.textContent = ''; renderSounds(); void say(c); },
    }, c)));
    soundTitle.textContent = `„${current}“ wie ${ANLAUT[current][0]}: ${current in rec ? 'eigene Aufnahme' : /[aeiouäöü]/.test(current) ? 'spricht die Stimme' : 'wird mit Anlautwort angesagt'}`;
    soundDel.hidden = !(current in rec);
  };
  soundDel.onclick = () => { setSound(current, null); soundMsg.textContent = 'Gelöscht.'; renderSounds(); };
  soundRec.onclick = async () => {
    const c = current;
    soundRec.disabled = true;
    const r = await recordClip(1500, () => { soundMsg.textContent = 'Aufnahme läuft … jetzt nur den Laut sprechen!'; });
    soundRec.disabled = false;
    if (typeof r !== 'string') { soundMsg.textContent = r.error; return; }
    if (!setSound(c, r)) { soundMsg.textContent = 'Der Speicher ist voll – die Aufnahme wurde nicht gespeichert.'; return; }
    soundMsg.textContent = 'Gespeichert! Tippe den nächsten Buchstaben an.';
    renderSounds();
    void say(c);
  };
  renderSounds();

  // ── Schriftgröße im Schreibbereich ──
  const SIZE_DEFAULT = 120;
  const sizePreview = h('div', { class: 'size-preview' }, glyphSvg(GLYPH_MAP.get('A')!, { lines: true, range: [-6, 96], color: '#ffd23f', width: 4 }));
  const sizeRange = h('input', { type: 'range', min: '40', max: '300', step: '5', 'aria-label': 'Schriftgröße' }) as HTMLInputElement;
  const sizeInfo = h('small', { class: 'muted' });
  const showSize = () => {
    const px = settings().writeSize;
    sizeRange.hidden = sizePreview.hidden = px === 0;
    sizeRange.value = String(px || SIZE_DEFAULT);
    // Vorschau in Originalgröße: Der Ausschnitt ist 102 Einheiten hoch, der Großbuchstabe 60.
    sizePreview.style.height = `${(px || SIZE_DEFAULT) * 1.7}px`;
    sizeInfo.textContent = px === 0
      ? 'Die Schrift füllt die ganze Schreibfläche.'
      : 'So groß wird im Schreibbereich höchstens geschrieben (Vorschau in Originalgröße). Auf kleinen Bildschirmen bleibt die Schrift so groß, wie sie hinpasst.';
  };
  sizeRange.oninput = () => { updateSettings({ writeSize: Number(sizeRange.value) }); showSize(); };
  showSize();

  // ── Sichern & Übertragen ──
  const backupMsg = h('small', { class: 'muted' });
  const exportFile = async (kind: BackupKind) => {
    const name = backupFileName(kind);
    const backup = exportBackup(kind);
    if (kind === 'einstellungen') {
      // Ältere Aufnahmen liegen noch im Format dieses Geräts vor – für die Datei in WAV umwandeln.
      backupMsg.textContent = 'Aufnahmen werden vorbereitet …';
      const voices = (backup.data.voices as string[] | undefined) ?? [];
      const sounds = (backup.data.sounds as Record<string, string> | undefined) ?? {};
      backup.data = {
        ...backup.data,
        voices: await Promise.all(voices.map(async (u) => (await toWav(u)) ?? u)),
        sounds: Object.fromEntries(await Promise.all(Object.entries(sounds).map(async ([c, u]) => [c, (await toWav(u)) ?? u] as const))),
      };
      backupMsg.textContent = '';
    }
    const file = new File([JSON.stringify(backup)], name, { type: 'application/json' });
    // Auf Handy und Tablet über den Teilen-Dialog (dort klappt ein Download oft nicht), sonst als Download.
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    if (touch && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); backupMsg.textContent = `„${KIND_NAME[kind]}“ exportiert.`; return; } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(file);
    const a = h('a', { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    backupMsg.textContent = `„${KIND_NAME[kind]}“ als Datei ${name} gespeichert.`;
  };
  const importFile = (kind: BackupKind) => {
    // Das Eingabefeld muss im Dokument hängen – sonst meldet iOS die gewählte Datei nicht. Kein
    // Dateityp-Filter: iOS graut .json-Dateien sonst teilweise aus.
    const input = h('input', { type: 'file', style: 'position:fixed;left:-999px;opacity:0' }) as HTMLInputElement;
    document.body.appendChild(input);
    input.onchange = async () => {
      const f = input.files?.[0];
      input.remove();
      if (!f) return;
      let text: string;
      try { text = await f.text(); } catch { backupMsg.textContent = 'Die Datei lässt sich nicht lesen.'; return; }
      const b = parseBackup(text, kind);
      if ('error' in b) { backupMsg.textContent = b.error; return; }
      const when = b.exported ? ` vom ${new Date(b.exported).toLocaleDateString('de-DE')}` : '';
      const yes = await ask(root, { emoji: '📥', title: `„${KIND_NAME[kind]}“${when} einlesen? Der bisherige Stand auf diesem Gerät wird ersetzt.`, yes: 'Ersetzen', no: 'Abbrechen' });
      if (!yes) return;
      if (!importBackup(b)) { backupMsg.textContent = 'Der Speicher auf diesem Gerät reicht dafür nicht – es wurde nichts geändert.'; return; }
      importNote = `„${KIND_NAME[kind]}“ eingelesen.`;
      if (kind === 'einstellungen') {
        const clips = [...voices(), ...Object.values(sounds())];
        const bad = (await Promise.all(clips.map(playable))).filter((ok) => !ok).length;
        importNote = `„${KIND_NAME[kind]}“ eingelesen: ${Object.keys(sounds()).length} Laute, ${voices().length} Lob-Aufnahmen.`
          + (bad ? ` Achtung: ${bad} Aufnahmen lassen sich auf diesem Gerät nicht abspielen, weil sie im Format des anderen Geräts gespeichert sind. Bitte dort die App aktualisieren, neu exportieren und die neue Datei einlesen.` : '');
      }
      replace(parents);
    };
    input.click();
  };
  backupMsg.textContent = importNote;
  importNote = '';

  // ── Diagnose ──
  const speechLogBox = h('pre', { class: 'speech-log' });
  const showSpeechLog = () => { speechLogBox.textContent = speechLog().join('\n') || 'Noch keine Ansagen.'; };
  showSpeechLog();

  // ── Übungszeit ──
  const timeInfo = h('p', { class: 'muted' });
  const timeBtns = h('div', { class: 'home-row' },
    h('button', { class: 'btn', onclick: () => { giveTime(10 * 60000); showTime(); } }, '＋ 10 Minuten'),
    h('button', { class: 'btn', onclick: () => { giveTime(Infinity); showTime(); } }, 'Heute wieder freigeben'));
  const showTime = () => {
    const used = Math.floor(usedToday() / 60000);
    const lim = settings().dailyLimit;
    timeInfo.textContent = lim > 0
      ? `Heute geübt: ${used} Min. – ${remainingToday() > 0 ? remainingText() : 'Zeit ist aufgebraucht'}.`
      : `Heute geübt: ${used} Min. Keine Begrenzung eingestellt.`;
    timeBtns.hidden = lim <= 0;
  };
  const limitSel = h('select', { onchange: (e: Event) => { updateSettings({ dailyLimit: Number((e.target as HTMLSelectElement).value) }); showTime(); } },
    ...[0, 10, 15, 20, 30, 45, 60].map((m) => h('option', { value: String(m), selected: st.dailyLimit === m }, m ? `${m} Minuten` : 'unbegrenzt')));
  showTime();

  root.append(h('div', { class: 'screen parents' },
    h('header', { class: 'topbar' }, h('button', { class: 'icon-btn', 'aria-label': 'Zurück', onclick: back }, '←'), h('h2', {}, 'Elternbereich')),
    h('button', { class: 'btn primary', onclick: () => go(trends) }, '📈 Lernverlauf ansehen'),
    section('Fortschritt (Baustellen zuerst)', table,
      h('p', { class: 'muted' }, '„Strichfolge“ zählt Striche in falscher Reihenfolge oder Richtung. Rot markierte Zeichen werden gerade oft gespiegelt oder falsch geschrieben. Sie kommen in der „Mission“ und im „Kniffel-Komet“ häufiger dran.')),
    section('Einstellungen',
      h('label', { class: 'row' }, 'Genauigkeit beim Schreiben: ', tolSel),
      toggle('Sprachausgabe (Aufgaben vorlesen)', st.speech, (v) => { updateSettings({ speech: v }); if (v) void say('Hallo! Ich lese dir die Aufgaben vor.'); }),
      h('label', { class: 'row' }, 'Stimme: ', voiceSel,
        h('button', { class: 'btn', onclick: () => void say('Hallo! So klinge ich. Schreib mit mir!') }, '▶')),
      noVoice,
      toggle('Töne', st.sound, (v) => updateSettings({ sound: v })),
      toggle('Schrift so groß wie möglich', st.writeSize === 0, (v) => { updateSettings({ writeSize: v ? 0 : SIZE_DEFAULT }); showSize(); }),
      sizeRange, sizePreview, sizeInfo),
    section('Laute selbst aufnehmen (freiwillig)',
      h('p', { class: 'muted' }, 'Eine Sprachausgabe kann einzelne Laute nicht sprechen. Deshalb werden Mitlaute mit ihrem Anlautwort angesagt („N wie Nase“). Wer mag, spricht die Laute selbst ein – dann hört das Kind an der Stelle „nnnn“. Buchstaben antippen, aufnehmen (1,5 Sekunden), fertig. Die Stille am Anfang wird beim Abspielen übersprungen. Grün heißt: aufgenommen.'),
      soundGrid, soundTitle,
      h('div', { class: 'home-row' }, soundPlay, soundRec, soundDel),
      soundMsg),
    section('Sichern & Übertragen',
      h('p', { class: 'muted' }, 'Zum Umziehen auf ein anderes Gerät oder als Sicherung. Die Dateien entstehen nur auf diesem Gerät; die Datei mit den Einstellungen enthält auch die Stimmaufnahmen (Lob und Laute). Einlesen ersetzt den jeweiligen Stand auf dem Gerät.'),
      h('strong', {}, 'Einstellungen & Aufnahmen'),
      h('div', { class: 'home-row' },
        h('button', { class: 'btn', onclick: () => void exportFile('einstellungen') }, '📤 Exportieren'),
        h('button', { class: 'btn', onclick: () => importFile('einstellungen') }, '📥 Importieren')),
      h('strong', {}, 'Lernfortschritt'),
      h('div', { class: 'home-row' },
        h('button', { class: 'btn', onclick: () => void exportFile('lernfortschritt') }, '📤 Exportieren'),
        h('button', { class: 'btn', onclick: () => importFile('lernfortschritt') }, '📥 Importieren')),
      backupMsg),
    section('Diagnose Sprachausgabe',
      h('p', { class: 'muted' }, 'Falls die Stimme manchmal ausbleibt: Hier steht, was bei den letzten Ansagen passiert ist (nur seit dem Öffnen der App, nichts wird gespeichert oder verschickt).'),
      speechLogBox,
      h('div', { class: 'home-row' },
        h('button', { class: 'btn', onclick: showSpeechLog }, 'Aktualisieren'),
        h('button', { class: 'btn', onclick: () => { void navigator.clipboard?.writeText(speechLog().join('\n')); } }, 'Kopieren'))),
    section('Mission',
      toggle('Schwächere Aufgaben öfter üben', st.repeatWeak, (v) => updateSettings({ repeatWeak: v })),
      h('p', { class: 'muted' }, '„Mission starten“ führt reihum durch alle Aufgabenarten. Ist das hier eingeschaltet, kommt die schwächste Station höchstens jede vierte Mission als Zusatzrunde dazwischen – nie zweimal hintereinander, und wird sie abgebrochen, verfällt sie.'),
      h('p', { class: 'muted' }, weakStationInfo())),
    section('Übungszeit pro Tag',
      h('label', { class: 'row' }, 'Darf üben: ', limitSel),
      h('p', { class: 'muted' }, 'Ein Treibstoff-Balken oben zeigt deinem Kind, wie viel Zeit noch bleibt. Fünf Minuten und eine Minute vor Schluss gibt es eine Ansage. Ist die Zeit um, darf die angefangene Mission noch fertig gemacht werden; danach geht es erst am nächsten Tag weiter – oder wenn du hier Zeit dazugibst. Die Uhr läuft nur, während eine Aufgabe gelöst wird, nicht in den Menüs.'),
      timeInfo, timeBtns),
    section('Was war schon dran?',
      h('p', { class: 'muted' }, 'Nur grün markierte Zeichen werden geübt. Die Buchstaben stehen in der Reihenfolge der Fibel PASSWORT LUPE. Kommt in der Schule ein neuer dazu, tippe „Neu in der Schule“. Die anderen sieht dein Kind mit Schloss als „kommt bald“.'),
      unlockSection('buchstaben'), unlockSection('ziffern')),
    section('Lob mit eigener Stimme', h('p', { class: 'muted' }, 'Kurze Sätze wie „Super gemacht, mein Schatz!“ – sie werden nach richtigen Zeichen abgespielt.'), recBtn, recMsg, voiceList),
    section('Hinweise',
      h('p', {}, 'Sachsen schreibt keine Strichfolge für die Druckschrift vor. Die Abläufe folgen übereinstimmenden Schreibrichtungs-Vorlagen (Duden, lesenlernen.at, Persen). Wo diese sich unterscheiden (z. B. M, N, T), gelten beide Schreibweisen als richtig. Weicht die Fibel ab, lässt sich das in src/glyphs/glyphs.ts anpassen.'),
      h('p', {}, 'Als App installieren: im Browser-Menü „Zum Startbildschirm hinzufügen“ wählen.')),
    h('button', { class: 'btn', onclick: () => go(legal) }, 'Impressum & Datenschutz'),
    section('Zurücksetzen', h('button', {
      class: 'btn danger', onclick: () => { if (confirm('Wirklich alle Sterne und Statistiken löschen?')) { resetAll(); replace(parents); } },
    }, 'Fortschritt löschen')),
  ));
  setTimePaused(true);
  return () => setTimePaused(false);
}

/** Nimmt `ms` Millisekunden vom Mikrofon auf und liefert die Aufnahme als Data-URL. */
async function recordClip(ms: number, onStart: () => void): Promise<string | { error: string }> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    return { error: 'Aufnehmen geht nur, wenn die App über https geöffnet ist.' };
  }
  let stream: MediaStream;
  audioSession('play-and-record');
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) {
    audioSession('playback');
    const name = (e as Error)?.name ?? '';
    return { error: name === 'NotAllowedError'
      ? 'Kein Zugriff aufs Mikrofon. Bitte in den Einstellungen des Geräts bzw. Browsers das Mikrofon für diese Seite erlauben.'
      : `Das Mikrofon lässt sich nicht öffnen (${name || 'unbekannter Fehler'}).` };
  }
  return new Promise((resolve) => {
    const rec = new MediaRecorder(stream, { audioBitsPerSecond: 48000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      audioSession('playback');
      const fr = new FileReader();
      // Als WAV speichern: Das spielt auch ein anderes Gerät ab, auf das die Aufnahme später umzieht.
      fr.onload = async () => { const raw = String(fr.result); resolve((await toWav(raw)) ?? raw); };
      fr.onerror = () => resolve({ error: 'Die Aufnahme hat nicht geklappt.' });
      fr.readAsDataURL(new Blob(chunks, { type: rec.mimeType }));
    };
    onStart();
    rec.start();
    setTimeout(() => rec.stop(), ms);
  });
}
