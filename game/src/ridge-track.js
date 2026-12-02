// The kidney-shaped ridge circuit: geometry, nearest-point queries, and drawing.
export const TRACK_POINTS = [
  { x: 250, y: 900 },
  { x: 450, y: 900 },
  { x: 650, y: 900 },
  { x: 850, y: 900 },
  { x: 1050, y: 900 },
  { x: 1250, y: 900 },
  { x: 1400, y: 900 },
  { x: 1500, y: 850 },
  { x: 1560, y: 760 },
  { x: 1580, y: 650 },
  { x: 1560, y: 540 },
  { x: 1500, y: 460 },
  { x: 1400, y: 430 },
  { x: 1250, y: 450 },
  { x: 1120, y: 480 },
  { x: 980, y: 440 },
  { x: 840, y: 480 },
  { x: 700, y: 440 },
  { x: 560, y: 480 },
  { x: 420, y: 520 },
  { x: 320, y: 620 },
  { x: 260, y: 720 },
  { x: 240, y: 820 },
];

export const WORLD_W = 2000;
export const WORLD_H = 1200;

function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const segLen = new Array(n);
  const cum = new Array(n + 1);
  cum[0] = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    segLen[i] = Math.hypot(b.x - a.x, b.y - a.y);
    cum[i + 1] = cum[i] + segLen[i];
  }
  const total = cum[n];
  const track = {
    points: pts,
    n,
    segLen,
    cum,
    totalLength: total,
    roadWidth: 96,
    finishX: 350,
    finishY: 900,
  };

  track.nearest = function (px, py) {
    let bestD = Infinity;
    let bestI = 0;
    let bestT = 0;
    let bestProj = pts[0];
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const vx = b.x - a.x;
      const vy = b.y - a.y;
      const sl = segLen[i];
      let t = ((px - a.x) * vx + (py - a.y) * vy) / (sl * sl || 1);
      if (t < 0) t = 0;
      if (t > 1) t = 1;
      const proj = { x: a.x + vx * t, y: a.y + vy * t };
      const d = Math.hypot(px - proj.x, py - proj.y);
      if (d < bestD) {
        bestD = d;
        bestI = i;
        bestT = t;
        bestProj = proj;
      }
    }
    const a = pts[bestI];
    const b = pts[(bestI + 1) % n];
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const sl = segLen[bestI];
    const tx = vx / (sl || 1);
    const ty = vy / (sl || 1);
    const nx = -ty;
    const ny = tx;
    const lateral = (px - bestProj.x) * nx + (py - bestProj.y) * ny;
    const distAlong = cum[bestI] + bestT * sl;
    return { index: bestI, point: bestProj, tangent: { x: tx, y: ty }, normal: { x: nx, y: ny }, lateral, distAlong, distance: bestD };
  };

  track.isOnRoad = function (px, py) {
    const q = track.nearest(px, py);
    return Math.abs(q.lateral) <= track.roadWidth / 2;
  };

  return track;
}

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

function vertexNormals(pts) {
  const n = pts.length;
  const normals = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const s1x = cur.x - prev.x;
    const s1y = cur.y - prev.y;
    const l1 = Math.hypot(s1x, s1y) || 1;
    const s2x = next.x - cur.x;
    const s2y = next.y - cur.y;
    const l2 = Math.hypot(s2x, s2y) || 1;
    const n1x = -s1y / l1;
    const n1y = s1x / l1;
    const n2x = -s2y / l2;
    const n2y = s2x / l2;
    let nx = n1x + n2x;
    let ny = n1y + n2y;
    const ln = Math.hypot(nx, ny);
    if (ln < 1e-6) { nx = n2x; ny = n2y; }
    else { nx /= ln; ny /= ln; }
    normals.push({ x: nx, y: ny });
  }
  return normals;
}

function segAngle(pts, i) {
  const a = pts[i];
  const b = pts[(i + 1) % pts.length];
  return Math.atan2(b.y - a.y, b.x - a.x);
}

function isCornerSeg(pts, i) {
  const a1 = segAngle(pts, (i - 1 + pts.length) % pts.length);
  const a2 = segAngle(pts, i);
  const a3 = segAngle(pts, (i + 1) % pts.length);
  const c1 = Math.abs(angleDiff(a2, a1));
  const c2 = Math.abs(angleDiff(a3, a2));
  return c1 > 0.12 || c2 > 0.12;
}

