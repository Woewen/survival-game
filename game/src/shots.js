// Hollowlight — the four screenshot scenes behind ?shot=cover|gather|night|built.
// Each one plays the real rules forward from a fresh seeded world, steered by
// scripted moves that use the same gather/build calls a player uses, so the
// frame is what a short game really looks like and the same seed always gives
// the same frame.

import {
  KIND_CAMPFIRE,
  KIND_SHELTER,
  KIND_SPIKEWALL,
  buildStructure,
  createWorld,
  gatherNearest,
  isNight,
  resetWorld,
  spawnWolf,
  stepWorld,
} from './world.js';
import { makeRandom } from './random.js';

const STEP = 1 / 60;

/** Walk the player toward (x, y) for up to `seconds`, one step at a time. */
function walkTo(world, x, y, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const dx = x - world.player.x;
    const dy = y - world.player.y;
    const length = Math.hypot(dx, dy);
    if (length < 12) break;
    stepWorld(world, STEP, { x: dx / length, y: dy / length });
    if (world.gameOver) break;
  }
}

/** Idle the world for `seconds` with no input. */
function idle(world, seconds) {
  for (let i = 0; i < Math.floor(seconds / STEP); i += 1) {
    stepWorld(world, STEP, { x: 0, y: 0 });
    if (world.gameOver) break;
  }
}

/** Gather from the nearest resource until it is gone (or the player is full). */
function gatherUntilGone(world) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const target = world.trees.concat(world.rocks, world.bushes)
      .filter((item) => Math.hypot(item.x - world.player.x, item.y - world.player.y) < 74)
      .sort((a, b) => Math.hypot(a.x - world.player.x, a.y - world.player.y) - Math.hypot(b.x - world.player.x, b.y - world.player.y))[0];
    if (!target) break;
    walkTo(world, target.x, target.y, 6);
    while (world.player.gatherCooldown > 0) idle(world, 0.5);
    gatherNearest(world);
    idle(world, 0.5);
  }
}

/** The nearest tree to the player, for the gather scene. */
function nearestTree(world) {
  return world.trees
    .slice()
    .sort((a, b) => Math.hypot(a.x - world.player.x, a.y - world.player.y) - Math.hypot(b.x - world.player.x, b.y - world.player.y))[0];
}

