import { CAR_TYPES, KM_H_FACTOR, DRAFT_BOOST } from './config.js';
import { createTrack } from './ridge-track.js';

export function createCar(id, type, color, isPlayer) {
  const def = CAR_TYPES[type];
  return {
    id,
    type,
    isPlayer,
    color,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    lap: 0,
    lapStartTime: 0,
    bestLap: 0,
    finished: false,
    finishTime: 0,
    trackDist: 0,
    _prevX: 0,
    _prevDist: 0,
    progress: 0,
    draft: false,
    draftTimer: 0,
    smoke: 0,
    spark: 0,
    scrapeCooldown: 0,
    def,
  };
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function updateCar(car, input, dt, track, particles) {
  const def = car.def;
  const topSpeed = def.topSpeed * (car.draft ? DRAFT_BOOST : 1);
  // throttle input: 1 accel, -1 brake/reverse
  const thr = input.throttle || 0;
  const steer = input.steer || 0;
  const hb = !!input.handbrake;

  if (thr > 0) car.speed += def.accel * (car.draft ? 1.1 : 1) * dt;
  else if (thr < 0) {
    if (car.speed > 0) car.speed -= def.brake * dt;
    else car.speed -= def.accel * 0.6 * dt; // reverse
  }
  if (hb) car.speed -= def.brake * 0.9 * dt;

  // drag
  car.speed *= Math.exp(-0.5 * dt);
  if (car.speed > topSpeed) car.speed = topSpeed;
  if (car.speed < -def.reverse) car.speed = -def.reverse;

  const grip = hb ? 0.32 : def.grip;
  const turnScale = Math.min(1, Math.abs(car.speed) / 60);
  const turnRate = def.turnRate * grip * turnScale * (car.speed >= 0 ? 1 : -0.5);
  car.angle += steer * turnRate * dt;

  car._prevX = car.x;
  car.x += Math.cos(car.angle) * car.speed * dt;
  car.y += Math.sin(car.angle) * car.speed * dt;

  const q = track.nearest(car.x, car.y);
  const half = track.roadWidth / 2;
  const absLat = Math.abs(q.lateral);
  // grass
  if (absLat > half) {
    const factor = Math.pow(0.985, dt * 60);
    car.speed *= factor;
    // gentle pull toward road
    const pull = (absLat - half) * 0.02;
    car.x -= q.normal.x * Math.sign(q.lateral) * pull * dt * 60 * 0.5;
    car.y -= q.normal.y * Math.sign(q.lateral) * pull * dt * 60 * 0.5;
  }
  // kerb scrape
  car.scrapeCooldown = Math.max(0, car.scrapeCooldown - dt);
  const kerbBand = absLat - half;
  if (kerbBand > -6 && kerbBand < 10 && car.scrapeCooldown <= 0) {
    car.scrapeCooldown = 0.25;
    car.spark = 0.35;
    const loss = Math.pow(def.scrapeLoss, dt * 60);
    car.speed *= loss;
    // sparks
    for (let i = 0; i < 6; i++) {
      particles.push({ kind: 'spark', x: car.x, y: car.y, vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, life: 0.4 });
    }
  }
  // smoke
  if (hb && Math.abs(car.speed) > 60) {
    car.smoke = 0.5;
  } else {
    car.smoke = Math.max(0, car.smoke - dt);
  }
  if (car.smoke > 0) {
    particles.push({ kind: 'smoke', x: car.x - Math.cos(car.angle) * 12, y: car.y - Math.sin(car.angle) * 12, vx: -Math.cos(car.angle) * 20, vy: -Math.sin(car.angle) * 20, life: 0.6, size: 4 });
  }
  // draft timer visual
  if (car.draft) car.draftTimer = 0.2;
  else car.draftTimer = Math.max(0, car.draftTimer - dt);

  car.trackDist = q.distAlong;
}

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function luminance(hex) {
  const c = hexToRgb(hex);
  return (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
}

// Shared detailed top-down racing car renderer.
export function drawRacingCar(ctx, type, color, scale = 1) {
  const s = scale;
  const light = luminance(color) > 0.55;
  const stripeColor = light ? 'rgba(30,30,30,0.85)' : 'rgba(255,255,255,0.85)';
  const shadeColor = 'rgba(0,0,0,0.22)';

  // metrics per type
  let noseX, tailX, halfW;
  if (type === 'dart') { noseX = 19 * s; tailX = -19 * s; halfW = 9 * s; }
  else if (type === 'bruiser') { noseX = 17 * s; tailX = -17 * s; halfW = 13 * s; }
  else { noseX = 23 * s; tailX = -23 * s; halfW = 6 * s; }

  // --- shadow (soft diffuse contact shadow, same shape) ---
  ctx.save();
  ctx.translate(6 * s, 8 * s);
  ctx.rotate(0.18);
  const shRx = Math.abs(noseX - tailX) * 0.5 * 1.15;
  const shRy = halfW * 1.05;
  ctx.scale(1, shRy / shRx);
  const shGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, shRx);
  shGrad.addColorStop(0, 'rgba(0,0,0,0.30)');
  shGrad.addColorStop(0.55, 'rgba(0,0,0,0.14)');
  shGrad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = shGrad;
  ctx.beginPath();
  ctx.arc(0, 0, shRx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // --- wheels (tucked under body, drawn first) ---
  const wheelColor = '#151515';
  const rimColor = '#8a8a8a';
  let wheelPositions;
  if (type === 'dart') {
    wheelPositions = [
      { x: 8 * s, y: -halfW + 1 * s, w: 4 * s, h: 6 * s },
      { x: 8 * s, y: halfW - 7 * s, w: 4 * s, h: 6 * s },
      { x: -10 * s, y: -halfW + 1 * s, w: 4 * s, h: 6 * s },
      { x: -10 * s, y: halfW - 7 * s, w: 4 * s, h: 6 * s },
    ];
  } else if (type === 'bruiser') {
    wheelPositions = [
      { x: 7 * s, y: -halfW + 1 * s, w: 5 * s, h: 7 * s },
      { x: 7 * s, y: halfW - 8 * s, w: 5 * s, h: 7 * s },
      { x: -9 * s, y: -halfW + 1 * s, w: 5 * s, h: 7 * s },
      { x: -9 * s, y: halfW - 8 * s, w: 5 * s, h: 7 * s },
    ];
  } else {
    wheelPositions = [
      { x: 10 * s, y: -halfW + 0.5 * s, w: 4 * s, h: 5 * s },
      { x: 10 * s, y: halfW - 5.5 * s, w: 4 * s, h: 5 * s },
      { x: -12 * s, y: -halfW + 0.5 * s, w: 4 * s, h: 5 * s },
      { x: -12 * s, y: halfW - 5.5 * s, w: 4 * s, h: 5 * s },
    ];
  }
  for (const w of wheelPositions) {
    ctx.fillStyle = wheelColor;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(w.x, w.y, w.w, w.h, 1.5 * s);
    else ctx.rect(w.x, w.y, w.w, w.h);
    ctx.fill();
    // rim
    ctx.fillStyle = rimColor;
    ctx.beginPath();
    ctx.arc(w.x + w.w / 2, w.y + w.h / 2, Math.min(w.w, w.h) * 0.22, 0, Math.PI * 2);
    ctx.fill();
  }

  // --- body path ---
  function bodyPath() {
    ctx.beginPath();
    if (type === 'dart') {
      ctx.moveTo(noseX, 0);
      ctx.bezierCurveTo(14 * s, -1 * s, 10 * s, -5 * s, 6 * s, -8 * s);
      ctx.bezierCurveTo(0 * s, -9 * s, -6 * s, -7 * s, -10 * s, -7 * s);
      ctx.bezierCurveTo(-14 * s, -6 * s, -17 * s, -3 * s, tailX, 0);
      ctx.bezierCurveTo(-17 * s, 3 * s, -14 * s, 6 * s, -10 * s, 7 * s);
      ctx.bezierCurveTo(-6 * s, 7 * s, 0 * s, 9 * s, 6 * s, 8 * s);
      ctx.bezierCurveTo(10 * s, 5 * s, 14 * s, 1 * s, noseX, 0);
    } else if (type === 'bruiser') {
      ctx.moveTo(noseX, 0);
      ctx.bezierCurveTo(15 * s, -2 * s, 13 * s, -6 * s, 10 * s, -9 * s);
      ctx.bezierCurveTo(4 * s, -12 * s, -4 * s, -12 * s, -10 * s, -10 * s);
      ctx.bezierCurveTo(-14 * s, -9 * s, -17 * s, -5 * s, tailX, 0);
      ctx.bezierCurveTo(-17 * s, 5 * s, -14 * s, 9 * s, -10 * s, 10 * s);
      ctx.bezierCurveTo(-4 * s, 12 * s, 4 * s, 12 * s, 10 * s, 9 * s);
      ctx.bezierCurveTo(13 * s, 6 * s, 15 * s, 2 * s, noseX, 0);
    } else {
      ctx.moveTo(noseX, 0);
      ctx.bezierCurveTo(18 * s, -1 * s, 12 * s, -3 * s, 6 * s, -5 * s);
      ctx.bezierCurveTo(0 * s, -6 * s, -12 * s, -4 * s, -18 * s, -3 * s);
      ctx.bezierCurveTo(-22 * s, -2 * s, -23 * s, -1 * s, tailX, 0);
      ctx.bezierCurveTo(-23 * s, 1 * s, -22 * s, 2 * s, -18 * s, 3 * s);
      ctx.bezierCurveTo(-12 * s, 4 * s, 0 * s, 6 * s, 6 * s, 5 * s);
      ctx.bezierCurveTo(12 * s, 3 * s, 18 * s, 1 * s, noseX, 0);
    }
    ctx.closePath();
  }

  // body fill
  bodyPath();
  ctx.fillStyle = color;
  ctx.fill();

  // shading band along one side (right side)
  ctx.save();
  bodyPath();
  ctx.clip();
  ctx.fillStyle = shadeColor;
  ctx.fillRect(tailX, 0, noseX - tailX, halfW + 4 * s);
  ctx.restore();

  // racing stripes (clipped to body)
  ctx.save();
  bodyPath();
  ctx.clip();
  if (type === 'dart') {
    // two white stripes
    ctx.fillStyle = stripeColor;
    const stripeW = 1.6 * s;
    const gap = 1.4 * s;
    ctx.fillRect(tailX + 2 * s, -gap - stripeW, (noseX - tailX) - 4 * s, stripeW);
    ctx.fillRect(tailX + 2 * s, gap, (noseX - tailX) - 4 * s, stripeW);
  } else if (type === 'bruiser') {
    // single wide central stripe
    ctx.fillStyle = stripeColor;
    const stripeW = 4 * s;
    ctx.fillRect(tailX + 2 * s, -stripeW / 2, (noseX - tailX) - 4 * s, stripeW);
  } else {
    // minimal thin stripe
    ctx.fillStyle = stripeColor;
    const stripeW = 1 * s;
    ctx.fillRect(tailX + 3 * s, -stripeW / 2, (noseX - tailX) - 6 * s, stripeW);
  }
  ctx.restore();

  // body outline
  bodyPath();
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 1.2 * s;
  ctx.stroke();

  // hood/bonnet lines at front
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1 * s;
  if (type === 'dart') {
    ctx.beginPath();
    ctx.moveTo(noseX - 2 * s, 0);
    ctx.lineTo(6 * s, -7 * s);
    ctx.moveTo(noseX - 2 * s, 0);
    ctx.lineTo(6 * s, 7 * s);
    ctx.stroke();
  } else if (type === 'bruiser') {
    ctx.beginPath();
    ctx.moveTo(noseX - 2 * s, -3 * s);
    ctx.lineTo(4 * s, -9 * s);
    ctx.moveTo(noseX - 2 * s, 3 * s);
    ctx.lineTo(4 * s, 9 * s);
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(noseX - 2 * s, 0);
    ctx.lineTo(8 * s, -4 * s);
    ctx.moveTo(noseX - 2 * s, 0);
    ctx.lineTo(8 * s, 4 * s);
    ctx.stroke();
  }

  // roof panel + glass areas
  const glassColor = '#1a2233';
  const glassStroke = 'rgba(0,0,0,0.6)';
  // front windshield
  ctx.fillStyle = glassColor;
  ctx.strokeStyle = glassStroke;
  ctx.lineWidth = 1 * s;
  let wsX, wsW, wsH, rwX, rwW, rwH;
  if (type === 'dart') { wsX = 5 * s; wsW = 7 * s; wsH = 8 * s; rwX = -9 * s; rwW = 5 * s; rwH = 7 * s; }
  else if (type === 'bruiser') { wsX = 4 * s; wsW = 6 * s; wsH = 11 * s; rwX = -8 * s; rwW = 5 * s; rwH = 10 * s; }
  else { wsX = 6 * s; wsW = 8 * s; wsH = 5 * s; rwX = -10 * s; rwW = 6 * s; rwH = 4 * s; }
  // front windshield rounded rect
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(wsX - wsW / 2, -wsH / 2, wsW, wsH, 2 * s);
  else ctx.rect(wsX - wsW / 2, -wsH / 2, wsW, wsH);
  ctx.fill();
  ctx.stroke();
  // rear window
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(rwX - rwW / 2, -rwH / 2, rwW, rwH, 2 * s);
  else ctx.rect(rwX - rwW / 2, -rwH / 2, rwW, rwH);
  ctx.fill();
  ctx.stroke();

  // roof panel between glass (body colored, subtle)
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  const roofLeft = rwX + rwW / 2;
  const roofRight = wsX - wsW / 2;
  ctx.fillRect(roofLeft, -halfW * 0.45, roofRight - roofLeft, halfW * 0.9);

  // side mirrors at A-pillars
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 0.8 * s;
  const mirrorX = wsX;
  const mirrorY = halfW + 1 * s;
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(mirrorX - 1.5 * s, sign * mirrorY - 1.2 * s, 3 * s, 2.4 * s, 0.8 * s);
    else ctx.rect(mirrorX - 1.5 * s, sign * mirrorY - 1.2 * s, 3 * s, 2.4 * s);
    ctx.fill();
    ctx.stroke();
  }

  // headlights at front corners
  ctx.fillStyle = 'rgba(255,245,200,0.95)';
  const hlX = noseX - 4 * s;
  const hlY = halfW * 0.55;
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(hlX, sign * hlY, 1.6 * s, 1.0 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // taillights at rear
  ctx.fillStyle = '#ff3333';
  const tlX = tailX + 2 * s;
  const tlY = halfW * 0.55;
  for (const sign of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(tlX, sign * tlY, 1.4 * s, 0.9 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // trunk line
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 1 * s;
  ctx.beginPath();
  ctx.moveTo(tailX + 3 * s, -halfW * 0.5);
  ctx.lineTo(tailX + 3 * s, halfW * 0.5);
  ctx.stroke();

  // rear wing for bruiser
  if (type === 'bruiser') {
    ctx.fillStyle = '#2a2a2a';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1 * s;
    const wingX = tailX - 1 * s;
    const wingW = halfW * 2 + 6 * s;
    ctx.fillRect(wingX - 2 * s, -wingW / 2, 4 * s, wingW);
    ctx.strokeRect(wingX - 2 * s, -wingW / 2, 4 * s, wingW);
    // end plates
    ctx.fillRect(wingX - 3 * s, -wingW / 2 - 1 * s, 2 * s, 3 * s);
    ctx.fillRect(wingX - 3 * s, wingW / 2 - 2 * s, 2 * s, 3 * s);
    // struts
    ctx.strokeStyle = '#444';
    ctx.beginPath();
    ctx.moveTo(wingX, -4 * s);
    ctx.lineTo(tailX + 2 * s, -4 * s);
    ctx.moveTo(wingX, 4 * s);
    ctx.lineTo(tailX + 2 * s, 4 * s);
    ctx.stroke();
  } else if (type === 'dart') {
    // small spoiler
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(tailX - 1 * s, -halfW * 0.6, 2.5 * s, halfW * 1.2);
  } else {
    // needle tiny spoiler
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(tailX - 1 * s, -halfW * 0.5, 2 * s, halfW);
  }

  // number roundel on bruiser hood
  if (type === 'bruiser') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.arc(6 * s, 0, 4 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.stroke();
    ctx.fillStyle = '#1a1a1a';
    ctx.font = `bold ${Math.round(6 * s)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('7', 6 * s, 0.5 * s);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
  }
}

export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  drawRacingCar(ctx, car.type, car.color, 1);
  ctx.restore();
  // draft streaks
  if (car.draftTimer > 0) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, car.draftTimer / 0.2) * 0.7;
    ctx.strokeStyle = '#f2e2c9';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const off = (i - 1.5) * 6;
      const nx = -Math.sin(car.angle);
      const ny = Math.cos(car.angle);
      ctx.beginPath();
      ctx.moveTo(car.x - Math.cos(car.angle) * 20 + nx * off, car.y - Math.sin(car.angle) * 20 + ny * off);
      ctx.lineTo(car.x - Math.cos(car.angle) * 45 + nx * off, car.y - Math.sin(car.angle) * 45 + ny * off);
      ctx.stroke();
    }
    ctx.restore();
  }
}