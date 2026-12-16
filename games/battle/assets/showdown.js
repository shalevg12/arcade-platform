// Render a 400-unit stage. This module never chooses a move or ends a turn.
window.Showdown = (() => {
  'use strict';
  const root = new URL('.', document.currentScript.src);
  const { art, ready } = Barbers.sprites(['guest', 'rock', 'paper', 'scissors', 'burst'], root);
  const photos = {};
  for (const name of ['avi', 'koko']) {
    photos[name] = new Image();
    photos[name].src = new URL('../../core/faces/' + name + '.webp', root);
  }
  const cast = Barbers.create(photos);
  let cancel, current;
  Promise.allSettled([cast.ready, ready]).then(() => current?.());

  function card(canvas, name, t, selected, ending) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 220, 280);
    const hop = selected ? Math.sin(t * Math.PI * 3) * (1-t) : 0;
    if (ending) {
      cast.draw(ctx, name, ending, 110, 205 - hop*14, 1, t);
    } else {
      ctx.save();
      ctx.translate(110, 184 - hop*13);
      cast.pose(ctx, name, {guard: .75 + hop*.45, nod: -.07 + hop*.18, tilt: hop*.08});
      ctx.restore();
    }
  }

  function stamp(ctx, kind, x, y, size, angle, mirror) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    if (mirror) ctx.scale(-1, 1);
    if (art[kind]) ctx.drawImage(art[kind], -size/2, -size/2, size, size);
    else if (kind !== 'burst') {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = Math.floor(size*.58) + 'px sans-serif';
      ctx.fillText({rock:'✊', paper:'✋', scissors:'✌️', guest:'😎'}[kind], 0, 0);
    }
    ctx.restore();
  }

  function duel(canvas, match, throwing, t) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 400, 400);
    const reveal = Boolean(match.result);
    const impact = Math.sin(t*12) * (1-t) ** 2;
    const pump = throwing ? Math.sin(6 * Math.PI * t) : 0;
    const entrance = !throwing && !reveal ? (1-t) ** 3 : 0;
    const arms = [];
    for (const side of [-1, 1]) {
      const guest = side === -1;
      const name = guest ? (match.opponent === 'avi' ? 'koko' : 'avi') : match.opponent;
      const won = match.result === (guest ? 'win' : 'lose');
      const lost = match.result === (guest ? 'lose' : 'win');
      const recoil = lost ? 7 + 19*impact : won ? -6 - 9*impact : 0;
      const x = 200 + side*(117 + recoil + 90*entrance);
      const y = 265 + pump*6 - (won ? 9*impact : 0);
      const tilt = side * (lost ? .12 + impact*.27 : -.04 + pump*.07);
      ctx.save();
      ctx.fillStyle = '#10294462';
      ctx.beginPath();
      ctx.ellipse(x, 333, 68, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(x, y);
      cast.pose(ctx, name, {fight:true, guest, tilt, nod:tilt*.42, hit:lost ? .4 : 0, guard:won ? 1 : .06});
      if (guest) stamp(ctx, 'guest', -4, -91, 139, tilt, false);
      ctx.restore();

      const move = guest ? match.yourMove : match.theirMove;
      const hx = 200 + side * (reveal ? 52 + recoil*.55 : 61 + 9*pump + entrance*75);
      const hy = y - 18 - (throwing ? pump*34 : won ? 16 : 0);
      cast.limb(ctx, name === 'avi' ? '#1db299' : '#3565af', 23,
        x - side * 26, y + 1, x - side * 39, y + 29, hx + side * 17, hy + 15);
      const size = reveal ? (won ? 144 + impact*28 : lost ? 111 : 123) : 105;
      arms.push([reveal ? move : 'rock', hx, hy, size, -side * (.41 + pump*.32 + impact*.22), !guest]);
    }
    if (reveal) stamp(ctx, 'burst', 200, 242, 210 + impact*65, impact*.18, false);
    for (const arm of arms) stamp(ctx, ...arm);
    if (reveal && t < 1) {
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI/6;
        const radius = 67 + 100*t;
        ctx.save();
        ctx.translate(200 + Math.cos(a)*radius, 239 + Math.sin(a)*radius);
        ctx.rotate(a + t*7);
        ctx.globalAlpha = 1-t;
        ctx.fillStyle = i%2 ? '#fff' : '#ffda46';
        ctx.fillRect(-7, -4, 14, 8);
        ctx.restore();
      }
    }
  }

  function mount(page, selected, match, throwing) {
    cancel?.();
    const stage = document.getElementById('duel');
    const cards = [...document.querySelectorAll('[data-portrait]')];
    const ending = page === 'end' ? (match.winner === 'you' ? 'crash' : 'record') : null;
    const duration = stage ? (throwing ? 1400 : match.result ? 540 : 340) : 550;
    current = null;
    if (!stage && !cards.length) return;
    cancel = Barbers.animate(duration, t => {
      current = () => {
        if (stage) duel(stage, match, throwing, t);
        for (const c of cards) card(c, c.dataset.portrait, t, c.dataset.portrait === selected, ending);
      };
      current();
    });
  }
  return {mount};
})();
