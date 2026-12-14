import { sfx } from '../audio/sfx';
import { ALBUMS, currentPen, PENS, penUnlocked, setPen, starsToNextSticker, stickerCount, STICKERS, STARS_PER_STICKER, totalStars } from '../state/progress';
import { h } from '../ui/dom';
import { back } from '../ui/router';

export function rewards(root: HTMLElement) {
  const stars = totalStars();
  const have = stickerCount();
  const toNext = starsToNextSticker();

  const render = () => {
    root.replaceChildren(h('div', { class: 'screen rewards' },
      h('header', { class: 'topbar' },
        h('button', { class: 'icon-btn', 'aria-label': 'Zurück', onclick: back }, '←'),
        h('h2', {}, '🏆 Schatzkammer'),
        h('span', { class: 'star-count' }, `⭐ ${stars}`)),
      h('h3', {}, 'Deine Raketen-Stifte'),
      h('div', { class: 'pens' }, ...PENS.map((p) => {
        const open = penUnlocked(p);
        return h('button', {
          class: `pen${currentPen() === p.id ? ' active' : ''}${open ? '' : ' locked'}`,
          onclick: () => { if (open) { setPen(p.id); sfx.star(); render(); } else sfx.hint(); },
        }, h('span', { class: 'pen-emoji' }, open ? p.emoji : '🔒'), h('span', {}, p.name), open ? null : h('small', {}, `ab ${p.cost} ⭐`));
      })),
      h('h3', {}, 'Sticker-Album'),
      have < STICKERS.length ? h('div', { class: 'next-sticker' },
        h('div', { class: 'bar' }, h('div', { class: 'bar-fill', style: `width:${((STARS_PER_STICKER - toNext) / STARS_PER_STICKER) * 100}%` })),
        h('small', {}, `Noch ${toNext} ⭐ bis zum nächsten Sticker`)) : null,
      ...ALBUMS.flatMap((album, k) => {
        const from = ALBUMS.slice(0, k).reduce((n, a) => n + a.stickers.length, 0);
        return [
          h('h4', { class: 'album-name' }, `${album.name} (${Math.max(0, Math.min(album.stickers.length, have - from))} von ${album.stickers.length})`),
          h('div', { class: 'album' }, ...album.stickers.map((s, i) => h('div', { class: `sticker${from + i < have ? '' : ' locked'}` }, from + i < have ? s : '❔'))),
        ];
      }),
    ));
  };
  render();
}
