// The scene is a pure view of a flight. No game clocks, input, saves or RNG here.
window.Salon = (() => {
  'use strict';
  const ink = '#102944';
  const art = {};
  const root = new URL('.', document.currentScript.src);
  const ready = Promise.all(['skyline', 'shop', 'chairs', 'stripes', 'cuff'].map(name =>
    new Promise(resolve => {
      const image = new Image();
      image.onload = () => {
        // Keep the backgrounds at design resolution. Only the foreground needs 2x.
        const scale = name === 'cuff' || name === 'stripes' ? 2 : 1;
        const repeat = name === 'stripes' ? 18 : 1;
        const bitmap = document.createElement('canvas');
        const h = image.naturalHeight * scale;
        bitmap.width = image.naturalWidth * scale;
        bitmap.height = h * repeat;
        const painter = bitmap.getContext('2d');
        for (let i = 0; i < repeat; i++) painter.drawImage(image, 0, i * h, bitmap.width, h);
        art[name] = bitmap;
        resolve();
      };
      image.onerror = () => resolve(); // Missing decorations must never hide a pole.
      image.src = new URL(name + '.svg', root);
    })
  ));

  function layer(ctx, image, w, h, y, scroll, width) {
    if (!image) return;
    const span = Math.round(w);
    for (let x = -Math.round(scroll % span); x < width; x += span) {
      ctx.drawImage(image, x, y, span, h);
    }
  }

  let sky, skyHeight;
  function backdrop(ctx, w, h, time) {
    if (!sky || skyHeight !== h) {
      skyHeight = h;
      sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#23598e');
      sky.addColorStop(.38, '#87d5db');
      sky.addColorStop(.59, '#dffacc');
      sky.addColorStop(1, '#226489');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const scale = h / 844;
    const span = Math.max(.74, scale);
    layer(ctx, art.skyline, 440 * span, 372 * scale, 99 * scale, time * 7, w);
    layer(ctx, art.shop, 390 * span, h, 0, time * 17, w);
    layer(ctx, art.chairs, 390 * span, 146 * scale, 640 * scale, time * 31, w);
  }

  function pole(ctx, x, edge, width, height, top, time) {
    if (height <= 0) return;
    ctx.save();
    ctx.translate(x + width / 2, edge);
    if (top) ctx.rotate(Math.PI);
    // The chrome lip begins exactly at the gap. Its animation is inside the tube.
    const tube = width - 8;
    if (art.stripes) {
      const offset = Math.floor((time * 44) % 62) * 2;
      for (let y = 0; y < height; y += 992) {
        const chunk = Math.min(height - y, 992);
        ctx.drawImage(art.stripes, 0, offset, 120, chunk * 2, -tube/2, y, tube, chunk);
      }
    } else {
      ctx.fillStyle = ink;
      ctx.fillRect(-tube/2, 0, tube, height);
      ctx.fillStyle = '#fff7da';
      ctx.fillRect(-tube/2+3, 0, tube-6, height);
    }
    const cap = width + 10;
    if (art.cuff) ctx.drawImage(art.cuff, -cap/2, 0, cap, cap * 48/84);
    else {
      ctx.fillStyle = ink;
      ctx.fillRect(-cap/2, 0, cap, 24);
    }
    ctx.restore();
  }

  function glint(ctx, x, y, size, color) {
    ctx.beginPath();
    ctx.moveTo(x, y - size);
    ctx.lineTo(x + size * .25, y - size * .21);
    ctx.lineTo(x + size * .8, y);
    ctx.lineTo(x + size * .25, y + size * .21);
    ctx.lineTo(x, y + size);
    ctx.lineTo(x - size * .25, y + size * .21);
    ctx.lineTo(x - size * .8, y);
    ctx.lineTo(x - size * .25, y - size * .21);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function draw(ctx, w, h, pipes, gap, time) {
    backdrop(ctx, w, h, time);
    const width = Math.max(66, Math.min(82, w * .18));
    for (const p of pipes) {
      const top = p.center - gap/2, bottom = p.center + gap/2;
      pole(ctx, p.x, top, width, top, true, time);
      pole(ctx, p.x, bottom, width, h - bottom, false, time);
      if (!p.scored) {
        glint(ctx, p.x + width/2, p.center, 9 + 2 * Math.sin(time * 5 + p.seed), '#fffcef');
        glint(ctx, p.x + width/2 - 10, p.center - 9, 5, '#fffacf');
      }
    }
  }

  function trail(ctx, bird, particles, age, elapsed) {
    ctx.save();
    // Streaks stay aft of the face and out of the upcoming gap.
    ctx.strokeStyle = '#fffef1e6';
    ctx.lineCap = 'round';
    ctx.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const x = bird.x - 70 - Math.sin(elapsed * 14 + i) * 6;
      const y = bird.y - 8 + i * 17 - bird.rot * 39;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - 21 - i * 6, y - bird.rot * 31);
      ctx.stroke();
    }
    for (const p of particles) {
      ctx.globalAlpha = Math.min(1, p.life * 2.6);
      glint(ctx, p.x - 95, p.y, 6 + p.life * 6, p.c);
    }
    if (age < .65) {
      ctx.globalAlpha = Math.min(1, (.65 - age) * 6);
      ctx.translate(Math.max(31, bird.x - 63), Math.max(100, bird.y - 62 - age * 65));
      ctx.rotate(-.2);
      ctx.font = '1000 30px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.direction = 'ltr';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 7;
      ctx.strokeStyle = ink;
      ctx.strokeText('+1', 0, 0);
      ctx.fillStyle = '#ffdb42';
      ctx.fillText('+1', 0, 0);
    }
    ctx.restore();
  }
  return { ready, draw, trail };
})();
