import { STEP, LAPS, RIVALS, ROAD_WIDTH, GRASS, ASPHALT, CAR_TYPES, RIVAL_ROSTER } from './config.js';
import { createTrack, createEnvironmentCanvas } from './ridge-track.js';
import { createCar, updateCar, drawCar } from './player-car.js';
import { aiInput } from './rival-drivers.js';
import { updateDraft } from './slipstream.js';
import { updateLap } from './lap-timing.js';
import { createAudio } from './sound-effects.js';
import { drawHUD } from './hud-and-minimap.js';
import { stageShot } from './screenshot-scenes.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
resize();
window.addEventListener('resize', resize);

const track = createTrack();
const envCanvas = createEnvironmentCanvas(track, seed);
const audio = createAudio();

const game = {
  track,
  cars: [],
  player: null,
  screen: 'title',
  selectedCar: 'dart',
  laps: LAPS,
  time: 0,
  countdown: 0,
  muted: false,
  audio,
  particles: [],
  finishPos: 0,
  totalTime: 0,
  bestLapTime: 0,
  cameraX: 0,
  cameraY: 0,
  shake: 0,
  _titleStartBtn: null,
  _carButtons: [],
};

function makeCars() {
  const cars = [];
  const player = createCar(0, game.selectedCar, CAR_TYPES[game.selectedCar].color, true);
  // spawn positions along start straight
  const lanes = [-28, -14, 0, 14, 28, 42];
  player.x = 230; player.y = 900 + lanes[0]; player.angle = 0;
  cars.push(player);
  for (let i = 0; i < RIVALS; i++) {
    const r = RIVAL_ROSTER[i];
    const car = createCar(i + 1, r.type, r.color, false);
    car.x = 230 - (i + 1) * 18;
    car.y = 900 + lanes[(i + 1) % lanes.length];
    car.angle = 0;
    cars.push(car);
  }
  game.cars = cars;
  game.player = player;
}

function resetRace() {
  makeCars();
  for (const c of game.cars) {
    c.lap = 0;
    c.lapStartTime = 0;
    c.bestLap = 0;
    c.finished = false;
    c.finishTime = 0;
    c.trackDist = 0;
    c._prevX = c.x;
    c.progress = 0;
    c.draft = false;
    c.draftTimer = 0;
    c.smoke = 0;
    c.spark = 0;
    c.speed = 0;
    c.scrapeCooldown = 0;
  }
  game.time = 0;
  game.countdown = 3.2;
  game.screen = 'countdown';
  game.particles = [];
  game.finishPos = 0;
  game.totalTime = 0;
  game.bestLapTime = 0;
}
game.resetRace = resetRace;
// start on title, not countdown
game.screen = 'title';
game.countdown = 0;
makeCars();

// input
function createInput(canvas) {
  const state = { keys: new Set(), clicks: [], mouse: { x: 0, y: 0 } };
  window.addEventListener('keydown', (e) => {
    state.keys.add(e.code);
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    audio.resume();
  });
  window.addEventListener('keyup', (e) => state.keys.delete(e.code));
  canvas.addEventListener('mousedown', (e) => {
    const r = canvas.getBoundingClientRect();
    state.clicks.push({ x: e.clientX - r.left, y: e.clientY - r.top });
    audio.resume();
  });
  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    state.mouse.x = e.clientX - r.left;
    state.mouse.y = e.clientY - r.top;
  });
  return {
    down: (code) => state.keys.has(code),
    steer: () => (state.keys.has('KeyA') || state.keys.has('ArrowLeft') ? -1 : 0) + (state.keys.has('KeyD') || state.keys.has('ArrowRight') ? 1 : 0),
    throttle: () => (state.keys.has('KeyW') || state.keys.has('ArrowUp') ? 1 : 0) + (state.keys.has('KeyS') || state.keys.has('ArrowDown') ? -1 : 0),
    handbrake: () => state.keys.has('Space'),
    takeClicks: () => { const c = state.clicks; state.clicks = []; return c; },
    mouse: () => state.mouse,
  };
}
const input = createInput(canvas);

function startRace() {
  // countdown already; if title, reset
  if (game.screen === 'title') {
    resetRace();
  }
}

// collisions
function handleCollisions() {
  for (let i = 0; i < game.cars.length; i++) {
    for (let j = i + 1; j < game.cars.length; j++) {
      const a = game.cars[i];
      const b = game.cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d < 26 && d > 0.01) {
        const nx = dx / d;
        const ny = dy / d;
        const overlap = 26 - d;
        a.x -= nx * overlap * 0.5;
        a.y -= ny * overlap * 0.5;
        b.x += nx * overlap * 0.5;
        b.y += ny * overlap * 0.5;
        // nudge speeds
        const av = a.speed; const bv = b.speed;
        a.speed = av * 0.9 + bv * 0.1;
        b.speed = bv * 0.9 + av * 0.1;
        game.shake = 0.15;
      }
    }
  }
}

