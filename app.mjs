import { createRun, retryRun, step } from './game.mjs';
import { LEVELS } from './levels.mjs';
import { createRenderer } from './render.mjs';

const byId = id => document.getElementById(id);
const frame = byId('game-frame');
const canvas = byId('scene');
const renderer = createRenderer(canvas);
const storageKey = 'tideline:records:v1';
const motionKey = 'tideline:reduced-motion';
const controls = new Map([
  ['ArrowLeft', 'left'], ['KeyA', 'left'], ['ArrowRight', 'right'], ['KeyD', 'right'],
  ['Space', 'jump'], ['ArrowUp', 'jump'], ['KeyW', 'jump'], ['KeyJ', 'hook'], ['KeyK', 'dash'],
]);
const signal = ['left', 'right', 'jump', 'hook', 'dash'];
const keys = new Set();
const pointers = new Map();
const presses = new Set();
const mediaMotion = matchMedia('(prefers-reduced-motion: reduce)');
const chosen = Number(new URLSearchParams(location.search).get('stage')) - 1;
let index = Object.hasOwn(LEVELS, chosen) ? chosen : 0;
let run = createRun(LEVELS[index]);
let view = 'intro';
let playTime = 0;
let failure = '';
let remainder = 0;
let lastFrame;
let shownSign = null;
let coachUntil = 0;
let seenSigns = new Set();
const records = loadRecords();
const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, '0')}`;

function getStored(key) {
  try { return localStorage.getItem(key); }
  catch { return null; }
}

function setStored(key, value) {
  try { localStorage.setItem(key, value); }
  catch { /* Storage can be disabled in private or file previews. */ }
}

function loadRecords() {
  const result = new Map();
  try {
    const saved = JSON.parse(getStored(storageKey)) ?? {};
    for (const level of LEVELS) {
      const record = saved[level.id];
      if (record && Number.isFinite(record.best) && record.best > 0 && Number.isInteger(record.sparks) && record.sparks >= 0) {
        result.set(level.id, { best: record.best, sparks: Math.min(record.sparks, sparkTotal(level)) });
      }
    }
  } catch { /* An unreadable record starts a new local leaderboard. */ }
  return result;
}

function sparkTotal(level = run.level) {
  return level.pickups.filter(pickup => pickup.kind === 'spark').length;
}

function saveRecord() {
  const previous = records.get(run.level.id);
  records.set(run.level.id, {
    best: Math.min(playTime, previous?.best ?? Infinity),
    sparks: Math.max(run.sparks, previous?.sparks ?? 0),
  });
  setStored(storageKey, JSON.stringify(Object.fromEntries(records)));
  updateRoutes();
}

function updateRoutes() {
  const routeContainer = byId('routes');
  routeContainer.replaceChildren();
  LEVELS.forEach((level, stage) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'route';
    button.dataset.stage = String(stage + 1);
    if (stage === index) button.setAttribute('aria-current', 'true');
    const number = document.createElement('span');
    number.className = 'route-num';
    number.textContent = String(stage + 1).padStart(2, '0');
    const details = document.createElement('span');
    const title = document.createElement('strong');
    title.textContent = level.name;
    const brief = document.createElement('small');
    brief.textContent = level.brief;
    details.append(title, brief);
    const record = document.createElement('span');
    record.className = 'route-record';
    const best = records.get(level.id);
    record.textContent = best ? `${formatTime(best.best)} · ✦ ${best.sparks}/${sparkTotal(level)}` : '';
    button.append(number, details, record);
    button.addEventListener('click', () => selectStage(stage, true));
    routeContainer.append(button);
  });
}

function applyState(next, focus = true) {
  view = next;
  frame.dataset.state = next;
  const playing = next === 'playing';
  byId('curtain').hidden = playing;
  byId('hud').hidden = next === 'intro';
  byId('touch-controls').hidden = !playing;
  byId('pause').disabled = !playing && next !== 'paused';
  byId('pause').textContent = next === 'paused' ? '继续' : '暂停';
  if (!playing) {
    releaseInput();
    byId('coach').hidden = true;
    setupScreen(next);
    if (focus) byId('primary').focus({ preventScroll: true });
  } else if (focus) {
    frame.focus({ preventScroll: true });
  }
}

function setupScreen(next) {
  const hasNext = index + 1 < LEVELS.length;
  const screens = {
    intro: [run.level.name, '回潮线', '钩过断桥，冲过巡逻机。拿到动力芯后，赶去撤离。', '开始闯关'],
    paused: [run.level.name, '已暂停', '潮水和关卡计时已暂停。', '继续游戏', '从头重开'],
    dead: [run.level.name, '撤离失败', failure || '回到安全位置再试一次。', run.checkpoint < 0 ? '重试本关' : '从检查点继续', run.checkpoint < 0 ? '' : '从头重开'],
    won: [run.level.name, '撤离成功', hasNext ? '动力芯已经带出旧港。下一个撤离点已就位。' : '闸门关闭前，你带着动力芯安全撤离。', hasNext ? '进入下一关' : '再玩一次', hasNext ? '重玩本关' : '回到第一关'],
  };
  const [kicker, title, copy, primary, secondary] = screens[next];
  byId('screen-kicker').textContent = kicker;
  byId('screen-title').textContent = title;
  byId('screen-copy').textContent = copy;
  byId('primary').textContent = `${primary} →`;
  byId('secondary').textContent = secondary ?? '';
  byId('secondary').hidden = !secondary;
  byId('score').hidden = next !== 'won';
  if (next === 'won') byId('score').textContent = `${formatTime(playTime)} · 碎片 ${run.sparks}/${sparkTotal()} · 重试 ${run.retries ?? 0}`;
}

function clearCoach() {
  shownSign = null;
  coachUntil = 0;
  seenSigns = new Set();
  byId('coach').hidden = true;
}

function resetStage(playing = true) {
  run = createRun(LEVELS[index]);
  playTime = 0;
  failure = '';
  remainder = 0;
  renderer.reset();
  releaseInput();
  clearCoach();
  updateHud();
  applyState(playing ? 'playing' : 'intro');
}

function selectStage(next, intro) {
  if (!Object.hasOwn(LEVELS, next)) return;
  index = next;
  const url = new URL(location.href);
  url.searchParams.set('stage', String(index + 1));
  try { history.replaceState(null, '', url); } catch { /* File previews can restrict address changes. */ }
  byId('station-name').textContent = LEVELS[index].name;
  updateRoutes();
  resetStage(!intro);
}

function resumeCheckpoint() {
  const checkpoint = run.checkpoint;
  if (checkpoint < 0) {
    resetStage();
    return;
  }
  run = retryRun(run);
  renderer.reset();
  clearCoach();
  for (const sign of run.level.signs ?? []) {
    if (sign.x + 40 < run.player.x) seenSigns.add(sign);
  }
  updateHud();
  applyState('playing');
}

function takePrimaryAction() {
  if (view === 'intro') resetStage();
  else if (view === 'paused') applyState('playing');
  else if (view === 'dead') resumeCheckpoint();
  else if (view === 'won' && index + 1 < LEVELS.length) selectStage(index + 1, false);
  else if (view === 'won') resetStage();
}

function applyPause() {
  if (view === 'playing') applyState('paused');
  else if (view === 'paused') applyState('playing');
}

function updateHud() {
  const hearts = byId('hearts');
  if (hearts.dataset.value !== String(run.player.hp)) {
    const symbols = Array.from({ length: 3 }, (_, position) => {
      const icon = document.createElement('span');
      icon.setAttribute('aria-hidden', 'true');
      if (position >= run.player.hp) icon.className = 'empty-heart';
      icon.textContent = '♥';
      return icon;
    });
    hearts.replaceChildren(...symbols);
    hearts.dataset.value = String(run.player.hp);
    hearts.setAttribute('aria-label', `体力 ${run.player.hp} / 3`);
  }
  const values = { cores: `${run.cores} / ${run.goalCores}`, sparks: String(run.sparks), clock: formatTime(playTime) };
  for (const [id, value] of Object.entries(values)) {
    const node = byId(id);
    if (node.textContent !== value) node.textContent = value;
  }
  const coreLabel = `动力芯 ${values.cores}`;
  if (byId('core-meter').getAttribute('aria-label') !== coreLabel) byId('core-meter').setAttribute('aria-label', coreLabel);
}

function coachMessage(heading, body, duration) {
  byId('coach-heading').textContent = heading;
  byId('coach-body').textContent = body;
  byId('coach').hidden = false;
  coachUntil = playTime + duration;
}

function updateCoach() {
  const position = run.player.x + run.player.w / 2;
  const sign = (run.level.signs ?? []).find(item => !seenSigns.has(item) && position >= item.x - 40 && position <= item.x + 120);
  if (sign && sign !== shownSign) {
    shownSign = sign;
    seenSigns.add(sign);
    coachMessage(sign.heading, sign.body, 3.8);
  }
  if (position + 26 >= run.level.exit.x && run.cores < run.goalCores && coachUntil < playTime) {
    coachMessage('还差动力芯', '沿港区路标返回，找到琥珀色动力芯再来撤离。', 2.1);
  }
  if (playTime >= coachUntil) byId('coach').hidden = true;
}

function collectInputs() {
  const held = new Set([...keys].map(code => controls.get(code)));
  for (const { input } of pointers.values()) held.add(input);
  for (const input of presses) held.add(input);
  presses.clear();
  return Object.fromEntries(signal.map(input => [input, held.has(input)]));
}

function releaseInput() {
  for (const { button } of pointers.values()) delete button.dataset.pressed;
  keys.clear();
  presses.clear();
  pointers.clear();
}

function update(now) {
  const delta = lastFrame === undefined ? 0 : Math.min((now - lastFrame) / 1000, 0.075);
  lastFrame = now;
  const frameEvents = [];
  if (view === 'playing') {
    const fixedStep = 1 / 60;
    remainder += delta;
    while (remainder >= fixedStep && run.status === 'playing') {
      step(run, collectInputs(), fixedStep);
      playTime += fixedStep;
      remainder -= fixedStep;
      frameEvents.push(...run.events);
      if (run.events.some(event => event.type === 'checkpoint')) coachMessage('检查点已记录', '失误后可从这里继续。', 2.2);
      if (run.events.some(event => event.type === 'core')) coachMessage('动力芯已拿到', '继续向右，前往撤离点。', 3);
    }
    updateHud();
    updateCoach();
    if (run.status === 'dead') {
      const cause = run.events.find(event => event.type === 'dead')?.cause;
      failure = cause === 'water' ? '潮水淹过了落脚点。' : cause === 'fall' ? '你掉下了港区平台。' : '体力耗尽，可以重试这一段。';
      applyState('dead');
    } else if (run.status === 'won') {
      saveRecord();
      applyState('won');
    }
  }
  renderer.draw(run, { events: frameEvents, frozen: view === 'paused', reducedMotion: byId('motion').checked, elapsed: now / 1000, started: view !== 'intro' });
  requestAnimationFrame(update);
}

document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.code === 'Escape' && !document.fullscreenElement && ['playing', 'paused'].includes(view)) {
    event.preventDefault();
    if (!event.repeat) applyPause();
    return;
  }
  if (event.code === 'KeyR' && view !== 'intro' && (event.target === frame || event.target.closest('.deck'))) {
    event.preventDefault();
    if (!event.repeat) resetStage();
    return;
  }
  if (!controls.has(event.code) || view !== 'playing' || (event.target !== frame && !event.target.closest('.touch-controls'))) return;
  event.preventDefault();
  keys.add(event.code);
  if (!event.repeat) presses.add(controls.get(event.code));
});
document.addEventListener('keyup', event => keys.delete(event.code));
window.addEventListener('blur', releaseInput);
document.addEventListener('visibilitychange', () => {
  if (document.hidden && view === 'playing') applyState('paused', false);
});

for (const button of document.querySelectorAll('[data-input]')) {
  button.addEventListener('pointerdown', event => {
    if (view !== 'playing' || event.button !== 0) return;
    event.preventDefault();
    const input = button.dataset.input;
    button.setPointerCapture(event.pointerId);
    button.dataset.pressed = 'true';
    pointers.set(event.pointerId, { button, input });
    presses.add(input);
    frame.focus({ preventScroll: true });
  });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    button.addEventListener(name, event => {
      pointers.delete(event.pointerId);
      if (![...pointers.values()].some(value => value.button === button)) delete button.dataset.pressed;
    });
  }
  button.addEventListener('click', event => {
    if (view === 'playing' && event.detail === 0) presses.add(button.dataset.input);
  });
}

byId('primary').addEventListener('click', takePrimaryAction);
byId('secondary').addEventListener('click', () => {
  if (view === 'won' && index === LEVELS.length - 1) selectStage(0, true);
  else resetStage();
});
byId('pause').addEventListener('click', applyPause);
byId('reset').addEventListener('click', () => resetStage());
const deck = frame.closest('.deck');
const expand = byId('expand');
expand.hidden = !document.fullscreenEnabled;
expand.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await deck.requestFullscreen();
    if (view === 'playing') frame.focus({ preventScroll: true });
  } catch { /* The surrounding browser can prevent fullscreen. */ }
});
document.addEventListener('fullscreenchange', () => { expand.textContent = document.fullscreenElement ? '退出全屏' : '全屏'; });

const motion = byId('motion');
motion.checked = (getStored(motionKey) ?? String(mediaMotion.matches)) === 'true';
motion.addEventListener('change', () => setStored(motionKey, String(motion.checked)));
mediaMotion.addEventListener('change', event => {
  if (getStored(motionKey) === null) motion.checked = event.matches;
});
byId('station-name').textContent = run.level.name;
updateRoutes();
updateHud();
applyState('intro', false);
requestAnimationFrame(update);
