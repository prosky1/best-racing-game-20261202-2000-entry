import { DRAFT_DISTANCE, DRAFT_CONE_HALF } from './config.js';

function deg2rad(d) { return d * Math.PI / 180; }

export function updateDraft(car, rivals) {
  car.draft = false;
  let best = null;
  let bestDist = Infinity;
  for (const r of rivals) {
    if (r === car || r.finished) continue;
    const dx = car.x - r.x;
    const dy = car.y - r.y;
    const fx = Math.cos(r.angle);
    const fy = Math.sin(r.angle);
    const dot = dx * fx + dy * fy; // positive if car is ahead of rival
    // car must be behind rival: dot < 0
    if (dot > -10) continue;
    const dist = Math.hypot(dx, dy);
    if (dist > DRAFT_DISTANCE) continue;
    const perp = Math.abs(-fy * dx + fx * dy);
    if (perp > DRAFT_CONE_HALF) continue;
    if (dist < bestDist) {
      bestDist = dist;
      best = r;
    }
  }
  if (best) {
    car.draft = true;
    // slightly stronger when closer
    car.draftStrength = 1 - bestDist / DRAFT_DISTANCE;
  } else {
    car.draftStrength = 0;
  }
}