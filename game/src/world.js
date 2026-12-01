// Hollowlight — the world and its rules: the clearing, what grows in it, the
// survivor, the wolves, and the day that turns into night.
// This file owns the simulation; render.js only draws what it finds here.

import {
  AXE_COOLDOWN,
  AXE_DAMAGE,
  AXE_RANGE,
  BERRY_FOOD,
  BUSH_BERRIES,
  CAMPFIRE_HEAL,
  COST_CAMPFIRE,
  COST_SHELTER,
  COST_SPIKEWALL,
  COUNT_BUSHES,
  COUNT_FLOWERS,
  COUNT_GRASS_TUFTS,
  COUNT_ROCKS,
  COUNT_TREES,
  DAY_LENGTH,
  GATHER_COOLDOWN,
  GATHER_RANGE,
  HUNGER_DRAIN,
  MEAT_FOOD,
  NIGHT_END,
  NIGHT_START,
  PLAYER_MAX_HEALTH,
  PLAYER_MAX_HUNGER,
  PLAYER_RADIUS,
  PLAYER_SPEED,
  ROCK_STONE,
  SCORE_BUILD,
  SCORE_DAWN,
  SCORE_GATHER,
  SCORE_WOLF,
  SHELTER_HEAL,
  STARVE_DAMAGE,
  TREE_WOOD,
  WOLF_BITE,
  WOLF_BITE_COOLDOWN,
  WOLF_FIRE_KEEPOUT,
  WOLF_HEALTH,
  WOLF_SPEED_DAY,
  WOLF_SPEED_NIGHT,
  WOLVES_PER_NIGHT,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './config.js';
import { makeRandom, pick, range, rangeInt } from './random.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';
export const KIND_CAMPFIRE = 'campfire';
export const KIND_SHELTER = 'shelter';
export const KIND_SPIKEWALL = 'spikewall';

const TREE_COLORS = ['#2e6b34', '#357a3a', '#27602c', '#3d8a41'];
const WOLF_COATS = ['#6b6f78', '#7d7468', '#565b66'];

/** Clamp `value` into [min, max]. */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** A fresh world for `seed`: the clearing, its growth, and a survivor at its heart. */
export function createWorld(seed) {
  const random = makeRandom(seed);
  const centreX = WORLD_WIDTH / 2;
  const centreY = WORLD_HEIGHT / 2;
  const world = {
    seed,
    timeOfDay: 0.08,
    day: 1,
    elapsed: 0,
    score: 0,
    gameOver: false,
    gameOverReason: '',
    message: '',
    messageTime: 0,
    wolvesSpawnedTonight: 0,
    player: {
      x: centreX,
      y: centreY,
      facingX: 0,
      facingY: 1,
      health: PLAYER_MAX_HEALTH,
      hunger: PLAYER_MAX_HUNGER,
      wood: 0,
      stone: 0,
      berries: 0,
      meat: 0,
      selected: 0, // 0 axe, 1 berries, 2 meat
      swingTime: 0,
      gatherCooldown: 0,
      axeCooldown: 0,
      hurtFlash: 0,
      steps: 0,
    },
    trees: [],
    rocks: [],
    bushes: [],
    wolves: [],
    structures: [],
    pickups: [],
    flowers: [],
    grassTufts: [],
    pond: { x: WORLD_WIDTH * 0.2, y: WORLD_HEIGHT * 0.24, rx: 190, ry: 120 },
    particles: [],
    floatingTexts: [],
  };
  const scatter = (count, minEdge) => {
    const spots = [];
    for (let i = 0; i < count; i += 1) {
      const x = range(random, minEdge, WORLD_WIDTH - minEdge);
      const y = range(random, minEdge, WORLD_HEIGHT - minEdge);
      if (distance(x, y, centreX, centreY) < 190) continue;
      if (distance(x, y, world.pond.x, world.pond.y) < 250) continue;
      spots.push({ x, y });
    }
    return spots;
  };
  for (const spot of scatter(COUNT_TREES, 60)) {
    world.trees.push({
      kind: KIND_TREE, x: spot.x, y: spot.y, hits: 3,
      size: range(random, 0.85, 1.25), color: pick(random, TREE_COLORS),
      sway: range(random, 0, Math.PI * 2),
    });
  }
  for (const spot of scatter(COUNT_ROCKS, 60)) {
    world.rocks.push({ kind: KIND_ROCK, x: spot.x, y: spot.y, hits: 3, size: range(random, 0.8, 1.3) });
  }
  for (const spot of scatter(COUNT_BUSHES, 60)) {
    world.bushes.push({ kind: KIND_BUSH, x: spot.x, y: spot.y, hits: 2, size: range(random, 0.9, 1.2) });
  }
  for (const spot of scatter(COUNT_FLOWERS, 30)) {
    world.flowers.push({ x: spot.x, y: spot.y, color: pick(random, ['#e8e36a', '#e89ac0', '#f2f2f2', '#e8a35c']) });
  }
  for (const spot of scatter(COUNT_GRASS_TUFTS, 30)) {
    world.grassTufts.push({ x: spot.x, y: spot.y, lean: range(random, -0.4, 0.4) });
  }
  return world;
}

/** Reset the world in place to a fresh seeded clearing. */
export function resetWorld(world, seed) {
  const fresh = createWorld(seed);
  for (const key of Object.keys(fresh)) world[key] = fresh[key];
}

/** Is it night right now? */
export function isNight(world) {
  return world.timeOfDay >= NIGHT_START && world.timeOfDay < NIGHT_END;
}

/** 0 in full daylight, 1 in the depth of night — for the light overlay. */
export function darkness(world) {
  const t = world.timeOfDay;
  if (t < 0.5) return 0;
  if (t < NIGHT_START) return (t - 0.5) / (NIGHT_START - 0.5) * 0.55;
  if (t < NIGHT_END) return 0.55 + (t - NIGHT_START) / (NIGHT_END - NIGHT_START) * 0.45;
  return 1 - (t - NIGHT_END) / (1 - NIGHT_END) * 1;
}

/** A short line of feedback under the HUD, shown for a few seconds. */
export function say(world, text) {
  world.message = text;
  world.messageTime = 3.5;
}

function addScore(world, points, x, y, label) {
  world.score += points;
  world.floatingTexts.push({ x, y, text: `+${points} ${label}`, life: 1.4 });
}

function addParticles(world, x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 70;
    world.particles.push({
      x, y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      life: 0.5 + Math.random() * 0.4,
      color,
      size: 2 + Math.random() * 3,
    });
  }
}

