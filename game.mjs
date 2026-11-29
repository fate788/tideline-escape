export const VIEW_W = 960;
export const VIEW_H = 540;

const WIDTH = 26;
const HEIGHT = 38;
const RUN_SPEED = 240;
const GRAVITY = 1150;
const JUMP_SPEED = 510;
const DASH_SPEED = 840;
const DASH_TIME = 0.19;
const HOOK_SPEED = 650;
const HOOK_RANGE = 300;
const INPUT_WINDOW = 0.09;
const FRAME = 1 / 60;

const approach = (value, target, amount) => value + Math.sign(target - value) * Math.min(Math.abs(target - value), amount);
const intersects = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const verticalOverlap = (a, b) => a.y < b.y + b.h && a.y + a.h > b.y;
const horizontalOverlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x;
const centerX = player => player.x + player.w / 2;
const centerY = player => player.y + player.h / 2;

function tideAt(level, time) {
  const water = level.water;
  if (!water) return VIEW_H + 72;
  const risingFor = Math.max(0, time - (water.delay ?? 0));
  return Math.max(water.minY ?? 0, water.baseY - (water.rise ?? 0) * risingFor);
}

function addEvent(run, type, x = centerX(run.player), y = centerY(run.player), detail = {}) {
  run.events.push({ type, x, y, ...detail });
}

export function createRun(level) {
  const player = {
    x: level.spawn.x, y: level.spawn.y, w: WIDTH, h: HEIGHT,
    vx: 0, vy: 0, facing: 1, grounded: false, hp: 3, invulnerable: 0,
    dash: 0, dashReady: true, grapple: null,
    coyote: 0, jumpBuffer: 0, dashCooldown: 0, dashDirection: 1,
    usedHook: false, carry: 0,
  };
  return {
    level, player, ticks: 0, time: 0, status: 'playing', sparks: 0, cores: 0,
    goalCores: level.goalCores ?? level.pickups.filter(pickup => pickup.kind === 'core').length,
    checkpoint: -1, checkpointState: null, retries: 0, collected: new Set(), defeated: new Set(),
    events: [], waterY: tideAt(level, 0), held: { jump: false, hook: false, dash: false },
  };
}

export function dronePosition(drone, time) {
  const phase = time * (drone.speed ?? 1.65) + (drone.phase ?? 0);
  return { x: drone.x + (drone.amp ?? 0) * Math.sin(phase), y: drone.y };
}

export function selectAnchor(run) {
  const player = run.player;
  let choice;
  let best = Infinity;
  let hasForward = false;
  for (const anchor of run.level.anchors) {
    const x = anchor.x - centerX(player);
    const y = anchor.y - centerY(player);
    const distance = Math.hypot(x, y);
    if (distance < 36 || distance > HOOK_RANGE || y > 24) continue;
    const forward = x * player.facing >= -12;
    if (hasForward && !forward) continue;
    if (forward && !hasForward || distance < best) {
      choice = anchor;
      best = distance;
      hasForward = forward;
    }
  }
  return choice;
}

function takeCheckpoint(run, index) {
  run.checkpoint = index;
  run.checkpointState = {
    time: run.time, ticks: run.ticks, sparks: run.sparks, cores: run.cores,
    collected: new Set(run.collected), defeated: new Set(run.defeated),
  };
  addEvent(run, 'checkpoint', undefined, undefined, { index });
}

export function retryRun(previous) {
  const run = createRun(previous.level);
  if (previous.checkpoint < 0) return run;

  const checkpoint = previous.level.checkpoints[previous.checkpoint];
  const saved = previous.checkpointState;
  run.player.x = checkpoint.spawn?.x ?? checkpoint.x + (checkpoint.w - WIDTH) / 2;
  run.player.y = checkpoint.spawn?.y ?? checkpoint.y + checkpoint.h - HEIGHT;
  run.player.invulnerable = 0.45;
  run.checkpoint = previous.checkpoint;
  run.checkpointState = saved;
  run.retries = previous.retries + 1;
  run.ticks = saved.ticks;
  run.time = saved.time;
  run.waterY = tideAt(previous.level, run.time);
  run.sparks = saved.sparks;
  run.cores = saved.cores;
  run.collected = new Set(saved.collected);
  run.defeated = new Set(saved.defeated);
  return run;
}

