import { sfx } from '../audio/sfx';
import { GROUP_INFO, unitsOf } from '../glyphs/glyphs';
import type { Group } from '../glyphs/types';
import { isUnlocked, stats } from '../state/progress';
import { glyphRange, glyphSvg, h, starsText } from '../ui/dom';
import { back, go } from '../ui/router';
import { practice } from './practice';

export const select = (group: Group) => (root: HTMLElement) => {
  const info = GROUP_INFO[group];
  const units = unitsOf(group);
  // Ziffern: die gewählte und die zwei danach. Buchstaben: groß und klein zusammen.
  const queueFor = (i: number) => (group === 'ziffern' ? units.slice(i, i + 3).flat() : units[i]);
  root.append(h('div', { class: 'screen select' },
    h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Zurück', onclick: back }, '←'),
      h('h2', {}, `${info.planet} ${info.name}`)),
    h('div', { class: `grid${group === 'buchstaben' ? ' pairs' : ''}` }, ...units.map((unit, i) => {
      const stars = Math.min(...unit.map((g) => stats(g.char).stars));
      const trouble = unit.some((g) => stats(g.char).trouble >= 2);
      const open = unit.every(isUnlocked);
      // Noch nicht dran gewesene Zeichen: sichtbar („kommt bald“), aber nicht antippbar.
      return h('button', {
        class: `tile${trouble ? ' trouble' : ''}${open ? '' : ' locked'}`,
        disabled: !open,
        'aria-label': open ? undefined : `${unit.map((g) => g.char).join(' ')} – noch nicht freigeschaltet`,
        onclick: () => { sfx.tap(); go(practice(queueFor(i).filter(isUnlocked), back)); },
      }, h('span', { class: 'tile-glyphs' }, ...unit.map((g) => glyphSvg(g, { color: '#ffffff', width: 6, range: glyphRange(unit) }))),
        h('span', { class: 'tile-stars' }, open ? starsText(stars) : '🔒'));
    })),
  ));
};