/** The nearest gatherable thing within reach, or null. */
export function nearestGatherable(world) {
  const p = world.player;
  let best = null;
  let bestDistance = GATHER_RANGE;
  const consider = (item) => {
    const d = distance(p.x, p.y, item.x, item.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = item;
    }
  };
  for (const tree of world.trees) consider(tree);
  for (const rock of world.rocks) consider(rock);
  for (const bush of world.bushes) consider(bush);
  return best;
}

/** Gather from the nearest tree, rock or berry bush. Returns what was taken. */
export function gatherNearest(world) {
  const p = world.player;
  if (p.gatherCooldown > 0 || world.gameOver) return null;
  const target = nearestGatherable(world);
  if (!target) {
    say(world, 'Nothing to gather here — walk up to a tree, rock or berry bush.');
    return null;
  }
  p.gatherCooldown = GATHER_COOLDOWN;
  target.hits -= 1;
  if (target.kind === KIND_TREE) {
    p.wood += TREE_WOOD;
    addParticles(world, target.x, target.y - 20, '#8a6b42', 10);
    addScore(world, SCORE_GATHER, target.x, target.y - 46, 'wood');
    say(world, `Chopped wood (+${TREE_WOOD}).`);
    if (target.hits <= 0) {
      world.trees = world.trees.filter((t) => t !== target);
      say(world, 'The pine came down — good timber.');
    }
  } else if (target.kind === KIND_ROCK) {
    p.stone += ROCK_STONE;
    addParticles(world, target.x, target.y - 8, '#9a9a9a', 10);
    addScore(world, SCORE_GATHER, target.x, target.y - 30, 'stone');
    say(world, `Quarried stone (+${ROCK_STONE}).`);
    if (target.hits <= 0) {
      world.rocks = world.rocks.filter((r) => r !== target);
    }
  } else {
    p.berries += BUSH_BERRIES;
    addParticles(world, target.x, target.y - 12, '#c94f6d', 10);
    addScore(world, SCORE_GATHER, target.x, target.y - 30, 'berries');
    say(world, `Picked hollowberries (+${BUSH_BERRIES}). Eat them with F or slot 2.`);
    if (target.hits <= 0) {
      world.bushes = world.bushes.filter((b) => b !== target);
    }
  }
  return target.kind;
}

