(() => {
  const layer = document.querySelector('#mobile-tree');
  const canvas = layer.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tau = Math.PI * 2;
  let active = false, finished = false;
  let width = 0, height = 0, scale = 1;
  let seed = 8191;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const snow = Array.from({length: 115}, () => [random(), random(), random()]);
  const foliage = Array.from({length: 1650}, () => ({
    level: random() ** .86, across: (random() * 2 - 1), length: random(), color: Math.floor(random() * 5)
  }));
  const bulbs = Array.from({length: 55}, () => [random(), random() * 2 - 1, random()]);
  const smooth = n => { const t = Math.min(1, Math.max(0, n)); return t * t * (3 - 2 * t); };

  function resize() {
    if (!ctx) return;
    width = Math.max(1, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    const dpr = Math.min(devicePixelRatio || 1, 1.55);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = Math.min(width / 400, height / 720);
    if (finished) paint(8);
  }

  function paint(time) {
    const x = width / 2, foot = height * .765, tall = 352 * scale, top = foot - tall;
    ctx.clearRect(0, 0, width, height);
    for (const [sx,sy,s] of snow) {
      ctx.globalAlpha = .13 + s * .56;
      ctx.fillStyle = '#e4f1ff';
      ctx.fillRect(sx * width, (sy * height + time * (2 + s * 6)) % height, .55 + s * 1.4, .55 + s * 1.4);
    }
    ctx.globalAlpha = 1;
    const revealed = smooth((time - 2.9) / 3.35);
    if (revealed > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, width, top + tall * revealed + 9 * scale);
      ctx.clip();
      ctx.fillStyle = '#3e322e';
      ctx.fillRect(x - 5 * scale, foot - 40 * scale, 10 * scale, 49 * scale);
      const colors = ['#183631','#27464a','#42656c','#6e92aa','#b0c9db'];
      for (const p of foliage) {
        const reach = p.level * 131 * scale * (.87 + .13 * Math.sin(p.level * 51));
        const y = top + p.level * tall;
        const sx = x + p.across * reach;
        ctx.strokeStyle = colors[p.color];
        ctx.globalAlpha = .50 + .45 * p.length;
        ctx.lineWidth = (1 + p.length * 1.6) * scale;
        ctx.beginPath();
        ctx.moveTo(sx * .56 + x * .44, y - 14 * scale);
        ctx.lineTo(sx, y + 6 * scale);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      for (const [level,across,s] of bulbs) {
        const sx = x + across * level * 114 * scale, y = top + level * tall;
        ctx.fillStyle = s > .78 ? '#f2bfd1' : '#fff0b5';
        ctx.beginPath();
        ctx.arc(sx,y,(.85+s*1.35)*scale,0,tau);
        ctx.fill();
      }
      ctx.restore();
    }

    const down = time >= 2.9;
    const progress = down ? revealed : smooth(time / 2.9);
    const trail = (q) => {
      if (down) return [x + Math.sin(q * tau * 5.2) * (8 + q * 114) * scale, top + q * tall];
      return [x + Math.sin(q * tau * 3.5) * (1-q) * 124 * scale, foot - q * tall];
    };
    ctx.strokeStyle = '#ffe6aa';
    ctx.lineWidth = 1.5 * scale;
    ctx.shadowColor = '#ffd28a';
    ctx.shadowBlur = 12 * scale;
    ctx.beginPath();
    const trailStart = down ? 0 : Math.max(0, progress - .35);
    for (let i=0;i<=120;i++) {
      const [px,py] = trail(trailStart + (progress-trailStart)*i/120);
      if (i===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
    }
    ctx.stroke();
    if (progress < .999 || !down) {
      const [px,py] = trail(progress);
      ctx.fillStyle = '#fff7dd';
      ctx.beginPath();
      ctx.arc(px,py,3.7*scale,0,tau);
      ctx.fill();
    }
    if (down) {
      ctx.fillStyle = '#fff3be';
      ctx.beginPath();
      for(let i=0;i<10;i++){
        const a=-Math.PI/2+i*Math.PI/5, r=(i%2?4:11)*scale;
        const sx=x+Math.cos(a)*r, sy=top+Math.sin(a)*r;
        if(i===0)ctx.moveTo(sx,sy);else ctx.lineTo(sx,sy);
      }
      ctx.closePath();
      ctx.fill();
    }
    ctx.shadowBlur=0;
  }

  function frame() {
    const time = window.morvenOpeningClock();
    if (ctx) paint(reduced && time >= 2.9 ? 8 : time);
    if (time >= 6.65) {
      finished = true;
      if (ctx) paint(8);
      document.body.classList.remove('morven-opening');
      window.dispatchEvent(new Event('morven-lettering'));
      return;
    }
    requestAnimationFrame(frame);
  }

  window.addEventListener('morven-use-mobile-tree', () => {
    if (active) return;
    active = true;
    window.morvenUsingMobileTree = true;
    window.dispatchEvent(new Event('morven-scene-prepared'));
    window.morvenSceneStart.then(() => {
      document.body.classList.add('morven-mobile-tree');
      layer.hidden = false;
      resize();
      window.addEventListener('resize', resize);
      requestAnimationFrame(frame);
    });
  });
  window.addEventListener('tree-3d-failed', () => window.dispatchEvent(new Event('morven-use-mobile-tree')));
})();