export function drawTrack(ctx, track) {
  const pts = track.points;
  const n = pts.length;
  const rw = track.roadWidth;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const vnorms = vertexNormals(pts);

  // --- kerbs: red/white striped on corners ---
  for (let i = 0; i < n; i++) {
    if (!isCornerSeg(pts, i)) continue;
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;
    const blockLen = 14;
    const blocks = Math.ceil(len / blockLen);
    for (let side = -1; side <= 1; side += 2) {
      for (let k = 0; k < blocks; k++) {
        const t0 = (k * blockLen) / len;
        const t1 = Math.min(1, ((k + 1) * blockLen) / len);
        const t = (t0 + t1) / 2;
        const px = a.x + dx * t;
        const py = a.y + dy * t;
        const off = side * (rw / 2 + 5);
        ctx.save();
        ctx.translate(px + nx * off, py + ny * off);
        ctx.rotate(Math.atan2(dy, dx));
        ctx.fillStyle = (k % 2 === 0) ? '#d63a2f' : '#f2e2c9';
        ctx.fillRect(-blockLen / 2, -6, blockLen + 1, 12);
        ctx.restore();
      }
    }
  }

  // --- asphalt base ribbon ---
  ctx.lineWidth = rw;
  ctx.strokeStyle = '#3a342c';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();

  // --- asphalt texture grain + patches ---
  const rng = makeRng(999);
  // grain dots
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;
    const steps = Math.ceil(len / 6);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = a.x + dx * t;
      const py = a.y + dy * t;
      const dots = 3;
      for (let d = 0; d < dots; d++) {
        const lat = (rng() * 2 - 1) * (rw / 2 - 5);
        const along = (rng() - 0.5) * 4;
        const x = px + nx * lat + tx * along;
        const y = py + ny * lat + ty * along;
        const v = 40 + Math.floor(rng() * 35);
        ctx.fillStyle = `rgba(${v + 10},${v},${v - 8},0.55)`;
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  // patch repairs
  for (let p = 0; p < 10; p++) {
    const si = Math.floor(rng() * n);
    const a = pts[si];
    const b = pts[(si + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const t = 0.2 + rng() * 0.6;
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const nx = -dy / len;
    const ny = dx / len;
    const lat = (rng() * 2 - 1) * (rw / 4);
    const cx = px + nx * lat;
    const cy = py + ny * lat;
    const w = 24 + rng() * 30;
    const h = 8 + rng() * 10;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(dy, dx));
    ctx.fillStyle = rng() > 0.5 ? 'rgba(70,62,52,0.35)' : 'rgba(45,40,34,0.4)';
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  // --- worn racing line (dark rubber) ---
  ctx.lineWidth = rw * 0.22;
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();

  // --- skid marks through corners ---
  ctx.lineWidth = 9;
  ctx.strokeStyle = 'rgba(20,18,16,0.32)';
  for (let i = 0; i < n; i++) {
    if (!isCornerSeg(pts, i)) continue;
    const a = pts[i];
    const b = pts[(i + 1) % n];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // --- white edge lines ---
  const edgeOff = rw / 2 - 6;
  for (const side of [-1, 1]) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(242,226,201,0.75)';
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const p = pts[i];
      const vn = vnorms[i];
      const x = p.x + vn.x * side * edgeOff;
      const y = p.y + vn.y * side * edgeOff;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // --- center dashed line ---
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(242,226,201,0.3)';
  ctx.setLineDash([18, 22]);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // --- finish line checkered ---
  const fx = track.finishX;
  const fy = track.finishY;
  const half = track.roadWidth / 2;
  const square = 10;
  const cols = Math.ceil(track.roadWidth / square);
  const rows = 2;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      ctx.fillStyle = (c + r) % 2 === 0 ? '#f2e2c9' : '#1a1a1a';
      ctx.fillRect(fx - square / 2 + c * square - 4, fy - half + r * square, square, square);
    }
  }

  ctx.restore();
}

export function drawMinimap(ctx, track, cars, x, y, size) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of track.points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const scale = Math.min((size - 12) / w, (size - 12) / h);
  const ox = x + size / 2 - (minX + maxX) / 2 * scale;
  const oy = y + size / 2 - (minY + maxY) / 2 * scale;
  ctx.save();
  ctx.fillStyle = 'rgba(10,20,18,0.7)';
  ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = 'rgba(242,226,201,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, size, size);
  ctx.beginPath();
  const pts = track.points;
  ctx.moveTo(ox + pts[0].x * scale, oy + pts[0].y * scale);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(ox + pts[i].x * scale, oy + pts[i].y * scale);
  ctx.closePath();
  ctx.strokeStyle = '#f2e2c9';
  ctx.lineWidth = 2;
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function createEnvironmentCanvas(track, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = WORLD_W;
  canvas.height = WORLD_H;
  const ctx = canvas.getContext('2d');

  // grass
  drawGrass(ctx, seed);
  // run-off aprons
  drawRunoff(ctx, seed);
  // track
  drawTrack(ctx, track);
  // props
  drawProps(ctx, track, seed);

  return canvas;
}

function drawGrass(ctx, seed) {
  const rng = makeRng((seed ^ 0xA5A5A5) >>> 0);
  ctx.fillStyle = '#2a5a3a';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // mowing rows
  const rowH = 16;
  for (let y = 0; y < WORLD_H; y += rowH) {
    ctx.fillStyle = (Math.floor(y / rowH) % 2 === 0) ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.022)';
    ctx.fillRect(0, y, WORLD_W, rowH);
  }

  // patches
  for (let i = 0; i < 45; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    const r = 50 + rng() * 130;
    const g = rng() > 0.5 ? '#234d2f' : '#336b45';
    const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, g);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // fine grain
  const grainCount = 70000;
  for (let i = 0; i < grainCount; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    const green = 70 + Math.floor(rng() * 70);
    ctx.fillStyle = `rgba(18,${green},28,${0.18 + rng() * 0.28})`;
    ctx.fillRect(x, y, 1, 1);
  }

  // weeds/flowers
  for (let i = 0; i < 900; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(200,180,60,0.3)' : 'rgba(220,220,200,0.22)';
    ctx.fillRect(x, y, 1, 1);
  }
}

function drawRunoff(ctx, seed) {
  const rng = makeRng((seed ^ 0xBEEFBEEF) >>> 0);
  const patches = [
    { x: 1650, y: 650, rx: 110, ry: 180 },
    { x: 200, y: 780, rx: 90, ry: 160 },
    { x: 900, y: 360, rx: 220, ry: 70 },
  ];
  for (const p of patches) {
    ctx.fillStyle = '#8a7a5a';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // gravel speckle
    for (let i = 0; i < 2200; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng());
      const x = p.x + Math.cos(a) * p.rx * r;
      const y = p.y + Math.sin(a) * p.ry * r;
      ctx.fillStyle = rng() > 0.5 ? 'rgba(60,55,45,0.5)' : 'rgba(130,120,95,0.4)';
      ctx.fillRect(x, y, 1, 1);
    }
  }
}