/** Can the survivor afford `cost` (an object like {wood: 5})? */
export function canAfford(world, cost) {
  return Object.entries(cost).every(([item, amount]) => world.player[item] >= amount);
}

function payCost(world, cost) {
  for (const [item, amount] of Object.entries(cost)) world.player[item] -= amount;
}

/**
 * Build `kind` beside the survivor: campfire (B), shelter (N), spike wall (Q).
 * Returns true when something was raised.
 */
export function buildStructure(world, kind) {
  const p = world.player;
  if (world.gameOver) return false;
  const cost = kind === KIND_CAMPFIRE ? COST_CAMPFIRE : kind === KIND_SHELTER ? COST_SHELTER : COST_SPIKEWALL;
  if (!canAfford(world, cost)) {
    const missing = Object.entries(cost)
      .filter(([item, amount]) => p[item] < amount)
      .map(([item, amount]) => `${amount - p[item]} more ${item}`)
      .join(', ');
    say(world, `Need ${missing} first.`);
    return false;
  }
  payCost(world, cost);
  const angle = Math.atan2(p.facingY, p.facingX);
  const distanceOut = kind === KIND_SPIKEWALL ? 56 : 64;
  const structure = {
    kind,
    x: p.x + Math.cos(angle) * distanceOut,
    y: p.y + Math.sin(angle) * distanceOut,
    angle,
    lit: kind === KIND_CAMPFIRE,
    flame: Math.random() * Math.PI * 2,
  };
  // A campfire must not land on water or on top of another structure.
  if (kind === KIND_CAMPFIRE) {
    structure.x = clamp(structure.x, 60, WORLD_WIDTH - 60);
    structure.y = clamp(structure.y, 60, WORLD_HEIGHT - 60);
  }
  world.structures.push(structure);
  addScore(world, SCORE_BUILD, structure.x, structure.y - 40, kind === KIND_CAMPFIRE ? 'campfire!' : kind === KIND_SHELTER ? 'shelter!' : 'wall!');
  addParticles(world, structure.x, structure.y, '#e8a35c', 14);
  say(world, kind === KIND_CAMPFIRE
    ? 'Campfire lit — its light keeps the wolves back.'
    : kind === KIND_SHELTER
      ? 'Shelter raised — rest inside to heal.'
      : 'Spike wall up — wolves will think twice.');
  return true;
}

/** Eat one berry (F) or one piece of roast meat. Returns true when something was eaten. */
export function eatFood(world) {
  const p = world.player;
  if (world.gameOver) return false;
  if (p.selected === 2 && p.meat > 0) {
    p.meat -= 1;
    p.hunger = clamp(p.hunger + MEAT_FOOD, 0, PLAYER_MAX_HUNGER);
    say(world, `Ate roast wolf-meat (+${MEAT_FOOD} hunger).`);
    return true;
  }
  if (p.berries > 0) {
    p.berries -= 1;
    p.hunger = clamp(p.hunger + BERRY_FOOD, 0, PLAYER_MAX_HUNGER);
    say(world, `Ate hollowberries (+${BERRY_FOOD} hunger).`);
    return true;
  }
  say(world, 'Nothing to eat — gather berries from the bushes.');
  return false;
}

