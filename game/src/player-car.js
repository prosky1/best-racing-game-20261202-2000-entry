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

export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  const def = car.def;
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 16, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  // body shape varies by type
  ctx.fillStyle = car.color;
  if (car.type === 'dart') {
    // sleek triangle-ish
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -9);
    ctx.lineTo(-8, 0);
    ctx.lineTo(-12, 9);
    ctx.closePath();
    ctx.fill();
  } else if (car.type === 'bruiser') {
    // wide rectangle
    ctx.fillRect(-14, -11, 30, 22);
  } else {
    // needle: long thin
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(-16, -6);
    ctx.lineTo(-16, 6);
    ctx.closePath();
    ctx.fill();
  }
  // cockpit
  ctx.fillStyle = 'rgba(10,10,10,0.7)';
  ctx.fillRect(-4, -3, 8, 6);
  // outline
  ctx.strokeStyle = 'rgba(255,255,255,0.6)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-2, -2, 6, 4);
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