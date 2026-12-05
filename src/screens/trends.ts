import { dayLogs } from '../state/progress';
import { buckets, lastWeeks, niceMax, pct, SPAN, type Bucket, type Mode } from '../state/trends';
import { h } from '../ui/dom';
import { back } from '../ui/router';
import { setTimePaused } from '../ui/timelimit';

// Linienfarben: gegen den dunklen Hintergrund und auf Farbfehlsichtigkeit geprüft.
const BLUE = '#3b9fe0', RED = '#f0566c', OCHRE = '#bd8d1a';
// Restgruppe „nicht erkannt“: neutral und gestrichelt, damit sie sich nicht nur über die Farbe unterscheidet.
const GREY = '#9aa0b8';
const SURFACE = '#1a1f3d';

interface Series { name: string; color: string; values: (number | null)[]; dashed?: boolean }
interface ChartOpts { labels: string[]; series: Series[]; bars?: boolean; max: number; sel: number; onSel: (i: number) => void; alt: string }

const NS = 'http://www.w3.org/2000/svg';
function s(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text !== undefined) el.textContent = text;
  return el;
}

/** Linien- oder Säulendiagramm über die Zeiträume; Antippen wählt einen Zeitraum aus. */
function chart(W: number, o: ChartOpts): SVGElement {
  const H = 150, left = 30, right = 8, top = 10, bottom = 22;
  const n = o.labels.length, band = (W - left - right) / n, base = H - bottom;
  const x = (i: number) => left + band * (i + 0.5);
  const y = (v: number) => top + (base - top) * (1 - Math.min(v, o.max) / o.max);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, class: 'trend-svg', role: 'img', 'aria-label': o.alt });

  for (const v of [0, o.max / 2, o.max]) {
    svg.append(s('line', { x1: left, x2: W - right, y1: y(v), y2: y(v), class: v ? 'trend-grid' : 'trend-base' }),
      s('text', { x: left - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'trend-tick' }, String(v)));
  }
  const step = Math.max(1, Math.ceil(n / Math.max(1, Math.floor((W - left - right) / 44))));
  o.labels.forEach((l, i) => {
    if ((n - 1 - i) % step === 0) svg.append(s('text', { x: x(i), y: H - 6, 'text-anchor': 'middle', class: 'trend-tick' }, l));
  });
  svg.append(s('line', { x1: x(o.sel), x2: x(o.sel), y1: top, y2: base, class: 'trend-cursor' }));

  for (const ser of o.series) {
    if (o.bars) {
      const w = Math.max(4, Math.min(24, band - 2));
      ser.values.forEach((v, i) => {
        if (!v) return;
        const x0 = x(i) - w / 2, y0 = Math.min(y(v), base - 2), r = Math.min(4, w / 2, base - y0);
        svg.append(s('path', {
          d: `M${x0},${base}V${y0 + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${base}z`,
          fill: ser.color, opacity: i === o.sel ? 1 : 0.75,
        }));
      });
      continue;
    }
    const pts = ser.values.map((v, i) => (v === null ? null : { i, x: x(i), y: y(v) })).filter((p) => p !== null);
    if (pts.length > 1) {
      svg.append(s('polyline', {
        points: pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' '),
        fill: 'none', stroke: ser.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round',
        ...(ser.dashed ? { 'stroke-dasharray': '2 5' } : {}),
      }));
    }
    for (const p of pts) svg.append(s('circle', { cx: p.x, cy: p.y, r: p.i === o.sel ? 5.5 : 4, fill: ser.color, stroke: SURFACE, 'stroke-width': 2 }));
  }
  // Tippflächen über die ganze Höhe – viel größer als die Punkte.
  o.labels.forEach((_, i) => {
    const hit = s('rect', { x: left + band * i, y: 0, width: band, height: H, fill: 'transparent' });
    hit.addEventListener('click', () => o.onSel(i));
    svg.append(hit);
  });
  return svg;
}

const num = (v: number | null, unit = '') => (v === null ? '–' : `${Math.round(v)}${unit}`);
const minutes = (ms: number) => Math.round(ms / 60000);

