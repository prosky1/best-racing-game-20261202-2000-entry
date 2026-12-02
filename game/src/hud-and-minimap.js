import { KM_H_FACTOR } from './config.js';
import { drawMinimap } from './ridge-track.js';

export function drawHUD(ctx, game, canvas) {
  const w = canvas.width;
  const h = canvas.height;
  ctx.save();
  ctx.font = '16px monospace';
  ctx.textBaseline = 'top';

  // top-left: LAP and POSITION
  ctx.fillStyle = 'rgba(10,20,18,0.7)';
  ctx.fillRect(10, 10, 150, 52);
  ctx.fillStyle = '#f2e2c9';
  ctx.font = 'bold 18px monospace';
  ctx.fillText(`LAP ${game.player.lap}/${game.laps}`, 20, 16);
  const pos = (game.screen === 'results' && game.finishPos) ? game.finishPos : computePosition(game);
  ctx.fillText(`POSITION P${pos}/6`, 20, 38);

  // top-center: lap time + best
  ctx.fillStyle = 'rgba(10,20,18,0.7)';
  ctx.fillRect(w / 2 - 110, 10, 220, 46);
  ctx.fillStyle = '#f2e2c9';
  ctx.font = '14px monospace';
  const cur = game.screen === 'play' || game.screen === 'countdown' ? game.time - game.player.lapStartTime : 0;
  ctx.fillText(`LAP ${formatTime(cur)}`, w / 2 - 100, 16);
  const best = game.player.bestLap ? formatTime(game.player.bestLap) : '--:--';
  ctx.fillText(`BEST ${best}`, w / 2 - 100, 34);

  // top-right: big speed
  ctx.fillStyle = 'rgba(10,20,18,0.7)';
  ctx.fillRect(w - 170, 10, 160, 62);
  ctx.fillStyle = '#ffd23f';
  ctx.font = 'bold 34px monospace';
  const kmh = Math.round(Math.abs(game.player.speed) * KM_H_FACTOR);
  ctx.fillText(`${kmh}`, w - 150, 12);
  ctx.font = '12px monospace';
  ctx.fillStyle = '#f2e2c9';
  ctx.fillText('km/h', w - 60, 46);

  // draft indicator
  if (game.player.draft) {
    ctx.fillStyle = '#2dd4bf';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('DRAFT +', w - 170, 78);
  }

  // minimap bottom-right
  const size = 150;
  drawMinimap(ctx, game.track, game.cars, w - size - 10, h - size - 10, size);

  // countdown overlay
  if (game.screen === 'countdown') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f2e2c9';
    ctx.textAlign = 'center';
    ctx.font = 'bold 96px monospace';
    const n = Math.ceil(game.countdown);
    const label = n > 0 ? String(n) : 'GO!';
    ctx.fillText(label, w / 2, h / 2 - 60);
    ctx.textAlign = 'left';
  }

  // title screen
  if (game.screen === 'title') {
    drawTitle(ctx, game, w, h);
  }

  // results screen
  if (game.screen === 'results') {
    drawResults(ctx, game, w, h);
  }

  // paused
  if (game.screen === 'paused') {
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f2e2c9';
    ctx.textAlign = 'center';
    ctx.font = 'bold 48px monospace';
    ctx.fillText('PAUSED', w / 2, h / 2 - 20);
    ctx.font = '16px monospace';
    ctx.fillText('P to resume', w / 2, h / 2 + 30);
    ctx.textAlign = 'left';
  }

  ctx.restore();
}

function computePosition(game) {
  // sort cars by lap desc, progress desc, finished first
  const order = [...game.cars].sort((a, b) => {
    if (b.lap !== a.lap) return b.lap - a.lap;
    if (a.finished && !b.finished) return -1;
    if (!a.finished && b.finished) return 1;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    return b.progress - a.progress;
  });
  const idx = order.findIndex((c) => c.isPlayer);
  return idx + 1;
}

