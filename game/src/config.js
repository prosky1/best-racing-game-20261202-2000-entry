// Tuning constants and car definitions for SLIPSTREAM RIDGE.
export const STEP = 1 / 60;
export const LAPS = 3;
export const RIVALS = 5;

export const ROAD_WIDTH = 96;
export const GRASS = '#1f6b5a';
export const ASPHALT = '#3a342c';
export const KERB = '#d98a2b';
export const KERB_ALT = '#f2e2c9';
export const SKY = '#f2a35a';

export const CAR_TYPES = {
  dart: { name: 'DART', topSpeed: 250, accel: 460, brake: 620, turnRate: 3.4, grip: 0.96, scrapeLoss: 0.86, reverse: 80, color: '#ff5a3c' },
  bruiser: { name: 'BRUISER', topSpeed: 320, accel: 360, brake: 520, turnRate: 2.3, grip: 0.72, scrapeLoss: 0.90, reverse: 70, color: '#3aa6ff' },
  needle: { name: 'NEEDLE', topSpeed: 290, accel: 560, brake: 580, turnRate: 2.9, grip: 0.84, scrapeLoss: 0.72, reverse: 90, color: '#ffd23f' },
};

// Rival roster: types + colours (silhouette differs by type, colour differs by rival).
export const RIVAL_ROSTER = [
  { type: 'dart', color: '#ff3d7f' },
  { type: 'bruiser', color: '#7c5cff' },
  { type: 'needle', color: '#2dd4bf' },
  { type: 'dart', color: '#f97316' },
  { type: 'bruiser', color: '#a3e635' },
];

export const KM_H_FACTOR = 0.72; // world units/s -> km/h

export const DRAFT_DISTANCE = 150;
export const DRAFT_CONE_HALF = 22; // degrees-ish lateral
export const DRAFT_BOOST = 1.18;

export const FINISH_X = 350;
export const FINISH_Y = 900;