function clearOfRoad(track, x, y, radius) {
  const q = track.nearest(x, y);
  return q.distance >= track.roadWidth / 2 + radius + 12;
}

function drawProps(ctx, track, seed) {
  const rng = makeRng((seed ^ 0xC0FFEE12) >>> 0);

  // tree clusters
  const clusters = [
    { cx: 800, cy: 700, n: 6, spread: 60 },
    { cx: 1000, cy: 620, n: 5, spread: 50 },
    { cx: 600, cy: 760, n: 4, spread: 45 },
    { cx: 200, cy: 500, n: 5, spread: 50 },
    { cx: 1650, cy: 650, n: 6, spread: 60 },
    { cx: 900, cy: 300, n: 7, spread: 70 },
    { cx: 1100, cy: 1000, n: 5, spread: 60 },
  ];
  const trees = [];
  for (const cl of clusters) {
    for (let i = 0; i < cl.n; i++) {
      let placed = false;
      for (let attempt = 0; attempt < 25; attempt++) {
        const ang = rng() * Math.PI * 2;
        const dist = rng() * cl.spread;
        const x = cl.cx + Math.cos(ang) * dist;
        const y = cl.cy + Math.sin(ang) * dist;
        const radius = 16 + rng() * 10;
        if (x < 20 || x > WORLD_W - 20 || y < 20 || y > WORLD_H - 20) continue;
        if (!clearOfRoad(track, x, y, radius)) continue;
        if (trees.some((t) => Math.hypot(t.x - x, t.y - y) < t.radius + radius + 6)) continue;
        trees.push({ x, y, radius });
        placed = true;
        break;
      }
    }
  }

  // draw trees
  for (const t of trees) {
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.ellipse(t.x + 6, t.y + 8, t.radius * 0.9, t.radius * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // trunk
    ctx.fillStyle = '#5a3a20';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
    // canopy layers
    const greens = ['#2f6b3a', '#3a7a45', '#275a30'];
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.arc(t.x + (i - 1) * 1.5, t.y - (i - 1) * 2, t.radius * (1 - i * 0.12), 0, Math.PI * 2);
      ctx.fill();
    }
    // highlight
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.arc(t.x - t.radius * 0.3, t.y - t.radius * 0.3, t.radius * 0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  // grandstand near start straight (south side)
  drawGrandstand(ctx);

  // tire stacks at corner apexes
  const apexes = [{ x: 1580, y: 650 }, { x: 240, y: 820 }, { x: 980, y: 440 }];
  const stacks = [];
  for (const ap of apexes) {
    for (let attempt = 0; attempt < 30; attempt++) {
      const ang = rng() * Math.PI * 2;
      const dist = 55 + rng() * 45;
      const x = ap.x + Math.cos(ang) * dist;
      const y = ap.y + Math.sin(ang) * dist;
      if (x < 20 || x > WORLD_W - 20 || y < 20 || y > WORLD_H - 20) continue;
      if (!clearOfRoad(track, x, y, 14)) continue;
      stacks.push({ x, y });
      break;
    }
  }
  for (const s of stacks) {
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(s.x + 5, s.y + 7, 16, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // tires
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const r = i === 0 ? 0 : 7;
      const tx = s.x + Math.cos(ang) * r;
      const ty = s.y + Math.sin(ang) * r;
      ctx.fillStyle = '#1a1a1a';
      ctx.beginPath();
      ctx.arc(tx, ty, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#444';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#2a2a2a';
      ctx.beginPath();
      ctx.arc(tx, ty, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // sponsor banners along straights
  const banners = [
    { x: 500, y: 965, w: 120, h: 18, text: 'SLIPSTREAM', color: '#c0392b' },
    { x: 900, y: 965, w: 120, h: 18, text: 'RIDGE GP', color: '#2c3e50' },
    { x: 1300, y: 965, w: 120, h: 18, text: 'TURBO', color: '#8e44ad' },
    { x: 600, y: 345, w: 120, h: 18, text: 'SLIPSTREAM', color: '#c0392b' },
    { x: 1000, y: 345, w: 120, h: 18, text: 'RIDGE GP', color: '#2c3e50' },
  ];
  for (const b of banners) {
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(b.x + 4, b.y + 6, b.w, b.h);
    // poles
    ctx.fillStyle = '#888';
    ctx.fillRect(b.x - 3, b.y - 4, 3, b.h + 12);
    ctx.fillRect(b.x + b.w, b.y - 4, 3, b.h + 12);
    // banner
    ctx.fillStyle = b.color;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    ctx.fillStyle = '#f2e2c9';
    ctx.font = 'bold 9px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.text, b.x + b.w / 2, b.y + b.h / 2);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
}

function drawGrandstand(ctx) {
  const gx = 340, gy = 965, gw = 380, gh = 62;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.fillRect(gx + 6, gy + 8, gw, gh);
  // base
  ctx.fillStyle = '#6b6b6b';
  ctx.fillRect(gx, gy, gw, gh);
  // rows
  ctx.strokeStyle = '#4a4a4a';
  ctx.lineWidth = 1;
  for (let r = 0; r < 7; r++) {
    ctx.beginPath();
    ctx.moveTo(gx, gy + r * 9);
    ctx.lineTo(gx + gw, gy + r * 9);
    ctx.stroke();
  }
  // roof
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(gx - 12, gy - 14, gw + 24, 16);
  // roof highlight
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(gx - 12, gy - 14, gw + 24, 4);
  // supports
  ctx.fillStyle = '#2a2a2a';
  for (let x = gx + 20; x < gx + gw; x += 60) {
    ctx.fillRect(x, gy + gh, 6, 22);
  }
  // side walls
  ctx.fillStyle = '#555';
  ctx.fillRect(gx - 12, gy - 14, 8, gh + 14);
  ctx.fillRect(gx + gw + 4, gy - 14, 8, gh + 14);
}