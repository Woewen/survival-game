// Hollowlight — the entry point: the loop, the screens, and the keys.
// The world lives in world.js, the drawing in render.js; this file only runs
// the game and hands the player's input to the world, one frame at a time.

import { DAY_LENGTH, VIEW_HEIGHT, VIEW_WIDTH } from './config.js';
import { attachInput, createInput, endFrame, moveVector, wasPressed } from './input.js';
import {
  KIND_CAMPFIRE,
  KIND_SHELTER,
  KIND_SPIKEWALL,
  buildStructure,
  createWorld,
  eatFood,
  gatherNearest,
  resetWorld,
  stepWorld,
  swingAxe,
} from './world.js';
import {
  SCREEN_OVER,
  SCREEN_PLAY,
  SCREEN_TITLE,
  debugState,
  drawGameOver,
  drawTitle,
  drawWorld,
  fitCanvas,
} from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const ctx = fitCanvas(canvas);

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 1) || 1;
const shotName = params.get('shot');
const world = createWorld(seed);
const input = createInput();
attachInput(input, canvas);

let screen = SCREEN_TITLE;
let elapsed = 0;
let lastTime = performance.now();
let staged = false;

if (shotName) {
  screen = stageShot(shotName, world);
  staged = true;
}

function canvasScale() {
  return {
    x: canvas.width / window.devicePixelRatio / VIEW_WIDTH,
    y: canvas.height / window.devicePixelRatio / VIEW_HEIGHT,
  };
}

/** The mouse position in world coordinates, for axe swings at a point. */
function mouseWorld() {
  const scale = canvasScale();
  const cameraX = Math.max(0, Math.min(2600 - VIEW_WIDTH, world.player.x - VIEW_WIDTH / 2));
  const cameraY = Math.max(0, Math.min(1800 - VIEW_HEIGHT, world.player.y - VIEW_HEIGHT / 2));
  return {
    x: cameraX + input.mouseX / scale.x,
    y: cameraY + input.mouseY / scale.y,
  };
}

function startGame() {
  resetWorld(world, seed);
  screen = SCREEN_PLAY;
  statusLine.textContent = 'Hollowlight: gather by day, keep the fire lit by night.';
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  elapsed += dt;

  if (screen === SCREEN_TITLE) {
    if (wasPressed(input, 'Enter') || wasPressed(input, 'Space') || input.mouseClicked) {
      startGame();
    }
    // The title screen plays the clearing behind it, slowly.
    stepWorld(world, dt, { x: 0, y: 0 });
    drawTitle(ctx, world, elapsed);
  } else if (screen === SCREEN_PLAY) {
    if (wasPressed(input, 'KeyE')) gatherNearest(world);
    if (wasPressed(input, 'KeyB')) buildStructure(world, KIND_CAMPFIRE);
    if (wasPressed(input, 'KeyN')) buildStructure(world, KIND_SHELTER);
    if (wasPressed(input, 'KeyQ')) buildStructure(world, KIND_SPIKEWALL);
    if (wasPressed(input, 'KeyF')) eatFood(world);
    if (wasPressed(input, 'Digit1')) world.player.selected = 0;
    if (wasPressed(input, 'Digit2')) world.player.selected = 1;
    if (wasPressed(input, 'Digit3')) world.player.selected = 2;
    if (wasPressed(input, 'KeyR')) {
      resetWorld(world, seed);
      say(world, 'A new start in the Hollow.');
    }
    if (input.mouseClicked) {
      const target = mouseWorld();
      swingAxe(world, target.x, target.y);
    }
    stepWorld(world, dt, moveVector(input));
    if (world.gameOver) {
      screen = SCREEN_OVER;
      statusLine.textContent = `Game over: you ${world.gameOverReason}. Score ${world.score}.`;
    }
    drawWorld(ctx, world, elapsed);
  } else {
    // Game over: R starts again, Enter too.
    if (wasPressed(input, 'KeyR') || wasPressed(input, 'Enter')) {
      startGame();
    }
    drawGameOver(ctx, world);
  }

  endFrame(input);
  requestAnimationFrame(frame);
}

function say(worldState, text) {
  worldState.message = text;
  worldState.messageTime = 3.5;
}

requestAnimationFrame(frame);

// A handle for the screenshot tool and for playtests: read the state, drive
// the game, and prove a shot staged the way it promised.
window.__survival = {
  state: () => debugState(world),
  world: () => world,
  staged: () => staged,
  shot: () => shotName,
  gather: () => gatherNearest(world),
  build: (kind) => buildStructure(world, kind),
  eat: () => eatFood(world),
  move: (x, y, seconds) => {
    const steps = Math.floor(seconds * 60);
    for (let i = 0; i < steps; i += 1) stepWorld(world, 1 / 60, { x, y });
  },
  idle: (seconds) => {
    const steps = Math.floor(seconds * 60);
    for (let i = 0; i < steps; i += 1) stepWorld(world, 1 / 60, { x: 0, y: 0 });
  },
};
