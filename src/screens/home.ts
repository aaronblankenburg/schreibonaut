import { say } from '../audio/speech';
import { sfx } from '../audio/sfx';
import { byGroup, GLYPHS, GROUP_INFO } from '../glyphs/glyphs';
import type { Group } from '../glyphs/types';
import { beginMission, enabled, settings, stats, totalStars, troubleGlyphs } from '../state/progress';
import { h } from '../ui/dom';
import { logo } from '../ui/logo';
import { remainingText } from '../ui/timelimit';
import { back, go } from '../ui/router';
import { detective } from './detective';
import { legal } from './legal';
import { mathStation } from './math';
import { nextStation, startMission } from './mission';
import { wordWorkshop } from './words';
import { parentsGate } from './parents';
import { practice } from './practice';
import { rewards } from './rewards';
import { select } from './select';

export function home(root: HTMLElement) {
  const groups = (Object.keys(GROUP_INFO) as Group[]).filter((g) => enabled(byGroup(g)).length > 0);
  const trouble = troubleGlyphs(GLYPHS);
  beginMission(null); // zurück auf dem Startbildschirm: keine Mission läuft mehr
  const next = nextStation().station;

  const planet = (g: Group) => {
    const info = GROUP_INFO[g];
    const list = enabled(byGroup(g));
    const got = list.reduce((a, gl) => a + stats(gl.char).stars, 0);
    return h('button', { class: 'planet', style: `--c:${info.color}`, onclick: () => { sfx.tap(); go(select(g)); } },
      h('span', { class: 'planet-emoji' }, info.planet),
      h('span', { class: 'planet-name' }, info.name),
      h('span', { class: 'planet-stars' }, `⭐ ${got} / ${list.length * 3}`));
  };

  const game = (emoji: string, name: string, screen: Parameters<typeof go>[0]) =>
    h('button', { class: 'game-tile', onclick: () => { sfx.tap(); go(screen); } }, h('span', { class: 'game-emoji' }, emoji), h('span', {}, name));

  root.append(h('div', { class: 'screen home' },
    h('header', { class: 'home-head' },
      h('h1', {}, 'Schreibonaut'),
      h('span', { class: 'star-count' }, `⭐ ${totalStars()}`),
      h('button', { class: 'icon-btn lock', 'aria-label': 'Elternbereich', onclick: () => go(parentsGate) }, '🔒')),
    logo('home-rocket'),
    h('div', { class: 'fuel-label', hidden: settings().dailyLimit <= 0 }, settings().dailyLimit > 0 ? `⛽ ${remainingText()}` : ''),
    h('button', {
      class: 'btn huge primary mission-btn', onclick: () => { sfx.whoosh(); startMission(); },
    }, '🚀 Mission starten', h('span', { class: 'mission-next' }, `Nächste Station: ${next.emoji} ${next.name}`)),
    trouble.length ? h('button', {
      class: 'planet trouble', style: '--c:#ff5d73',
      onclick: () => { sfx.whoosh(); go(practice(trouble.slice(0, 5), back)); },
    },
      h('span', { class: 'planet-emoji' }, '☄️'),
      h('span', { class: 'planet-name' }, 'Kniffel-Komet'),
      h('span', { class: 'planet-stars' }, trouble.slice(0, 8).map((g) => g.char).join(' '))) : null,
    h('div', { class: 'planets' }, ...groups.map(planet)),
    h('div', { class: 'games' },
      game('🔤', 'Wörter-Werkstatt', wordWorkshop),
      game('🔢', 'Mathe-Station', mathStation),
      game('🔍', 'Spiegel-Detektiv', detective),
      game('🏆', 'Schatzkammer', rewards)),
    h('button', { class: 'legal-link', onclick: () => go(legal) }, 'Impressum & Datenschutz'),
  ));
  if (!enabled(GLYPHS).length) void say('Im Elternbereich sind noch keine Zeichen freigeschaltet.');
}
