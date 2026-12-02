export function stageShot(name, game) {
  if (name === 'start') {
    game.resetRace();
    game.screen = 'title';
    return { screen: 'title' };
  }
  game.resetRace();
  if (name === 'draft') {
    game.screen = 'play';
    game.countdown = 0;
    game.time = 46.2;
    const rival = game.cars[1];
    rival.x = 520; rival.y = 900; rival.angle = 0; rival.speed = 200; rival.lap = 2; rival.lapStartTime = 46;
    const p = game.player;
    p.x = 400; p.y = 900; p.angle = 0; p.speed = 230; p.lap = 2; p.lapStartTime = 46; p.draft = true; p.draftTimer = 1;
    for (const c of game.cars) if (c !== p && c !== rival) { c.lap = 2; c.lapStartTime = 46; c.x = 650 + (c.id * 40); c.y = 885 + (c.id % 2) * 30; c.angle = 0; c.speed = 175; }
    game.player = p;
    return { screen: 'play' };
  }
  if (name === 'hairpin') {
    game.screen = 'play';
    game.countdown = 0;
    game.time = 58.4;
    const p = game.player;
    p.x = 1500; p.y = 620; p.angle = -1.1; p.speed = 118; p.lap = 2; p.lapStartTime = 50; p.smoke = 0.6; p.spark = 0.4;
    for (let i = 0; i < 8; i++) game.particles.push({ kind: 'spark', x: p.x, y: p.y, vx: (Math.random() - 0.5) * 80, vy: (Math.random() - 0.5) * 80, life: 0.4 });
    for (let i = 0; i < 4; i++) game.particles.push({ kind: 'smoke', x: p.x, y: p.y, vx: 0, vy: 0, life: 0.6, size: 5 });
    for (const c of game.cars) if (!c.isPlayer) { c.lap = 1; c.lapStartTime = 30; c.x = 1200; c.y = 500; c.angle = Math.PI; c.speed = 150; }
    return { screen: 'play' };
  }
  if (name === 'end') {
    game.screen = 'results';
    game.finishPos = 2;
    game.totalTime = 127.43;
    game.bestLapTime = 39.12;
    game.player.lap = 3;
    game.player.finished = true;
    game.player.finishTime = game.totalTime;
    for (const c of game.cars) if (!c.isPlayer) { c.lap = 3; c.finished = true; c.finishTime = game.totalTime + 2; }
    return { screen: 'results' };
  }
  game.screen = 'title';
  return { screen: 'title' };
}