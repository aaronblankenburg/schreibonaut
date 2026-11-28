/** Die Stift-Rakete aus dem App-Icon, ohne Hintergrund (für den Startbildschirm). */
const MARKUP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="40 60 420 430" aria-hidden="true">
  <path d="M58 470 C 100 420 120 470 160 430 S 200 400 214 388" fill="none" stroke="#ffd23f" stroke-width="12" stroke-linecap="round" stroke-dasharray="2 26" opacity=".9"/>
  <circle cx="430" cy="90" r="5" fill="#fff"/><circle cx="440" cy="300" r="5" fill="#fff" opacity=".8"/><circle cx="110" cy="150" r="4" fill="#ffe27a"/>
  <g transform="translate(290 226) rotate(45)">
    <path d="M-26 112 L0 190 L26 112 Z" fill="#ffb703"/><path d="M-13 112 L0 156 L13 112 Z" fill="#fff3b0"/>
    <path d="M-48 40 L-92 112 L-48 96 Z" fill="#ff5d73"/><path d="M48 40 L92 112 L48 96 Z" fill="#ff5d73"/>
    <rect x="-48" y="-62" width="96" height="152" fill="#ffd23f"/>
    <rect x="-16" y="-62" width="32" height="152" fill="#ffc300"/>
    <rect x="-50" y="88" width="100" height="26" rx="6" fill="#c9cfe8"/>
    <path d="M-48 -62 L0 -170 L48 -62 Z" fill="#f2c79b"/>
    <path d="M-17 -132 L0 -170 L17 -132 Z" fill="#3a3f5c"/>
    <circle cx="0" cy="8" r="22" fill="#4cc9f0" stroke="#28306b" stroke-width="8"/>
  </g>
</svg>`;

export function logo(cls = ''): HTMLElement {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = MARKUP;
  return el;
}