function formatTime(t) {
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

function drawTitle(ctx, game, w, h) {
  ctx.fillStyle = 'rgba(10,20,18,0.85)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f2a35a';
  ctx.textAlign = 'center';
  ctx.font = 'bold 52px monospace';
  ctx.fillText('SLIPSTREAM RIDGE', w / 2, 60);
  ctx.fillStyle = '#f2e2c9';
  ctx.font = '18px monospace';
  ctx.fillText('brake late, draft close', w / 2, 112);
  ctx.font = '16px monospace';
  ctx.fillText('RULE: DRAFTING PAYS, LATE BRAKING COSTS', w / 2, 160);
  ctx.font = '13px monospace';
  const controls = [
    'WASD / Arrows: drive    Space: handbrake drift',
    'R: restart    P: pause    M: mute    Mouse: menu',
    '3 laps vs 5 rivals. Off-track grass slows you.',
  ];
  controls.forEach((c, i) => ctx.fillText(c, w / 2, 200 + i * 22));
  // car select
  ctx.font = 'bold 16px monospace';
  ctx.fillText('SELECT YOUR CAR', w / 2, 290);
  const cars = ['dart', 'bruiser', 'needle'];
  const startX = w / 2 - 230;
  cars.forEach((type, i) => {
    const cx = startX + i * 230;
    const cy = 360;
    const selected = game.selectedCar === type;
    ctx.strokeStyle = selected ? '#ffd23f' : 'rgba(242,226,201,0.4)';
    ctx.lineWidth = selected ? 3 : 1;
    ctx.strokeRect(cx - 90, cy - 60, 180, 120);
    // silhouette
    ctx.fillStyle = CAR_COLORS[type];
    ctx.save();
    ctx.translate(cx, cy);
    drawSilhouette(ctx, type);
    ctx.restore();
    ctx.fillStyle = '#f2e2c9';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(type.toUpperCase(), cx, cy + 50);
    ctx.font = '11px monospace';
    const desc = CAR_DESC[type];
    ctx.fillText(desc, cx, cy + 68);
  });
  // start button
  const btn = { x: w / 2 - 90, y: 470, w: 180, h: 44 };
  game._titleStartBtn = btn;
  ctx.fillStyle = '#d98a2b';
  ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
  ctx.fillStyle = '#1a1a1a';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('START RACE', w / 2, 484);
  ctx.textAlign = 'left';
}

const CAR_COLORS = { dart: '#ff5a3c', bruiser: '#3aa6ff', needle: '#ffd23f' };
const CAR_DESC = {
  dart: 'high grip, lower top speed',
  bruiser: 'high top speed, loose grip',
  needle: 'fast accel, loses on scrapes',
};

function drawSilhouette(ctx, type) {
  ctx.fillStyle = ctx.fillStyle || '#fff';
  if (type === 'dart') {
    ctx.beginPath();
    ctx.moveTo(40, 0);
    ctx.lineTo(-24, -18);
    ctx.lineTo(-16, 0);
    ctx.lineTo(-24, 18);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'bruiser') {
    ctx.fillRect(-28, -22, 56, 44);
  } else {
    ctx.beginPath();
    ctx.moveTo(50, 0);
    ctx.lineTo(-32, -12);
    ctx.lineTo(-32, 12);
    ctx.closePath();
    ctx.fill();
  }
}

function drawResults(ctx, game, w, h) {
  ctx.fillStyle = 'rgba(10,20,18,0.88)';
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = '#f2a35a';
  ctx.textAlign = 'center';
  ctx.font = 'bold 44px monospace';
  ctx.fillText('FINISH', w / 2, 80);
  ctx.fillStyle = '#f2e2c9';
  ctx.font = 'bold 26px monospace';
  ctx.fillText(`POSITION P${game.finishPos}/6`, w / 2, 150);
  ctx.font = '18px monospace';
  ctx.fillText(`TOTAL TIME ${formatTime(game.totalTime)}`, w / 2, 190);
  ctx.fillText(`BEST LAP ${game.bestLapTime ? formatTime(game.bestLapTime) : '--'}`, w / 2, 220);
  ctx.font = '16px monospace';
  ctx.fillText('R to race again', w / 2, 300);
  ctx.textAlign = 'left';
}