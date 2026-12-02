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

function clearOfRoad(track, x, y, radius) {
  const q = track.nearest(x, y);
  return q.distance >= track.roadWidth / 2 + radius + 12;
}

function rgba(hexOrRgb, a) {
  // accept '#rrggbb'
  const h = hexOrRgb.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${a})`;
}

function softEllipse(ctx, x, y, rx, ry, angle, fillStyle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(1, ry / (rx || 1));
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawTrack(ctx, track) {
  const pts = track.points;
  const n = pts.length;
  const rw = track.roadWidth;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const vnorms = vertexNormals(pts);

  // --- kerbs: red/white striped on corners (worn) ---
  const kerbRng = makeRng(777);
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
        // base block with slight color variation
        const fade = 0.7 + kerbRng() * 0.25;
        const red = kerbRng() > 0.15 ? '#c9342a' : '#a82820';
        const white = kerbRng() > 0.15 ? '#e8d8b8' : '#d6c6a0';
        ctx.save();
        ctx.translate(px + nx * off, py + ny * off);
        ctx.rotate(Math.atan2(dy, dx));
        ctx.fillStyle = (k % 2 === 0) ? red : white;
        ctx.globalAlpha = fade;
        ctx.fillRect(-blockLen / 2, -6, blockLen + 1, 12);
        ctx.globalAlpha = 1;
        // wear: chips
        if (kerbRng() < 0.35) {
          ctx.fillStyle = 'rgba(40,35,30,0.5)';
          ctx.fillRect(-blockLen / 2 + kerbRng() * blockLen * 0.6, -5 + kerbRng() * 8, 2 + kerbRng() * 3, 2 + kerbRng() * 2);
        }
        // dirt scuff
        if (kerbRng() < 0.25) {
          ctx.fillStyle = 'rgba(90,70,40,0.35)';
          ctx.fillRect(-blockLen / 2, -6, blockLen + 1, 12);
        }
        ctx.restore();
      }
    }
  }

  // --- asphalt base ribbon ---
  ctx.lineWidth = rw;
  ctx.strokeStyle = '#342f27';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();

  // --- asphalt texture grain (coarse aggregate) ---
  const rng = makeRng(999);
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
    const steps = Math.ceil(len / 4);
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = a.x + dx * t;
      const py = a.y + dy * t;
      const dots = 5;
      for (let d = 0; d < dots; d++) {
        const lat = (rng() * 2 - 1) * (rw / 2 - 4);
        const along = (rng() - 0.5) * 3;
        const x = px + nx * lat + tx * along;
        const y = py + ny * lat + ty * along;
        const v = 38 + Math.floor(rng() * 46);
        ctx.fillStyle = `rgba(${v + 6},${v + 2},${v - 4},${0.5 + rng() * 0.3})`;
        ctx.fillRect(x, y, 1, 1);
        // coarse aggregate speckle
        if (rng() < 0.35) {
          const v2 = 70 + Math.floor(rng() * 40);
          ctx.fillStyle = `rgba(${v2},${v2 - 4},${v2 - 10},0.4)`;
          ctx.fillRect(x + 1, y, 1, 1);
        }
      }
    }
  }

  // --- fine cracks ---
  const crackRng = makeRng(2024);
  for (let c = 0; c < 38; c++) {
    const si = Math.floor(crackRng() * n);
    const a = pts[si];
    const b = pts[(si + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const t = 0.1 + crackRng() * 0.8;
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const nx = -dy / len;
    const ny = dx / len;
    const lat = (crackRng() * 2 - 1) * (rw / 3);
    let cx = px + nx * lat;
    let cy = py + ny * lat;
    ctx.strokeStyle = 'rgba(20,18,16,0.45)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    const segs = 3 + Math.floor(crackRng() * 4);
    for (let s = 0; s < segs; s++) {
      cx += (crackRng() - 0.5) * 12;
      cy += (crackRng() - 0.5) * 12;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  // --- patch repairs ---
  for (let p = 0; p < 16; p++) {
    const si = Math.floor(rng() * n);
    const a = pts[si];
    const b = pts[(si + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const t = 0.15 + rng() * 0.7;
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const nx = -dy / len;
    const ny = dx / len;
    const lat = (rng() * 2 - 1) * (rw / 3.5);
    const cx = px + nx * lat;
    const cy = py + ny * lat;
    const w = 20 + rng() * 40;
    const h = 7 + rng() * 14;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(dy, dx));
    const tone = rng();
    ctx.fillStyle = tone > 0.5 ? 'rgba(62,55,46,0.5)' : (tone > 0.25 ? 'rgba(48,42,34,0.55)' : 'rgba(78,70,58,0.45)');
    ctx.fillRect(-w / 2, -h / 2, w, h);
    // edge highlight
    ctx.strokeStyle = 'rgba(90,82,70,0.35)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  // --- oil staining ---
  const oilRng = makeRng(5150);
  for (let o = 0; o < 12; o++) {
    const si = Math.floor(oilRng() * n);
    const a = pts[si];
    const b = pts[(si + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const t = oilRng();
    const px = a.x + dx * t;
    const py = a.y + dy * t;
    const nx = -dy / len;
    const ny = dx / len;
    const lat = (oilRng() * 2 - 1) * (rw / 4);
    const cx = px + nx * lat;
    const cy = py + ny * lat;
    const r = 14 + oilRng() * 26;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(25,22,18,0.35)');
    g.addColorStop(1, 'rgba(25,22,18,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- worn racing line (dark rubber build-up) ---
  // feathered: multiple strokes
  for (let pass = 0; pass < 4; pass++) {
    const width = rw * (0.26 - pass * 0.04);
    const alpha = 0.16 - pass * 0.03;
    ctx.lineWidth = width;
    ctx.strokeStyle = `rgba(0,0,0,${alpha})`;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
    ctx.stroke();
  }
  // dark rubber along inner apex through corners
  ctx.lineWidth = rw * 0.18;
  ctx.strokeStyle = 'rgba(10,8,6,0.22)';
  for (let i = 0; i < n; i++) {
    if (!isCornerSeg(pts, i)) continue;
    const a = pts[i];
    const b = pts[(i + 1) % n];
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  // --- skid marks through corners (darker, feathered, paired tires) ---
  for (let pass = 0; pass < 3; pass++) {
    const off = (pass - 1) * 4;
    ctx.lineWidth = 7 - pass * 1.5;
    ctx.strokeStyle = `rgba(18,16,14,${0.3 - pass * 0.08})`;
    ctx.shadowColor = 'rgba(0,0,0,0.25)';
    ctx.shadowBlur = 2;
    for (let i = 0; i < n; i++) {
      if (!isCornerSeg(pts, i)) continue;
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      // two tire tracks
      for (const side of [-1, 1]) {
        const lat = side * (rw * 0.18);
        ctx.beginPath();
        ctx.moveTo(a.x + nx * (lat + off), a.y + ny * (lat + off));
        ctx.lineTo(b.x + nx * (lat + off), b.y + ny * (lat + off));
        ctx.stroke();
      }
    }
  }
  ctx.shadowBlur = 0;

  // --- white edge lines (worn) ---
  const edgeOff = rw / 2 - 6;
  for (const side of [-1, 1]) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(230,215,185,0.6)';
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

  // --- center dashed line (worn) ---
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(230,215,185,0.28)';
  ctx.setLineDash([16, 24]);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // --- finish line checkered (slightly worn) ---
  const fx = track.finishX;
  const fy = track.finishY;
  const half = track.roadWidth / 2;
  const square = 10;
  const cols = Math.ceil(track.roadWidth / square);
  const rows = 2;
  const finishRng = makeRng(4242);
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const worn = finishRng() < 0.15;
      ctx.fillStyle = (c + r) % 2 === 0 ? (worn ? '#d8c8a8' : '#ece0c4') : (worn ? '#2a2a2a' : '#1a1a1a');
      ctx.fillRect(fx - square / 2 + c * square - 4, fy - half + r * square, square, square);
    }
  }
  // scuffs
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = `rgba(60,55,45,${0.15 + finishRng() * 0.25})`;
    ctx.fillRect(fx - half + finishRng() * track.roadWidth, fy - half + finishRng() * (rows * square), 2, 2);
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

  drawGrass(ctx, seed);
  drawRunoff(ctx, seed);
  drawTrack(ctx, track);
  drawProps(ctx, track, seed);

  // baked lighting: warm late-afternoon tint + vignette
  const warm = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  warm.addColorStop(0, 'rgba(242,163,90,0.07)');
  warm.addColorStop(0.45, 'rgba(242,163,90,0.02)');
  warm.addColorStop(1, 'rgba(40,20,10,0.10)');
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  const vig = ctx.createRadialGradient(WORLD_W / 2, WORLD_H / 2, WORLD_W * 0.35, WORLD_W / 2, WORLD_H / 2, WORLD_W * 0.85);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.32)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  return canvas;
}

function drawGrass(ctx, seed) {
  const rng = makeRng((seed ^ 0xA5A5A5) >>> 0);
  ctx.fillStyle = '#1d4a2c';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // large soft blotches (multi-tone)
  const blotchColors = ['#1a3d24', '#245230', '#2e6138', '#16331e', '#3a6b45'];
  for (let i = 0; i < 26; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    const r = 110 + rng() * 260;
    const c = blotchColors[Math.floor(rng() * blotchColors.length)];
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.42;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // medium patches: dry/yellowed turf + bare earth
  const patchColors = ['#6b5a2a', '#7a6a32', '#5a4a24', '#8a7a5a', '#4a3a1e', '#3a4a28'];
  for (let i = 0; i < 70; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    const rx = 24 + rng() * 70;
    const ry = 16 + rng() * 45;
    const c = patchColors[Math.floor(rng() * patchColors.length)];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rng() * Math.PI);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  // subtle mowing stripes (non-uniform)
  let y = 0;
  while (y < WORLD_H) {
    const h = 10 + Math.floor(rng() * 9);
    const alpha = 0.025 + rng() * 0.04;
    const dark = rng() > 0.5;
    ctx.fillStyle = dark ? `rgba(0,0,0,${alpha})` : `rgba(255,255,255,${alpha * 0.6})`;
    // slight waviness via multiple rects
    const segW = 120 + Math.floor(rng() * 80);
    for (let x = 0; x < WORLD_W; x += segW) {
      const w = Math.min(segW, WORLD_W - x);
      const yy = y + Math.sin((x + y) * 0.01) * 2;
      ctx.fillRect(x, yy, w, h);
    }
    y += h;
  }

  // fine grain
  const grainCount = 95000;
  for (let i = 0; i < grainCount; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    const green = 40 + Math.floor(rng() * 90);
    const brown = rng() < 0.25;
    if (brown) {
      ctx.fillStyle = `rgba(${60 + Math.floor(rng() * 40)},${45 + Math.floor(rng() * 30)},${25 + Math.floor(rng() * 20)},${0.16 + rng() * 0.26})`;
    } else {
      ctx.fillStyle = `rgba(14,${green},${20 + Math.floor(rng() * 20)},${0.16 + rng() * 0.26})`;
    }
    ctx.fillRect(x, y, 1, 1);
  }

  // weeds / flowers
  for (let i = 0; i < 1400; i++) {
    const x = rng() * WORLD_W;
    const y = rng() * WORLD_H;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(210,190,70,0.32)' : 'rgba(230,230,210,0.22)';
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
    // base graded fill
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(p.rx, p.ry));
    g.addColorStop(0, '#8a7a5a');
    g.addColorStop(0.7, '#7a6a4a');
    g.addColorStop(1, '#6a5a3a');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // raked lines
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(50,45,35,0.25)';
    ctx.lineWidth = 0.7;
    const lineAng = 0.6;
    for (let i = -p.ry; i <= p.ry; i += 6) {
      ctx.beginPath();
      ctx.moveTo(p.x - p.rx, p.y + i);
      ctx.lineTo(p.x + p.rx, p.y + i + Math.tan(lineAng) * p.rx);
      ctx.stroke();
    }
    ctx.restore();

    // gravel speckles (dense)
    for (let i = 0; i < 9000; i++) {
      const a = rng() * Math.PI * 2;
      const r = Math.sqrt(rng());
      const x = p.x + Math.cos(a) * p.rx * r;
      const y = p.y + Math.sin(a) * p.ry * r;
      const tone = rng();
      if (tone < 0.33) ctx.fillStyle = 'rgba(50,45,38,0.55)';
      else if (tone < 0.66) ctx.fillStyle = 'rgba(120,108,88,0.45)';
      else ctx.fillStyle = 'rgba(170,158,130,0.35)';
      ctx.fillRect(x, y, 1, 1);
    }

    // graded edge where meets grass: fade band
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx + 6, p.ry + 6, 0, 0, Math.PI * 2);
    ctx.ellipse(p.x, p.y, p.rx - 2, p.ry - 2, 0, 0, Math.PI * 2);
    ctx.clip('evenodd');
    const edgeG = ctx.createRadialGradient(p.x, p.y, Math.min(p.rx, p.ry) - 4, p.x, p.y, Math.max(p.rx, p.ry) + 8);
    edgeG.addColorStop(0, 'rgba(0,0,0,0)');
    edgeG.addColorStop(1, 'rgba(30,40,25,0.35)');
    ctx.fillStyle = edgeG;
    ctx.fillRect(p.x - p.rx - 10, p.y - p.ry - 10, p.rx * 2 + 20, p.ry * 2 + 20);
    ctx.restore();
  }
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

  // draw trees (shadows point down-right: sun upper-left)
  for (const t of trees) {
    // long soft shadow
    softEllipse(ctx, t.x + t.radius * 0.9, t.y + t.radius * 1.2, t.radius * 1.7, t.radius * 0.7, 0.3, 'rgba(0,0,0,0.32)');
    // trunk
    ctx.fillStyle = '#4a2e18';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
    // canopy layers (multi-tone, darker core)
    const greens = ['#1f4a2a', '#2a5e34', '#36703f', '#23522c', '#2f6638'];
    // base large
    ctx.fillStyle = greens[0];
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.radius, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + rng() * 0.5;
      const dist = t.radius * 0.25;
      const r = t.radius * (0.72 - i * 0.06);
      ctx.fillStyle = greens[1 + (i % (greens.length - 1))];
      ctx.beginPath();
      ctx.arc(t.x + Math.cos(ang) * dist, t.y + Math.sin(ang) * dist - 2, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // darker core
    ctx.fillStyle = 'rgba(10,30,16,0.45)';
    ctx.beginPath();
    ctx.arc(t.x + 1, t.y + 1, t.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
    // lighter rim highlights (upper-left)
    ctx.fillStyle = 'rgba(120,180,110,0.35)';
    ctx.beginPath();
    ctx.arc(t.x - t.radius * 0.35, t.y - t.radius * 0.35, t.radius * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(180,220,150,0.22)';
    ctx.beginPath();
    ctx.arc(t.x - t.radius * 0.5, t.y - t.radius * 0.45, t.radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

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
    softEllipse(ctx, s.x + 5, s.y + 7, 16, 10, 0, 'rgba(0,0,0,0.32)');
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2;
      const r = i === 0 ? 0 : 7;
      const tx = s.x + Math.cos(ang) * r;
      const ty = s.y + Math.sin(ang) * r;
      ctx.fillStyle = '#151515';
      ctx.beginPath();
      ctx.arc(tx, ty, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3a3a3a';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#2a2a2a';
      ctx.beginPath();
      ctx.arc(tx, ty, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // sponsor banners along straights (fabric shading)
  const banners = [
    { x: 500, y: 965, w: 120, h: 18, text: 'SLIPSTREAM', color: '#c0392b' },
    { x: 900, y: 965, w: 120, h: 18, text: 'RIDGE GP', color: '#2c3e50' },
    { x: 1300, y: 965, w: 120, h: 18, text: 'TURBO', color: '#8e44ad' },
    { x: 600, y: 345, w: 120, h: 18, text: 'SLIPSTREAM', color: '#c0392b' },
    { x: 1000, y: 345, w: 120, h: 18, text: 'RIDGE GP', color: '#2c3e50' },
  ];
  for (const b of banners) {
    softEllipse(ctx, b.x + b.w / 2 + 4, b.y + b.h / 2 + 6, b.w / 2 + 6, b.h / 2 + 4, 0, 'rgba(0,0,0,0.3)');
    // poles
    ctx.fillStyle = '#7a7a7a';
    ctx.fillRect(b.x - 3, b.y - 4, 3, b.h + 12);
    ctx.fillRect(b.x + b.w, b.y - 4, 3, b.h + 12);
    // banner with fabric shading
    const bg = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
    bg.addColorStop(0, shadeColor(b.color, 1.15));
    bg.addColorStop(0.5, b.color);
    bg.addColorStop(1, shadeColor(b.color, 0.75));
    ctx.fillStyle = bg;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    // fabric folds
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 0.6;
    for (let f = 0; f < 5; f++) {
      const fx = b.x + (f + 1) * (b.w / 6);
      ctx.beginPath();
      ctx.moveTo(fx, b.y);
      ctx.lineTo(fx + (rng() - 0.5) * 3, b.y + b.h);
      ctx.stroke();
    }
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

  // grandstand near start straight (south side) - enhanced
  drawGrandstand(ctx, 340, 965, 380, 62);

  // spectator grandstands at 2-3 main corners
  drawCornerGrandstand(ctx, 1680, 560, 150, 180, seed ^ 1);
  drawCornerGrandstand(ctx, 860, 290, 220, 90, seed ^ 2);
  drawCornerGrandstand(ctx, 100, 760, 140, 160, seed ^ 3);

  // paddock / car parking area near start-finish
  drawPaddock(ctx, track, seed);
}

function shadeColor(hex, factor) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  let r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  let g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  let b = Math.min(255, Math.round((n & 255) * factor));
  return `rgb(${r},${g},${b})`;
}

function drawGrandstand(ctx, gx, gy, gw, gh) {
  softEllipse(ctx, gx + gw / 2 + 6, gy + gh / 2 + 8, gw / 2 + 8, gh / 2 + 6, 0, 'rgba(0,0,0,0.32)');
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
  // seats: tiny dots
  const seatRng = makeRng(909);
  const seatColors = ['#c0392b', '#2980b9', '#f1c40f', '#ecf0f1', '#27ae60', '#8e44ad'];
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < Math.floor(gw / 6); c++) {
      ctx.fillStyle = seatColors[Math.floor(seatRng() * seatColors.length)];
      ctx.fillRect(gx + 3 + c * 6, gy + r * 9 + 2, 3, 3);
    }
  }
  // roof
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(gx - 12, gy - 14, gw + 24, 16);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(gx - 12, gy - 14, gw + 24, 4);
  // roof highlight stripe
  ctx.fillStyle = 'rgba(242,163,90,0.18)';
  ctx.fillRect(gx - 12, gy - 14, gw + 24, 2);
  // supports
  ctx.fillStyle = '#2a2a2a';
  for (let x = gx + 20; x < gx + gw; x += 60) {
    ctx.fillRect(x, gy + gh, 6, 22);
  }
  // side walls
  ctx.fillStyle = '#555';
  ctx.fillRect(gx - 12, gy - 14, 8, gh + 14);
  ctx.fillRect(gx + gw + 4, gy - 14, 8, gh + 14);
  // "SLIPSTREAM" banner on roof
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(gx + gw / 2 - 60, gy - 12, 120, 12);
  ctx.fillStyle = '#f2e2c9';
  ctx.font = 'bold 8px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SLIPSTREAM', gx + gw / 2, gy - 6);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function drawCornerGrandstand(ctx, x, y, w, h, seed) {
  const rng = makeRng(seed >>> 0 || 1);
  softEllipse(ctx, x + w / 2, y + h + 6, w / 2 + 8, 10, 0, 'rgba(0,0,0,0.3)');
  // base structure
  ctx.fillStyle = '#6a6a6a';
  ctx.fillRect(x, y, w, h);
  // rows of seats (horizontal lines)
  ctx.strokeStyle = '#4a4a4a';
  ctx.lineWidth = 0.8;
  const rowH = 9;
  const rows = Math.floor(h / rowH);
  for (let r = 0; r < rows; r++) {
    ctx.beginPath();
    ctx.moveTo(x, y + r * rowH);
    ctx.lineTo(x + w, y + r * rowH);
    ctx.stroke();
  }
  // crowd: dense tiny multi-color dots
  const crowdColors = ['#c0392b', '#2980b9', '#f1c40f', '#ecf0f1', '#27ae60', '#8e44ad', '#e67e22', '#1abc9c'];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < Math.floor(w / 4); c++) {
      if (rng() < 0.15) continue;
      ctx.fillStyle = crowdColors[Math.floor(rng() * crowdColors.length)];
      ctx.fillRect(x + 2 + c * 4 + (r % 2) * 2, y + r * rowH + 2, 2, 2);
    }
  }
  // roof line
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(x - 6, y - 12, w + 12, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.fillRect(x - 6, y - 12, w + 12, 3);
  // roof accent
  ctx.fillStyle = 'rgba(242,163,90,0.15)';
  ctx.fillRect(x - 6, y - 12, w + 12, 2);
  // supports
  ctx.fillStyle = '#2a2a2a';
  for (let sx = x + 12; sx < x + w; sx += 28) {
    ctx.fillRect(sx, y + h, 4, 14);
  }
  // side walls
  ctx.fillStyle = '#555';
  ctx.fillRect(x - 6, y - 12, 6, h + 12);
  ctx.fillRect(x + w, y - 12, 6, h + 12);
}

function drawPaddock(ctx, track, seed) {
  const rng = makeRng((seed ^ 0xDEADBEEF) >>> 0);
  // paved lot
  const px = 760, py = 990, pw = 440, ph = 150;
  ctx.fillStyle = '#3a342c';
  ctx.fillRect(px, py, pw, ph);
  // asphalt grain
  for (let i = 0; i < 6000; i++) {
    const x = px + rng() * pw;
    const y = py + rng() * ph;
    const v = 45 + Math.floor(rng() * 30);
    ctx.fillStyle = `rgba(${v},${v - 3},${v - 8},0.4)`;
    ctx.fillRect(x, y, 1, 1);
  }
  // border
  ctx.strokeStyle = 'rgba(200,190,170,0.5)';
  ctx.lineWidth = 2;
  ctx.strokeRect(px, py, pw, ph);

  // pit building block
  const bx = px + 8, by = py + 8, bw = 110, bh = 46;
  softEllipse(ctx, bx + bw / 2 + 4, by + bh + 6, bw / 2 + 6, 8, 0, 'rgba(0,0,0,0.3)');
  ctx.fillStyle = '#5a5a5a';
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = '#3a3a3a';
  ctx.fillRect(bx - 4, by - 10, bw + 8, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(bx - 4, by - 10, bw + 8, 3);
  // doors
  ctx.fillStyle = '#2a2a2a';
  for (let d = 0; d < 3; d++) {
    ctx.fillRect(bx + 10 + d * 32, by + 14, 24, 30);
  }
  // sign
  ctx.fillStyle = '#c0392b';
  ctx.fillRect(bx + 20, by - 8, 70, 8);
  ctx.fillStyle = '#f2e2c9';
  ctx.font = 'bold 6px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('PIT LANE', bx + 55, by - 4);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // parking lines + parked cars
  const lotX = px + 125;
  const lotY = py + 10;
  const lotW = pw - 135;
  const lotH = ph - 20;
  // parking lines (rows)
  const rowSpacing = 26;
  const rows = Math.floor(lotH / rowSpacing);
  ctx.strokeStyle = 'rgba(230,220,195,0.7)';
  ctx.lineWidth = 1;
  for (let r = 0; r <= rows; r++) {
    const yy = lotY + r * rowSpacing;
    ctx.beginPath();
    ctx.moveTo(lotX, yy);
    ctx.lineTo(lotX + lotW, yy);
    ctx.stroke();
  }
  // vertical separators
  const colSpacing = 18;
  const cols = Math.floor(lotW / colSpacing);
  for (let c = 0; c <= cols; c++) {
    const xx = lotX + c * colSpacing;
    ctx.beginPath();
    ctx.moveTo(xx, lotY);
    ctx.lineTo(xx, lotY + lotH);
    ctx.stroke();
  }

  // parked cars: tiny top-down shapes in cells, varied colors
  const carColors = ['#ff3d7f', '#3aa6ff', '#ffd23f', '#2dd4bf', '#f97316', '#a3e635', '#ff5a3c', '#7c5cff', '#ffffff', '#888888'];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rng() < 0.12) continue;
      const cx = lotX + c * colSpacing + colSpacing / 2;
      const cy = lotY + r * rowSpacing + rowSpacing / 2;
      const color = carColors[Math.floor(rng() * carColors.length)];
      // car body
      ctx.save();
      ctx.translate(cx, cy);
      // alternate orientation by row
      if (r % 2 === 1) ctx.rotate(Math.PI);
      ctx.fillStyle = color;
      ctx.fillRect(-4, -7, 8, 14);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-3, -4, 6, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(-4, -7, 8, 2);
      ctx.restore();
    }
  }
}
