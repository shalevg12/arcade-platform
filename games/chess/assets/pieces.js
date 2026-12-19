// 3D-looking chess pieces drawn as SVG: the classic Staunton pattern (public domain since 1849), our own artwork.
// Each piece is a 100x140 picture standing on a contact shadow; the base sits at y≈128 and the head reaches up,
// so on the board a piece overflows into the square behind it, like a real piece seen from slightly above.
// ChessPieces.url(letter, palette) gives a data: URL for an <img>. Uppercase/lowercase letter does not matter.
(function (root) {
  'use strict';
  const PALETTES = {
    light: { c: '#efe6d2', l: '#ffffff', d: '#9c8763', s: '#4f4535' },   // the player: ivory
    dark: { c: '#3b3f47', l: '#9aa1ad', d: '#121418', s: '#0a0b0e' },    // Koko: charcoal
    avi: { c: '#1bb89b', l: '#8ff2de', d: '#086656', s: '#053f35' }      // Avi: his teal
  };
  // a turned band: the side of a short cylinder plus its top face (y = top, h = thickness)
  const disc = (rx, ry, y, h) => [
    ['cyl', `<path d="M${50 - rx} ${y} V${y + h} A${rx} ${ry} 0 0 0 ${50 + rx} ${y + h} V${y} Z"/>`],
    ['top', `<ellipse cx="50" cy="${y}" rx="${rx}" ry="${ry}"/>`]
  ];
  const BASE = [...disc(34, 8, 118, 10), ...disc(28, 6.5, 108, 8)];
  const STEM = ['cyl', '<path d="M40 52 C38 79 30 97 26 109 H74 C70 97 62 79 60 52 Z"/>'];
  // parts back to front
  const PARTS = {
    P: [['ball', '<circle cx="50" cy="55" r="15"/>'], ['cyl', '<path d="M41 73 C41 88 32 98 27 109 H73 C68 98 59 88 59 73 Z"/>'], ...disc(15, 4.5, 70, 4), ...BASE],
    R: [['cyl', '<path d="M34 62 C36 80 32 96 29 109 H71 C68 96 64 80 66 62 Z"/>'], ['cyl', '<path d="M27 26 H37 V33 H45 V26 H55 V33 H63 V26 H73 V56 Q50 62 27 56 Z"/>'],
      ['top', '<path d="M37 33 H45 V29 H37 Z M55 33 H63 V29 H55 Z"/>'], ...disc(23, 5.5, 58, 5), ...BASE],
    B: [['ball', '<circle cx="50" cy="16" r="5.5"/>'], ['cyl', '<path d="M50 21 C67 33 69 53 59 64 H41 C31 53 33 33 50 21 Z"/>'], ...disc(16, 4.5, 64, 4),
      ['cyl', '<path d="M42 70 C42 87 33 98 28 109 H72 C67 98 58 87 58 70 Z"/>'], ...disc(12, 3.5, 82, 3), ...BASE],
    Q: [['ball', '<circle cx="28" cy="27" r="3.8"/>'], ['ball', '<circle cx="72" cy="27" r="3.8"/>'], ['ball', '<circle cx="42" cy="22" r="3.8"/>'],
      ['ball', '<circle cx="58" cy="22" r="3.8"/>'], ['ball', '<circle cx="50" cy="15" r="5.5"/>'],
      ['cyl', '<path d="M33 47 L28 30 L38 37 L42 25 L50 34 L58 25 L62 37 L72 30 L67 47 Z"/>'], ...disc(18, 4.5, 46, 4), STEM, ...disc(14, 4, 66, 4), ...BASE],
    K: [['cyl', '<path d="M46 4 H54 V11 H61 V18 H54 V28 H46 V18 H39 V11 H46 Z"/>'], ['cyl', '<path d="M35 45 C29 35 39 28 50 28 C61 28 71 35 65 45 Z"/>'],
      ['top', '<ellipse cx="50" cy="30" rx="11" ry="2.8"/>'], ...disc(18, 4.5, 46, 4), STEM, ...disc(14, 4, 66, 4), ...BASE],
    N: [['cyl', '<path d="M30 109 C32 98 36 91 41 85 C31 83 22 76 23 66 C24 59 35 54 44 50 L41 30 L52 38 C71 36 81 56 77 80 C75 92 71 101 71 109 Z"/>'],
      ['cyl', '<path d="M44 36 L41 21 L54 33 Z"/>'], ...BASE]
  };
  const EXTRA = {
    B: p => `<path d="M57 34 L46 47" stroke="${p.d}" stroke-width="4" stroke-linecap="round" fill="none"/>`,
    N: p => `<circle cx="44" cy="51" r="3.2" fill="${p.s}"/><circle cx="27" cy="68" r="1.8" fill="${p.s}"/>` +
      `<path d="M54 40 C66 44 72 60 70 80" stroke="${p.l}" stroke-opacity=".75" stroke-width="3" stroke-linecap="round" fill="none"/>` +
      `<path d="M60 39 C72 46 77 62 74 86" stroke="${p.d}" stroke-opacity=".6" stroke-width="2" fill="none"/>`
  };
  const SHINE = {
    P: '<ellipse cx="44" cy="49" rx="4" ry="3" fill="#fff" fill-opacity=".8"/><ellipse cx="43" cy="92" rx="2.2" ry="9" fill="#fff" fill-opacity=".45"/>',
    R: '<ellipse cx="35" cy="42" rx="2.2" ry="10" fill="#fff" fill-opacity=".45"/><ellipse cx="41" cy="86" rx="2.2" ry="12" fill="#fff" fill-opacity=".4"/>',
    B: '<ellipse cx="43" cy="40" rx="2.4" ry="10" fill="#fff" fill-opacity=".45"/><ellipse cx="44" cy="92" rx="2.2" ry="8" fill="#fff" fill-opacity=".4"/>',
    Q: '<ellipse cx="44" cy="80" rx="2.4" ry="14" fill="#fff" fill-opacity=".45"/>',
    K: '<ellipse cx="44" cy="80" rx="2.4" ry="14" fill="#fff" fill-opacity=".45"/><ellipse cx="42" cy="36" rx="2" ry="4" fill="#fff" fill-opacity=".5"/>',
    N: '<ellipse cx="62" cy="88" rx="2.2" ry="10" fill="#fff" fill-opacity=".35"/>'
  };

  function svg(letter, palette) {
    const k = letter.toUpperCase(), p = PALETTES[palette] || PALETTES.light;
    const defs = '<defs>' +
      `<linearGradient id="c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.d}"/><stop offset=".28" stop-color="${p.l}"/><stop offset=".5" stop-color="${p.c}"/><stop offset=".85" stop-color="${p.d}"/><stop offset="1" stop-color="${p.s}"/></linearGradient>` +
      `<radialGradient id="b" cx=".36" cy=".3" r=".85"><stop offset="0" stop-color="#fff"/><stop offset=".22" stop-color="${p.l}"/><stop offset=".6" stop-color="${p.c}"/><stop offset="1" stop-color="${p.d}"/></radialGradient>` +
      `<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.c}"/><stop offset="1" stop-color="${p.l}"/></linearGradient></defs>`;
    const fill = { cyl: 'url(#c)', ball: 'url(#b)', top: 'url(#t)' };
    const parts = PARTS[k].map(([t, el]) => el.replace(/\/>$/, ` fill="${fill[t]}" stroke="${p.s}" stroke-width="1.4" stroke-linejoin="round"/>`)).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="140" viewBox="0 0 100 140">${defs}` +
      `<ellipse cx="53" cy="130" rx="42" ry="9" fill="#000" fill-opacity=".28"/>${parts}${EXTRA[k] ? EXTRA[k](p) : ''}${SHINE[k]}</svg>`;
  }
  const cache = new Map();
  function url(letter, palette) {
    const key = letter.toUpperCase() + palette;
    if (!cache.has(key)) cache.set(key, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(letter, palette)));
    return cache.get(key);
  }
  const api = { svg, url, PALETTES };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ChessPieces = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
