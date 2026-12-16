(() => {
  if (!window.Barbers) return;
  const canvas = document.getElementById('duo');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const cast = Barbers.create({avi: document.getElementById('avi'), koko: document.getElementById('koko')});
  ctx.scale(2, 2);
  let frame;
  function greet() {
    cancelAnimationFrame(frame);
    const start = performance.now();
    function draw(now) {
      const t = Barbers.motion.matches ? 1 : Math.min(1, Math.max(0, now - start) / 700);
      ctx.clearRect(0, 0, 390, 264);
      for (const name of ['avi', 'koko']) {
        const avi = name === 'avi';
        const beat = Math.max(0, t - (avi ? 0 : .1));
        const lift = 14 * Math.sin(beat * 12) * Math.exp(-6 * beat);
        cast.draw(ctx, name, 'host', avi ? 118 : 269, 234 - lift, .97, beat);
      }
      if (t < 1) frame = requestAnimationFrame(draw);
    }
    draw(start);
    canvas.parentNode.classList.add('painted');
  }
  cast.ready.then(() => {
    greet();
    window.addEventListener('pageshow', e => { if (e.persisted) greet(); });
  }).catch(() => { /* The original <img> portraits and links remain usable. */ });
})();
