import { CAR_TYPES } from './config.js';

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export function aiInput(car, track, player, race) {
  const def = car.def;
  const q = track.nearest(car.x, car.y);
  // lookahead point along track
  const lookSegments = 8;
  const targetIdx = (q.index + lookSegments) % track.points.length;
  const tp = track.points[targetIdx];
  const dx = tp.x - car.x;
  const dy = tp.y - car.y;
  const desired = Math.atan2(dy, dx);
  let steer = angleDiff(desired, car.angle);
  steer = clamp(steer * 2.6, -1, 1);

  // curvature estimate at current segment
  const prev = track.points[(q.index - 1 + track.points.length) % track.points.length];
  const cur = track.points[q.index];
  const next = track.points[(q.index + 1) % track.points.length];
  const a1 = Math.atan2(cur.y - prev.y, cur.x - prev.x);
  const a2 = Math.atan2(next.y - cur.y, next.x - cur.x);
  let curv = Math.abs(angleDiff(a2, a1));

  let targetSpeed = def.topSpeed * 0.82;
  if (curv > 0.18) targetSpeed = def.topSpeed * 0.42;
  else if (curv > 0.08) targetSpeed = def.topSpeed * 0.62;

  // rubber-band vs player by progress
  const pd = (player.lap * track.totalLength + player.trackDist) - (car.lap * track.totalLength + car.trackDist);
  // pd positive means player ahead
  if (pd > 250) targetSpeed *= 1.14;
  else if (pd < -250) targetSpeed *= 0.90;

  // if player finished, slow a bit
  if (player.finished) targetSpeed *= 0.95;

  let throttle = 0;
  if (car.speed < targetSpeed - 4) throttle = 1;
  else if (car.speed > targetSpeed + 6) throttle = -1;

  const handbrake = curv > 0.22 && car.speed > targetSpeed + 20;

  // avoid car-to-car bumps: steer away from very close rivals
  for (const other of race.cars) {
    if (other === car) continue;
    const odx = other.x - car.x;
    const ody = other.y - car.y;
    const od = Math.hypot(odx, ody);
    if (od < 40) {
      const side = Math.sin(car.angle) * odx - Math.cos(car.angle) * ody;
      steer += side > 0 ? -0.6 : 0.6;
      steer = clamp(steer, -1, 1);
    }
  }

  return { throttle, steer, handbrake };
}