/** Swing the axe at the mouse (or facing) direction; hurts the nearest wolf in range. */
export function swingAxe(world, targetX, targetY) {
  const p = world.player;
  if (p.axeCooldown > 0 || world.gameOver) return false;
  p.axeCooldown = AXE_COOLDOWN;
  p.swingTime = 0.25;
  const angle = Math.atan2(targetY - p.y, targetX - p.x);
  p.facingX = Math.cos(angle);
  p.facingY = Math.sin(angle);
  let hit = null;
  let bestDistance = AXE_RANGE;
  for (const wolf of world.wolves) {
    const d = distance(p.x, p.y, wolf.x, wolf.y);
    if (d < bestDistance + 18) {
      const wolfAngle = Math.atan2(wolf.y - p.y, wolf.x - p.x);
      let diff = Math.abs(wolfAngle - angle);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff < 1.1) {
        bestDistance = d;
        hit = wolf;
      }
    }
  }
  if (hit) {
    hit.health -= AXE_DAMAGE;
    hit.flash = 0.25;
    hit.x += Math.cos(angle) * 26;
    hit.y += Math.sin(angle) * 26;
    addParticles(world, hit.x, hit.y, '#c94f6d', 8);
    if (hit.health <= 0) {
      world.wolves = world.wolves.filter((w) => w !== hit);
      world.pickups.push({ kind: 'meat', x: hit.x, y: hit.y, amount: 1 });
      addScore(world, SCORE_WOLF, hit.x, hit.y - 30, 'wolf driven off!');
      say(world, 'Wolf driven off — it left roast meat behind.');
    }
  }
  return hit !== null;
}

/** Bring a wolf into the world at the edge nearest the survivor's side. */
export function spawnWolf(world, random) {
  const p = world.player;
  const side = rangeInt(random, 0, 3);
  let x;
  let y;
  if (side === 0) { x = range(random, 100, WORLD_WIDTH - 100); y = 80; }
  else if (side === 1) { x = range(random, 100, WORLD_WIDTH - 100); y = WORLD_HEIGHT - 80; }
  else if (side === 2) { x = 80; y = range(random, 100, WORLD_HEIGHT - 100); }
  else { x = WORLD_WIDTH - 80; y = range(random, 100, WORLD_HEIGHT - 100); }
  world.wolves.push({
    x, y,
    health: WOLF_HEALTH,
    coat: pick(random, WOLF_COATS),
    biteCooldown: 0,
    flash: 0,
    howl: range(random, 0, Math.PI * 2),
    speedJitter: range(random, 0.9, 1.1),
  });
  world.wolvesSpawnedTonight += 1;
}

/** The nearest lit campfire to a point, or null. */
function nearestLitCampfire(world, x, y) {
  let best = null;
  let bestDistance = Infinity;
  for (const structure of world.structures) {
    if (structure.kind !== KIND_CAMPFIRE || !structure.lit) continue;
    const d = distance(x, y, structure.x, structure.y);
    if (d < bestDistance) {
      bestDistance = d;
      best = structure;
    }
  }
  return best === null ? null : { structure: best, distance: bestDistance };
}

/** Is the survivor inside a shelter right now? */
export function insideShelter(world) {
  const p = world.player;
  return world.structures.some((s) => s.kind === KIND_SHELTER && distance(p.x, p.y, s.x, s.y) < 70);
}

/** Is the survivor close enough to a lit campfire to feel its warmth? */
export function nearCampfire(world) {
  const p = world.player;
  const found = nearestLitCampfire(world, p.x, p.y);
  return found !== null && found.distance < 150;
}

