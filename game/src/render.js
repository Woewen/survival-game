// Hollowlight — everything the eye sees: the clearing, its creatures, the fire
// light at night, and the HUD that tells the survivor how they are doing.
// The renderer reads the world; it never changes it.

import {
  AXE_RANGE,
  GATHER_RANGE,
  NIGHT_END,
  NIGHT_START,
  PLAYER_MAX_HEALTH,
  PLAYER_MAX_HUNGER,
  PLAYER_RADIUS,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './config.js';
import {
  KIND_BUSH,
  KIND_CAMPFIRE,
  KIND_ROCK,
  KIND_SHELTER,
  KIND_SPIKEWALL,
  KIND_TREE,
  darkness,
  insideShelter,
  isNight,
  nearCampfire,
  nearestGatherable,
} from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_OVER = 'over';

/** Round a number to two decimals for tidy debug output. */
function round2(value) {
  return Math.round(value * 100) / 100;
}

/** A fresh drawing context helper: the canvas sized to the view, scaled for DPR. */
export function fitCanvas(canvas) {
  const scale = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = VIEW_WIDTH * scale;
  canvas.height = VIEW_HEIGHT * scale;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return ctx;
}

/** Camera: centred on the player, clamped so it never shows past the world's edge. */
export function cameraFor(world) {
  const p = world.player;
  return {
    x: Math.max(0, Math.min(WORLD_WIDTH - VIEW_WIDTH, p.x - VIEW_WIDTH / 2)),
    y: Math.max(0, Math.min(WORLD_HEIGHT - VIEW_HEIGHT, p.y - VIEW_HEIGHT / 2)),
  };
}

function drawGround(ctx, world, camera, elapsed) {
  // Meadow: a soft green that warms by day and cools toward dusk.
  const t = world.timeOfDay;
  const warm = t > 0.5 && t < NIGHT_START ? 1 - (t - 0.5) / (NIGHT_START - 0.5) : 0;
  ctx.fillStyle = warm > 0 ? '#5d7a3a' : '#6b8a44';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  // Mown patches of lighter grass, fixed by seed so the world feels placed.
  ctx.fillStyle = 'rgba(255, 255, 210, 0.035)';
  for (let i = 0; i < 26; i += 1) {
    const px = ((i * 397) % WORLD_WIDTH) - camera.x;
    const py = ((i * 613) % WORLD_HEIGHT) - camera.y;
    ctx.beginPath();
    ctx.ellipse(px, py, 100, 58, (i % 5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // The pond, north-west of the clearing.
  const pond = world.pond;
  ctx.fillStyle = '#4d7d8a';
  ctx.beginPath();
  ctx.ellipse(pond.x - camera.x, pond.y - camera.y, pond.rx, pond.ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.beginPath();
  ctx.ellipse(pond.x - camera.x - 40, pond.y - camera.y - 26, pond.rx * 0.55, 14, -0.2, 0, Math.PI * 2);
  ctx.fill();
  // Flowers and grass tufts.
  for (const flower of world.flowers) {
    const x = flower.x - camera.x;
    const y = flower.y - camera.y;
    if (x < -10 || x > VIEW_WIDTH + 10 || y < -10 || y > VIEW_HEIGHT + 10) continue;
    ctx.fillStyle = flower.color;
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3d6b2e';
    ctx.beginPath();
    ctx.moveTo(x, y + 3);
    ctx.lineTo(x, y + 8);
    ctx.stroke();
  }
  ctx.strokeStyle = '#4d7a33';
  ctx.lineWidth = 2;
  for (const tuft of world.grassTufts) {
    const x = tuft.x - camera.x;
    const y = tuft.y - camera.y;
    if (x < -10 || x > VIEW_WIDTH + 10 || y < -10 || y > VIEW_HEIGHT + 10) continue;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + tuft.lean * 10, y - 9);
    ctx.moveTo(x + 4, y);
    ctx.lineTo(x + 4 + tuft.lean * 8, y - 7);
    ctx.stroke();
  }
}

function drawTree(ctx, tree, camera, elapsed) {
  const x = tree.x - camera.x;
  const y = tree.y - camera.y;
  const sway = Math.sin(elapsed * 0.8 + tree.sway) * 3 * tree.size;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 4, 26 * tree.size, 9 * tree.size, 0, 0, Math.PI * 2);
  ctx.fill();
  // Trunk.
  ctx.fillStyle = '#6b4a2e';
  ctx.fillRect(x - 5 * tree.size, y - 26 * tree.size, 10 * tree.size, 30 * tree.size);
  // Three stacked crowns, the top one swaying.
  ctx.fillStyle = tree.color;
  for (let layer = 0; layer < 3; layer += 1) {
    const layerY = y - (18 + layer * 22) * tree.size;
    const radius = (34 - layer * 8) * tree.size;
    ctx.beginPath();
    ctx.arc(x + sway * (layer * 0.4), layerY, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  // A few pine cones read as fruit at a glance.
  ctx.fillStyle = '#e8a35c';
  ctx.beginPath();
  ctx.arc(x - 12 * tree.size, y - 30 * tree.size, 2.5, 0, Math.PI * 2);
  ctx.arc(x + 14 * tree.size, y - 44 * tree.size, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(ctx, rock, camera) {
  const x = rock.x - camera.x;
  const y = rock.y - camera.y;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.beginPath();
  ctx.ellipse(x + 4, y + 8, 26 * rock.size, 8 * rock.size, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8d8d8d';
  ctx.beginPath();
  ctx.moveTo(x - 24 * rock.size, y + 6);
  ctx.lineTo(x - 14 * rock.size, y - 20 * rock.size);
  ctx.lineTo(x + 8 * rock.size, y - 24 * rock.size);
  ctx.lineTo(x + 24 * rock.size, y + 2);
  ctx.lineTo(x + 12 * rock.size, y + 10);
  ctx.lineTo(x - 10 * rock.size, y + 10);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9a9a9';
  ctx.beginPath();
  ctx.moveTo(x - 14 * rock.size, y - 20 * rock.size);
  ctx.lineTo(x + 8 * rock.size, y - 24 * rock.size);
  ctx.lineTo(x + 2 * rock.size, y - 6);
  ctx.closePath();
  ctx.fill();
}

function drawBush(ctx, bush, camera) {
  const x = bush.x - camera.x;
  const y = bush.y - camera.y;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.15)';
  ctx.beginPath();
  ctx.ellipse(x, y + 8, 26 * bush.size, 8 * bush.size, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2c5c2a';
  ctx.beginPath();
  ctx.arc(x - 12 * bush.size, y - 4, 14 * bush.size, 0, Math.PI * 2);
  ctx.arc(x + 10 * bush.size, y - 8, 16 * bush.size, 0, Math.PI * 2);
  ctx.arc(x, y - 16, 15 * bush.size, 0, Math.PI * 2);
  ctx.fill();
  // Hollowberries, bright enough to spot from the path.
  ctx.fillStyle = '#d94f6d';
  for (let i = 0; i < 6; i += 1) {
    const bx = x + (Math.sin(i * 2.3) * 16) * bush.size;
    const by = y - 6 - (Math.cos(i * 1.7) * 10 + 6) * bush.size;
    ctx.beginPath();
    ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCampfire(ctx, structure, camera, elapsed) {
  const x = structure.x - camera.x;
  const y = structure.y - camera.y;
  const flicker = Math.sin(structure.flame) * 0.5 + Math.sin(structure.flame * 2.7) * 0.3;
  // Stone ring.
  ctx.fillStyle = '#7d7d7d';
  for (let i = 0; i < 7; i += 1) {
    const angle = (i / 7) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(x + Math.cos(angle) * 24, y + Math.sin(angle) * 14, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Crossed logs.
  ctx.strokeStyle = '#5d3d22';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 14, y + 6);
  ctx.lineTo(x + 14, y - 6);
  ctx.moveTo(x + 14, y + 6);
  ctx.lineTo(x - 14, y - 6);
  ctx.stroke();
  // The flame: three tongues, the tallest one dancing.
  const flameHeight = 26 + flicker * 5;
  ctx.fillStyle = '#e86a1e';
  ctx.beginPath();
  ctx.moveTo(x - 10, y);
  ctx.quadraticCurveTo(x - 12, y - flameHeight * 0.6, x, y - flameHeight);
  ctx.quadraticCurveTo(x + 12, y - flameHeight * 0.6, x + 10, y);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2c94c';
  ctx.beginPath();
  ctx.moveTo(x - 6, y);
  ctx.quadraticCurveTo(x - 7, y - flameHeight * 0.35, x, y - flameHeight * 0.62);
  ctx.quadraticCurveTo(x + 7, y - flameHeight * 0.35, x + 6, y);
  ctx.closePath();
  ctx.fill();
  // Warm glow pooled on the grass.
  const glow = ctx.createRadialGradient(x, y, 8, x, y, 130);
  glow.addColorStop(0, 'rgba(242, 180, 80, 0.28)');
  glow.addColorStop(1, 'rgba(242, 180, 80, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, 130, 0, Math.PI * 2);
  ctx.fill();
}

function drawShelter(ctx, structure, camera) {
  const x = structure.x - camera.x;
  const y = structure.y - camera.y;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.beginPath();
  ctx.ellipse(x, y + 26, 62, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  // A lean-to of hide and pine boughs.
  ctx.fillStyle = '#8a6b42';
  ctx.beginPath();
  ctx.moveTo(x - 58, y + 24);
  ctx.lineTo(x - 30, y - 44);
  ctx.lineTo(x + 52, y - 44);
  ctx.lineTo(x + 58, y + 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a8875a';
  ctx.beginPath();
  ctx.moveTo(x - 30, y - 44);
  ctx.lineTo(x + 52, y - 44);
  ctx.lineTo(x + 40, y + 24);
  ctx.lineTo(x - 18, y + 24);
  ctx.closePath();
  ctx.fill();
  // Dark doorway, warm from inside.
  ctx.fillStyle = '#2b1d12';
  ctx.beginPath();
  ctx.moveTo(x - 12, y + 24);
  ctx.lineTo(x - 4, y - 18);
  ctx.lineTo(x + 22, y - 18);
  ctx.lineTo(x + 30, y + 24);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(242, 180, 80, 0.85)';
  ctx.beginPath();
  ctx.moveTo(x - 4, y + 24);
  ctx.lineTo(x + 1, y - 8);
  ctx.lineTo(x + 16, y - 8);
  ctx.lineTo(x + 21, y + 24);
  ctx.closePath();
  ctx.fill();
  // Pine-bough ridge.
  ctx.strokeStyle = '#2e6b34';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - 34, y - 40);
  ctx.lineTo(x + 56, y - 40);
  ctx.stroke();
}

function drawSpikeWall(ctx, structure, camera) {
  const x = structure.x - camera.x;
  const y = structure.y - camera.y;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(structure.angle);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 46, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  for (let i = -2; i <= 2; i += 1) {
    const spikeX = i * 16;
    ctx.fillStyle = i % 2 === 0 ? '#8a6b42' : '#77592f';
    ctx.beginPath();
    ctx.moveTo(spikeX - 6, 12);
    ctx.lineTo(spikeX - 5, -22);
    ctx.lineTo(spikeX, -34);
    ctx.lineTo(spikeX + 5, -22);
    ctx.lineTo(spikeX + 6, 12);
    ctx.closePath();
    ctx.fill();
  }
  ctx.strokeStyle = '#5d3d22';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(-42, 2);
  ctx.lineTo(42, 2);
  ctx.stroke();
  ctx.restore();
}

function drawWolf(ctx, wolf, camera, elapsed, nightNow) {
  const x = wolf.x - camera.x;
  const y = wolf.y - camera.y;
  const running = Math.sin(elapsed * 10 + wolf.howl) * 4;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 24, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body, low and long, tail up when it hunts.
  ctx.fillStyle = wolf.flash > 0 ? '#a8a8a8' : wolf.coat;
  ctx.beginPath();
  ctx.ellipse(x, y, 26, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 24, y - 4);
  ctx.quadraticCurveTo(x - 38, y - 16 - running, x - 34, y - 2);
  ctx.closePath();
  ctx.fill();
  // Head and ears, facing the survivor (to the left of frame in shots).
  ctx.beginPath();
  ctx.arc(x - 24, y - 8, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 30, y - 16);
  ctx.lineTo(x - 26, y - 26);
  ctx.lineTo(x - 21, y - 17);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x - 20, y - 17);
  ctx.lineTo(x - 16, y - 26);
  ctx.lineTo(x - 12, y - 16);
  ctx.closePath();
  ctx.fill();
  // Snout.
  ctx.fillStyle = '#3d3d3d';
  ctx.beginPath();
  ctx.moveTo(x - 32, y - 10);
  ctx.lineTo(x - 42, y - 4);
  ctx.lineTo(x - 32, y - 2);
  ctx.closePath();
  ctx.fill();
  // Eyes: amber by day, glowing red after dark.
  ctx.fillStyle = nightNow ? '#ff4444' : '#e8a33c';
  ctx.beginPath();
  ctx.arc(x - 27, y - 11, 2.5, 0, Math.PI * 2);
  ctx.fill();
  // Legs, mid-stride.
  ctx.strokeStyle = wolf.coat;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - 14, y + 8);
  ctx.lineTo(x - 14 + running, y + 18);
  ctx.moveTo(x + 12, y + 8);
  ctx.lineTo(x + 12 - running, y + 18);
  ctx.stroke();
}

function drawPlayer(ctx, world, camera, elapsed) {
  const p = world.player;
  const x = p.x - camera.x;
  const y = p.y - camera.y;
  const bob = Math.sin(p.steps) * 2;
  const hurt = p.hurtFlash > 0;
  // Shadow.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  ctx.beginPath();
  ctx.ellipse(x, y + 16, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak: a hooded survivor in deep green, hem swinging as they walk.
  ctx.fillStyle = hurt ? '#a33d3d' : '#2f5d3a';
  ctx.beginPath();
  ctx.moveTo(x - 14, y + 14);
  ctx.quadraticCurveTo(x - 16, y - 6, x - 8, y - 14 + bob * 0.4);
  ctx.lineTo(x + 8, y - 14 + bob * 0.4);
  ctx.quadraticCurveTo(x + 16, y - 6, x + 14, y + 14);
  ctx.quadraticCurveTo(x, y + 18, x - 14, y + 14);
  ctx.fill();
  // Hood and face.
  ctx.fillStyle = hurt ? '#a33d3d' : '#2f5d3a';
  ctx.beginPath();
  ctx.arc(x, y - 16, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8c39a';
  ctx.beginPath();
  ctx.arc(x + p.facingX * 3, y - 15 + p.facingY * 2, 7, 0, Math.PI * 2);
  ctx.fill();
  // Eyes look where the survivor faces.
  ctx.fillStyle = '#1d1d1d';
  ctx.beginPath();
  ctx.arc(x + p.facingX * 4 - 2.5, y - 16, 1.4, 0, Math.PI * 2);
  ctx.arc(x + p.facingX * 4 + 2.5, y - 16, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // The axe, swung when the player attacks.
  const swing = p.swingTime > 0 ? Math.sin((0.25 - p.swingTime) / 0.25 * Math.PI) * 1.6 : 0;
  const axeAngle = Math.atan2(p.facingY, p.facingX) - 0.6 + swing;
  const handX = x + Math.cos(axeAngle) * 18;
  const handY = y + Math.sin(axeAngle) * 14;
  ctx.strokeStyle = '#6b4a2e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(handX, handY);
  ctx.lineTo(handX + Math.cos(axeAngle) * 16, handY + Math.sin(axeAngle) * 16);
  ctx.stroke();
  ctx.fillStyle = '#c8c8c8';
  ctx.beginPath();
  ctx.arc(handX + Math.cos(axeAngle) * 20, handY + Math.sin(axeAngle) * 20, 6, 0, Math.PI * 2);
  ctx.fill();
  // A small pack on the back.
  ctx.fillStyle = '#6b4a2e';
  ctx.fillRect(x - p.facingX * 8 - 7, y - 8, 12, 14);
}

/** The dark of night, with holes of light punched where the fires burn. */
let nightCanvas = null;
function drawNight(ctx, world, camera) {
  const dark = darkness(world);
  if (dark <= 0.01) return;
  if (!nightCanvas) {
    nightCanvas = document.createElement('canvas');
    nightCanvas.width = VIEW_WIDTH;
    nightCanvas.height = VIEW_HEIGHT;
  }
  const night = nightCanvas.getContext('2d');
  night.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  night.globalCompositeOperation = 'source-over';
  night.fillStyle = `rgba(8, 12, 38, ${0.78 * dark})`;
  night.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  // Stars, fixed in the sky.
  if (dark > 0.4) {
    night.fillStyle = `rgba(255, 255, 255, ${0.8 * dark})`;
    for (let i = 0; i < 70; i += 1) {
      const sx = (i * 173) % VIEW_WIDTH;
      const sy = (i * 97) % 320;
      night.fillRect(sx, sy, 2, 2);
    }
  }
  // Punch light out of the dark around every campfire and the survivor.
  night.globalCompositeOperation = 'destination-out';
  const punchLight = (x, y, radius) => {
    const glow = night.createRadialGradient(x, y, 10, x, y, radius);
    glow.addColorStop(0, 'rgba(0, 0, 0, 1)');
    glow.addColorStop(0.6, 'rgba(0, 0, 0, 0.85)');
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    night.fillStyle = glow;
    night.beginPath();
    night.arc(x, y, radius, 0, Math.PI * 2);
    night.fill();
  };
  for (const structure of world.structures) {
    if (structure.kind === KIND_CAMPFIRE && structure.lit) {
      punchLight(structure.x - camera.x, structure.y - camera.y, 280);
    }
    if (structure.kind === KIND_SHELTER) {
      punchLight(structure.x - camera.x, structure.y - camera.y, 130);
    }
  }
  punchLight(world.player.x - camera.x, world.player.y - camera.y, 150);
  ctx.drawImage(nightCanvas, 0, 0);
}

/** A horizontal bar with a label, drawn in the HUD's wooden style. */
function drawBar(ctx, x, y, width, height, fraction, fillColor, label, text) {
  ctx.fillStyle = 'rgba(20, 16, 10, 0.72)';
  ctx.fillRect(x - 2, y - 2, width + 4, height + 4);
  ctx.fillStyle = '#2b2118';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = fillColor;
  ctx.fillRect(x, y, Math.max(0, width * fraction), height);
  ctx.fillStyle = '#f5edd8';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 8, y + height / 2 + 1);
  ctx.textAlign = 'right';
  ctx.fillText(text, x + width - 8, y + height / 2 + 1);
  ctx.textAlign = 'left';
}

/** The day dial: a sun and a moon travelling an arc across the HUD. */
function drawDayDial(ctx, world, x, y) {
  const t = world.timeOfDay;
  ctx.fillStyle = 'rgba(20, 16, 10, 0.72)';
  ctx.beginPath();
  ctx.arc(x, y, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9a35c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, 26, Math.PI, 0);
  ctx.stroke();
  // The sun rides the arc by day, the moon by night.
  const arcT = t < NIGHT_START ? t / NIGHT_START : (t - NIGHT_START) / (1 - NIGHT_START);
  const angle = Math.PI + arcT * Math.PI;
  const orbX = x + Math.cos(angle) * 26;
  const orbY = y + Math.sin(angle) * 26;
  const nightNow = isNight(world);
  ctx.fillStyle = nightNow ? '#e8e8f2' : '#f2c94c';
  ctx.beginPath();
  ctx.arc(orbX, orbY, 9, 0, Math.PI * 2);
  ctx.fill();
  if (!nightNow) {
    ctx.strokeStyle = '#f2c94c';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
      const ray = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(orbX + Math.cos(ray) * 11, orbY + Math.sin(ray) * 11);
      ctx.lineTo(orbX + Math.cos(ray) * 15, orbY + Math.sin(ray) * 15);
      ctx.stroke();
    }
  }
  ctx.fillStyle = '#f5edd8';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`Day ${world.day}`, x, y + 44);
  ctx.font = '13px Georgia, serif';
  ctx.fillStyle = nightNow ? '#c9c9e8' : '#f5edd8';
  ctx.fillText(nightNow ? 'Night — wolves hunt' : t > 0.5 ? 'Dusk — light a fire' : 'Daylight', x, y + 60);
  ctx.textAlign = 'left';
}

function drawHud(ctx, world) {
  const p = world.player;
  // Top strip.
  ctx.fillStyle = 'rgba(20, 16, 10, 0.66)';
  ctx.fillRect(0, 0, VIEW_WIDTH, 100);
  ctx.fillStyle = '#c9a35c';
  ctx.fillRect(0, 100, VIEW_WIDTH, 3);
  // Health and hunger.
  const lowHunger = p.hunger < 30;
  drawBar(ctx, 20, 16, 300, 24, p.health / PLAYER_MAX_HEALTH, p.health < 30 ? '#c94f4f' : '#7ab648', '♥ Health', `${Math.ceil(p.health)}`);
  drawBar(ctx, 20, 50, 300, 24, p.hunger / PLAYER_MAX_HUNGER, lowHunger ? '#c96a2e' : '#e8a33c', '🍖 Hunger', `${Math.ceil(p.hunger)}${lowHunger ? ' — EAT!' : ''}`);
  // Day dial, centre.
  drawDayDial(ctx, world, VIEW_WIDTH / 2, 34);
  // Score, right.
  ctx.fillStyle = '#f5edd8';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'right';
  ctx.fillText(`Score ${world.score}`, VIEW_WIDTH - 20, 30);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#d8c9a3';
  ctx.fillText(`Wolves tonight: ${world.wolves.length}`, VIEW_WIDTH - 20, 56);
  ctx.textAlign = 'left';
  // Warmth note.
  if (nearCampfire(world) || insideShelter(world)) {
    ctx.fillStyle = '#f2c94c';
    ctx.font = 'bold 14px Georgia, serif';
    ctx.fillText('🔥 Warm — healing', VIEW_WIDTH - 20 - 170, 80);
  }

  // Inventory hotbar, bottom centre: axe, berries, meat, wood, stone.
  const slots = [
    { key: '1', name: 'Axe', icon: '🪓', count: null },
    { key: '2', name: 'Berries', icon: '🫐', count: p.berries },
    { key: '3', name: 'Meat', icon: '🍖', count: p.meat },
    { key: '', name: 'Wood', icon: '🪵', count: p.wood },
    { key: '', name: 'Stone', icon: '🪨', count: p.stone },
  ];
  const slotSize = 62;
  const gap = 8;
  const barWidth = slots.length * slotSize + (slots.length - 1) * gap;
  const startX = (VIEW_WIDTH - barWidth) / 2;
  const barY = VIEW_HEIGHT - slotSize - 16;
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i];
    const x = startX + i * (slotSize + gap);
    const selected = (i === 0 && p.selected === 0) || (i === 1 && p.selected === 1) || (i === 2 && p.selected === 2);
    ctx.fillStyle = selected ? 'rgba(201, 163, 92, 0.9)' : 'rgba(20, 16, 10, 0.72)';
    ctx.fillRect(x - 2, barY - 2, slotSize + 4, slotSize + 4);
    ctx.fillStyle = '#2b2118';
    ctx.fillRect(x, barY, slotSize, slotSize);
    ctx.font = '26px serif';
    ctx.textAlign = 'center';
    ctx.fillText(slot.icon, x + slotSize / 2, barY + 30);
    ctx.font = 'bold 13px Georgia, serif';
    ctx.fillStyle = '#f5edd8';
    if (slot.count !== null) ctx.fillText(String(slot.count), x + slotSize - 12, barY + slotSize - 10);
    if (slot.key) {
      ctx.fillStyle = '#c9a35c';
      ctx.font = 'bold 12px Georgia, serif';
      ctx.fillText(slot.key, x + 10, barY + 14);
    }
    ctx.font = '11px Georgia, serif';
    ctx.fillStyle = '#d8c9a3';
    ctx.fillText(slot.name, x + slotSize / 2, barY + slotSize + 14);
  }
  ctx.textAlign = 'left';
  // Controls, bottom left.
  ctx.fillStyle = 'rgba(20, 16, 10, 0.6)';
  ctx.fillRect(12, VIEW_HEIGHT - 66, 330, 54);
  ctx.fillStyle = '#e8dcc0';
  ctx.font = '13px Georgia, serif';
  ctx.fillText('WASD move · E gather · Click swing axe', 22, VIEW_HEIGHT - 46);
  ctx.fillText('B campfire (5 wood) · N shelter · Q spike wall', 22, VIEW_HEIGHT - 28);
  ctx.fillText('F eat · 1-3 select · R restart', 22, VIEW_HEIGHT - 12);
  // Message line.
  if (world.messageTime > 0 && world.message) {
    ctx.font = 'bold 16px Georgia, serif';
    const width = ctx.measureText(world.message).width;
    ctx.fillStyle = 'rgba(20, 16, 10, 0.72)';
    ctx.fillRect((VIEW_WIDTH - width) / 2 - 14, 114, width + 28, 30);
    ctx.fillStyle = '#f5edd8';
    ctx.textAlign = 'center';
    ctx.fillText(world.message, VIEW_WIDTH / 2, 130);
    ctx.textAlign = 'left';
  }
  // Gather prompt over the nearest resource.
  const target = nearestGatherable(world);
  if (target && world.player.gatherCooldown <= 0) {
    const camera = cameraFor(world);
    const label = target.kind === KIND_TREE ? 'E — Chop wood' : target.kind === KIND_ROCK ? 'E — Quarry stone' : 'E — Pick berries';
    ctx.font = 'bold 15px Georgia, serif';
    const width = ctx.measureText(label).width;
    const x = target.x - camera.x - width / 2 - 8;
    const y = target.y - camera.y - 66;
    ctx.fillStyle = 'rgba(20, 16, 10, 0.75)';
    ctx.fillRect(x, y, width + 16, 26);
    ctx.fillStyle = '#f2c94c';
    ctx.fillText(label, x + 8, y + 17);
  }
}

/** Draw the whole game world for the play screen. */
export function drawWorld(ctx, world, elapsed) {
  const camera = cameraFor(world);
  drawGround(ctx, world, camera, elapsed);
  // Depth order: everything sorted by its feet, so the survivor can walk behind trees.
  const drawables = [];
  for (const tree of world.trees) drawables.push({ y: tree.y, draw: () => drawTree(ctx, tree, camera, elapsed) });
  for (const rock of world.rocks) drawables.push({ y: rock.y, draw: () => drawRock(ctx, rock, camera) });
  for (const bush of world.bushes) drawables.push({ y: bush.y, draw: () => drawBush(ctx, bush, camera) });
  for (const structure of world.structures) {
    if (structure.kind === KIND_CAMPFIRE) drawables.push({ y: structure.y, draw: () => drawCampfire(ctx, structure, camera, elapsed) });
    else if (structure.kind === KIND_SHELTER) drawables.push({ y: structure.y, draw: () => drawShelter(ctx, structure, camera) });
    else drawables.push({ y: structure.y, draw: () => drawSpikeWall(ctx, structure, camera) });
  }
  for (const pickup of world.pickups) {
    drawables.push({
      y: pickup.y,
      draw: () => {
        const x = pickup.x - camera.x;
        const y = pickup.y - camera.y;
        ctx.font = '26px serif';
        ctx.textAlign = 'center';
        ctx.fillText('🍖', x, y + Math.sin(elapsed * 3) * 3);
        ctx.textAlign = 'left';
      },
    });
  }
  for (const wolf of world.wolves) {
    drawables.push({ y: wolf.y, draw: () => drawWolf(ctx, wolf, camera, elapsed, isNight(world)) });
  }
  drawables.push({ y: world.player.y, draw: () => drawPlayer(ctx, world, camera, elapsed) });
  drawables.sort((a, b) => a.y - b.y);
  for (const item of drawables) item.draw();
  // Axe reach ring while swinging.
  if (world.player.swingTime > 0) {
    const p = world.player;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(p.x - camera.x, p.y - camera.y, AXE_RANGE, Math.atan2(p.facingY, p.facingX) - 0.9, Math.atan2(p.facingY, p.facingX) + 0.9);
    ctx.stroke();
  }
  // Particles and floating score texts.
  for (const particle of world.particles) {
    ctx.globalAlpha = Math.max(0, particle.life * 2);
    ctx.fillStyle = particle.color;
    ctx.beginPath();
    ctx.arc(particle.x - camera.x, particle.y - camera.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.font = 'bold 16px Georgia, serif';
  ctx.textAlign = 'center';
  for (const text of world.floatingTexts) {
    ctx.globalAlpha = Math.max(0, text.life);
    ctx.fillStyle = '#f2c94c';
    ctx.fillText(text.text, text.x - camera.x, text.y - camera.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  // World edge: the clearing fades into dark pines.
  ctx.strokeStyle = 'rgba(20, 40, 20, 0.55)';
  ctx.lineWidth = 26;
  ctx.strokeRect(-13, -13, WORLD_WIDTH + 26, WORLD_HEIGHT + 26);
  drawNight(ctx, world, camera);
  drawHud(ctx, world);
}

/** The title screen, painted over a live daytime clearing. */
export function drawTitle(ctx, world, elapsed) {
  drawWorld(ctx, world, elapsed);
  ctx.fillStyle = 'rgba(10, 14, 10, 0.55)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f2c94c';
  ctx.font = 'bold 72px Georgia, serif';
  ctx.fillText('HOLLOWLIGHT', VIEW_WIDTH / 2, 240);
  ctx.fillStyle = '#f5edd8';
  ctx.font = 'italic 26px Georgia, serif';
  ctx.fillText('Survive the long night in the Hollow', VIEW_WIDTH / 2, 292);
  ctx.font = '18px Georgia, serif';
  ctx.fillStyle = '#e8dcc0';
  const lines = [
    'Gather wood, stone and hollowberries by day.',
    'Build a campfire before dark — its light keeps the wolves back.',
    'Raise a shelter to heal, spike walls to hold the line.',
    'Eat when hunger bites. See the dawn of day 2, then day 3…',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_WIDTH / 2, 360 + i * 30));
  ctx.fillStyle = '#f2c94c';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('Press ENTER or click to begin', VIEW_WIDTH / 2, 540);
  ctx.font = '15px Georgia, serif';
  ctx.fillStyle = '#d8c9a3';
  ctx.fillText('WASD move · E gather · Click swing axe · B campfire · N shelter · Q wall · F eat', VIEW_WIDTH / 2, 580);
  ctx.textAlign = 'left';
}

/** The game-over screen, with the run's story told in numbers. */
export function drawGameOver(ctx, world) {
  drawWorld(ctx, world, 0);
  ctx.fillStyle = 'rgba(10, 8, 8, 0.72)';
  ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#e86a4f';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText('The Hollow claims you', VIEW_WIDTH / 2, 260);
  ctx.fillStyle = '#f5edd8';
  ctx.font = 'italic 24px Georgia, serif';
  ctx.fillText(`You ${world.gameOverReason}.`, VIEW_WIDTH / 2, 310);
  ctx.font = '20px Georgia, serif';
  ctx.fillText(`You survived ${world.day - 1} night${world.day - 1 === 1 ? '' : 's'} · Score ${world.score}`, VIEW_WIDTH / 2, 360);
  ctx.fillText(`Wood ${world.player.wood} · Stone ${world.player.stone} · Berries ${world.player.berries}`, VIEW_WIDTH / 2, 394);
  ctx.fillStyle = '#f2c94c';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('Press R to try again', VIEW_WIDTH / 2, 470);
  ctx.textAlign = 'left';
}

/** Small debug readout for the screenshot tool: what the frame shows. */
export function debugState(world) {
  return {
    day: world.day,
    timeOfDay: round2(world.timeOfDay),
    night: isNight(world),
    health: Math.round(world.player.health),
    hunger: Math.round(world.player.hunger),
    wood: world.player.wood,
    stone: world.player.stone,
    berries: world.player.berries,
    meat: world.player.meat,
    wolves: world.wolves.length,
    structures: world.structures.map((s) => s.kind),
    score: world.score,
    gameOver: world.gameOver,
  };
}