function moveHorizontally(level, player, distance) {
  if (!distance) return false;
  const origin = player.x;
  const target = origin + distance;
  let position = Math.max(0, Math.min(level.width - player.w, target));
  for (const platform of level.platforms) {
    if (platform.oneWay || !verticalOverlap(player, platform)) continue;
    const left = platform.x - player.w;
    const right = platform.x + platform.w;
    if (distance > 0 && origin <= left && left < position) position = left;
    if (distance < 0 && origin >= right && right > position) position = right;
  }
  player.x = position;
  if (position === target) return false;
  player.vx = 0;
  return true;
}

function moveVertically(level, player, distance) {
  if (!distance) return false;
  const origin = player.y;
  const target = origin + distance;
  let position = Math.max(-96, target);
  let ground = false;
  for (const platform of level.platforms) {
    if (!horizontalOverlap(player, platform)) continue;
    const top = platform.y - player.h;
    const bottom = platform.y + platform.h;
    if (distance > 0 && origin <= top && top <= position) {
      position = top;
      ground = true;
    }
    if (distance < 0 && !platform.oneWay && origin >= bottom && bottom >= position) position = bottom;
  }
  player.y = position;
  player.grounded = ground;
  if (position === target && !ground) return false;
  player.vy = 0;
  return true;
}

function launchHook(run, anchor) {
  const player = run.player;
  player.grapple = anchor;
  player.usedHook = true;
  player.grounded = false;
  player.coyote = 0;
  addEvent(run, 'hook', undefined, undefined, { target: anchor });
}

function releaseHook(player, forward) {
  player.grapple = null;
  player.carry = 0.27;
  player.vx = Math.sign(forward || player.vx || player.facing) * Math.max(266, Math.min(395, Math.abs(player.vx) * 0.68));
  player.vy = Math.min(-185, player.vy * 0.42);
}

function followHook(player) {
  const x = player.grapple.x - centerX(player);
  const y = player.grapple.y - centerY(player);
  const distance = Math.hypot(x, y);
  if (distance <= 31) {
    releaseHook(player, x);
    return;
  }
  player.vx = HOOK_SPEED * x / distance;
  player.vy = HOOK_SPEED * y / distance;
  if (Math.abs(x) >= 10) player.facing = Math.sign(x);
}

function locomotion(run, input, pressed, dt) {
  const player = run.player;
  const wasGrounded = player.grounded;
  for (const timer of ['invulnerable', 'dashCooldown', 'coyote', 'jumpBuffer', 'carry']) {
    player[timer] = Math.max(0, player[timer] - dt);
  }
  if (wasGrounded) player.coyote = INPUT_WINDOW;
  if (pressed.jump) player.jumpBuffer = INPUT_WINDOW;
  const axis = Number(Boolean(input.right)) - Number(Boolean(input.left));
  if (axis && !player.dash && !player.grapple) player.facing = axis;

  if (pressed.dash && player.dashReady && player.dashCooldown === 0) {
    player.dash = DASH_TIME;
    player.dashReady = false;
    player.dashCooldown = 0.43;
    player.dashDirection = axis || player.facing;
    player.grapple = null;
    player.usedHook = false;
    player.grounded = false;
    player.coyote = 0;
    addEvent(run, 'dash');
  }

  if (player.dash > 0) {
    player.facing = player.dashDirection;
    player.vx = player.dashDirection * DASH_SPEED;
    player.vy = 0;
    if (moveHorizontally(run.level, player, player.vx * dt)) player.dash = 0;
    return;
  }

  if (player.jumpBuffer > 0 && player.coyote > 0) {
    player.jumpBuffer = 0;
    player.coyote = 0;
    player.grounded = false;
    player.vy = -JUMP_SPEED;
    addEvent(run, 'jump');
  }

  if (pressed.hook && !player.usedHook && !player.grapple) {
    const anchor = selectAnchor(run);
    if (anchor) launchHook(run, anchor);
  }

  if (player.grapple) {
    followHook(player);
  } else {
    const accelerate = player.grounded ? 2250 : 1550;
    const drag = player.grounded ? 2400 : player.carry ? 260 : 470;
    const holdingMomentum = player.carry > 0 && axis === Math.sign(player.vx);
    const speed = holdingMomentum ? Math.max(RUN_SPEED, Math.abs(player.vx)) : RUN_SPEED;
    player.vx = approach(player.vx, speed * axis, (axis ? accelerate : drag) * dt);
    player.vy = Math.min(780, player.vy + GRAVITY * dt);
  }

  const hitWall = moveHorizontally(run.level, player, player.vx * dt);
  const hitVertical = moveVertically(run.level, player, player.vy * dt);
  if (player.grapple && (hitWall || hitVertical)) {
    // A blocked pull ends at the collision plane instead of pushing through it.
    player.grapple = null;
  }
  if (player.grounded) {
    player.dashReady = true;
    player.usedHook = false;
    player.grapple = null;
    if (!wasGrounded) addEvent(run, 'land', centerX(player), player.y + player.h);
  }
}

