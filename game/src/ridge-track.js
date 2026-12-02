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
  // fix last cum to total (already)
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
    // left normal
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

export function drawTrack(ctx, track) {
  const pts = track.points;
  const n = pts.length;
  // kerb strip (outer)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = track.roadWidth + 16;
  ctx.setLineDash([12, 12]);
  ctx.strokeStyle = '#d98a2b';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // asphalt
  ctx.lineWidth = track.roadWidth;
  ctx.strokeStyle = '#3a342c';
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();
  // center dashed line
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(242,226,201,0.35)';
  ctx.setLineDash([18, 22]);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < n; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);
  // finish line checkered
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
  // compute bounds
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