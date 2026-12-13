// ==========================================
// V0.5 - RENDERIZAÇÃO (lê estado, nunca escreve)
// Camada estática do mundo é "assada" uma única vez (perf).
// ==========================================
(() => {
  const TAU = Math.PI * 2;

  function oval(c, x, y, rx, ry, fill, rot = 0) {
    c.fillStyle = fill;
    c.beginPath();
    c.ellipse(x, y, rx, ry, rot, 0, TAU);
    c.fill();
  }

  function line(c, pts, color, width) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  }

  function darkenHex(hex, wetness) {
    const cl = hex.replace('#', '');
    const r = parseInt(cl.substring(0, 2), 16);
    const g = parseInt(cl.substring(2, 4), 16);
    const b = parseInt(cl.substring(4, 6), 16);
    const f = 1 - wetness * 0.34;
    return `rgb(${Math.round(r * f)},${Math.round(g * f * 0.98)},${Math.round(b * f * 0.95)})`;
  }

  function sampleCurve(p, n) {
    const [a, b, c, d] = p;
    const out = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, v = 1 - u;
      out.push([
        v * v * v * a[0] + 3 * v * v * u * b[0] + 3 * v * u * u * c[0] + u * u * u * d[0],
        v * v * v * a[1] + 3 * v * v * u * b[1] + 3 * v * u * u * c[1] + u * u * u * d[1]
      ]);
    }
    return out;
  }

  function shiftPoly(pts, off) {
    return pts.map(([x, y], i) => {
      const [ax, ay] = pts[Math.max(0, i - 1)];
      const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      return [x - ((by - ay) / len) * off, y + ((bx - ax) / len) * off];
    });
  }

  const roadPolys = roadCurves.map((cv) => sampleCurve(cv, 48));

  // ---------- BAKE da camada estática ----------
  let worldBake = null;
  let minimapBake = null;

  function shorePath(c, scale) {
    c.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * TAU;
      const k = scale * (1 + Math.sin(a * 3) * 0.018 + Math.sin(a * 7) * 0.012);
      const x = pond.x + Math.cos(a) * pond.rx * k;
      const y = pond.y + Math.sin(a) * pond.ry * k;
      i ? c.lineTo(x, y) : c.moveTo(x, y);
    }
    c.closePath();
  }

  function buildWorldBake() {
    const cv = document.createElement('canvas');
    cv.width = WORLD.width;
    cv.height = WORLD.height;
    const c = cv.getContext('2d');
    const rnd = makeRng(9001);

    const tile = document.createElement('canvas');
    tile.width = tile.height = 384;
    const t = tile.getContext('2d');
    t.fillStyle = '#c08c50';
    t.fillRect(0, 0, 384, 384);
    for (let i = 0; i < 6200; i++) {
      t.fillStyle = ['rgba(247,216,164,.3)', 'rgba(96,58,24,.2)', 'rgba(166,112,58,.3)'][i % 3];
      const sz = rnd() < 0.85 ? 1.5 : 3;
      t.fillRect(rnd() * 381, rnd() * 381, sz, sz);
    }
    for (let i = 0; i < 46; i++) {
      t.fillStyle = rnd() < 0.5 ? 'rgba(120,76,36,.12)' : 'rgba(240,205,150,.12)';
      t.beginPath();
      t.ellipse(rnd() * 384, rnd() * 384, 8 + rnd() * 20, 5 + rnd() * 12, rnd() * 3, 0, TAU);
      t.fill();
    }
    c.fillStyle = c.createPattern(tile, 'repeat');
    c.fillRect(0, 0, WORLD.width, WORLD.height);

    for (let i = 0; i < 110; i++) {
      const x = rnd() * WORLD.width, y = rnd() * WORLD.height, r = 80 + rnd() * 170;
      const col = i % 2 ? '238,196,132' : '126,76,34';
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${col},.2)`);
      g.addColorStop(1, `rgba(${col},0)`);
      c.fillStyle = g;
      c.beginPath();
      c.arc(x, y, r, 0, TAU);
      c.fill();
    }

    duneDefinitions.forEach((d) => {
      c.save();
      c.translate(d.x, d.y);
      c.rotate(d.rot);
      oval(c, 0, -d.ry * 0.18, d.rx, d.ry, 'rgba(242,208,152,.16)');
      oval(c, 0, d.ry * 0.2, d.rx, d.ry, 'rgba(92,56,26,.14)');
      c.strokeStyle = 'rgba(250,220,170,.22)';
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-d.rx * 0.8, 0);
      c.quadraticCurveTo(0, -d.ry * 0.32, d.rx * 0.8, 0);
      c.stroke();
      c.restore();
    });

    // Estradas: UM stroke por camada => cruzamentos sem alpha acumulado (BUGFIX)
    c.lineCap = c.lineJoin = 'round';
    [['rgba(120,76,35,.16)', 104], ['rgba(116,70,30,.38)', 84], ['#a56d36', 68], ['#b47b40', 46]].forEach(([color, width]) => {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      roadPolys.forEach((p) => {
        c.moveTo(p[0][0], p[0][1]);
        for (let i = 1; i < p.length; i++) c.lineTo(p[i][0], p[i][1]);
      });
      c.stroke();
    });
    [-15, 15].forEach((off) => {
      c.strokeStyle = 'rgba(92,52,20,.4)';
      c.lineWidth = 5;
      c.beginPath();
      roadPolys.forEach((p) => {
        const s = shiftPoly(p, off);
        c.moveTo(s[0][0], s[0][1]);
        for (let i = 1; i < s.length; i++) c.lineTo(s[i][0], s[i][1]);
      });
      c.stroke();
      c.strokeStyle = 'rgba(235,190,130,.18)';
      c.lineWidth = 2;
      c.beginPath();
      roadPolys.forEach((p) => {
        const s = shiftPoly(p, off + 3);
        c.moveTo(s[0][0], s[0][1]);
        for (let i = 1; i < s.length; i++) c.lineTo(s[i][0], s[i][1]);
      });
      c.stroke();
    });
    roadPolys.forEach((p) => [-1, 1].forEach((side) => {
      const s = shiftPoly(p, 36 * side);
      s.forEach(([x, y], i) => {
        if (i % 3) return;
        const ex = x + rnd() * 16 - 8, ey = y + rnd() * 16 - 8, er = 2 + rnd() * 5;
        oval(c, ex, ey, er, er * 0.65, rnd() < 0.5 ? '#86572d' : '#d0a065');
      });
    }));

    groundDetails.forEach((d) => {
      if (d.type === 'pebble') {
        c.fillStyle = '#754a22';
        c.beginPath();
        c.ellipse(d.x, d.y, 5, 3.2, d.rot, 0, TAU);
        c.fill();
      } else if (d.type === 'sanddot') {
        c.fillStyle = 'rgba(72,44,18,.34)';
        c.beginPath();
        c.arc(d.x, d.y, 2.2, 0, TAU);
        c.fill();
      } else if (d.type === 'bone') {
        c.save();
        c.translate(d.x, d.y);
        c.rotate(d.rot);
        c.fillStyle = 'rgba(229,214,184,.52)';
        c.beginPath();
        c.roundRect(-5, -1.5, 10, 3, 1.5);
        c.arc(-5, -1.5, 2, 0, TAU);
        c.arc(-5, 1.5, 2, 0, TAU);
        c.arc(5, -1.5, 2, 0, TAU);
        c.arc(5, 1.5, 2, 0, TAU);
        c.fill();
        c.restore();
      } else if (d.type === 'crack') {
        c.strokeStyle = 'rgba(76,44,18,.32)';
        c.lineWidth = 1.3;
        c.beginPath();
        c.moveTo(d.x - 7, d.y - 2);
        c.lineTo(d.x - 1, d.y + 1);
        c.lineTo(d.x + 6, d.y - 3);
        c.stroke();
      }
    });

    // Deques de madeira da cidade
    worldBuildings.filter((b) => ['saloon', 'store', 'blacksmith', 'ranch', 'church'].includes(b.kind)).forEach((b) => {
      const x = b.x - 12, y = b.y + b.h - 10, w = b.w + 24;
      c.fillStyle = 'rgba(40,20,8,.3)';
      c.fillRect(x + 5, y + 8, w, 32);
      c.fillStyle = '#8a582f';
      c.fillRect(x, y, w, 32);
      for (let px = x; px <= x + w; px += 16) line(c, [[px, y], [px, y + 32]], '#4d2a13', 2);
      line(c, [[x, y + 32], [x + w, y + 32]], '#2b160c', 4);
    });
    [[285, 1555, 8], [2375, 1510, 6], [1940, 365, 2]].forEach(([fx, fy, n]) => {
      [-18, -8].forEach((h) => line(c, [[fx, fy + h], [fx + n * 34, fy + h]], '#6b3b1c', 4));
      for (let i = 0; i <= n; i++) line(c, [[fx + i * 34, fy], [fx + i * 34, fy - 24]], '#3f210e', 7);
    });

    // Margem do lago (anel úmido + pedras) assada; água fica dinâmica
    shorePath(c, 1.2);
    c.fillStyle = 'rgba(105,70,35,.32)';
    c.fill();
    shorePath(c, 1.11);
    c.fillStyle = '#80582f';
    c.fill();
    const srnd = makeRng(777);
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * TAU;
      const k = 1.05 + srnd() * 0.04;
      const x = pond.x + Math.cos(a) * pond.rx * k;
      const y = pond.y + Math.sin(a) * pond.ry * k;
      const r = 5 + srnd() * 6;
      oval(c, x + 2, y + 3, r, r * 0.7, 'rgba(35,18,8,.35)');
      oval(c, x, y, r, r * 0.7, i % 3 ? '#8c7b68' : '#6f6052');
      oval(c, x - 1.5, y - 1.5, r * 0.5, r * 0.3, '#b3a28b');
    }

    // Cerca de borda: topo/esquerda assadas (sempre atrás do player)
    const pad = 28;
    c.strokeStyle = 'rgba(38,18,9,.28)';
    c.lineWidth = 6;
    c.strokeRect(pad + 4, pad + 6, WORLD.width - pad * 2, WORLD.height - pad * 2);
    [pad, WORLD.height - pad].forEach((fy) => {
      c.fillStyle = '#7d4621';
      c.fillRect(pad, fy - 14, WORLD.width - pad * 2, 5);
      c.fillStyle = '#663718';
      c.fillRect(pad, fy - 5, WORLD.width - pad * 2, 5);
    });
    [pad, WORLD.width - pad].forEach((fx) => {
      c.fillStyle = '#75401d';
      c.fillRect(fx - 3, pad - 12, 6, WORLD.height - pad * 2 + 12);
    });
    for (let x = pad; x <= WORLD.width - pad; x += 64) {
      drawFencePost(c, x, pad);
    }
    for (let y = pad + 64; y <= WORLD.height - pad - 64; y += 64) {
      drawFencePost(c, pad, y);
    }
    return cv;
  }

  function drawFencePost(c, px, py) {
    oval(c, px + 3, py + 4, 7, 3.5, 'rgba(38,18,9,.32)');
    c.fillStyle = '#5c3116';
    c.strokeStyle = '#2b160c';
    c.lineWidth = 2.2;
    c.beginPath();
    c.roundRect(px - 5, py - 20, 10, 24, 2.5);
    c.fill();
    c.stroke();
    c.fillStyle = '#8c532b';
    c.fillRect(px - 3.5, py - 18.5, 7, 4);
  }

  function buildMinimapBake(dpr) {
    const size = 182;
    const cv = document.createElement('canvas');
    cv.width = size * dpr;
    cv.height = size * dpr;
    const c = cv.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.save();
    c.beginPath();
    c.arc(size / 2, size / 2, size / 2 - 3, 0, TAU);
    c.clip();
    const g = c.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
    g.addColorStop(0, '#c79356');
    g.addColorStop(0.75, '#ad783e');
    g.addColorStop(1, '#8c5b29');
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
    const sx = size / WORLD.width, sy = size / WORLD.height;
    c.lineCap = c.lineJoin = 'round';
    [['#6e4118', 7], ['#c79254', 5.4], ['#deb075', 3.2]].forEach(([col, w]) => {
      c.strokeStyle = col;
      c.lineWidth = w;
      c.beginPath();
      roadPolys.forEach((p) => {
        c.moveTo(p[0][0] * sx, p[0][1] * sy);
        for (let i = 1; i < p.length; i++) c.lineTo(p[i][0] * sx, p[i][1] * sy);
      });
      c.stroke();
    });
    c.fillStyle = '#2d8ac4';
    c.strokeStyle = '#184e73';
    c.lineWidth = 1.4;
    c.beginPath();
    c.ellipse(pond.x * sx, pond.y * sy, pond.rx * sx, pond.ry * sy, 0, 0, TAU);
    c.fill();
    c.stroke();
    worldBuildings.forEach((b) => {
      c.fillStyle = b.isPlayerHome ? '#f5a623' : b.kind === 'saloon' ? '#d96b43' : b.kind === 'barn' ? '#b83b2b' : b.kind === 'church' ? '#f0e6d2' : '#ead8bc';
      c.strokeStyle = '#2b160c';
      c.lineWidth = 1;
      c.fillRect(b.x * sx, b.y * sy, Math.max(5, b.w * sx), Math.max(4, b.h * sy));
      c.strokeRect(b.x * sx, b.y * sy, Math.max(5, b.w * sx), Math.max(4, b.h * sy));
    });
    c.restore();
    return cv;
  }

  function ensureBakes() {
    if (!worldBake) worldBake = buildWorldBake();
    if (!minimapBake) {
      minimapBake = buildMinimapBake(view.dpr);
      const mc = document.getElementById('minimap-canvas');
      mc.width = 182 * view.dpr;
      mc.height = 182 * view.dpr;
    }
  }

  // ---------- água dinâmica ----------
  function drawPond(time) {
    const c = ctx;
    c.save();
    c.lineCap = 'round';
    shorePath(c, 1.0);
    c.fillStyle = '#4fb6b0';
    c.fill();
    const g = c.createRadialGradient(pond.x, pond.y + 12, 10, pond.x, pond.y, pond.rx);
    g.addColorStop(0, '#0d4668');
    g.addColorStop(0.5, '#146b86');
    g.addColorStop(0.82, 'rgba(38,142,150,.85)');
    g.addColorStop(1, 'rgba(111,200,185,.25)');
    shorePath(c, 0.98);
    c.fillStyle = g;
    c.fill();

    c.save();
    shorePath(c, 0.98);
    c.clip();

    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU + time * 0.0004;
      const d = 30 + (i % 3) * 34;
      c.strokeStyle = 'rgba(195,245,255,.12)';
      c.lineWidth = 1.6;
      c.beginPath();
      c.ellipse(pond.x + Math.cos(a) * d * 1.1, pond.y + Math.sin(a) * d * 0.72, 26 + (i % 2) * 10, 9, Math.sin(time * 0.001 + i) * 0.35, 0, TAU);
      c.stroke();
    }

    // Peixes sombreados nadando (mapa vivo)
    for (let f = 0; f < 3; f++) {
      const a = time * 0.00035 * (f % 2 ? 1 : -1) + f * 2.1;
      const d = 0.45 + f * 0.14;
      const fx = pond.x + Math.cos(a) * pond.rx * d;
      const fy = pond.y + Math.sin(a) * pond.ry * d;
      const tang = a + Math.PI / 2;
      c.save();
      c.translate(fx, fy);
      c.rotate(tang);
      c.fillStyle = 'rgba(10,40,55,.3)';
      c.beginPath();
      c.ellipse(0, 0, 9, 3, 0, 0, TAU);
      c.fill();
      c.beginPath();
      c.moveTo(-8, 0);
      c.lineTo(-13, -3 + Math.sin(time * 0.01 + f) * 2);
      c.lineTo(-13, 3);
      c.closePath();
      c.fill();
      c.restore();
    }

    const drift = ((time * 0.01) % (pond.rx * 2.4)) - pond.rx * 1.2;
    c.fillStyle = 'rgba(245,252,255,.22)';
    c.beginPath();
    c.ellipse(pond.x - 42 + drift * 0.35, pond.y - 36, 66, 17, -0.05, 0, TAU);
    c.ellipse(pond.x + 18 + drift * 0.35, pond.y - 42, 46, 13, 0.04, 0, TAU);
    c.fill();

    drawWaterReflections(time);

    const grnd = makeRng(555);
    for (let i = 0; i < 30; i++) {
      const a = grnd() * TAU, d = Math.sqrt(grnd()) * 0.84, p = grnd() * TAU;
      const al = Math.max(0, Math.sin(time * 0.003 + p));
      const x = pond.x + Math.cos(a) * pond.rx * d;
      const y = pond.y + Math.sin(a) * pond.ry * d;
      line(c, [[x - 4 * al, y], [x + 4 * al, y]], `rgba(255,255,235,${al * 0.9})`, 1.6);
    }

    [[player.x, player.y + 12, 18, !player.mounted && !player.dead], [horse.x, horse.y + 11, 28, true]].forEach(([x, y, r, on]) => {
      if (!on || !isInPond(x, y)) return;
      const phase = (time * 0.0015) % 1;
      c.strokeStyle = `rgba(230,255,250,${1 - phase})`;
      c.lineWidth = 2;
      c.beginPath();
      c.ellipse(x, y, r + phase * 14, r * 0.35 + phase * 6, 0, 0, TAU);
      c.stroke();
    });
    c.restore();

    c.setLineDash([18, 12]);
    c.lineDashOffset = -time * 0.008;
    c.strokeStyle = 'rgba(232,252,244,.65)';
    c.lineWidth = 2.5;
    shorePath(c, 0.965);
    c.stroke();
    c.setLineDash([]);

    [[2.4, 0.66], [2.62, 0.74], [0.5, 0.68]].forEach(([a, d], i) => {
      const x = pond.x + Math.cos(a) * pond.rx * d;
      const y = pond.y + Math.sin(a) * pond.ry * d;
      oval(c, x, y, 11, 6, '#3f7a3c');
      line(c, [[x, y], [x + 10, y - 2]], '#1d5a5e', 2);
      if (i === 0) oval(c, x - 2, y - 2, 3.5, 3, '#f2a0b5');
    });

    [3.5, 3.7, 5.6, 0.95].forEach((a) => {
      const x = pond.x + Math.cos(a) * pond.rx * 1.04;
      const y = pond.y + Math.sin(a) * pond.ry * 1.04;
      for (let i = -2; i <= 2; i++) {
        const sway = Math.sin(time * 0.0018 + i + a) * 2.4;
        const top = y - 24 + Math.abs(i) * 4;
        line(c, [[x + i * 4, y], [x + i * 5 + sway, top]], '#55762f', 2.5);
        if (i % 2 === 0) line(c, [[x + i * 5 + sway, top], [x + i * 5 + sway, top + 7]], '#6b3b1c', 4.5);
      }
    });
    c.restore();
  }

  function drawWaterReflections(time) {
    const c = ctx;
    const wave = Math.sin(time * 0.004) * 2.2;
    if (Math.hypot(horse.x - pond.x, horse.y - pond.y) < pond.rx + 45) {
      c.save();
      c.translate(horse.x + wave, horse.y + 24);
      c.scale(1, -0.78);
      c.fillStyle = 'rgba(18,42,60,.34)';
      c.beginPath();
      c.ellipse(0, 0, 24, 13, 0, 0, TAU);
      c.ellipse(15, -10, 9, 10, 0, 0, TAU);
      if (player.mounted) c.ellipse(-1, -15, 10, 12, 0, 0, TAU);
      c.fill();
      c.restore();
    }
    if (!player.mounted && !player.dead && Math.hypot(player.x - pond.x, player.y - pond.y) < pond.rx + 45) {
      c.save();
      c.translate(player.x - wave, player.y + 22);
      c.scale(1, -0.78);
      c.fillStyle = 'rgba(18,42,60,.34)';
      c.beginPath();
      c.ellipse(0, 0, 12, 14, 0, 0, TAU);
      c.ellipse(0, -13, 14, 5, 0, 0, TAU);
      c.fill();
      c.restore();
    }
  }

  // ---------- fogueira realista ----------
  function drawCampfire(time) {
    const c = ctx;
    const { x, y } = campfire;
    const k = fireState.intensity;
    const burst = 1 + fireState.ignitePulse * 0.25;
    const t = time * 0.011;
    const n1 = Math.sin(t) + Math.sin(t * 2.7) * 0.5 + Math.sin(t * 5.1) * 0.25;
    const sway = n1 * 2.6 * Math.max(0.25, k);

    oval(c, x, y + 8, 26, 10, 'rgba(30,15,8,.4)');
    if (k > 0) {
      const warmth = c.createRadialGradient(x, y + 3, 2, x, y + 3, 80 * k * burst);
      warmth.addColorStop(0, `rgba(255,175,55,${0.5 * k})`);
      warmth.addColorStop(0.45, `rgba(255,98,22,${0.22 * k})`);
      warmth.addColorStop(1, 'rgba(255,80,15,0)');
      c.fillStyle = warmth;
      c.beginPath();
      c.arc(x, y + 3, 80 * k * burst, 0, TAU);
      c.fill();
    }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU;
      const px = x + Math.cos(a) * 19, py = y + 6 + Math.sin(a) * 11;
      oval(c, px + 1, py + 1.5, 4.4, 3.6, 'rgba(35,18,8,.4)');
      oval(c, px, py, 4.4, 3.8, i % 2 === 0 ? '#7d7267' : '#695f56');
      oval(c, px - 1, py - 1.2, 2, 1.4, '#a89c8e');
    }
    const logs = [
      [x - 16, y + 10, x + 16, y + 3],
      [x - 15, y + 2, x + 15, y + 11],
      [x - 2, y + 13, x + 5, y + 1]
    ];
    logs.forEach(([x1, y1, x2, y2]) => {
      c.strokeStyle = '#241108';
      c.lineWidth = 7.2;
      c.lineCap = 'round';
      line(c, [[x1, y1], [x2, y2]], '#241108', 7.2);
      line(c, [[x1, y1], [x2, y2]], k > 0 ? '#5e2d12' : '#3a2012', 3.8);
      oval(c, x1, y1, 2.6, 2.6, k > 0 ? '#ff851b' : '#2b160c');
    });
    if (k > 0) {
      const eg = c.createRadialGradient(x, y + 6, 2, x, y + 6, 16);
      eg.addColorStop(0, `rgba(255,195,70,${0.85 * k})`);
      eg.addColorStop(0.55, `rgba(224,56,16,${0.75 * k})`);
      eg.addColorStop(1, 'rgba(90,20,8,0)');
      c.fillStyle = eg;
      c.beginPath();
      c.ellipse(x, y + 6, 16, 7.5, 0, 0, TAU);
      c.fill();

      const baseY = y + 5;
      const hS = k * burst;
      const flame = (w, hgt, col) => {
        c.fillStyle = col;
        c.beginPath();
        c.moveTo(x - w, baseY);
        c.bezierCurveTo(x - w - 3, baseY - hgt * 0.45 * hS, x - w * 0.4 + sway * 0.5, baseY - hgt * 0.85 * hS, x + sway * 0.8, baseY - hgt * hS);
        c.bezierCurveTo(x + w * 0.45 + sway * 0.5, baseY - hgt * 0.8 * hS, x + w + 3, baseY - hgt * 0.4 * hS, x + w, baseY);
        c.closePath();
        c.fill();
      };
      flame(13, 33, 'rgba(228,52,16,.92)');
      flame(9.5, 25, '#ff851b');
      flame(5.5, 16, '#ffd447');
      flame(2.6, 9, '#fffbe0');

      fireSparks.forEach((sp) => {
        const pr = ((time * 0.001 + sp.offset) % 1);
        const fx = x + sp.drift * pr + Math.sin(time * 0.008 + sp.offset * 3) * 4;
        const fy = y - 8 - pr * 46 * hS;
        const al = (1 - pr) * 0.92 * k;
        c.fillStyle = pr < 0.35 ? `rgba(255,232,120,${al})` : `rgba(255,112,24,${al})`;
        c.beginPath();
        c.arc(fx, fy, Math.max(0.7, 2.2 * (1 - pr * 0.65)), 0, TAU);
        c.fill();
      });
      for (let s = 0; s < 3; s++) {
        const pr = ((time * 0.00045 + s * 0.34) % 1);
        const sx2 = x + Math.sin(time * 0.002 + s * 2) * 7 + pr * 10;
        const sy2 = y - 26 - pr * 46;
        c.fillStyle = `rgba(185,178,170,${(1 - pr) * 0.16})`;
        c.beginPath();
        c.arc(sx2, sy2, 4 + pr * 9, 0, TAU);
        c.fill();
      }
    } else {
      for (let s = 0; s < 3; s++) {
        const pr = ((time * 0.0005 + s * 0.34) % 1);
        c.fillStyle = `rgba(180,175,170,${(1 - pr) * 0.22})`;
        c.beginPath();
        c.arc(x + Math.sin(time * 0.003 + s * 2) * 5, y - 2 - pr * 22, 3.5 + pr * 6, 0, TAU);
        c.fill();
      }
    }
  }

  // ---------- construções ----------
  function drawBuilding(b, time) {
    const c = ctx;
    const { x, y, w, h } = b;
    c.save();
    c.strokeStyle = '#2b160c';
    if (b.kind === 'cabin') {
      c.fillStyle = 'rgba(38,18,9,.3)';
      c.beginPath(); c.roundRect(x + 12, y + 18, w, h - 4, 10); c.fill();
      c.fillStyle = '#5c3118'; c.lineWidth = 2.8;
      c.beginPath(); c.roundRect(x + 12, y + h - 8, w - 24, 16, 4); c.fill(); c.stroke();
      const wallY = y + 44, wallH = h - 46;
      const wg = c.createLinearGradient(x, wallY, x, wallY + wallH);
      wg.addColorStop(0, b.wallTop); wg.addColorStop(1, b.wallBot);
      c.fillStyle = wg; c.lineWidth = 3.2;
      c.beginPath(); c.roundRect(x + 10, wallY, w - 20, wallH, 5); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(43,22,12,.42)'; c.lineWidth = 1.5;
      for (let wx = x + 22; wx < x + w - 16; wx += 14) line(c, [[wx, wallY + 2], [wx, wallY + wallH - 2]], 'rgba(43,22,12,.42)', 1.5);
      const dW = 28, dH = 36, dX = x + w / 2 - dW / 2, dY = wallY + wallH - dH;
      c.strokeStyle = '#2b160c';
      c.fillStyle = b.trim; c.lineWidth = 2.6;
      c.beginPath(); c.roundRect(dX - 3, dY - 2, dW + 6, dH + 2, [5, 5, 0, 0]); c.fill(); c.stroke();
      c.fillStyle = '#69371b';
      c.beginPath(); c.roundRect(dX, dY, dW, dH, [4, 4, 0, 0]); c.fill(); c.stroke();
      c.fillStyle = '#e0b14d';
      c.beginPath(); c.arc(dX + dW - 6, dY + 21, 2.4, 0, TAU); c.fill();
      [x + 24, x + w - 46].forEach((winX) => {
        const winY = wallY + 9;
        c.fillStyle = b.trim; c.lineWidth = 2.4;
        c.beginPath(); c.roundRect(winX - 2, winY - 2, 26, 22, 3); c.fill(); c.stroke();
        c.fillStyle = '#f2d388';
        c.beginPath(); c.roundRect(winX, winY, 22, 18, 2); c.fill();
        line(c, [[winX + 11, winY], [winX + 11, winY + 18]], b.trim, 1.8);
        line(c, [[winX, winY + 9], [winX + 22, winY + 9]], b.trim, 1.8);
      });
      const rg = c.createLinearGradient(x, y, x, y + 52);
      rg.addColorStop(0, b.roofTop); rg.addColorStop(1, b.roofBot);
      c.fillStyle = rg; c.lineWidth = 3.2;
      c.beginPath(); c.roundRect(x, y, w, 50, 7); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(38,18,9,.42)'; c.lineWidth = 1.6;
      for (let ry = y + 10; ry < y + 46; ry += 10) line(c, [[x + 4, ry], [x + w - 4, ry]], 'rgba(38,18,9,.42)', 1.6);
      const chX = x + w - 34, chY = y - 10;
      c.strokeStyle = '#2b160c'; c.lineWidth = 2.8;
      c.fillStyle = '#7d6c60';
      c.beginPath(); c.roundRect(chX - 11, chY, 22, 26, 3); c.fill(); c.stroke();
      c.fillStyle = '#5e5046';
      c.beginPath(); c.roundRect(chX - 13, chY - 2, 26, 6, 2); c.fill(); c.stroke();
      chimneySmoke.forEach((s) => {
        const pr = ((time * 0.00038 + s.offset) % 1);
        const sx = chX + s.drift * pr + Math.sin(time * 0.0018 + s.offset * 2) * 6;
        const sy = chY - 6 - pr * 54;
        const sr = 5.5 + pr * 13;
        const al = Math.sin(pr * Math.PI) * 0.24;
        const sg = c.createRadialGradient(sx, sy, sr * 0.15, sx, sy, sr);
        sg.addColorStop(0, `rgba(235,228,218,${al})`);
        sg.addColorStop(1, 'rgba(195,186,174,0)');
        c.fillStyle = sg;
        c.beginPath(); c.arc(sx, sy, sr, 0, TAU); c.fill();
      });
    } else if (b.kind === 'saloon') {
      c.fillStyle = 'rgba(38,18,9,.32)';
      c.beginPath(); c.roundRect(x + 12, y + 18, w, h, 10); c.fill();
      const wg = c.createLinearGradient(x, y + 24, x, y + h);
      wg.addColorStop(0, '#c28d54'); wg.addColorStop(1, '#8c5a2b');
      c.fillStyle = wg; c.lineWidth = 3.2;
      c.beginPath(); c.roundRect(x + 10, y + 24, w - 20, h - 26, 6); c.fill(); c.stroke();
      c.fillStyle = '#733819';
      c.beginPath();
      c.moveTo(x + 6, y + 36); c.lineTo(x + 6, y + 14); c.lineTo(x + 48, y + 14); c.lineTo(x + 62, y);
      c.lineTo(x + w - 62, y); c.lineTo(x + w - 48, y + 14); c.lineTo(x + w - 6, y + 14); c.lineTo(x + w - 6, y + 36);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#36190a';
      c.beginPath(); c.roundRect(x + 54, y + 10, w - 108, 22, 4); c.fill(); c.stroke();
      c.fillStyle = '#ffd17a';
      c.font = 'bold 13px Trebuchet MS, sans-serif';
      c.textAlign = 'center';
      c.fillText('SALOON', x + w / 2, y + 25);
      [x + 30, x + w - 58].forEach((wx) => {
        c.fillStyle = '#f5d487'; c.lineWidth = 2.6;
        c.fillRect(wx, y + 44, 28, 24); c.strokeRect(wx, y + 44, 28, 24);
        c.fillRect(wx, y + 98, 28, 24); c.strokeRect(wx, y + 98, 28, 24);
      });
      const dx = x + w / 2 - 18, dy = y + h - 42;
      c.fillStyle = '#2b1307'; c.fillRect(dx, dy, 36, 40);
      c.fillStyle = '#9e4c21';
      c.fillRect(dx + 2, dy + 8, 15, 24); c.strokeRect(dx + 2, dy + 8, 15, 24);
      c.fillRect(dx + 19, dy + 8, 15, 24); c.strokeRect(dx + 19, dy + 8, 15, 24);
    } else if (b.kind === 'store') {
      c.fillStyle = 'rgba(38,18,9,.3)';
      c.beginPath(); c.roundRect(x + 10, y + 16, w, h, 8); c.fill();
      c.fillStyle = '#cbb082'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(x + 8, y + 32, w - 16, h - 34, 5); c.fill(); c.stroke();
      c.fillStyle = '#4f6d5a';
      c.beginPath(); c.roundRect(x + 4, y + 6, w - 8, 34, 5); c.fill(); c.stroke();
      c.fillStyle = '#fff0cf'; c.font = 'bold 12px Trebuchet MS, sans-serif'; c.textAlign = 'center';
      c.fillText('GENERAL STORE', x + w / 2, y + 27);
      const sw = (w - 20) / 8;
      for (let i = 0; i < 8; i++) {
        c.fillStyle = i % 2 === 0 ? '#b83b2b' : '#f2e6cf';
        c.fillRect(x + 10 + i * sw, y + 54, sw + 0.5, 16);
      }
      c.strokeRect(x + 10, y + 54, w - 20, 16);
      c.fillStyle = '#6b3b1e'; c.fillRect(x + w / 2 - 14, y + h - 38, 28, 36); c.strokeRect(x + w / 2 - 14, y + h - 38, 28, 36);
      c.fillStyle = '#e8d7a8';
      c.fillRect(x + 22, y + 82, 38, 26); c.strokeRect(x + 22, y + 82, 38, 26);
      c.fillRect(x + w - 60, y + 82, 38, 26); c.strokeRect(x + w - 60, y + 82, 38, 26);
    } else if (b.kind === 'barn') {
      c.fillStyle = 'rgba(38,18,9,.3)';
      c.beginPath(); c.roundRect(x + 12, y + 18, w, h, 10); c.fill();
      c.fillStyle = '#9c3626'; c.lineWidth = 3.2;
      c.beginPath(); c.roundRect(x + 12, y + 48, w - 24, h - 50, 5); c.fill(); c.stroke();
      c.fillStyle = '#4a3c35';
      c.beginPath();
      c.moveTo(x + 4, y + 54); c.lineTo(x + 28, y + 20); c.lineTo(x + w / 2, y + 4);
      c.lineTo(x + w - 28, y + 20); c.lineTo(x + w - 4, y + 54);
      c.closePath(); c.fill(); c.stroke();
      const gx = x + w / 2 - 30, gy = y + h - 48;
      c.fillStyle = '#7a2619'; c.fillRect(gx, gy, 60, 46); c.strokeRect(gx, gy, 60, 46);
      c.strokeStyle = '#e8d8be'; c.lineWidth = 2.4;
      line(c, [[gx + 3, gy + 3], [gx + 28, gy + 43]], '#e8d8be', 2.4);
      line(c, [[gx + 28, gy + 3], [gx + 3, gy + 43]], '#e8d8be', 2.4);
      line(c, [[gx + 32, gy + 3], [gx + 57, gy + 43]], '#e8d8be', 2.4);
      line(c, [[gx + 57, gy + 3], [gx + 32, gy + 43]], '#e8d8be', 2.4);
      c.fillStyle = '#2b160c'; c.fillRect(x + w / 2 - 12, y + 24, 24, 18);
      c.strokeStyle = '#e8d8be'; c.lineWidth = 2; c.strokeRect(x + w / 2 - 12, y + 24, 24, 18);
    } else if (b.kind === 'blacksmith') {
      c.fillStyle = 'rgba(38,18,9,.3)';
      c.beginPath(); c.roundRect(x + 10, y + 16, w, h, 8); c.fill();
      c.fillStyle = '#6e6259'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(x + 10, y + 38, w * 0.56, h - 40, 5); c.fill(); c.stroke();
      c.fillStyle = '#3b2416';
      c.fillRect(x + w * 0.62, y + 42, 7, h - 44);
      c.fillRect(x + w - 18, y + 42, 7, h - 44);
      c.fillStyle = '#47362b';
      c.beginPath(); c.roundRect(x + 2, y + 12, w - 4, 34, 6); c.fill(); c.stroke();
      const fx = x + w * 0.78, fy = y + h - 26;
      c.fillStyle = '#4d4642';
      c.beginPath(); c.roundRect(fx - 18, fy - 14, 36, 28, 4); c.fill(); c.stroke();
      const glow = 0.75 + Math.sin(time * 0.01) * 0.2;
      c.fillStyle = `rgba(255,115,24,${glow})`;
      c.beginPath(); c.arc(fx, fy + 2, 8, 0, TAU); c.fill();
      c.fillStyle = '#4a2915'; c.fillRect(x + 34, y + h - 38, 26, 36); c.strokeRect(x + 34, y + h - 38, 26, 36);
    } else if (b.kind === 'ranch') {
      c.fillStyle = 'rgba(38,18,9,.3)';
      c.beginPath(); c.roundRect(x + 10, y + 16, w, h, 8); c.fill();
      c.fillStyle = '#d4b487'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(x + 12, y + 42, w - 24, h - 44, 6); c.fill(); c.stroke();
      c.fillStyle = '#a84d2a';
      c.beginPath(); c.roundRect(x + 4, y + 8, w - 8, 42, 8); c.fill(); c.stroke();
      c.fillStyle = '#69391c'; c.fillRect(x + 46, y + h - 38, 26, 36); c.strokeRect(x + 46, y + h - 38, 26, 36);
      [x + 92, x + 132].forEach((wx) => {
        c.fillStyle = '#f2d388'; c.fillRect(wx, y + 56, 24, 20); c.strokeRect(wx, y + 56, 24, 20);
      });
    } else if (b.kind === 'church') {
      c.fillStyle = 'rgba(38,18,9,.3)';
      c.beginPath(); c.roundRect(x + 10, y + 16, w, h, 8); c.fill();
      c.fillStyle = '#efe4cd'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(x + 10, y + 46, w - 20, h - 48, 5); c.fill(); c.stroke();
      c.fillStyle = '#6d5a48';
      c.beginPath();
      c.moveTo(x + 4, y + 50); c.lineTo(x + w / 2, y + 18); c.lineTo(x + w - 4, y + 50);
      c.closePath(); c.fill(); c.stroke();
      const sx = x + w / 2;
      c.fillStyle = '#efe4cd';
      c.beginPath(); c.roundRect(sx - 14, y - 6, 28, 40, 4); c.fill(); c.stroke();
      c.fillStyle = '#6d5a48';
      c.beginPath();
      c.moveTo(sx - 16, y - 6); c.lineTo(sx, y - 30); c.lineTo(sx + 16, y - 6);
      c.closePath(); c.fill(); c.stroke();
      line(c, [[sx, y - 42], [sx, y - 30]], '#3b2416', 3);
      line(c, [[sx - 5, y - 37], [sx + 5, y - 37]], '#3b2416', 3);
      c.fillStyle = '#8fb7c9';
      c.beginPath(); c.arc(sx, y + 62, 10, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#5c3319';
      c.beginPath(); c.roundRect(sx - 12, y + h - 40, 24, 38, [10, 10, 0, 0]); c.fill(); c.stroke();
    }
    c.restore();
  }

  // ---------- props ----------
  function drawProp(p, time) {
    const c = ctx;
    c.save();
    c.strokeStyle = '#2b160c';
    c.lineWidth = 2.6;
    if (p.kind === 'watertower') {
      c.strokeStyle = '#4f2c14'; c.lineWidth = 5;
      line(c, [[p.x - 16, p.y - 16], [p.x - 24, p.y + 24]], '#4f2c14', 5);
      line(c, [[p.x + 16, p.y - 16], [p.x + 24, p.y + 24]], '#4f2c14', 5);
      line(c, [[p.x - 18, p.y + 6], [p.x + 18, p.y + 6]], '#4f2c14', 5);
      c.strokeStyle = '#2b160c'; c.lineWidth = 2.8;
      c.fillStyle = '#8c552b';
      c.beginPath(); c.roundRect(p.x - 22, p.y - 54, 44, 38, 6); c.fill(); c.stroke();
      c.fillStyle = '#5c3419';
      c.beginPath(); c.moveTo(p.x - 26, p.y - 52); c.lineTo(p.x, p.y - 72); c.lineTo(p.x + 26, p.y - 52); c.closePath(); c.fill(); c.stroke();
    } else if (p.kind === 'well') {
      c.fillStyle = '#7d7369';
      c.beginPath(); c.ellipse(p.x, p.y + 4, 22, 14, 0, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#265c75';
      c.beginPath(); c.ellipse(p.x, p.y + 2, 15, 8, 0, 0, TAU); c.fill();
      c.fillStyle = '#5c3118';
      c.fillRect(p.x - 18, p.y - 24, 4, 26);
      c.fillRect(p.x + 14, p.y - 24, 4, 26);
      c.fillStyle = '#854621';
      c.beginPath(); c.moveTo(p.x - 24, p.y - 22); c.lineTo(p.x, p.y - 38); c.lineTo(p.x + 24, p.y - 22); c.closePath(); c.fill(); c.stroke();
    } else if (p.kind === 'trough') {
      c.fillStyle = '#6b3b1c';
      c.beginPath(); c.roundRect(p.x - p.w / 2, p.y - p.h / 2, p.w, p.h, 4); c.fill(); c.stroke();
      c.fillStyle = '#3c9ec9';
      c.fillRect(p.x - p.w / 2 + 4, p.y - p.h / 2 + 4, p.w - 8, p.h - 8);
    } else if (p.kind === 'wagon') {
      c.fillStyle = '#7d4622';
      c.beginPath(); c.roundRect(p.x - 28, p.y - 14, 56, 22, 4); c.fill(); c.stroke();
      outlined(c, p.x - 16, p.y + 10, 9, '#593016');
      outlined(c, p.x + 16, p.y + 10, 9, '#593016');
    } else if (p.kind === 'signpost') {
      const sway = Math.sin(time * 0.0016 + p.x) * 0.04;
      c.translate(p.x, p.y);
      c.rotate(sway);
      c.fillStyle = '#593016';
      c.fillRect(-3, -24, 6, 32); c.strokeRect(-3, -24, 6, 32);
      c.fillStyle = '#9c6230';
      c.beginPath(); c.roundRect(-24, -26, 48, 14, 3); c.fill(); c.stroke();
      c.fillStyle = '#fff0d0'; c.font = 'bold 9px Trebuchet MS, sans-serif'; c.textAlign = 'center';
      c.fillText(p.label, 0, -16);
    } else if (p.kind === 'hay') {
      c.fillStyle = '#d9a738';
      c.beginPath(); c.roundRect(p.x - 16, p.y - 12, 32, 22, 5); c.fill(); c.stroke();
      line(c, [[p.x - 12, p.y - 6], [p.x + 12, p.y - 6]], '#b7861f', 2);
    } else if (p.kind === 'barrels') {
      outlined(c, p.x - 8, p.y, 10, '#854c24');
      outlined(c, p.x + 9, p.y + 3, 9, '#73401c');
    } else if (p.kind === 'anvil') {
      c.fillStyle = '#5e361b'; c.fillRect(p.x - 8, p.y - 2, 16, 12);
      c.fillStyle = '#3b3f42';
      c.beginPath(); c.roundRect(p.x - 13, p.y - 10, 26, 9, 3); c.fill(); c.stroke();
    } else if (p.kind === 'lamp') {
      const night = getLightingState(dayCycle.hour).darkness;
      oval(c, p.x + 4, p.y + 4, 10, 4, 'rgba(40,20,8,.3)');
      line(c, [[p.x, p.y + 3], [p.x, p.y - 44]], '#2b160c', 5);
      c.fillStyle = night > 0.15 ? '#ffe08a' : '#c9b58c';
      c.lineWidth = 2.5;
      c.fillRect(p.x - 7, p.y - 57, 14, 15);
      c.strokeRect(p.x - 7, p.y - 57, 14, 15);
    } else if (p.kind === 'grave') {
      oval(c, p.x + 2, p.y + 4, 10, 4, 'rgba(40,20,8,.3)');
      c.fillStyle = '#9a938a';
      c.beginPath(); c.roundRect(p.x - 7, p.y - 16, 14, 20, [7, 7, 0, 0]); c.fill(); c.stroke();
      line(c, [[p.x, p.y - 12], [p.x, p.y - 4]], '#5f584f', 2);
      line(c, [[p.x - 3, p.y - 9], [p.x + 3, p.y - 9]], '#5f584f', 2);
    } else if (p.kind === 'mine') {
      c.fillStyle = '#6f6052';
      c.beginPath();
      c.moveTo(p.x - 44, p.y + 20); c.lineTo(p.x - 26, p.y - 26); c.lineTo(p.x + 8, p.y - 34);
      c.lineTo(p.x + 40, p.y - 12); c.lineTo(p.x + 46, p.y + 20);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#180d07';
      c.beginPath(); c.roundRect(p.x - 18, p.y - 12, 36, 32, [10, 10, 0, 0]); c.fill(); c.stroke();
      c.strokeStyle = '#5c3116'; c.lineWidth = 4;
      line(c, [[p.x - 18, p.y + 20], [p.x - 18, p.y - 10]], '#5c3116', 4);
      line(c, [[p.x + 18, p.y + 20], [p.x + 18, p.y - 10]], '#5c3116', 4);
      line(c, [[p.x - 22, p.y - 12], [p.x + 22, p.y - 12]], '#5c3116', 4);
      c.strokeStyle = '#2b160c'; c.lineWidth = 2.6;
    } else if (p.kind === 'arch') {
      c.fillStyle = '#8b7f74';
      c.beginPath();
      c.moveTo(p.x - 40, p.y + 26); c.lineTo(p.x - 30, p.y - 20); c.lineTo(p.x - 12, p.y - 30);
      c.lineTo(p.x + 14, p.y - 32); c.lineTo(p.x + 32, p.y - 18); c.lineTo(p.x + 40, p.y + 26);
      c.lineTo(p.x + 22, p.y + 26); c.lineTo(p.x + 16, p.y - 6); c.lineTo(p.x - 14, p.y - 6);
      c.lineTo(p.x - 20, p.y + 26);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#aba095';
      c.beginPath(); c.moveTo(p.x - 30, p.y - 20); c.lineTo(p.x - 12, p.y - 30); c.lineTo(p.x + 14, p.y - 32); c.lineTo(p.x + 4, p.y - 18); c.lineTo(p.x - 18, p.y - 14); c.closePath(); c.fill();
    } else if (p.kind === 'deadtree') {
      const sway = Math.sin(time * 0.0012 + p.x) * 1.5;
      oval(c, p.x + 3, p.y + 5, 12, 4, 'rgba(40,20,8,.3)');
      c.strokeStyle = '#4a3524'; c.lineWidth = 5; c.lineCap = 'round';
      line(c, [[p.x, p.y + 4], [p.x + sway, p.y - 26]], '#4a3524', 5);
      line(c, [[p.x + sway, p.y - 26], [p.x - 14 + sway, p.y - 40]], '#4a3524', 3.5);
      line(c, [[p.x + sway, p.y - 26], [p.x + 12 + sway, p.y - 44]], '#4a3524', 3.5);
      line(c, [[p.x + sway * 0.6, p.y - 12], [p.x + 16, p.y - 22]], '#4a3524', 3);
      c.strokeStyle = '#2b160c'; c.lineWidth = 2.6;
    } else if (p.kind === 'bones') {
      c.strokeStyle = 'rgba(229,214,184,.75)'; c.lineWidth = 2.4; c.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        c.beginPath();
        c.arc(p.x + i * 7, p.y, 8, Math.PI, 0);
        c.stroke();
      }
      oval(c, p.x - 20, p.y + 2, 7, 5, 'rgba(235,222,192,.85)');
      oval(c, p.x - 24, p.y + 3, 3, 2.4, '#3b2416');
    }
    c.restore();
  }

  function outlined(c, x, y, r, fill) {
    c.fillStyle = fill;
    c.strokeStyle = '#2b160c';
    c.lineWidth = 2.4;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
  }

  function drawRock(o) {
    const c = ctx;
    const { x, y, r, variant, seed } = o;
    const j = Math.sin(seed) * 0.12;
    let pts;
    if (variant === 'flat') {
      pts = [[x - r * 1.15, y + r * 0.35], [x - r * 0.95, y - r * 0.28], [x - r * 0.25, y - r * 0.45], [x + r * 0.65, y - r * 0.38], [x + r * 1.18, y + r * 0.22], [x + r * 0.72, y + r * 0.62], [x - r * 0.45, y + r * 0.65]];
    } else if (variant === 'spire') {
      pts = [[x - r * 0.85, y + r * 0.58], [x - r * 0.52, y - r * 0.35], [x + r * 0.06, y - r * 1.12], [x + r * 0.58, y - r * 0.25], [x + r * 0.92, y + r * 0.48], [x + r * 0.22, y + r * 0.76], [x - r * 0.55, y + r * 0.72]];
    } else if (variant === 'twin') {
      rockShape(x - r * 0.38, y + r * 0.12, r * 0.72);
      rockShape(x + r * 0.42, y + r * 0.04, r * 0.58);
      return;
    } else {
      pts = [[x - r * (0.95 + j), y + r * 0.32], [x - r * 0.72, y - r * 0.55], [x - r * 0.08, y - r * (0.92 - j)], [x + r * 0.68, y - r * 0.62], [x + r * (1.02 - j), y + r * 0.14], [x + r * 0.58, y + r * 0.72], [x - r * 0.25, y + r * 0.78]];
    }
    polyRock(pts, x, y);
  }

  function rockShape(cx, cy, sr) {
    const pts = [[cx - sr * 0.9, cy + sr * 0.4], [cx - sr * 0.65, cy - sr * 0.55], [cx + sr * 0.1, cy - sr * 0.85], [cx + sr * 0.85, cy - sr * 0.35], [cx + sr * 0.95, cy + sr * 0.45], [cx, cy + sr * 0.72]];
    polyRock(pts, cx, cy);
  }

  function polyRock(pts, x, y) {
    const c = ctx;
    c.fillStyle = 'rgba(43,22,12,.28)';
    c.beginPath();
    pts.forEach(([px, py], i) => (i ? c.lineTo(px + 5, py + 6) : c.moveTo(px + 5, py + 6)));
    c.closePath(); c.fill();
    c.fillStyle = '#8b7f74'; c.strokeStyle = '#2b160c'; c.lineWidth = 3;
    c.beginPath();
    pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.closePath(); c.fill();
    c.fillStyle = '#aba095';
    c.beginPath(); c.moveTo(pts[1][0], pts[1][1]); c.lineTo(pts[2][0], pts[2][1]); c.lineTo(pts[3][0], pts[3][1]); c.lineTo(x, y); c.closePath(); c.fill();
    c.fillStyle = '#695f56';
    c.beginPath(); c.moveTo(x, y); c.lineTo(pts[3][0], pts[3][1]); c.lineTo(pts[4][0], pts[4][1]); c.lineTo(pts[5][0], pts[5][1]); c.closePath(); c.fill();
    c.strokeStyle = '#2b160c'; c.lineWidth = 3;
    c.beginPath();
    pts.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.closePath(); c.stroke();
  }

  function drawCactus(o, time) {
    const c = ctx;
    const { x, y, r, variant, seed } = o;
    const groundY = y + r * 0.55;
    const breeze = Math.sin(time * 0.0015 + seed) * 0.9;
    oval(c, x + 2, groundY + 1, r * 1.1, r * 0.42, 'rgba(38,18,9,.34)');
    oval(c, x, groundY, r * 0.78, r * 0.28, 'rgba(112,74,38,.42)');
    if (variant === 'barrel') {
      const topY = groundY - r * 0.92;
      const g = c.createLinearGradient(x - r * 0.75, topY, x + r * 0.75, groundY);
      g.addColorStop(0, '#6fa358'); g.addColorStop(1, '#3d632e');
      c.fillStyle = g; c.strokeStyle = '#24381e'; c.lineWidth = 2.8;
      c.beginPath(); c.ellipse(x, (topY + groundY) / 2, r * 0.78, r * 0.54, 0, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = 'rgba(28,48,22,.42)'; c.lineWidth = 1.4;
      [-0.4, -0.14, 0.14, 0.4].forEach((m) => {
        c.beginPath();
        c.moveTo(x + r * m * 1.5, topY + 3);
        c.quadraticCurveTo(x + r * m * 1.8, (topY + groundY) / 2, x + r * m * 1.5, groundY - 2);
        c.stroke();
      });
      outlined(c, x + 2, topY + 2, 3.2, '#f5c242');
      return;
    }
    const trunkTopY = groundY - r * (variant === 'branched' ? 1.28 : 1.56);
    const armShift = (seed % 2 === 0 ? 1 : -1) * 1.5;
    c.lineCap = c.lineJoin = 'round';
    c.strokeStyle = '#24381e'; c.lineWidth = 9.5;
    c.beginPath();
    c.moveTo(x - r * 0.92, groundY - r * 0.85); c.lineTo(x - r * 0.92, groundY - r * 0.42); c.lineTo(x - r * 0.2, groundY - r * 0.42);
    c.moveTo(x + r * 0.92, groundY - r * 1.02 + armShift); c.lineTo(x + r * 0.92, groundY - r * 0.55); c.lineTo(x + r * 0.2, groundY - r * 0.55);
    c.stroke();
    const ag = c.createLinearGradient(x - r, trunkTopY, x + r, groundY);
    ag.addColorStop(0, '#5a8f49'); ag.addColorStop(1, '#3b662f');
    c.strokeStyle = ag; c.lineWidth = 5.4; c.stroke();
    const tg = c.createLinearGradient(x - r * 0.6, trunkTopY, x + r * 0.6, groundY);
    tg.addColorStop(0, '#679e54'); tg.addColorStop(0.65, '#4b7a3c'); tg.addColorStop(1, '#375c2c');
    c.fillStyle = tg; c.strokeStyle = '#24381e'; c.lineWidth = 2.8;
    c.beginPath(); c.roundRect(x - r * 0.56 + breeze * 0.3, trunkTopY, r * 1.12, groundY - trunkTopY + 1, [r * 0.55, r * 0.55, 3, 3]); c.fill(); c.stroke();
    c.strokeStyle = 'rgba(28,48,22,.45)'; c.lineWidth = 1.5;
    [-0.28, 0, 0.28].forEach((off) => {
      line(c, [[x + r * off + breeze * 0.3, trunkTopY + 5], [x + r * off, groundY - 2]], 'rgba(28,48,22,.45)', 1.5);
    });
    if (variant === 'saguaro') outlined(c, x + breeze * 0.3, trunkTopY - 1, 3.8, '#e85d75');
  }

  function drawTumbleweed(tw) {
    const c = ctx;
    const rnd = makeRng(tw.seed + 1);
    c.save();
    c.translate(tw.x, tw.y);
    oval(c, 3, 10, 12, 4, 'rgba(40,20,8,.25)');
    c.rotate(tw.roll);
    c.strokeStyle = 'rgba(122,96,52,.9)';
    c.lineWidth = 1.6;
    for (let i = 0; i < 9; i++) {
      const a1 = rnd() * TAU, a2 = a1 + 1.6 + rnd() * 1.6;
      c.beginPath();
      c.arc(0, 0, 6 + rnd() * 7, a1, a2);
      c.stroke();
    }
    c.strokeStyle = 'rgba(90,70,38,.8)';
    c.beginPath(); c.arc(0, 0, 12, 0, TAU); c.stroke();
    c.restore();
  }

  // ---------- personagem ----------
  function drawPlayer25D(x, y, dir, cycle, moving, mounted, time) {
    if (mounted) return;
    const c = ctx;
    const bob = moving ? Math.abs(Math.sin(cycle)) * 2.6 : Math.sin(time * 0.0035) * 0.7;
    const stride = moving ? Math.sin(cycle) * 6.2 : 0;
    const inWater = isInPond(x, y + 12);
    const sink = inWater ? 5.5 : 0;
    const wet = Math.max(0, Math.min(1, player.wetTimer / player.maxWetTime));
    const lean = player.sprinting && moving ? 0.08 : 0;

    c.save();
    c.translate(x, y + sink);
    c.scale(1.32, 1.32);
    if (player.dead) { c.rotate(Math.PI / 2); c.translate(0, 4); }
    if (lean) c.rotate(lean * (dir === 'left' ? -1 : dir === 'right' ? 1 : 0));

    if (!inWater) {
      oval(c, 0, 16, 15.5, 6.8, 'rgba(38,18,9,.3)');
    } else {
      c.save();
      c.beginPath(); c.rect(-35, -55, 70, 72 - sink / 1.32); c.clip();
      oval(c, 0, 16, 15.5, 6.8, 'rgba(38,18,9,.2)');
    }

    const ponchoTop = darkenHex('#4c769c', wet);
    const ponchoBot = darkenHex('#2f4b66', wet);
    const bandana = darkenHex('#db3d30', wet);
    const hatBrim = darkenHex('#cf8542', wet * 0.65);
    const hatCrown = darkenHex('#ad6829', wet * 0.65);
    const skin = darkenHex('#f5c495', wet * 0.4);

    // pernas com botas
    c.strokeStyle = '#2b160c'; c.lineWidth = 6.8; c.lineCap = 'round';
    line(c, [[-4.5, 5 - bob], [-4.5 - stride, 14]], '#2b160c', 6.8);
    line(c, [[4.5, 5 - bob], [4.5 + stride, 14]], '#2b160c', 6.8);
    line(c, [[-4.5, 5 - bob], [-4.5 - stride * 0.8, 11]], darkenHex('#394f70', wet), 3.6);
    line(c, [[4.5, 5 - bob], [4.5 + stride * 0.8, 11]], darkenHex('#394f70', wet), 3.6);
    oval(c, -4.5 - stride, 14.5, 4, 2.6, darkenHex('#4a2510', wet));
    oval(c, 4.5 + stride, 14.5, 4, 2.6, darkenHex('#4a2510', wet));

    if (inWater) c.restore();

    // braços (balanço oposto às pernas)
    const armSwing = stride * 0.55;
    c.strokeStyle = '#2b160c'; c.lineWidth = 5;
    if (dir === 'left' || dir === 'right') {
      const s = dir === 'right' ? 1 : -1;
      c.save();
      c.scale(s, 1);
      line(c, [[-1, -4 - bob], [-1 - armSwing, 4 - bob]], '#2b160c', 5);
      oval(c, -1 - armSwing, 5 - bob, 2.4, 2.4, skin);
      // poncho com franja e padrão
      const pg = c.createLinearGradient(0, -8 - bob, 0, 7 - bob);
      pg.addColorStop(0, ponchoTop); pg.addColorStop(1, ponchoBot);
      c.fillStyle = pg; c.strokeStyle = '#2b160c'; c.lineWidth = 2.8;
      c.beginPath(); c.roundRect(-10.5, -7.5 - bob, 21, 14.5, 6); c.fill(); c.stroke();
      c.strokeStyle = darkenHex('#e8c484', wet * 0.7); c.lineWidth = 1.4;
      line(c, [[-8, 3.5 - bob], [8, 3.5 - bob]], darkenHex('#e8c484', wet * 0.7), 1.4);
      for (let i = -8; i <= 8; i += 4) line(c, [[i, 6.6 - bob], [i + 1.4, 8.6 - bob]], darkenHex('#e8c484', wet * 0.7), 1.2);
      // cinto + coldre
      line(c, [[-9, 5.5 - bob], [9, 5.5 - bob]], '#3b2412', 2.6);
      c.fillStyle = '#d9a738'; c.fillRect(-1.5, 4.4 - bob, 3, 2.4);
      c.fillStyle = '#4a2510'; c.beginPath(); c.roundRect(4, 5 - bob, 4.5, 7, 2); c.fill();
      // braço da frente
      line(c, [[2, -4 - bob], [2 + armSwing, 4 - bob]], '#2b160c', 5);
      oval(c, 2 + armSwing, 5 - bob, 2.4, 2.4, skin);
      // bandana com ponta ao vento
      c.fillStyle = bandana; c.strokeStyle = '#2b160c'; c.lineWidth = 2.4;
      c.beginPath(); c.roundRect(-7.5, -9.5 - bob, 15, 5, 2.5); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-7, -7 - bob); c.lineTo(-11 - Math.sin(time * 0.008) * 2, -5 - bob); c.lineTo(-7, -4.5 - bob); c.closePath(); c.fill();
      // cabeça
      c.fillStyle = skin; c.lineWidth = 2.8;
      c.beginPath(); c.arc(0.5, -14.5 - bob, 8.8, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = 'rgba(156,96,52,.25)';
      c.beginPath(); c.arc(-2.5, -14.5 - bob, 6, 0, TAU); c.fill();
      c.fillStyle = '#2b160c';
      c.beginPath(); c.arc(5.2, -15 - bob, 1.8, 0, TAU); c.fill();
      line(c, [[3, -11 - bob], [8, -11.3 - bob]], '#593319', 2.1);
      line(c, [[3.4, -17.6 - bob], [7.4, -17.2 - bob]], '#3b2412', 1.6);
      // chapéu com aba curvada
      c.fillStyle = hatBrim; c.strokeStyle = '#2b160c'; c.lineWidth = 2.8;
      c.beginPath();
      c.moveTo(-15, -20 - bob);
      c.quadraticCurveTo(1, -24.5 - bob, 17, -20 - bob);
      c.quadraticCurveTo(1, -17 - bob, -15, -20 - bob);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = hatCrown;
      c.beginPath(); c.roundRect(-8, -29.5 - bob, 16.5, 10, [6, 6, 2, 2]); c.fill(); c.stroke();
      line(c, [[-1, -29 - bob], [-1, -21 - bob]], 'rgba(60,30,10,.5)', 1.6);
      c.fillStyle = '#4a250c'; c.fillRect(-7.5, -22.5 - bob, 15.5, 2.4);
      c.restore();
    } else {
      const pg = c.createLinearGradient(0, -8 - bob, 0, 7 - bob);
      pg.addColorStop(0, dir === 'up' ? darkenHex('#456b8c', wet) : ponchoTop);
      pg.addColorStop(1, dir === 'up' ? darkenHex('#294259', wet) : ponchoBot);
      c.fillStyle = pg; c.strokeStyle = '#2b160c'; c.lineWidth = 2.8;
      c.beginPath(); c.roundRect(-11.5, -7.5 - bob, 23, 14.5, 6); c.fill(); c.stroke();
      c.strokeStyle = darkenHex('#e8c484', wet * 0.7); c.lineWidth = 1.4;
      line(c, [[-9, 3.5 - bob], [9, 3.5 - bob]], darkenHex('#e8c484', wet * 0.7), 1.4);
      for (let i = -9; i <= 9; i += 4) line(c, [[i, 6.6 - bob], [i + 1.4, 8.6 - bob]], darkenHex('#e8c484', wet * 0.7), 1.2);
      line(c, [[-11.5, -4 - bob], [-12.5 - armSwing * 0.4, 4 - bob]], '#2b160c', 5);
      line(c, [[11.5, -4 - bob], [12.5 + armSwing * 0.4, 4 - bob]], '#2b160c', 5);
      c.fillStyle = bandana; c.lineWidth = 2.4;
      c.beginPath(); c.roundRect(-8, -9.5 - bob, 16, 5, 2.5); c.fill(); c.stroke();
      c.fillStyle = dir === 'up' ? darkenHex('#d49d6a', wet * 0.4) : skin;
      c.lineWidth = 2.8;
      c.beginPath(); c.arc(0, -14.5 - bob, 8.8, 0, TAU); c.fill(); c.stroke();
      if (dir === 'down') {
        c.fillStyle = '#2b160c';
        c.beginPath(); c.arc(-3.4, -15 - bob, 1.8, 0, TAU); c.arc(3.4, -15 - bob, 1.8, 0, TAU); c.fill();
        line(c, [[-4.8, -11 - bob], [0, -12.6 - bob], [4.8, -11 - bob]], '#593319', 2.1);
      }
      c.fillStyle = hatBrim; c.lineWidth = 2.8;
      c.beginPath(); c.ellipse(0, -20.5 - bob, 16, 5.8, 0, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = hatCrown;
      c.beginPath(); c.roundRect(-8, -29.5 - bob, 16, 10, [6, 6, 2, 2]); c.fill(); c.stroke();
      c.fillStyle = '#4a250c'; c.fillRect(-7.5, -22.5 - bob, 15, 2.4);
    }
    c.restore();
  }

  // ---------- cavalo ----------
  function drawHorse25D(time) {
    const c = ctx;
    const dir = horse.dir;
    const gait = horse.walkCycle;
    const gallop = horse.sprinting && horse.moving;
    const bob = horse.moving ? Math.abs(Math.sin(gait)) * (gallop ? 5.2 : 3.4) : Math.sin(time * 0.003) * 0.9;
    const pitch = gallop ? Math.sin(gait) * 0.06 : 0;
    const inWater = isInPond(horse.x, horse.y + 11);
    const sink = inWater ? 6 : 0;
    const wet = Math.max(0, Math.min(1, horse.wetTimer / horse.maxWetTime));
    const cTop = darkenHex('#ad5b2e', wet);
    const cMid = darkenHex('#8c4520', wet);
    const cBot = darkenHex('#693014', wet);
    const cHead = darkenHex('#9e5128', wet);
    const mane = darkenHex('#3b1a0a', wet * 0.5);

    c.save();
    c.translate(horse.x, horse.y + sink);
    c.scale(1.35, 1.35);
    if (pitch) c.rotate(pitch);
    if (inWater) { c.beginPath(); c.rect(-50, -60, 100, 74 - sink / 1.35); c.clip(); }

    oval(c, 0, 14, dir === 'left' || dir === 'right' ? 29 : 19, 10.5, 'rgba(38,18,9,.32)');

    const leg = (hx, hy, phase, front) => {
      const sw = horse.moving ? Math.sin(gait + phase) * (gallop ? 9 : 6.5) : 0;
      const lift = horse.moving ? Math.max(0, Math.sin(gait + phase + 1.2)) * (gallop ? 5 : 2.5) : 0;
      const kx = hx + sw * 0.5, ky = hy + 6 - lift * 0.4;
      const fx = hx + sw, fy = 14 - lift;
      c.strokeStyle = '#2b160c'; c.lineWidth = front ? 6.4 : 6.8; c.lineCap = 'round';
      c.beginPath(); c.moveTo(hx, hy - bob); c.lineTo(kx, ky - bob * 0.5); c.lineTo(fx, fy); c.stroke();
      c.strokeStyle = cBot; c.lineWidth = 3.2;
      c.beginPath(); c.moveTo(hx, hy - bob); c.lineTo(kx, ky - bob * 0.5); c.lineTo(fx, fy - 1); c.stroke();
      oval(c, fx, fy, 3.2, 2.6, '#2b160c');
    };

    if (dir === 'left' || dir === 'right') {
      const s = dir === 'right' ? 1 : -1;
      c.save();
      c.scale(s, 1);
      leg(-14, 2, Math.PI, false);
      leg(12, 2, Math.PI * 0.5, true);
      // cauda
      c.strokeStyle = mane; c.lineWidth = 4;
      for (let i = 0; i < 4; i++) {
        const w = Math.sin(time * 0.008 + i) * 3 + (horse.moving ? Math.sin(gait) * 3 : 0);
        c.beginPath();
        c.moveTo(-22, -6 - bob);
        c.quadraticCurveTo(-31 - i * 1.5 + w, -2 - bob, -30 - i * 2 + w, 8 - bob * 0.5);
        c.stroke();
      }
      // corpo
      const bg = c.createLinearGradient(0, -15 - bob, 0, 8 - bob);
      bg.addColorStop(0, cTop); bg.addColorStop(0.65, cMid); bg.addColorStop(1, cBot);
      c.fillStyle = bg; c.strokeStyle = '#2b160c'; c.lineWidth = 3;
      c.beginPath();
      c.moveTo(-22, -4 - bob);
      c.quadraticCurveTo(-25, -13 - bob, -14, -14 - bob);
      c.lineTo(12, -14 - bob);
      c.quadraticCurveTo(24, -13 - bob, 23, -3 - bob);
      c.quadraticCurveTo(22, 6 - bob, 10, 7 - bob);
      c.lineTo(-12, 7 - bob);
      c.quadraticCurveTo(-23, 6 - bob, -22, -4 - bob);
      c.closePath(); c.fill(); c.stroke();
      oval(c, -6, -10 - bob, 13, 4.5, `rgba(242,168,107,${0.24 * (1 - wet * 0.6)})`);
      leg(-15, 3, Math.PI * 1.5, false);
      leg(11, 3, 0, true);
      // pescoço + cabeça
      c.fillStyle = cMid; c.lineWidth = 3;
      c.beginPath();
      c.moveTo(13, -10 - bob);
      c.quadraticCurveTo(15, -24 - bob, 20, -27 - bob);
      c.lineTo(28, -24 - bob);
      c.quadraticCurveTo(24, -14 - bob, 24, -6 - bob);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = cHead;
      c.beginPath(); c.roundRect(18, -31 - bob, 20, 12, 6); c.fill(); c.stroke();
      c.fillStyle = cBot;
      c.beginPath(); c.roundRect(32, -28 - bob, 9, 8, 3); c.fill(); c.stroke();
      c.fillStyle = '#572710';
      c.beginPath(); c.arc(38, -24 - bob, 1.5, 0, TAU); c.fill();
      c.fillStyle = cMid;
      const flick = Math.sin(time * 0.006) > 0.96 ? -2 : 0;
      c.beginPath(); c.ellipse(22, -33 - bob + flick, 3, 5.4, -0.25, 0, TAU); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(27, -33 - bob, 3, 5.4, 0.2, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#2b160c';
      c.beginPath(); c.arc(27, -26.5 - bob, 2.1, 0, TAU); c.fill();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(27.6, -27.1 - bob, 0.7, 0, TAU); c.fill();
      // crina
      c.strokeStyle = mane; c.lineWidth = 3.4;
      for (let i = 0; i < 5; i++) {
        const w = Math.sin(time * 0.009 + i * 1.3) * 2.5 + (horse.moving ? -Math.sin(gait) * 2.5 : 0);
        line(c, [[15 + i * 2.4, -26 - bob + i * 3.4], [11 + i * 2.2 + w, -20 - bob + i * 3.6]], mane, 3.4);
      }
      // sela + rédea
      c.fillStyle = darkenHex('#4e7a85', wet * 0.6); c.lineWidth = 2.4;
      c.beginPath(); c.roundRect(-11, -14 - bob, 20, 11, 4); c.fill(); c.stroke();
      c.fillStyle = darkenHex('#e39442', wet * 0.6);
      c.beginPath(); c.roundRect(-9, -18 - bob, 16, 10, 4); c.fill(); c.stroke();
      c.strokeStyle = '#3b2412'; c.lineWidth = 2;
      line(c, [[-1, -8 - bob], [-1, 4 - bob]], '#3b2412', 2);
      c.strokeStyle = '#2b160c'; c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(34, -24 - bob);
      c.quadraticCurveTo(24, -16 - bob, player.mounted ? 6 : 14, player.mounted ? -16 - bob : -10 - bob);
      c.stroke();
      if (player.mounted) drawRiderSide(-1, -14 - bob, time);
      c.restore();
    } else if (dir === 'down') {
      leg(-8.5, 4, Math.PI, true);
      leg(8.5, 4, 0, true);
      const bg = c.createLinearGradient(-15, 0, 15, 0);
      bg.addColorStop(0, cBot); bg.addColorStop(0.5, cHead); bg.addColorStop(1, cBot);
      c.fillStyle = bg; c.strokeStyle = '#2b160c'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(-15, -13 - bob, 30, 21, 10.5); c.fill(); c.stroke();
      c.fillStyle = darkenHex('#e39442', wet * 0.6);
      c.beginPath(); c.roundRect(-11.5, -15 - bob, 23, 10.5, 4); c.fill(); c.stroke();
      if (player.mounted) drawPlayer25D(0, -13 - bob, 'down', gait * 0.5, horse.moving, true, time);
      c.fillStyle = cMid; c.lineWidth = 3;
      c.beginPath(); c.roundRect(-7.5, -6 - bob, 15, 17, 6.5); c.fill(); c.stroke();
      c.strokeStyle = mane; c.lineWidth = 3;
      for (let i = -1; i <= 1; i++) line(c, [[i * 4, -6 - bob], [i * 5, 2 - bob]], mane, 3);
      c.fillStyle = cTop;
      c.beginPath(); c.roundRect(-5.5, 4 - bob, 11, 8, 4.5); c.fill();
      c.fillStyle = cBot;
      c.beginPath(); c.ellipse(-7.5, -6 - bob, 3.2, 5.5, -0.3, 0, TAU); c.ellipse(7.5, -6 - bob, 3.2, 5.5, 0.3, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#2b160c';
      c.beginPath(); c.arc(-4, 5 - bob, 1.8, 0, TAU); c.arc(4, 5 - bob, 1.8, 0, TAU); c.arc(-2.2, 9 - bob, 1.3, 0, TAU); c.arc(2.2, 9 - bob, 1.3, 0, TAU); c.fill();
      leg(-9.5, 3, Math.PI * 1.5, true);
      leg(9.5, 3, Math.PI * 0.5, true);
    } else {
      c.strokeStyle = mane; c.lineWidth = 6.5; c.lineCap = 'round';
      const tw = Math.sin(gait) * 5.5;
      line(c, [[0, 4 - bob], [tw, 15]], mane, 6.5);
      leg(-8.5, 3, Math.PI, true);
      leg(8.5, 3, 0, true);
      c.fillStyle = cMid; c.strokeStyle = '#2b160c'; c.lineWidth = 3;
      c.beginPath(); c.roundRect(-15, -13 - bob, 30, 21, 10.5); c.fill(); c.stroke();
      c.fillStyle = darkenHex('#e39442', wet * 0.6);
      c.beginPath(); c.roundRect(-11.5, -13 - bob, 23, 10.5, 4); c.fill(); c.stroke();
      if (player.mounted) drawPlayer25D(0, -12 - bob, 'up', gait * 0.5, horse.moving, true, time);
      c.fillStyle = cBot; c.lineWidth = 3;
      c.beginPath(); c.roundRect(-7.5, -27 - bob, 15, 15, 6.5); c.fill(); c.stroke();
      c.strokeStyle = mane; c.lineWidth = 3.4;
      for (let i = -1; i <= 1; i++) line(c, [[i * 4, -27 - bob], [i * 5, -16 - bob]], mane, 3.4);
      c.fillStyle = cBot;
      c.beginPath(); c.ellipse(-6.5, -28 - bob, 3, 5.2, -0.25, 0, TAU); c.ellipse(6.5, -28 - bob, 3, 5.2, 0.25, 0, TAU); c.fill(); c.stroke();
      leg(-9.5, 3, Math.PI * 1.5, true);
      leg(9.5, 3, Math.PI * 0.5, true);
    }
    c.restore();
  }

  function drawRiderSide(x, y, time) {
    const c = ctx;
    const bob = horse.moving ? Math.abs(Math.sin(horse.walkCycle * 0.5)) * 2.2 : 0;
    const wet = Math.max(0, Math.min(1, player.wetTimer / player.maxWetTime));
    c.save();
    c.translate(x, y);
    // perna dobrada com bota e espora
    c.strokeStyle = '#2b160c'; c.lineWidth = 5.5; c.lineCap = 'round';
    line(c, [[0, 3 - bob], [4, 8 - bob]], '#2b160c', 5.5);
    line(c, [[0, 3 - bob], [3.5, 7.5 - bob]], darkenHex('#394f70', wet), 2.8);
    oval(c, 5, 9 - bob, 3.4, 2.4, darkenHex('#4a2510', wet));
    line(c, [[3, 9 - bob], [1, 9.6 - bob]], '#c9c9c9', 1.6);
    // tronco
    const pg = c.createLinearGradient(0, -8 - bob, 0, 6 - bob);
    pg.addColorStop(0, darkenHex('#4c769c', wet)); pg.addColorStop(1, darkenHex('#2f4b66', wet));
    c.fillStyle = pg; c.strokeStyle = '#2b160c'; c.lineWidth = 2.8;
    c.beginPath(); c.roundRect(-10.5, -8 - bob, 21, 14, 6); c.fill(); c.stroke();
    c.fillStyle = darkenHex('#db3d30', wet);
    c.beginPath(); c.roundRect(-7.5, -10 - bob, 15, 5, 2.5); c.fill(); c.stroke();
    // braço segurando rédea
    line(c, [[2, -4 - bob], [10, -1 - bob]], '#2b160c', 4.6);
    oval(c, 11, -1 - bob, 2.4, 2.4, darkenHex('#f5c495', wet * 0.4));
    // cabeça + chapéu
    c.fillStyle = darkenHex('#f5c495', wet * 0.4); c.lineWidth = 2.8;
    c.beginPath(); c.arc(0.5, -15 - bob, 8.8, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#2b160c';
    c.beginPath(); c.arc(5.3, -15.5 - bob, 1.8, 0, TAU); c.fill();
    c.fillStyle = darkenHex('#cf8542', wet * 0.65); c.lineWidth = 2.8;
    c.beginPath();
    c.moveTo(-15, -20.5 - bob);
    c.quadraticCurveTo(1, -25 - bob, 17, -20.5 - bob);
    c.quadraticCurveTo(1, -17.5 - bob, -15, -20.5 - bob);
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = darkenHex('#ad6829', wet * 0.65);
    c.beginPath(); c.roundRect(-8, -30 - bob, 16.5, 10, [6, 6, 2, 2]); c.fill(); c.stroke();
    c.fillStyle = '#4a250c'; c.fillRect(-7.5, -23 - bob, 15.5, 2.4);
    c.restore();
  }

  // ---------- prompts ----------
  function drawPrompt(x, y, keyCap, label) {
    const c = ctx;
    c.save();
    c.font = 'bold 12px Trebuchet MS, sans-serif';
    const lw = c.measureText(label).width;
    const tw = lw + 46;
    c.fillStyle = 'rgba(30,14,7,.9)';
    c.strokeStyle = 'rgba(242,186,112,.55)';
    c.lineWidth = 1.5;
    c.beginPath(); c.roundRect(x - tw / 2, y - 14, tw, 26, 9); c.fill(); c.stroke();
    c.fillStyle = '#f7be79';
    c.beginPath(); c.roundRect(x - tw / 2 + 6, y - 9, 20, 16, 4); c.fill();
    c.fillStyle = '#2b160c'; c.textAlign = 'center';
    c.fillText(keyCap, x - tw / 2 + 16, y + 3);
    c.fillStyle = '#ffe5b4';
    c.fillText(label, x - tw / 2 + 32 + lw / 2, y + 3);
    c.restore();
  }

  function drawPrompts() {
    if (player.mounted || player.dead) return;
    if (Math.hypot(player.x - horse.x, player.y - horse.y) <= 65) {
      drawPrompt(horse.x, horse.y - 58, 'E', 'Montar');
    }
    if (fireState.intensity < 0.999 && isNearCampfire(player.x, player.y, 58) && isFacingCampfire()) {
      drawPrompt(campfire.x, campfire.y - 46, 'Y', fireState.intensity <= 0 ? 'Acender fogueira' : 'Reavivar fogueira');
    }
  }

  // ---------- iluminação ----------
  function collectLights(camX, camY, ox, oy, time) {
    const dark = getLightingState(dayCycle.hour).darkness;
    const lights = [];
    const toS = (wx, wy) => [wx - camX + ox, wy - camY + oy];
    if (fireState.intensity > 0) {
      const pulse = 1 + Math.sin(time * 0.012) * 0.05;
      const [x, y] = toS(campfire.x, campfire.y + 4);
      lights.push({ x, y, r: 235 * fireState.intensity * pulse, strength: Math.min(1, 0.55 + dark * 0.65), warm: 0.3 });
    }
    if (dark > 0.15) {
      westernProps.forEach((p) => {
        if (p.kind !== 'lamp') return;
        const [x, y] = toS(p.x, p.y - 49);
        lights.push({ x, y, r: 115, strength: 0.5 * Math.min(1, dark * 2), warm: 0.22 });
      });
      const forge = worldBuildings.find((b) => b.kind === 'blacksmith');
      if (forge) {
        const [x, y] = toS(forge.x + forge.w * 0.78, forge.y + forge.h - 24);
        lights.push({ x, y, r: 90 + Math.sin(time * 0.01) * 8, strength: 0.45 * dark, warm: 0.3 });
      }
    }
    if (dark > 0.25) {
      worldBuildings.forEach((b) => {
        const [x, y] = toS(b.x + b.w / 2, b.y + b.h * 0.68);
        lights.push({ x, y, r: 145, strength: Math.min(0.85, (dark - 0.2) * 1.1), warm: 0.12 });
      });
    }
    return lights;
  }

  function drawLighting(w, h, camX, camY, ox, oy, time) {
    const light = getLightingState(dayCycle.hour);
    if (light.darkness <= 0.01 && light.tint === 'rgba(0,0,0,0)') return [];
    const lights = collectLights(camX, camY, ox, oy, time);
    lightCtx.globalCompositeOperation = 'source-over';
    lightCtx.clearRect(0, 0, w, h);
    lightCtx.fillStyle = `rgba(9,13,30,${light.darkness})`;
    lightCtx.fillRect(0, 0, w, h);
    if (light.tint !== 'rgba(0,0,0,0)') {
      lightCtx.fillStyle = light.tint;
      lightCtx.fillRect(0, 0, w, h);
    }
    lightCtx.globalCompositeOperation = 'destination-out';
    lights.forEach((lt) => {
      const g = lightCtx.createRadialGradient(lt.x, lt.y, lt.r * 0.08, lt.x, lt.y, lt.r);
      g.addColorStop(0, `rgba(0,0,0,${lt.strength})`);
      g.addColorStop(0.55, `rgba(0,0,0,${lt.strength * 0.45})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = g;
      lightCtx.beginPath(); lightCtx.arc(lt.x, lt.y, lt.r, 0, TAU); lightCtx.fill();
    });
    ctx.drawImage(lightCanvas, 0, 0, lightCanvas.width, lightCanvas.height, 0, 0, w, h);
    return lights;
  }

  function drawWarmGlow(lights, dark) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    lights.forEach((lt) => {
      const g = ctx.createRadialGradient(lt.x, lt.y, 4, lt.x, lt.y, lt.r * 0.72);
      g.addColorStop(0, `rgba(255,165,65,${dark * lt.warm})`);
      g.addColorStop(1, 'rgba(255,120,30,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(lt.x, lt.y, lt.r * 0.72, 0, TAU); ctx.fill();
    });
    ctx.restore();
  }

  // ---------- ambiente vivo ----------
  function drawCloudShadows(time) {
    const c = ctx;
    c.save();
    c.fillStyle = 'rgba(60,40,20,.07)';
    for (let i = 0; i < 4; i++) {
      const x = ((time * 0.012 + i * 900) % (WORLD.width + 800)) - 400;
      const y = 300 + i * 420 + Math.sin(time * 0.0002 + i) * 60;
      c.beginPath();
      c.ellipse(x, y, 190, 90, 0.2, 0, TAU);
      c.ellipse(x + 140, y + 30, 150, 70, -0.1, 0, TAU);
      c.ellipse(x - 130, y + 20, 120, 60, 0.15, 0, TAU);
      c.fill();
    }
    c.restore();
  }

  function drawBirds(time) {
    const c = ctx;
    c.save();
    for (let i = 0; i < 3; i++) {
      const cx = 900 + i * 700, cy = 700 + i * 350;
      const a = time * 0.00022 * (i % 2 ? 1 : -1) + i * 2.4;
      const x = cx + Math.cos(a) * 260;
      const y = cy + Math.sin(a) * 160;
      oval(c, x + 26, y + 34, 8, 3, 'rgba(40,20,8,.18)');
      const flap = Math.sin(time * 0.012 + i) * 4;
      c.strokeStyle = 'rgba(30,18,10,.8)';
      c.lineWidth = 2.2;
      c.beginPath();
      c.moveTo(x - 7, y - flap);
      c.quadraticCurveTo(x - 2, y + 2, x, y);
      c.quadraticCurveTo(x + 2, y + 2, x + 7, y - flap);
      c.stroke();
    }
    c.restore();
  }

  function drawFireflies(time) {
    const dark = getLightingState(dayCycle.hour).darkness;
    if (dark < 0.35) return;
    const c = ctx;
    c.save();
    c.globalCompositeOperation = 'screen';
    for (let i = 0; i < 22; i++) {
      const bx = pond.x - 260 + (i % 6) * 110 + Math.sin(time * 0.0006 + i * 2.2) * 40;
      const by = pond.y - 140 + Math.floor(i / 6) * 90 + Math.cos(time * 0.0008 + i) * 30;
      const blink = Math.max(0, Math.sin(time * 0.004 + i * 1.7));
      const al = blink * blink * blink * dark;
      if (al <= 0.02) continue;
      const g = c.createRadialGradient(bx, by, 0, bx, by, 9);
      g.addColorStop(0, `rgba(255,240,150,${al * 0.8})`);
      g.addColorStop(1, 'rgba(255,240,150,0)');
      c.fillStyle = g;
      c.beginPath(); c.arc(bx, by, 9, 0, TAU); c.fill();
      c.fillStyle = `rgba(255,252,200,${al})`;
      c.beginPath(); c.arc(bx, by, 1.4, 0, TAU); c.fill();
    }
    c.restore();
  }

  // ---------- minimapa ----------
  function drawMinimap() {
    const mc = document.getElementById('minimap-canvas');
    const m = mc.getContext('2d');
    const size = 182;
    m.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    m.clearRect(0, 0, size, size);
    m.save();
    m.beginPath();
    m.arc(size / 2, size / 2, size / 2 - 3, 0, TAU);
    m.clip();
    m.drawImage(minimapBake, 0, 0, minimapBake.width, minimapBake.height, 0, 0, size, size);
    const sx = size / WORLD.width, sy = size / WORLD.height;
    m.fillStyle = fireState.intensity > 0 ? '#ff6b1a' : '#6e655f';
    m.beginPath(); m.arc(campfire.x * sx, campfire.y * sy, 2.8, 0, TAU); m.fill();
    if (!player.mounted) {
      m.fillStyle = '#7a3816'; m.strokeStyle = '#ffe5b4'; m.lineWidth = 1;
      m.beginPath(); m.arc(horse.x * sx, horse.y * sy, 3.2, 0, TAU); m.fill(); m.stroke();
    }
    m.save();
    m.translate(player.x * sx, player.y * sy);
    m.rotate(player.angle);
    m.fillStyle = '#ffffff'; m.strokeStyle = '#1b0d07'; m.lineWidth = 1.4;
    m.beginPath();
    m.moveTo(6, 0); m.lineTo(-4, -4); m.lineTo(-2, 0); m.lineTo(-4, 4);
    m.closePath(); m.fill(); m.stroke();
    m.restore();
    m.fillStyle = 'rgba(38,18,9,.85)';
    m.beginPath(); m.arc(size / 2, 12, 8, 0, TAU); m.fill();
    m.fillStyle = '#ffd485'; m.font = 'bold 9px Trebuchet MS, sans-serif';
    m.textAlign = 'center'; m.textBaseline = 'middle';
    m.fillText('N', size / 2, 12.5);
    m.restore();
  }

  // ---------- menu ----------
  const menuEmbers = Array.from({ length: 42 }, (_, i) => ({
    x: (i * 73) % 1920, y: (i * 47) % 1080, r: 1.5 + (i % 4) * 0.9,
    vx: 14 + (i % 5) * 6, vy: -(12 + (i % 4) * 7), phase: i * 0.7
  }));

  function drawMenuCactus(c, x, y, scale) {
    c.save();
    c.translate(x, y);
    c.scale(scale, scale);
    c.fillStyle = '#140604';
    c.beginPath();
    c.roundRect(-8, -78, 16, 82, 8);
    c.roundRect(-27, -55, 19, 11, 5);
    c.roundRect(-27, -70, 11, 26, 5);
    c.roundRect(8, -46, 19, 11, 5);
    c.roundRect(16, -64, 11, 29, 5);
    c.fill();
    c.restore();
  }

  function drawMenuBackground(dt, time) {
    const c = menuCtx;
    const w = view.w, h = view.h;
    const sunX = w * 0.72, sunY = h * 0.42, sunR = Math.min(w, h) * 0.14;
    const sky = c.createLinearGradient(0, 0, 0, h * 0.78);
    sky.addColorStop(0, '#1e0c18');
    sky.addColorStop(0.32, '#6d2324');
    sky.addColorStop(0.66, '#d96926');
    sky.addColorStop(1, '#f7be65');
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    const sg = c.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 3.4);
    sg.addColorStop(0, 'rgba(255,244,196,.75)');
    sg.addColorStop(0.35, 'rgba(255,162,66,.32)');
    sg.addColorStop(1, 'rgba(255,120,35,0)');
    c.fillStyle = sg;
    c.beginPath(); c.arc(sunX, sunY, sunR * 3.4, 0, TAU); c.fill();
    c.fillStyle = '#fff2c2';
    c.beginPath(); c.arc(sunX, sunY, sunR, 0, TAU); c.fill();
    for (let i = 0; i < 6; i++) {
      const drift = ((time * 0.015 + i * 280) % (w + 340)) - 170;
      c.fillStyle = i % 2 === 0 ? 'rgba(62,20,24,.42)' : 'rgba(255,198,118,.24)';
      c.beginPath(); c.roundRect(drift, h * (0.16 + i * 0.068), 180 + (i % 3) * 55, 9 + (i % 2) * 5, 8); c.fill();
    }
    c.fillStyle = '#57211d';
    c.beginPath();
    c.moveTo(0, h * 0.68); c.lineTo(w * 0.22, h * 0.56); c.lineTo(w * 0.45, h * 0.65);
    c.lineTo(w * 0.68, h * 0.53); c.lineTo(w * 0.88, h * 0.61); c.lineTo(w, h * 0.57);
    c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill();
    c.fillStyle = '#36140f';
    c.beginPath();
    c.moveTo(0, h * 0.74); c.lineTo(w * 0.34, h * 0.74); c.lineTo(w * 0.39, h * 0.56);
    c.lineTo(w * 0.57, h * 0.56); c.lineTo(w * 0.62, h * 0.74); c.lineTo(w * 0.79, h * 0.74);
    c.lineTo(w * 0.83, h * 0.62); c.lineTo(w * 0.96, h * 0.62); c.lineTo(w, h * 0.72);
    c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,184,92,.45)'; c.lineWidth = 2.5;
    line(c, [[w * 0.39, h * 0.56], [w * 0.57, h * 0.56]], 'rgba(255,184,92,.45)', 2.5);
    line(c, [[w * 0.83, h * 0.62], [w * 0.96, h * 0.62]], 'rgba(255,184,92,.45)', 2.5);
    const gg = c.createLinearGradient(0, h * 0.74, 0, h);
    gg.addColorStop(0, '#240c08'); gg.addColorStop(1, '#0d0402');
    c.fillStyle = gg;
    c.fillRect(0, h * 0.74, w, h * 0.26);
    // Cavaleiro solitário cruzando a crista (cinemático)
    const rx = ((time * 0.02) % (w + 400)) - 200;
    const ry = h * 0.735;
    c.fillStyle = '#0d0402';
    c.save();
    c.translate(rx, ry);
    const step = Math.sin(time * 0.012) * 3;
    c.beginPath(); c.ellipse(0, -8, 14, 7, 0, 0, TAU); c.fill();
    c.beginPath(); c.roundRect(8, -20, 9, 8, 3); c.fill();
    c.fillRect(-12 + step, -8, 3, 10);
    c.fillRect(9 - step, -8, 3, 10);
    c.beginPath(); c.roundRect(-4, -24, 8, 12, 3); c.fill();
    c.beginPath(); c.arc(0, -27, 4, 0, TAU); c.fill();
    c.beginPath(); c.ellipse(0, -30, 7, 2, 0, 0, TAU); c.fill();
    c.restore();
    drawMenuCactus(c, w * 0.66, h * 0.77, 0.95);
    drawMenuCactus(c, w * 0.89, h * 0.79, 1.25);
    menuEmbers.forEach((em) => {
      em.x += em.vx * dt;
      em.y += (em.vy + Math.sin(time * 0.002 + em.phase) * 8) * dt;
      if (em.x > w + 12) em.x = -12;
      if (em.y < -12) em.y = h + 12;
      const fl = 0.45 + 0.45 * Math.sin(time * 0.005 + em.phase);
      c.fillStyle = `rgba(255,196,108,${fl})`;
      c.beginPath(); c.arc(em.x, em.y, em.r, 0, TAU); c.fill();
    });
  }

  // ---------- frame principal ----------
  function drawGame(time) {
    ensureBakes();
    const w = view.w, h = view.h;
    const ox = Math.max(0, (w - WORLD.width) / 2);
    const oy = Math.max(0, (h - WORLD.height) / 2);

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(Math.round(ox - camera.x), Math.round(oy - camera.y));

    ctx.drawImage(worldBake, 0, 0);
    drawCloudShadows(time);

    wetSandSpots.forEach((s) => {
      const ratio = s.life / s.maxLife;
      ctx.fillStyle = `rgba(74,46,22,${Math.min(0.58, ratio * 0.62)})`;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.rx * (0.85 + ratio * 0.15), s.ry * (0.85 + ratio * 0.15), 0, 0, TAU);
      ctx.fill();
    });

    groundDetails.forEach((d, i) => {
      if (d.type !== 'tuft') return;
      const sway = Math.sin(time * 0.002 + i) * 1.8;
      ctx.strokeStyle = '#7d6630';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - 4 + sway, d.y - 8);
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 1 + sway, d.y - 11);
      ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + 5 + sway, d.y - 7);
      ctx.stroke();
    });

    drawPond(time);

    dustParticles.forEach((p) => {
      ctx.fillStyle = `rgba(222,186,134,${p.alpha})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, TAU); ctx.fill();
    });
    waterRipples.forEach((rw) => {
      ctx.strokeStyle = `rgba(235,252,255,${rw.alpha})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(rw.x, rw.y, rw.r * 1.25, rw.r * 0.65, 0, 0, TAU); ctx.stroke();
    });
    dripDrops.forEach((d) => {
      ctx.fillStyle = 'rgba(188,240,248,.85)';
      ctx.beginPath(); ctx.ellipse(d.x, d.y, d.size * 0.62, d.size, 0, 0, TAU); ctx.fill();
    });
    if (whistleRipple) {
      ctx.strokeStyle = `rgba(255,248,220,${whistleRipple.alpha})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(whistleRipple.x, whistleRipple.y, whistleRipple.r, 0, TAU); ctx.stroke();
    }

    tumbleweeds.forEach(drawTumbleweed);
    drawBirds(time);

    const renderables = [];
    worldBuildings.forEach((b) => renderables.push({ y: b.y + b.h, d: () => drawBuilding(b, time) }));
    westernProps.forEach((p) => renderables.push({ y: p.y + (p.h ? p.h / 2 : p.r), d: () => drawProp(p, time) }));
    renderables.push({ y: campfire.y + 8, d: () => drawCampfire(time) });
    obstacles.forEach((o) => {
      if (o.kind === 'rock') renderables.push({ y: o.y + o.r * 0.65, d: () => drawRock(o) });
      else if (o.kind === 'cactus') renderables.push({ y: o.y + o.r * 0.85, d: () => drawCactus(o, time) });
    });
    renderables.push({ y: horse.y + 14, d: () => drawHorse25D(time) });
    if (!player.mounted) {
      renderables.push({
        y: player.y + 16,
        d: () => {
          drawPlayer25D(player.x, player.y, player.dir, player.walkCycle, player.moving, false, time);
          drawPrompts();
        }
      });
    }
    renderables.sort((a, b) => a.y - b.y);
    renderables.forEach((r) => r.d());

    // Cerca sul/leste dinâmica (na frente do player, correto no Y-sort)
    const pad = 28;
    ctx.fillStyle = '#7d4621';
    ctx.strokeStyle = '#2b160c';
    ctx.lineWidth = 2;
    ctx.fillRect(pad, WORLD.height - pad - 14, WORLD.width - pad * 2, 5);
    ctx.strokeRect(pad, WORLD.height - pad - 14, WORLD.width - pad * 2, 5);
    ctx.fillStyle = '#663718';
    ctx.fillRect(pad, WORLD.height - pad - 5, WORLD.width - pad * 2, 5);
    ctx.strokeRect(pad, WORLD.height - pad - 5, WORLD.width - pad * 2, 5);
    ctx.fillStyle = '#75401d';
    ctx.fillRect(WORLD.width - pad - 3, pad - 12, 6, WORLD.height - pad * 2 + 12);
    ctx.strokeRect(WORLD.width - pad - 3, pad - 12, 6, WORLD.height - pad * 2 + 12);
    for (let x = pad; x <= WORLD.width - pad; x += 64) drawFencePost(ctx, x, WORLD.height - pad);
    for (let y = pad + 64; y <= WORLD.height - pad - 64; y += 64) drawFencePost(ctx, WORLD.width - pad, y);

    ctx.restore();

    const lights = drawLighting(w, h, camera.x, camera.y, ox, oy, time);
    if (lights.length) {
      drawWarmGlow(lights, getLightingState(dayCycle.hour).darkness);
    }

    ctx.save();
    ctx.translate(Math.round(ox - camera.x), Math.round(oy - camera.y));
    drawFireflies(time);
    ctx.restore();

    drawMinimap();
  }

  window.render = { drawGame, drawMenuBackground };
})();