function lose(run, cause) {
  run.player.grapple = null;
  run.player.dash = 0;
  run.status = 'dead';
  addEvent(run, 'dead', undefined, undefined, { cause });
}

function touchDrones(run) {
  const player = run.player;
  for (const drone of run.level.drones) {
    if (run.defeated.has(drone.id)) continue;
    const { x, y } = dronePosition(drone, run.time);
    if (!intersects(player, { x: x - 17, y: y - 13, w: 34, h: 26 })) continue;
    if (player.dash > 0) {
      run.defeated.add(drone.id);
      addEvent(run, 'drone', x, y);
      continue;
    }
    if (player.invulnerable > 0) continue;
    player.hp -= 1;
    player.grapple = null;
    player.grounded = false;
    player.usedHook = false;
    player.invulnerable = 0.94;
    player.vx = Math.sign(centerX(player) - x || -player.facing) * 280;
    player.vy = -290;
    addEvent(run, 'hit', x, y);
    if (player.hp === 0) lose(run, 'drone');
    return;
  }
}

function touchPickups(run) {
  for (const pickup of run.level.pickups) {
    if (run.collected.has(pickup.id) || !intersects(run.player, { x: pickup.x - 12, y: pickup.y - 12, w: 24, h: 24 })) continue;
    run.collected.add(pickup.id);
    if (pickup.kind === 'core') run.cores += 1;
    else run.sparks += 1;
    addEvent(run, pickup.kind, pickup.x, pickup.y, { id: pickup.id });
  }
}

function update(run, input, dt) {
  run.ticks += 1;
  run.time += dt;
  run.waterY = tideAt(run.level, run.time);
  const pressed = {};
  for (const button of ['jump', 'hook', 'dash']) {
    pressed[button] = Boolean(input[button] && !run.held[button]);
    run.held[button] = Boolean(input[button]);
  }

  locomotion(run, input, pressed, dt);
  if (run.player.y + run.player.h >= run.waterY) {
    lose(run, 'water');
    return;
  }
  touchDrones(run);
  const player = run.player;
  if (player.dash <= dt && player.dash > 0) {
    player.vx = player.dashDirection * 295;
    player.carry = 0.1;
  }
  player.dash = Math.max(0, player.dash - dt);
  if (run.status !== 'playing') return;

  touchPickups(run);
  const checkpoints = run.level.checkpoints;
  for (let index = checkpoints.length - 1; index > run.checkpoint; index -= 1) {
    if (intersects(player, checkpoints[index])) {
      takeCheckpoint(run, index);
      break;
    }
  }
  if (run.cores >= run.goalCores && intersects(player, run.level.exit)) {
    run.status = 'won';
    addEvent(run, 'win');
  }
}

export function step(run, input = {}, dt = FRAME) {
  run.events.length = 0;
  if (!Number.isFinite(dt) || dt <= 0 || run.status !== 'playing') return run;
  const duration = Math.min(dt, 0.25);
  const slices = Math.ceil(duration / FRAME);
  for (let slice = 0; slice < slices && run.status === 'playing'; slice += 1) {
    update(run, input, duration / slices);
  }
  return run;
}
