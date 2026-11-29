import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRun, dronePosition, retryRun, selectAnchor, step } from '../game.mjs';
import { LEVELS } from '../levels.mjs';

function pilot(level) {
  const run = createRun(level);
  const log = [];
  function play(input = {}) {
    assert.equal(run.status, 'playing');
    step(run, input);
    for (const event of run.events) log.push(event.type);
  }
  function until(condition, keys, label, max = 140) {
    for (let tick = 0; !condition(run) && tick < max; tick += 1) {
      play(keys);
      assert.notEqual(run.status, 'dead', `${label} entered water or lost its last heart`);
    }
    const { x, y } = run.player;
    assert(condition(run), `${label} stalled at (${Math.round(x)}, ${Math.round(y)})`);
  }
  function move(x) {
    until(({ player }) => player.x >= x, { right: true }, `run to ${x}`);
  }
  function leap(x, landAfter) {
    move(x);
    play({ right: true, jump: true });
    until(({ player }) => player.grounded && player.x >= landAfter, { right: true }, `land beyond ${landAfter}`);
  }
  function hook(x, landAfter, jumpFirst = true) {
    move(x);
    if (jumpFirst) {
      play({ right: true, jump: true });
      for (let tick = 0; tick < 8; tick += 1) play({ right: true });
    }
    assert(selectAnchor(run), `hook available at x ${run.player.x}`);
    play({ right: true, hook: true });
    assert(run.player.grapple);
    until(({ player }) => !player.grapple, { right: true }, 'reach hook anchor after a single press');
    play({ right: true, dash: true });
    until(({ player }) => player.grounded && player.x >= landAfter, { right: true }, `hook landing beyond ${landAfter}`);
  }
  function passDrone(id, startX) {
    const drone = level.drones.find(item => item.id === id);
    move(startX);
    if (run.defeated.has(id)) return;
    until(({ player, time }) => dronePosition(drone, time).x - (player.x + 13) <= 105, { right: true }, `approach ${id}`);
    assert.equal(run.player.dashReady, true, `${id} dash ready`);
    play({ right: true, dash: true });
    until(({ player }) => player.dash === 0, { right: true }, `dash through ${id}`);
    assert(run.defeated.has(id), `${id} destroyed by dash`);
  }
  function leave() {
    until(({ status }) => status === 'won', { right: true }, 'extract', 185);
  }
  function climb(x, coastAfter, deckY) {
    move(x);
    play({ right: true, jump: true });
    move(coastAfter);
    until(({ player }) => player.grounded && player.y + player.h === deckY, {}, `land on upper path at ${deckY}`);
  }
  return { run, move, leap, hook, passDrone, leave, climb, log };
}

function verify(p, expected) {
  const { run, log } = p;
  assert.equal(run.status, 'won');
  assert.equal(run.cores, 1);
  assert(run.sparks >= expected);
  assert.equal(run.player.hp, 3);
  assert(run.checkpoint >= 1);
  for (const event of ['jump', 'hook', 'dash', 'checkpoint', 'drone', 'spark', 'core', 'win']) assert(log.includes(event), event);
}

test('旧港抢修 can collect the core and clear all three drones without damage', () => {
  const p = pilot(LEVELS[0]);
  p.leap(366, 485);
  p.hook(1015, 1523);
  p.passDrone('yard-patrol', 1550);
  p.leap(1771, 1900);
  p.passDrone('yard-loader', 2210);
  p.leap(2458, 2555);
  p.leap(2704, 2790);
  p.passDrone('yard-final', 2850);
  p.leave();
  assert.equal(p.run.defeated.size, 3);
  verify(p, 9);
});

test('闸门追潮 can cross the rising-water route and deliver the upper core', () => {
  const p = pilot(LEVELS[1]);
  p.leap(159, 245);
  p.leap(317, 430);
  p.leap(583, 679);
  p.passDrone('floodgate-lookout', 741);
  p.leap(936, 1048);
  p.hook(1275, 1742);
  p.passDrone('floodgate-gantry', 1760);
  p.leap(1999, 2079);
  p.move(2279);
  p.leap(2524, 2629);
  p.leap(2823, 2918);
  p.passDrone('floodgate-exit', 2961);
  p.leave();
  assert.equal(p.run.defeated.size, 3);
  assert(p.run.waterY < 465);
  verify(p, 10);
});

test('the upper shipyard platforms offer a collectible route around the loader', () => {
  const p = pilot(LEVELS[0]);
  p.leap(366, 485);
  p.climb(705, 835, 355);
  p.climb(875, 931, 313);
  assert(p.run.collected.has('shipyard-spark-6'));
  p.hook(991, 1523, false);
  p.passDrone('yard-patrol', 1550);
  p.leap(1771, 1900);
  p.climb(2187, 2231, 334);
  p.climb(2256, 2401, 313);
  p.move(2531);
  assert(p.run.collected.has('shipyard-spark-10'));
  assert(!p.run.defeated.has('yard-loader'));
  assert.equal(p.run.player.hp, 3);
});

test('standing on the floodgate low deck for too long leads to a retry', () => {
  const level = LEVELS[1];
  const run = createRun({ ...level, spawn: { x: 293, y: 416 } });
  while (run.status === 'playing' && run.time < 18) step(run);
  assert.equal(run.status, 'dead');
  assert(run.events.some(event => event.type === 'dead' && event.cause === 'water'));
  const restarted = retryRun(run);
  assert.equal(restarted.time, 0);
  assert(restarted.waterY > 454);
});
