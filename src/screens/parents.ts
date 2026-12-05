import { germanVoices, LAUTE, onVoicesChanged, playClip, say } from '../audio/speech';
import { GLYPHS, GROUP_INFO, letterUnitsInCourseOrder, unitsOf } from '../glyphs/glyphs';
import type { Group } from '../glyphs/types';
import {
  allStats, giveTime, isUnlocked, remainingToday, resetAll, usedToday, setUnitUnlocked, settings, updateSettings, voices, setVoices, type Tolerance,
} from '../state/progress';
import { h, starsText } from '../ui/dom';
import { back, go, replace } from '../ui/router';
import { remainingText, setTimePaused } from '../ui/timelimit';
import { legal } from './legal';
import { weakStationInfo } from './mission';
import { trends } from './trends';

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
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      recMsg.textContent = 'Aufnehmen geht nur, wenn die App über https geöffnet ist.'; return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const fr = new FileReader();
        fr.onload = () => { setVoices([...voices(), String(fr.result)]); renderVoices(); recMsg.textContent = 'Gespeichert!'; recBtn.disabled = false; };
        fr.readAsDataURL(new Blob(chunks, { type: rec.mimeType }));
      };
      recBtn.disabled = true;
      recMsg.textContent = 'Aufnahme läuft … jetzt loben!';
      rec.start();
      setTimeout(() => rec.stop(), 3000);
    } catch {
      recMsg.textContent = 'Kein Zugriff aufs Mikrofon.';
    }
  };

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
      h('p', { class: 'muted' }, 'Einzelne Buchstaben werden als Laut vorgelesen („mmmm“ statt „em“). Zum Anhören antippen:'),
      h('div', { class: 'unlock-grid' }, ...Object.keys(LAUTE).map((c) => h('button', { class: 'unlock on', 'aria-label': `Laut ${c}`, onclick: () => void say(c) }, c))),
      toggle('Töne', st.sound, (v) => updateSettings({ sound: v }))),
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
