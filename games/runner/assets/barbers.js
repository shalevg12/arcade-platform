// Gabay cutout rig v1.1. Keep this file and costumes.svg together in each static site.
// Coordinates are local to the jacket. Drawing never advances a timer or samples RNG.
window.Barbers = (() => {
  'use strict';
  const ink = '#102944';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const atlas = new Image();
  atlas.src = new URL('costumes.svg', document.currentScript.src).href;

  function surface(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // Rasterize just once. Transparent pixels around the head become a sticker rim.
  // The last layer always draws the complete original photograph at its native ratio.
  function sticker(image) {
    const scale = 216 / image.naturalWidth;
    const out = surface(236, Math.round(scale * image.naturalHeight) + 20);
    const ctx = out.getContext('2d');
    const stamp = (x, y) => ctx.drawImage(image, 10 + x, 10 + y, 216, out.height - 20);
    for (let i = 0; i < 16; i++) stamp(5 * Math.cos(i * Math.PI / 8), 5 * Math.sin(i * Math.PI / 8));
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = '#fffdf3';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.globalCompositeOperation = 'source-over';
    stamp(0, 0);
    return out;
  }

  function load(img) {
    return new Promise((resolve, reject) => {
      if (img.complete && img.naturalWidth) return resolve();
      if (img.complete && !img.naturalWidth) return reject(new Error('Unavailable character art'));
      img.addEventListener('load', resolve, { once: true });
      img.addEventListener('error', reject, { once: true });
    });
  }

  function create(images) {
    const heads = {};
    let sheet;
    const ready = Promise.all([load(atlas), load(images.avi), load(images.koko)]).then(() => {
      const bitmap = surface(1024, 768);
      bitmap.getContext('2d').drawImage(atlas, 0, 0, 1024, 768);
      heads.avi = sticker(images.avi);
      heads.koko = sticker(images.koko);
      sheet = bitmap;
    });

    function part(ctx, id, x, y, scale, angle = 0, mirror = false) {
      if (!sheet) return;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      if (mirror) ctx.scale(-1, 1);
      const half = scale * 64;
      ctx.drawImage(sheet, (id % 4) * 256, Math.floor(id / 4) * 256, 256, 256,
        -half, -half, half * 2, half * 2);
      ctx.restore();
    }

    function arm(ctx, koko, side, x, y, bend, width) {
      ctx.beginPath();
      ctx.moveTo(side * width * 1.25, -width * .45);
      ctx.quadraticCurveTo(side * width * 2.6, bend, x, y);
      ctx.lineCap = 'round';
      ctx.strokeStyle = ink;
      ctx.lineWidth = width + 5;
      ctx.stroke();
      ctx.lineWidth = width;
      ctx.strokeStyle = koko ? '#305dae' : '#1bb89b';
      ctx.stroke();
    }

    // host, select, fly, crash and record share the same pivot and sprite sheet.
    function draw(ctx, name, pose, x, y, scale, time = 0, flap = 0, pitch = 0) {
      const koko = name === 'koko';
      const side = koko ? 1 : -1;
      const still = motion.matches;
      if (still) time = flap = pitch = 0;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      if (!sheet) {
        const photo = images[name];
        if (photo.naturalWidth) {
          const w = pose === 'fly' ? 66 : 114;
          const h = w * photo.naturalHeight / photo.naturalWidth;
          ctx.drawImage(photo, -w/2, pose === 'fly' ? -h/2 : -h + 6, w, h);
        }
        else {
          ctx.font = '44px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('😎', 0, 0);
        }
        ctx.restore();
        return;
      }
      const flying = pose === 'fly';
      const host = pose === 'host';
      const impact = pose === 'crash';
      const waving = pose === 'select';
      const bob = Math.sin(time * 6);
      const swing = Math.sin(time * 14);
      let headWidth = koko ? 101 : 116;
      let collar = -15;
      if (flying) {
        // Keep the silhouette centered on the original bird position in both poses.
        const kick = Math.sin(Math.PI * flap);
        ctx.rotate(pitch * .5 - .09);
        ctx.translate(0, 11);
        const sweep = (koko ? .38 : .55) + .11 * swing - kick * (koko ? .82 : 1.08);
        for (const sign of [-1, 1]) {
          const a = sign * -sweep;
          part(ctx, 2, sign * (15 + 26 * Math.cos(a)), 4 - 26 * Math.sin(sweep), .64, a, sign > 0);
        }
        const heel = 16 + 6 * swing + 7 * kick;
        arm(ctx, true, -1, -36, heel, 27, 12);
        arm(ctx, true, -1, -8, 34, 33, 12);
        part(ctx, 4, -39, heel, .25, .55 - kick * .48, true);
        part(ctx, 4, -6, 35, .27, -.44 + .1 * swing);
        part(ctx, koko ? 1 : 0, 0, 0, .61, .27);
        part(ctx, koko ? 9 : 8, 3, -1, .78, .15 * bob + .36 * kick);
        const fist = koko ? 4 - 13 * kick : -6 - 8 * kick;
        arm(ctx, koko, 1, 30, fist, 28, 12);
        part(ctx, 3, 35, fist, .22, .7);
        headWidth = koko ? 60 : 69;
        collar = -5;
      } else {
        if (waving) {
          part(ctx, 2, -52, -10, .84, .61 + .23 * bob);
          part(ctx, 2, 52, -10, .84, -.61 - .23 * bob, true);
        }
        for (const sign of [-1, 1]) {
          const up = sign === side || (pose === 'record' && !koko);
          const reach = impact ? 28 : up ? -32 - 7 * bob : 23 + 3 * swing;
          const glove = sign * (up ? 64 : 52);
          arm(ctx, koko, sign, glove, reach, up ? 21 : 3, 19);
          if (host && up) part(ctx, koko ? 6 : 5, glove + sign * 5, reach - 30, .5, sign * .41 + .12 * bob);
          part(ctx, 3, glove, reach, .32, up && !impact ? sign * .31 : sign * 2.8);
        }
        part(ctx, host ? Number(koko) : (koko ? 11 : 10), 0, 0, 1);
      }
      const face = heads[name];
      const height = headWidth * face.height / face.width;
      ctx.translate(flying ? 4 : 0, collar);
      ctx.rotate(impact ? side * .27 : .045 * bob - .06 * side - pitch * .18);
      ctx.drawImage(face, -headWidth / 2, -height, headWidth, height);
      if (pose === 'record') part(ctx, 7, 0, -height + 7, .85, -.16);
      if (impact) {
        // A comic halo spins with the crash, without covering the photograph.
        ctx.translate(0, -height - 12);
        for (let i = 0; i < 3; i++) {
          const angle = time * 7 + i * 2 * Math.PI / 3;
          ctx.save();
          ctx.translate(48 * Math.cos(angle), 8 * Math.sin(angle));
          ctx.rotate(angle);
          ctx.beginPath();
          for (let j = 0; j < 10; j++) {
            const radius = j % 2 ? 6 : 13;
            ctx.lineTo(radius * Math.cos(j * Math.PI / 5), radius * Math.sin(j * Math.PI / 5));
          }
          ctx.closePath();
          ctx.fillStyle = '#ffce39';
          ctx.strokeStyle = ink;
          ctx.lineWidth = 2.5;
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }
    // Positive x faces right. The head has its own pivot to avoid reflecting the photo.
    function head(ctx, name, x, y, width, angle) {
      const face = heads[name] || images[name];
      if (!face?.width) return;
      const height = width * face.height / face.width;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.drawImage(face, -width/2, -height, width, height);
      ctx.restore();
    }

    function limb(ctx, color, width, x, y, elbowX, elbowY, endX, endY) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(elbowX, elbowY);
      ctx.lineTo(endX, endY);
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.strokeStyle = ink;
      ctx.lineWidth = width + 6;
      ctx.stroke();
      ctx.lineWidth = width;
      ctx.strokeStyle = color;
      ctx.stroke();
    }

    // Pose values describe the skeleton only. The game owns time, input and collision.
    function pose(ctx, name, options) {
      const {stride = 0, leap = 0, slide = 0, tilt = 0, nod = 0, hit = 0,
        sprint = false, guard = 0, guest = false, fight = false} = options;
      const koko = name === 'koko';
      const side = koko ? 1 : -1;
      const shirt = koko ? '#325daa' : '#10af98';
      ctx.save();
      ctx.rotate(tilt);
      for (const sign of [-1, 1]) {
        const step = stride * sign;
        const footX = sign * (24 + 25 * leap) + slide*(22 - 16*sign);
        const footY = 62 + step * 15 - 23 * leap - slide*(6 + sign*2);
        limb(ctx, '#28456d', 17, 14*sign, 20, sign*(24 + leap*12) - step*8, footY - 17, footX, footY);
        part(ctx, 4, footX, footY, .36 - step*.07 + .09*slide, sign*(.12 - .4*leap) - step*.32, sign < 0);
      }
      part(ctx, koko ? 1 : 0, 0, 0, 1.08);
      if (sprint) part(ctx, koko ? 9 : 8, 1, -2, 1.04, .24*stride - .15);
      if (!guest) head(ctx, name, 0, -17, koko ? 113 : 130, nod);
      for (const sign of [-1, 1]) {
        if (fight && sign === (guest ? 1 : -1)) continue;
        const beat = sign * stride;
        const flex = guard * (koko && sign !== side ? .35 : 1);
        const reach = sign * (47 + 15*leap + 9*flex + 13*hit);
        const lift = 15 + beat*(koko ? 34 : 43) - leap*(koko ? 50 : 65) - flex*46 - 21*slide - hit*47;
        limb(ctx, shirt, 18, 31*sign, -12, sign*(53 + flex*15), 9 + beat*13 - 13*hit, reach, lift);
        part(ctx, 3, reach, lift, .34 - beat*.065 + .055*flex, sign*(lift > 17 ? 2.85 : .35));
      }
      ctx.restore();
    }

    return { ready, draw, pose, limb };
  }

  // All timers are visual. Cancel and dispose the old scene when its DOM is replaced.
  function animate(ms, paint) {
    let frame;
    const start = performance.now();
    function next(now) {
      const t = motion.matches || document.hidden ? 1 : Math.min(1, Math.max(0, (now - start) / ms));
      paint(t);
      if (t < 1) frame = requestAnimationFrame(next);
    }
    next(start);
    return () => cancelAnimationFrame(frame);
  }

  // Rasterize SVGs once. Drawing an image is optional, even on a partial connection.
  function sprites(names, root) {
    const art = {};
    const ready = Promise.all(names.map(name => new Promise(resolve => {
      const image = new Image();
      image.onerror = () => resolve();
      image.onload = () => {
        const bitmap = surface(image.naturalWidth * 2, image.naturalHeight * 2);
        bitmap.getContext('2d').drawImage(image, 0, 0, bitmap.width, bitmap.height);
        art[name] = bitmap;
        resolve();
      };
      image.src = new URL(name + '.svg', root);
    })));
    return { art, ready };
  }
  return { create, motion, animate, sprites };
})();