function updateParticles(dt) {
  for (const p of game.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.kind === 'smoke') { p.size = (p.size || 4) + dt * 8; p.vx *= 0.98; p.vy *= 0.98; }
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

let lastBeep = 0;
function update(dt) {
  // keyboard actions
  const clicks = input.takeClicks();
  // title car select + start
  if (game.screen === 'title') {
    for (const c of clicks) {
      // car buttons
      for (const cb of game._carButtons) {
        if (c.x >= cb.x && c.x <= cb.x + cb.w && c.y >= cb.y && c.y <= cb.y + cb.h) {
          game.selectedCar = cb.type;
          makeCars();
          game.screen = 'title';
        }
      }
      if (game._titleStartBtn) {
        const b = game._titleStartBtn;
        if (c.x >= b.x && c.x <= b.x + b.w && c.y >= b.y && c.y <= b.y + b.h) {
          resetRace();
        }
      }
    }
  }
  // global keys (edge-triggered)
  if (input.down('KeyR') && !game._rDown) {
    if (game.screen !== 'title') resetRace();
  }
  game._rDown = input.down('KeyR');
  if (input.down('KeyM') && !game._mDown) {
    game.muted = !game.muted;
    audio.setMuted(game.muted);
  }
  game._mDown = input.down('KeyM');
  if (input.down('KeyP') && !game._pDown) {
    if (game.screen === 'play') game.screen = 'paused';
    else if (game.screen === 'paused') game.screen = 'play';
  }
  game._pDown = input.down('KeyP');

  if (game.screen === 'countdown') {
    game.countdown -= dt;
    // beeps
    const n = Math.ceil(game.countdown);
    if (n !== lastBeep && game.countdown > 0) {
      audio.countdownBeep(n);
      lastBeep = n;
    }
    if (game.countdown <= 0) {
      game.countdown = 0;
      game.screen = 'play';
      game.time = 0;
      for (const c of game.cars) c.lapStartTime = 0;
      audio.countdownBeep(0);
    }
    // still update? no movement
    return;
  }

  if (game.screen === 'play') {
    game.time += dt;
    const playerInput = {
      throttle: input.throttle(),
      steer: input.steer(),
      handbrake: input.handbrake(),
    };

    // AI inputs
    const inputs = new Map();
    inputs.set(game.player, playerInput);
    for (const c of game.cars) {
      if (c.isPlayer) continue;
      inputs.set(c, aiInput(c, track, game.player, game));
    }

    // drafting
    for (const c of game.cars) {
      updateDraft(c, game.cars.filter((o) => o !== c));
    }

    // update cars
    for (const c of game.cars) {
      const inp = inputs.get(c);
      updateCar(c, inp, dt, track, game.particles);
      updateLap(c, track, game);
    }

    handleCollisions();
    updateParticles(dt);

    // check finish
    if (game.player.finished && game.screen === 'play') {
      game.totalTime = game.player.finishTime;
      game.bestLapTime = game.player.bestLap;
      // position
      const order = [...game.cars].sort((a, b) => {
        if (b.lap !== a.lap) return b.lap - a.lap;
        if (a.finished && !b.finished) return -1;
        if (!a.finished && b.finished) return 1;
        if (a.finished && b.finished) return a.finishTime - b.finishTime;
        return b.progress - a.progress;
      });
      game.finishPos = order.findIndex((c) => c.isPlayer) + 1;
      game.screen = 'results';
      audio.finishJingle();
    }

    // engine sound
    audio.setEngine(game.player.speed, CAR_TYPES[game.selectedCar].topSpeed);
  } else {
    audio.setEngine(0, 1);
  }

  // camera
  const p = game.player;
  const lead = 0.35;
  const targetX = p.x + Math.cos(p.angle) * p.speed * lead;
  const targetY = p.y + Math.sin(p.angle) * p.speed * lead;
  game.cameraX += (targetX - game.cameraX) * Math.min(1, dt * 6);
  game.cameraY += (targetY - game.cameraY) * Math.min(1, dt * 6);
}

// render
function render() {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  // base grass fallback behind world canvas
  ctx.fillStyle = '#2a5a3a';
  ctx.fillRect(0, 0, w, h);

  // camera transform
  const scale = Math.min(w / 1100, h / 700) * 0.95;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(scale, scale);
  ctx.translate(-game.cameraX, -game.cameraY);

  // blit pre-rendered static environment (world-sized)
  ctx.drawImage(envCanvas, 0, 0);

  // particles
  for (const part of game.particles) {
    if (part.kind === 'spark') {
      ctx.fillStyle = `rgba(255,200,80,${Math.max(0, part.life / 0.4)})`;
      ctx.fillRect(part.x - 2, part.y - 2, 4, 4);
    } else {
      ctx.fillStyle = `rgba(180,180,180,${Math.max(0, part.life / 0.6) * 0.5})`;
      ctx.beginPath();
      ctx.arc(part.x, part.y, part.size || 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  for (const c of game.cars) drawCar(ctx, c);
  ctx.restore();

  // subtle warm late-afternoon wash over the frame
  const wash = ctx.createLinearGradient(0, 0, 0, h);
  wash.addColorStop(0, 'rgba(242,163,90,0.09)');
  wash.addColorStop(0.5, 'rgba(242,163,90,0)');
  wash.addColorStop(1, 'rgba(40,20,10,0.12)');
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, w, h);

  drawHUD(ctx, game, canvas);

  // title car button rects (screen coords) - compute here? drawHUD set _titleStartBtn; set car buttons
  if (game.screen === 'title') {
    const w2 = w;
    const startX = w2 / 2 - 230;
    game._carButtons = ['dart', 'bruiser', 'needle'].map((type, i) => ({ type, x: startX + i * 230 - 90, y: 300, w: 180, h: 120 }));
  }
}

// main loop
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  update(dt);
  render();
}
requestAnimationFrame(frame);

// shot staging
if (shot) {
  // disable loop? We'll stage then render twice
  const scene = stageShot(shot, game);
  let painted = 0;
  function paint() {
    render();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}