/** The nearest berry bush to the player. */
function nearestBush(world) {
  return world.bushes
    .slice()
    .sort((a, b) => Math.hypot(a.x - world.player.x, a.y - world.player.y) - Math.hypot(b.x - world.player.x, b.y - world.player.y))[0];
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: cover (dusk, campfire lit, wolf closing in), gather (day, chopping a
 * pine), night (dark, fire lit, wolves attacking, hunger low), built (day, a
 * finished base). Any other name is the cover.
 */
export function stageShot(name, world) {
  const random = makeRandom(world.seed * 31 + 7);
  resetWorld(world, 1);
  const p = world.player;

  if (name === 'gather') {
    // A bright morning: walk to the nearest pine and chop it, then pick berries.
    world.timeOfDay = 0.18;
    const tree = nearestTree(world);
    walkTo(world, tree.x + 40, tree.y + 30, 10);
    for (let chop = 0; chop < 2; chop += 1) {
      while (world.player.gatherCooldown > 0) idle(world, 0.5);
      gatherNearest(world);
      idle(world, 0.4);
    }
    const bush = nearestBush(world);
    if (bush) {
      walkTo(world, bush.x + 36, bush.y + 24, 8);
      while (world.player.gatherCooldown > 0) idle(world, 0.5);
      gatherNearest(world);
    }
    // Back to the pine so the frame shows the chop in progress.
    walkTo(world, tree.x + 40, tree.y + 30, 8);
    world.timeOfDay = 0.2;
    world.wolvesSpawnedTonight = 99;
    idle(world, 0.2);
    return 'play';
  }

  if (name === 'night') {
    // Deep night: a lit campfire, three wolves closing in, hunger nearly gone.
    // Full health while staging so the wolves cannot end the scene early;
    // the final numbers are pinned at the end.
    world.timeOfDay = 0.78;
    p.health = 100;
    p.hunger = 100;
    p.wood = 12;
    p.berries = 1;
    const tree = nearestTree(world);
    walkTo(world, tree.x + 40, tree.y + 30, 8);
    gatherUntilGone(world);
    p.facingX = 0;
    p.facingY = 1;
    buildStructure(world, KIND_CAMPFIRE);
    // The wolves come at the survivor from three sides, just outside the firelight.
    // The survivor stands close to the fire, so they snarl at the ring's edge.
    world.wolves = [];
    const fire = world.structures.find((s) => s.kind === KIND_CAMPFIRE);
    for (let i = 0; i < 3; i += 1) {
      spawnWolf(world, random);
      const wolf = world.wolves[world.wolves.length - 1];
      const angle = -0.7 + i * 0.7;
      wolf.x = fire.x + Math.cos(angle) * 185;
      wolf.y = fire.y + Math.sin(angle) * 150;
    }
    walkTo(world, fire.x + 55, fire.y + 42, 4);
    p.facingX = 0.8;
    p.facingY = -0.6;
    idle(world, 2);
    world.timeOfDay = 0.78;
    world.wolvesSpawnedTonight = 99;
    p.health = 64;
    p.hunger = 18;
    return 'play';
  }

  if (name === 'built') {
    // A finished base in the morning sun: fire, shelter, and a wall of spikes,
    // spread out by walking between builds, then the survivor stands at its
    // south edge, facing the camp they raised.
    world.timeOfDay = 0.22;
    p.wood = 60;
    p.stone = 30;
    p.berries = 8;
    p.meat = 2;
    p.facingX = 0;
    p.facingY = 1;
    buildStructure(world, KIND_CAMPFIRE);
    const fire = world.structures.find((s) => s.kind === KIND_CAMPFIRE);
    walkTo(world, fire.x + 190, fire.y + 30, 6);
    p.facingX = -1;
    p.facingY = 0;
    buildStructure(world, KIND_SHELTER);
    walkTo(world, fire.x - 180, fire.y - 20, 8);
    p.facingX = 1;
    p.facingY = 0.3;
    buildStructure(world, KIND_SPIKEWALL);
    walkTo(world, fire.x + 40, fire.y - 170, 8);
    p.facingX = 0;
    p.facingY = 1;
    buildStructure(world, KIND_SPIKEWALL);
    // Gather a little more so the pack reads full, then stand by the fire.
    const tree = nearestTree(world);
    walkTo(world, tree.x + 40, tree.y + 30, 8);
    gatherNearest(world);
    walkTo(world, fire.x + 40, fire.y + 95, 6);
    p.facingX = 0;
    p.facingY = -1;
    world.timeOfDay = 0.22;
    world.wolvesSpawnedTonight = 99;
    idle(world, 0.3);
    return 'play';
  }

  // Cover: dusk, the survivor by a lit campfire with wood in the pack, a wolf
  // slipping out of the trees as the light fails.
  world.timeOfDay = 0.55;
  const tree = nearestTree(world);
  walkTo(world, tree.x + 40, tree.y + 30, 8);
  gatherUntilGone(world);
  p.facingX = 0;
  p.facingY = 1;
  buildStructure(world, KIND_CAMPFIRE);
  const fire = world.structures.find((s) => s.kind === KIND_CAMPFIRE);
  // Exactly one wolf, closing in from the trees — the staging may have let
  // others in while the clock ran, so clear them out.
  world.wolves = [];
  spawnWolf(world, random);
  const wolf = world.wolves[world.wolves.length - 1];
  wolf.x = fire.x + 260;
  wolf.y = fire.y - 120;
  idle(world, 2.5);
  // Stand close to the fire, facing the wolf.
  walkTo(world, fire.x + 70, fire.y + 50, 3);
  p.facingX = 0.8;
  p.facingY = -0.6;
  world.timeOfDay = 0.55;
  world.wolvesSpawnedTonight = 99;
  p.health = 100;
  p.hunger = 90;
  p.wood = 12;
  p.berries = 4;
  return 'play';
}

/** True when the staged world is in the state the scene promises. */
export function shotIsReady(name, world) {
  if (name === 'night') return isNight(world) && world.wolves.length >= 2;
  if (name === 'built') return world.structures.length >= 3;
  if (name === 'gather') return world.player.wood > 0;
  return world.structures.some((s) => s.kind === KIND_CAMPFIRE) && world.wolves.length >= 1;
}
