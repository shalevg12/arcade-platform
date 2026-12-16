// Canvas view only. Distances come from the original world and its lane projection.
window.Sprint = (() => {
  'use strict';
  const root = new URL('.', document.currentScript.src);
  const { art, ready } = Barbers.sprites(['arches','mirror','dryer','cart','gate','chair','coin'], root);
  const still = Barbers.motion;
  const ink = '#102944';
  let cast, cancel, current;
  function setup(photos) {
    cast = Barbers.create(photos);
    Promise.allSettled([cast.ready, ready]).then(() => current?.());
  }
  function menu(screen, choice, record) {
    cancel?.();
    current = null;
    if (screen === 'game') return;
    const result = screen === 'over';
    const cards = result ? [document.getElementById('podium')] : [...document.querySelectorAll('[data-runner]')];
    cancel = Barbers.animate(660, t => {
      current = () => {
        for (const canvas of cards) {
          const name = canvas.dataset.runner || choice;
          const ctx = canvas.getContext('2d');
          const burst = choice === name ? Math.sin(t*Math.PI*4)*(1-t) : 0;
          ctx.setTransform(2,0,0,2,0,0);
          ctx.clearRect(0,0,220,280);
          if (result) {
            cast.draw(ctx, choice, record ? 'record' : 'crash', 110, 205 - 16*burst, 1, t);
          } else {
            ctx.save();
            ctx.translate(110,182 - Math.abs(burst)*9);
            cast.pose(ctx, name, {sprint:true, stride:(name === 'avi' ? .93 : -.93)*(1-2*burst), tilt: name === 'avi' ? .12 : -.1});
            ctx.restore();
          }
        }
      };
      current();
    });
  }

  function line(ctx, x, y, u, v, width, color) {
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(u,v);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function oval(ctx, x, y, rx, ry, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI*2);
    ctx.fillStyle = fill;
    ctx.fill();
  }

  let floor, floorHeight;
  function salon(ctx, w, h, world, project) {
    if (!floor || floorHeight !== h) {
      floorHeight = h;
      floor = ctx.createLinearGradient(0, h*.305, 0, h);
      floor.addColorStop(0, '#ea895a');
      floor.addColorStop(.32, '#834050');
      floor.addColorStop(.75, '#302b46');
      floor.addColorStop(1, '#161c34');
    }
    const cx = w/2, horizon = h*.305;
    // Warm lights gradually give way to mint and then cool blue.
    const accent = ['#ffb775','#62f1cb','#81d9ff','#ff99b4'][Math.floor(world/290)%4];
    const offset = still.matches ? 0 : world;
    if (art.arches) ctx.drawImage(art.arches, 0, 0, w, h);
    else {
      ctx.fillStyle = '#233a5a';
      ctx.fillRect(0,0,w,h);
    }
    const roadTop = w*.065, roadBottom = w*.67;
    const edgeWidth = y => roadTop + (roadBottom-roadTop)*(y-horizon)/(h-horizon);
    if (art.mirror) {
      for (let i=0; i<10; i++) {
        const t = (i + offset/18 % 1)/7;
        const depth = t*t;
        const width = w*(.05 + .33*depth);
        const height = h*(.105 + .56*depth);
        const y = horizon + h*.39*depth;
        const x = edgeWidth(y) + width*.19;
        if (x > cx + width/2) continue;
        ctx.globalAlpha = Math.min(1, t*8);
        for (const side of [-1,1]) {
          const dryer = (i - Math.floor(offset/18) + (side > 0 ? 1 : 0))%3 === 0;
          const station = dryer && art.dryer ? art.dryer : art.mirror;
          ctx.drawImage(station, cx+side*x-width/2, y-height*.69, width, height);
        }
      }
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.moveTo(cx-roadTop,horizon);
    ctx.lineTo(cx+roadTop,horizon);
    ctx.lineTo(cx+roadBottom,h);
    ctx.lineTo(cx-roadBottom,h);
    ctx.fillStyle = floor;
    ctx.fill();
    for (const side of [-1,1]) {
      line(ctx, cx+side*roadTop,horizon,cx+side*roadBottom,h,8,ink);
      line(ctx, cx+side*roadTop,horizon,cx+side*roadBottom,h,3,accent);
    }
    // Track joints, lane strips and marker lights share the world speed.
    for (let z=120 - offset%9; z>=-8; z-=9) {
      const a = project(z,.5), b = project(z-4.9,.5);
      const edge = edgeWidth(a.y);
      line(ctx,cx-edge,a.y,cx+edge,a.y,.5+a.s*2,'#ffd89426');
      for (const side of [-1,1]) {
        line(ctx,cx+side*(a.x-cx),a.y,cx+side*(b.x-cx),b.y,1+a.s*3,'#ffe5a695');
        oval(ctx,cx+side*edge,a.y,1.4+a.s*4,1.2+a.s*3,accent);
      }
    }
  }

  function obstacle(ctx, o, p, unit, time) {
    const scale = p.s * unit;
    const coin = o.type === 'coin';
    const y = p.y - (coin ? (46 - Math.sin(time*5+o.phase)*5)*scale : 0);
    const width = (coin ? 54 : 108) * scale;
    const height = (coin ? 54 : 157) * scale;
    const sprite = art[o.type];
    ctx.save();
    ctx.translate(p.x, y);
    if (coin && !still.matches) ctx.scale(Math.max(.39, Math.abs(Math.cos(time*7+o.phase))),1);
    if (sprite) {
      ctx.drawImage(sprite, -width/2, -height*(coin ? .5 : .91), width, height);
    } else {
      // Readable fallback for individual missing files.
      ctx.fillStyle = coin ? '#ffcf42' : {gate:'#f3df9f',cart:'#5aefd0',chair:'#ff796b'}[o.type];
      ctx.fillRect(-width/2,-height*.72,width,height*.72);
      ctx.fillStyle = ink;
      ctx.font = 'bold ' + Math.max(9,width*.46) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText({gate:'↓',cart:'↔',chair:'↑',coin:'+'}[o.type],0,-height*.2);
    }
    ctx.restore();
  }

  function actor(ctx, runner, choice, x, h, unit, time) {
    const reduced = still.matches;
    const jump = runner.jump > 0 ? Math.sin((1-runner.jump/.87)*Math.PI) : 0;
    const slide = runner.slide > 0 ? (reduced ? 1 : Math.min(1, runner.slide*10, (.85-runner.slide)*12)) : 0;
    const hurt = Math.max(0, (runner.invuln-1)/.4);
    const shift = runner.lane-runner.xLane;
    const pace = choice === 'avi' ? 13 : 15;
    const stride = reduced ? .4 : Math.sin(time*pace)*(1-jump)*(1-slide);
    const floorY = h*(h < 520 ? .792 : .833);
    const y = floorY - unit*(64 + jump*97 - slide*30);
    const radius = unit*(61 - 22*jump);
    oval(ctx,x,floorY,radius,unit*14,'#0b0f24a0');
    oval(ctx,x,floorY,radius*.6,unit*8,'#080c2399');
    if (!reduced && jump < .1) {
      for (let i=0; i<4; i++) {
        const t = (time*3 + i*.25)%1;
        ctx.globalAlpha = (1-t)*.83;
        oval(ctx, x+unit*(i%2 ? 1 : -1)*(26+42*t), floorY-unit*(4+16*t*t), (7+t*6)*unit, (4+t*4)*unit, '#fff4ce');
      }
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(x, y - (reduced ? 0 : 5*Math.abs(stride)));
    ctx.scale(unit,unit);
    if (runner.invuln > 0) ctx.globalAlpha = reduced ? .76 : .74 + .2*Math.cos(time*16);
    // Lean into the existing xLane interpolation. Keep the head rigid even during the slide.
    const lean = reduced ? 0 : shift*.25 + hurt*(choice==='koko' ? -.36 : .36) - .12*jump;
    ctx.translate(17*slide, 0);
    const tilt = lean - .69*slide;
    cast.pose(ctx, choice, {sprint:true, stride, leap:jump, slide, tilt, nod:-.46*tilt, hit:hurt});
    ctx.restore();
  }

  function particles(ctx, list) {
    if (still.matches) return;
    ctx.save();
    for (const p of list) {
      const coin = p.color === '#ffd768';
      ctx.globalAlpha = Math.min(1,p.life*3);
      ctx.fillStyle = coin ? '#ffe78b' : p.color;
      const x = p.x + (p.vx < 0 ? -1 : 1)*(coin ? 56 : 42);
      const y = p.y - 47, s = p.size * 1.8;
      if (coin) {
        ctx.beginPath();
        for (let n=0; n<8; n++) {
          const radius = n%2 ? s*.27 : s;
          ctx.lineTo(x+radius*Math.cos(n*Math.PI/4),y+radius*Math.sin(n*Math.PI/4));
        }
        ctx.fill();
      } else ctx.fillRect(x,y,s,s);
    }
    ctx.restore();
  }

  // Consume only existing state. Shake still draws from the original RNG in render().
  function draw(ctx, w, h, runner, choice, objects, sparks, clock, project) {
    const time = still.matches ? 0 : clock;
    const unit = Math.min(1.2, Math.max(.73, w/400), h/830);
    salon(ctx,w,h,runner.world,project);
    // A coin from the previous wave must not hide the next cart's lane arrows.
    // Sort the drawing copy only. Original order determines collision and scoring.
    const backToFront = objects.slice().sort((a,b) =>
      Number(b.type === 'coin') - Number(a.type === 'coin') || b.z - a.z);
    for (const o of backToFront) {
      if (o.z<124) obstacle(ctx,o,project(o.z,o.lane),unit,time);
    }
    particles(ctx,sparks);
    actor(ctx,runner,choice,project(18,runner.xLane).x,h,unit,time);
  }
  return { setup, menu, draw };
})();