export function trends(root: HTMLElement) {
  const days = dayLogs();
  const first = Object.keys(days).sort()[0];
  let mode: Mode = 'tage';
  let sel = -1;

  // ── Kacheln: letzte 7 Tage gegen die 7 Tage davor ──
  const { now, before } = lastWeeks(days);
  const tile = (title: string, cur: number | null, prev: number | null, unit: string, deltaUnit: string) => {
    const d = cur !== null && prev !== null ? Math.round(cur) - Math.round(prev) : null;
    return h('div', { class: 'trend-tile' },
      h('small', { class: 'muted' }, title),
      h('strong', {}, num(cur, unit)),
      h('small', { class: 'muted' }, d === null ? 'noch kein Vergleich' : d === 0 ? 'wie in der Vorwoche' : `${d > 0 ? '▲ +' : '▼ −'}${Math.abs(d)}${deltaUnit} zur Vorwoche`));
  };
  const tiles = h('div', { class: 'trend-tiles' },
    tile('Richtig geschrieben', pct(now.ok, now.tries), pct(before.ok, before.tries), ' %', ' Punkte'),
    tile('Gespiegelt', pct(now.mirrored, now.tries), pct(before.mirrored, before.tries), ' %', ' Punkte'),
    tile('Geübt', now.ms ? minutes(now.ms) : null, before.ms ? minutes(before.ms) : null, ' Min.', ' Min.'));

  const modeBtns = h('div', { class: 'trend-modes', role: 'group', 'aria-label': 'Zeitraum' });
  const picked = h('p', { class: 'trend-picked' });
  const charts = h('div', { class: 'trend-charts' });
  const tableBox = h('div', { class: 'trend-table' });

  function render() {
    const bs = buckets(days, mode);
    if (sel < 0 || sel >= bs.length) {
      sel = bs.length - 1;
      for (let i = bs.length - 1; i >= 0; i--) if (bs[i].tries || bs[i].ms) { sel = i; break; }
    }
    const b = bs[sel];
    const W = Math.max(240, Math.floor(charts.clientWidth) - 30);
    const onSel = (i: number) => { sel = i; render(); };
    const labels = bs.map((x) => x.label);
    const per = mode === 'tage' ? 'Tag' : 'Woche';

    modeBtns.replaceChildren(...(['tage', 'wochen'] as Mode[]).map((m) => h('button', {
      class: `btn small${m === mode ? ' on' : ''}`, 'aria-pressed': String(m === mode),
      onclick: () => { mode = m; sel = -1; render(); },
    }, m === 'tage' ? `${SPAN.tage} Tage` : `${SPAN.wochen} Wochen`)));
    picked.replaceChildren(h('strong', {}, b.title), h('span', { class: 'muted' }, ` · tippe im Diagramm auf einen anderen ${per === 'Tag' ? 'Tag' : 'Zeitraum'}`));

    const key = (color: string, text: string) => h('span', { class: 'trend-key' }, h('i', { style: `background:${color}` }), text);
    const card = (title: string, hint: string, readout: (Node | string)[], o: Omit<ChartOpts, 'labels' | 'sel' | 'onSel' | 'alt'>) =>
      h('section', { class: 'card' }, h('h3', {}, title), h('div', { class: 'trend-readout' }, ...readout),
        chart(W, { ...o, labels, sel, onSel, alt: `${title}, ${mode === 'tage' ? 'je Tag' : 'je Woche'}` }),
        h('p', { class: 'muted trend-hint' }, hint));

    const errs: [string, string, (x: Bucket) => number][] = [
      ['Gespiegelt', RED, (x) => x.mirrored], ['Reihenfolge', BLUE, (x) => x.order], ['Richtung', OCHRE, (x) => x.direction],
      ['Nicht erkannt', GREY, (x) => x.tries - x.ok - x.mirrored - x.order - x.direction],
    ];
    const errSeries = errs.map(([name, color, f]) => ({ name, color, dashed: color === GREY, values: bs.map((x) => pct(f(x), x.tries)) }));
    const mins = bs.map((x) => (x.ms ? Math.max(1, minutes(x.ms)) : 0));
    const counts = bs.flatMap((x) => [x.mastered ?? 0, x.trouble ?? 0]);

    charts.replaceChildren(
      card('Richtig geschrieben (%)', 'Anteil der frei geschriebenen Versuche, die als richtig erkannt wurden. Je höher, desto besser.',
        [`${num(pct(b.ok, b.tries), ' %')} · ${b.ok} von ${b.tries} Versuchen`],
        { series: [{ name: 'Richtig', color: BLUE, values: bs.map((x) => pct(x.ok, x.tries)) }], max: 100 }),
      card('Fehlerarten (% der Versuche)', 'Gespiegelt: seitenverkehrt oder auf dem Kopf. Reihenfolge: Striche in falscher Abfolge. Richtung: Strich falsch herum gezogen. Nicht erkannt: Form zu ungenau oder ein anderes Zeichen. Je niedriger, desto besser.',
        errs.map(([name, color, f]) => key(color, `${name} ${num(pct(f(b), b.tries), ' %')}`)),
        { series: errSeries, max: niceMax(Math.max(0, ...errSeries.flatMap((x) => x.values.map((v) => v ?? 0))), 20) }),
      card(`Übungszeit (Minuten je ${per})`, 'Gezählt wird nur die Zeit, in der Aufgaben gelöst werden – Menüs zählen nicht mit.',
        [`${mins[sel]} Min. · ${b.stars} ⭐ verdient`],
        { series: [{ name: 'Minuten', color: BLUE, values: mins }], bars: true, max: niceMax(Math.max(...mins), 10) }),
      card('Sicher und unsicher (Anzahl Zeichen)', 'Sicher: Zeichen mit 3 Sternen. Baustellen: Zeichen, die gerade oft gespiegelt oder falsch geschrieben werden.',
        [key(BLUE, `Sicher ${num(b.mastered)}`), key(RED, `Baustellen ${num(b.trouble)}`)],
        {
          series: [{ name: 'Sicher', color: BLUE, values: bs.map((x) => x.mastered) }, { name: 'Baustellen', color: RED, values: bs.map((x) => x.trouble) }],
          max: niceMax(Math.max(...counts), 4),
        }),
    );

    tableBox.replaceChildren(h('table', { class: 'stats' },
      h('thead', {}, h('tr', {}, ...[per, 'Versuche', 'Richtig', 'Gespiegelt', 'Reihenfolge', 'Richtung', 'Nicht erkannt', 'Min.', 'Sterne', 'Sicher', 'Baustellen'].map((t) => h('th', {}, t)))),
      h('tbody', {}, ...[...bs].reverse().map((x) => h('tr', {},
        h('td', {}, x.title.replace('Woche ', '')), h('td', {}, x.tries), h('td', {}, num(pct(x.ok, x.tries), ' %')),
        h('td', {}, num(pct(x.mirrored, x.tries), ' %')), h('td', {}, num(pct(x.order, x.tries), ' %')), h('td', {}, num(pct(x.direction, x.tries), ' %')),
        h('td', {}, num(pct(x.tries - x.ok - x.mirrored - x.order - x.direction, x.tries), ' %')),
        h('td', {}, minutes(x.ms)), h('td', {}, x.stars), h('td', {}, num(x.mastered)), h('td', {}, num(x.trouble)))))));
  }

  const since = first ? first.split('-').reverse().map(Number).join('.') : '';
  root.append(h('div', { class: 'screen parents' },
    h('header', { class: 'topbar' }, h('button', { class: 'icon-btn', 'aria-label': 'Zurück', onclick: back }, '←'), h('h2', {}, 'Lernverlauf')),
    h('p', { class: 'muted' }, first
      ? `Aufgezeichnet seit ${since}. Was davor geübt wurde, steckt nur in der Gesamt-Statistik im Elternbereich. Einzelne Tage mit wenigen Versuchen schwanken stark – die Wochen-Ansicht zeigt den Trend ruhiger.`
      : 'Der Verlauf wird ab jetzt Tag für Tag aufgezeichnet. Sobald dein Kind geübt hat, erscheinen hier die ersten Werte.'),
    h('h3', {}, 'Letzte 7 Tage'), tiles,
    modeBtns, picked, charts,
    h('details', { class: 'card trend-details' }, h('summary', {}, 'Alle Werte als Tabelle'), tableBox)));
  render();
  const onResize = () => render();
  window.addEventListener('resize', onResize);
  setTimePaused(true);
  return () => { window.removeEventListener('resize', onResize); setTimePaused(false); };
}
