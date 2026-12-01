// Hollowlight — tuning numbers for the whole game, in one place.
// Every value here is a design choice, not a magic number buried in logic.
export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 800;

export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1800;

// One full day (dawn to dawn) lasts this long in seconds.
export const DAY_LENGTH = 90;
// timeOfDay runs 0..1; daylight is 0.04..0.55, dusk 0.55..0.62, night 0.62..0.96.
export const NIGHT_START = 0.62;
export const NIGHT_END = 0.96;

export const PLAYER_SPEED = 250;
export const PLAYER_RADIUS = 17;
export const PLAYER_MAX_HEALTH = 100;
export const PLAYER_MAX_HUNGER = 100;

// Hunger falls this fast per second; at zero hunger the survivor starves.
export const HUNGER_DRAIN = 0.5;
export const STARVE_DAMAGE = 2.5;
// Standing beside a lit campfire or inside a shelter heals this fast.
export const CAMPFIRE_HEAL = 2.0;
export const SHELTER_HEAL = 3.0;

export const GATHER_RANGE = 74;
export const GATHER_COOLDOWN = 0.4;
export const TREE_WOOD = 3;
export const ROCK_STONE = 3;
export const BUSH_BERRIES = 4;

// What each structure costs, in gathered goods.
export const COST_CAMPFIRE = { wood: 5 };
export const COST_SHELTER = { wood: 8, stone: 4 };
export const COST_SPIKEWALL = { wood: 4 };

// The axe swing: how far it reaches, how much it hurts, how fast it repeats.
export const AXE_RANGE = 62;
export const AXE_DAMAGE = 15;
export const AXE_COOLDOWN = 0.45;

export const WOLF_HEALTH = 30;
export const WOLF_SPEED_DAY = 120;
export const WOLF_SPEED_NIGHT = 185;
export const WOLF_BITE = 8;
export const WOLF_BITE_COOLDOWN = 1.0;
// Wolves keep this far from a lit campfire; they will not cross it to reach you.
export const WOLF_FIRE_KEEPOUT = 130;
// How many wolves the night can hold at once (more each night).
export const WOLVES_PER_NIGHT = 3;

// Eating.
export const BERRY_FOOD = 22;
export const MEAT_FOOD = 45;

// Scoring.
export const SCORE_GATHER = 10;
export const SCORE_BUILD = 50;
export const SCORE_WOLF = 30;
export const SCORE_DAWN = 200;

// World dressing counts, picked by the seeded generator.
export const COUNT_TREES = 46;
export const COUNT_ROCKS = 22;
export const COUNT_BUSHES = 16;
export const COUNT_FLOWERS = 70;
export const COUNT_GRASS_TUFTS = 130;
