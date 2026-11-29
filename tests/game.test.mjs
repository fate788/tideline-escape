import test from 'node:test';
import assert from 'node:assert/strict';
import { createRun, dronePosition, retryRun, selectAnchor, step } from '../game.mjs';

const floor = (x = 0, w = 960, y = 420) => ({ x, y, w, h: 120 });

function mockLevel(overrides = {}) {
  return {
    width: 960, spawn: { x: 45, y: 382 }, platforms: [floor()], anchors: [],
    pickups: [], drones: [], checkpoints: [], exit: { x: 830, y: 352, w: 60, h: 68 },
    water: { baseY: 510 }, ...overrides,
  };
}

function advance(run, frames, input = {}) {
  const events = [];
  for (let frame = 0; frame < frames; frame += 1) {
    step(run, input);
    events.push(...run.events);
  }
  return events;
}

test('run and jump use swept platforms, with one jump per press', () => {
  const run = createRun(mockLevel());
  advance(run, 1);
  assert.equal(run.player.grounded, true);
  const initialY = run.player.y;
  const goingUp = advance(run, 26, { jump: true, right: true });
  const comingDown = advance(run, 70, { jump: true, right: true });
  assert.equal(goingUp.filter(event => event.type === 'jump').length, 1);
  assert.equal(comingDown.filter(event => event.type === 'jump').length, 0);
  assert.equal(comingDown.filter(event => event.type === 'land').length, 1);
  assert.ok(run.player.x > 300);
  assert.equal(run.player.y, initialY);
});

test('jump apex feels useful and passes through optional ledges', () => {
  const ledge = { x: 15, y: 330, w: 300, h: 12, oneWay: true };
  const run = createRun(mockLevel({ platforms: [floor(), ledge] }));
  advance(run, 1);
  advance(run, 25, { jump: true });
  assert.ok(run.player.y < 279 && run.player.y > 266);
  advance(run, 27);
  assert.equal(run.player.grounded, true);
  assert.equal(run.player.y + run.player.h, ledge.y);
});

test('hook assist selects a reachable point ahead and crosses a gap a jump cannot', () => {
  const goodAnchor = { x: 360, y: 267 };
  const level = mockLevel({
    spawn: { x: 135, y: 382 }, platforms: [floor(0, 185), floor(435, 525)],
    anchors: [{ x: 112, y: 290 }, { x: 190, y: 473 }, goodAnchor, { x: 900, y: 100 }],
  });
  const failedRun = createRun(level);
  advance(failedRun, 1);
  advance(failedRun, 110, { jump: true, right: true });
  assert.equal(failedRun.status, 'dead');

  const run = createRun(level);
  advance(run, 1);
  assert.equal(selectAnchor(run), goodAnchor);
  const events = advance(run, 1, { hook: true, right: true });
  events.push(...advance(run, 70, { right: true }));
  assert.deepEqual(events.filter(event => event.type === 'hook').map(event => event.target), [goodAnchor]);
  assert.equal(run.player.grapple, null);
  assert.ok(run.player.x > 435);
  assert.equal(run.player.grounded, true);
  assert.equal(run.status, 'playing');
});

test('dash breaks a patrol drone while an ordinary impact costs one heart', () => {
  const drone = { id: 'patrol', x: 148, y: 402 };
  const level = mockLevel({ drones: [drone] });
  const collision = createRun(level);
  const approach = advance(collision, 35, { right: true });
  assert.equal(collision.player.hp, 2);
  assert.equal(approach.filter(event => event.type === 'hit').length, 1);
  assert.equal(collision.defeated.size, 0);

  const pass = createRun(level);
  const dash = advance(pass, 12, { dash: true, right: true });
  assert.equal(pass.player.hp, 3);
  assert.equal(pass.defeated.has(drone.id), true);
  assert.equal(dash.filter(event => event.type === 'drone').length, 1);
  assert.equal(dash.filter(event => event.type === 'dash').length, 1);
  assert.ok(pass.player.x - level.spawn.x >= 145);
  assert.ok(pass.player.x - level.spawn.x <= 175);
  assert.deepEqual(dronePosition({ x: 100, y: 200, amp: 30, speed: 2 }, Math.PI / 4), { x: 130, y: 200 });
});

test('dash collision stops at solid walls and airborne input cannot spam another dash', () => {
  const wall = { x: 145, y: 320, w: 8, h: 115 };
  const blocked = createRun(mockLevel({ platforms: [floor(), wall] }));
  advance(blocked, 17, { dash: true, right: true });
  assert.equal(blocked.player.x + blocked.player.w, wall.x);

  const air = createRun(mockLevel({ spawn: { x: 45, y: 35 }, platforms: [floor(0, 960, 470)] }));
  advance(air, 34, { dash: true, right: true });
  assert.equal(air.player.dashReady, false);
  advance(air, 1);
  assert.equal(advance(air, 1, { dash: true, right: true }).some(event => event.type === 'dash'), false);
  advance(air, 100);
  assert.equal(air.player.dashReady, true);
  assert.equal(advance(air, 1, { dash: true, right: true }).some(event => event.type === 'dash'), true);
});

test('the exit only works after taking the core, and pickups only count once', () => {
  const run = createRun(mockLevel({
    exit: { x: 115, y: 370, w: 40, h: 50 },
    pickups: [{ id: 'spark', x: 194, y: 405, kind: 'spark' }, { id: 'core', x: 275, y: 405, kind: 'core' }],
  }));
  advance(run, 30, { right: true });
  assert.equal(run.status, 'playing');
  assert.equal(run.cores, 0);
  const collecting = advance(run, 46, { right: true });
  assert.equal(run.sparks, 1);
  assert.equal(run.cores, 1);
  assert.equal(collecting.filter(event => event.type === 'core').length, 1);
  const returning = advance(run, 100, { left: true });
  assert.equal(run.status, 'won');
  assert.equal(run.sparks, 1);
  assert.equal(returning.filter(event => event.type === 'win').length, 1);
});

test('a retry resumes a checkpoint with the same contained items and tide phase', () => {
  const run = createRun(mockLevel({
    pickups: [{ id: 'early', x: 105, y: 405, kind: 'spark' }, { id: 'late', x: 245, y: 405, kind: 'core' }],
    checkpoints: [{ x: 132, y: 367, w: 54, h: 53 }],
    water: { baseY: 500, delay: 0.75, rise: 61, minY: 410 },
  }));
  advance(run, 58, { right: true });
  assert.equal(run.checkpoint, 0);
  assert.equal(run.sparks, 1);
  assert.equal(run.cores, 1);
  assert.ok(run.waterY < 500);
  const deaths = advance(run, 160);
  assert.equal(run.waterY <= 420, true);
  assert.equal(run.status, 'dead');
  assert.equal(deaths.find(event => event.type === 'dead').cause, 'water');
  const retry = retryRun(run);
  assert.equal(retry.checkpoint, 0);
  assert.equal(retry.sparks, 1);
  assert.equal(retry.cores, 0);
  assert.equal(retry.player.hp, 3);
  assert.equal(retry.status, 'playing');
  assert.equal(retry.waterY, 500);
  assert.deepEqual([...retry.collected], ['early']);
  assert.notEqual(retry.collected, run.collected);
  assert.equal(retry.player.y + retry.player.h, 420);
});