/** Advance the world by `dt` seconds with the movement vector `move`. */
export function stepWorld(world, dt, move) {
  const p = world.player;
  if (world.gameOver) {
    world.elapsed += dt;
    return;
  }
  world.elapsed += dt;
  world.timeOfDay += dt / DAY_LENGTH;
  if (world.timeOfDay >= 1) {
    world.timeOfDay -= 1;
    world.day += 1;
    world.wolvesSpawnedTonight = 0;
    addScore(world, SCORE_DAWN, p.x, p.y - 50, `dawn of day ${world.day}!`);
    say(world, `Dawn of day ${world.day} — you survived the night.`);
  }

  // Night brings wolves: a few each night, more as the days wear on.
  if (isNight(world)) {
    const wanted = Math.min(WOLVES_PER_NIGHT + world.day - 1, 7);
    if (world.wolvesSpawnedTonight < wanted && world.wolves.length < wanted) {
      const random = makeRandom(world.seed * 7919 + world.day * 131 + world.wolvesSpawnedTonight * 17 + Math.floor(world.elapsed));
      spawnWolf(world, random);
      if (world.wolvesSpawnedTonight === 1) say(world, 'Howls in the dark — wolves are coming!');
    }
  }

  // Move the survivor, kept inside the clearing and out of the pond.
  const speed = PLAYER_SPEED * (insideShelter(world) ? 0.6 : 1);
  const nextX = clamp(p.x + move.x * speed * dt, PLAYER_RADIUS, WORLD_WIDTH - PLAYER_RADIUS);
  const nextY = clamp(p.y + move.y * speed * dt, PLAYER_RADIUS, WORLD_HEIGHT - PLAYER_RADIUS);
  const pond = world.pond;
  const inPond = ((nextX - pond.x) / pond.rx) ** 2 + ((nextY - pond.y) / pond.ry) ** 2 < 1;
  if (!inPond) {
    p.x = nextX;
    p.y = nextY;
    if (move.x !== 0 || move.y !== 0) {
      p.facingX = move.x;
      p.facingY = move.y;
      p.steps += dt * 9;
    }
  }
  // Solid things block the way: trees, rocks, structures, wolves.
  const solids = [...world.trees, ...world.rocks, ...world.structures, ...world.wolves];
  for (const solid of solids) {
    const radius = solid.kind === KIND_TREE ? 22 : solid.kind === KIND_ROCK ? 26 : solid.kind === KIND_CAMPFIRE ? 26 : solid.kind === KIND_SHELTER ? 58 : solid.kind === KIND_SPIKEWALL ? 30 : 20;
    const d = distance(p.x, p.y, solid.x, solid.y);
    const min = PLAYER_RADIUS + radius - 6;
    if (d > 0 && d < min) {
      const push = (min - d) / d;
      p.x += (p.x - solid.x) * push;
      p.y += (p.y - solid.y) * push;
    }
  }

  // Hunger always falls; starving hurts. Warmth heals.
  p.hunger = clamp(p.hunger - HUNGER_DRAIN * dt, 0, PLAYER_MAX_HUNGER);
  if (p.hunger <= 0) {
    p.health -= STARVE_DAMAGE * dt;
    if (Math.floor(world.elapsed * 2) !== Math.floor((world.elapsed - dt) * 2)) {
      say(world, 'Starving! Eat berries or meat — now.');
    }
  }
  if (nearCampfire(world)) p.health = clamp(p.health + CAMPFIRE_HEAL * dt, 0, PLAYER_MAX_HEALTH);
  if (insideShelter(world)) p.health = clamp(p.health + SHELTER_HEAL * dt, 0, PLAYER_MAX_HEALTH);

  // Cooldowns tick down.
  p.gatherCooldown = Math.max(0, p.gatherCooldown - dt);
  p.axeCooldown = Math.max(0, p.axeCooldown - dt);
  p.swingTime = Math.max(0, p.swingTime - dt);
  p.hurtFlash = Math.max(0, p.hurtFlash - dt);
  if (world.messageTime > 0) world.messageTime -= dt;

  // Pick up meat left behind.
  for (const pickup of [...world.pickups]) {
    if (distance(p.x, p.y, pickup.x, pickup.y) < 40) {
      p.meat += pickup.amount;
      say(world, `Picked up roast meat (+${pickup.amount}). Slot 3 to eat it.`);
      world.pickups = world.pickups.filter((item) => item !== pickup);
    }
  }

  // The wolves hunt.
  for (const wolf of world.wolves) {
    wolf.flash = Math.max(0, wolf.flash - dt);
    wolf.biteCooldown = Math.max(0, wolf.biteCooldown - dt);
    wolf.howl += dt;
    const fire = nearestLitCampfire(world, wolf.x, wolf.y);
    const distanceToPlayer = distance(wolf.x, wolf.y, p.x, p.y);
    let targetX = p.x;
    let targetY = p.y;
    // A wolf will not step inside a campfire's keep-out ring to reach you.
    if (fire && fire.distance < WOLF_FIRE_KEEPOUT && distanceToPlayer < 320) {
      const awayX = wolf.x - fire.structure.x;
      const awayY = wolf.y - fire.structure.y;
      const away = Math.hypot(awayX, awayY) || 1;
      targetX = wolf.x + (awayX / away) * 200;
      targetY = wolf.y + (awayY / away) * 200;
    }
    const dx = targetX - wolf.x;
    const dy = targetY - wolf.y;
    const length = Math.hypot(dx, dy) || 1;
    const speed = (isNight(world) ? WOLF_SPEED_NIGHT : WOLF_SPEED_DAY) * wolf.speedJitter;
    wolf.x += (dx / length) * speed * dt;
    wolf.y += (dy / length) * speed * dt;
    wolf.x = clamp(wolf.x, 30, WORLD_WIDTH - 30);
    wolf.y = clamp(wolf.y, 30, WORLD_HEIGHT - 30);
    // A spike wall stops a wolf cold and hurts it.
    for (const structure of world.structures) {
      if (structure.kind !== KIND_SPIKEWALL) continue;
      if (distance(wolf.x, wolf.y, structure.x, structure.y) < 46) {
        wolf.health -= 20 * dt;
        wolf.x -= (dx / length) * speed * dt * 1.6;
        wolf.y -= (dy / length) * speed * dt * 1.6;
      }
    }
    if (wolf.health <= 0) {
      world.wolves = world.wolves.filter((w) => w !== wolf);
      addScore(world, SCORE_WOLF, wolf.x, wolf.y - 30, 'wolf bled out!');
      continue;
    }
    // The bite.
    if (distanceToPlayer < 34 && wolf.biteCooldown <= 0) {
      wolf.biteCooldown = WOLF_BITE_COOLDOWN;
      p.health -= WOLF_BITE;
      p.hurtFlash = 0.4;
      addParticles(world, p.x, p.y, '#c94f6d', 8);
      say(world, 'A wolf bit you! Swing the axe (click) or get to the fire!');
    }
  }

  // Campfire flames flicker; particles and floating texts age out.
  for (const structure of world.structures) {
    if (structure.kind === KIND_CAMPFIRE) structure.flame += dt * 7;
  }
  for (const particle of world.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 60 * dt;
    particle.life -= dt;
  }
  world.particles = world.particles.filter((particle) => particle.life > 0);
  for (const text of world.floatingTexts) {
    text.y -= 26 * dt;
    text.life -= dt;
  }
  world.floatingTexts = world.floatingTexts.filter((text) => text.life > 0);

  if (p.health <= 0) {
    p.health = 0;
    world.gameOver = true;
    world.gameOverReason = p.hunger <= 0 ? 'starved in the Hollow' : 'taken by the wolves';
    say(world, `You ${world.gameOverReason}. The Hollow keeps your story.`);
  }
}
