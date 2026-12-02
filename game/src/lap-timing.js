export const FINISH_X = 350;

export function updateLap(car, track, race) {
  if (car.finished) return;
  const prevX = car._prevX === undefined ? car.x : car._prevX;
  // crossing finish line from left to right while on track-ish
  const half = track.roadWidth / 2 + 24;
  if (prevX < track.finishX && car.x >= track.finishX && Math.abs(car.y - track.finishY) < half && car.speed > 0) {
    car.lap += 1;
    const lapTime = race.time - car.lapStartTime;
    car.lapStartTime = race.time;
    if (!car.bestLap || lapTime < car.bestLap) car.bestLap = lapTime;
    if (car.lap >= race.laps) {
      car.finished = true;
      car.finishTime = race.time;
    }
  }
  const q = track.nearest(car.x, car.y);
  car.trackDist = q.distAlong;
  car.progress = car.lap * track.totalLength + q.distAlong;
}