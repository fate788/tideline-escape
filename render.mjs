import { VIEW_W, VIEW_H, dronePosition, selectAnchor } from './game.mjs';

const TAU = Math.PI * 2;
const STEEL = '#192b36';
const INK = '#102332';
const MINT = '#7df4d1';
const AMBER = '#ffc875';
const CORAL = '#ff8572';
const THEMES = {
  yard: {
    sky: '#264552', horizon: '#e79773', mist: '#97c5be', ridge: '#2d5459',
    silhouette: '#213f48', sea: '#214b55', water: '#38777e', foam: '#90d4cd',
    steel: '#536a69', edge: '#9da998', plate: '#2d464e', lamp: '#fbc786',
  },
  flood: {
    sky: '#222749', horizon: '#9d7d76', mist: '#849cc5', ridge: '#39476a',
    silhouette: '#293451', sea: '#222b57', water: '#42538b', foam: '#9bbdf9',
    steel: '#586784', edge: '#a4adc3', plate: '#333f5b', lamp: '#c6befa',
  },
};

const BURSTS = {
  jump: [6, '#d8dec9', 58], land: [7, '#d9e6cf', 75],
  hook: [7, MINT, 88], dash: [12, AMBER, 168], spark: [9, MINT, 132],
  core: [17, AMBER, 150], checkpoint: [15, MINT, 124], hit: [15, CORAL, 156],
  drone: [18, '#ff9e78', 208], dead: [20, CORAL, 152], win: [32, AMBER, 194],
};

function rounded(ctx, x, y, w, h, radius, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function polygon(ctx, points, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function line(ctx, points, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) ctx.lineTo(x, y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function circle(ctx, x, y, radius, fill, stroke, width = 1) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, TAU);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function gradient(ctx, top, bottom, y = 0, end = VIEW_H) {
  const color = ctx.createLinearGradient(0, y, 0, end);
  color.addColorStop(0, top);
  color.addColorStop(1, bottom);
  return color;
}

function paintBackground(ctx, theme, image, camera, time) {
  ctx.fillStyle = gradient(ctx, theme.sky, theme.horizon, 0, 396);
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const sunX = 720 - camera * 0.012;
  const sun = ctx.createRadialGradient(sunX, 142, 10, sunX, 142, 260);
  sun.addColorStop(0, '#f9cf928a');
  sun.addColorStop(1, '#f7b67e00');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, VIEW_W, 408);

  if (image?.complete && image.naturalWidth) {
    const imageWidth = Math.max(VIEW_W + 170, (VIEW_H + 70) * image.naturalWidth / image.naturalHeight);
    const imageHeight = imageWidth * image.naturalHeight / image.naturalWidth;
    const travel = Math.min(imageWidth - VIEW_W, 200);
    ctx.globalAlpha = theme === THEMES.flood ? 0.48 : 0.8;
    ctx.drawImage(image, -travel * Math.min(camera / 2350, 1), (VIEW_H - imageHeight) * 0.38, imageWidth, imageHeight);
  }

  ctx.globalAlpha = image?.naturalWidth ? 0.24 : 0.9;
  const mountain = [[-20, 345]];
  for (let x = -70; x <= VIEW_W + 90; x += 51) {
    const world = x + camera * 0.11;
    mountain.push([x, 294 + Math.cos(world * 0.008) * 32 + Math.sin(world * 0.032) * 13]);
  }
  mountain.push([VIEW_W + 90, 428], [-20, 428]);
  polygon(ctx, mountain, theme.ridge);
  ctx.globalAlpha = 1;

  const haze = gradient(ctx, `${theme.mist}00`, `${theme.mist}77`, 238, 421);
  ctx.fillStyle = haze;
  ctx.fillRect(0, 234, VIEW_W, 188);

  ctx.globalAlpha = image?.naturalWidth ? 0.59 : 0.77;
  const skylineShift = camera * 0.21;
  const first = Math.floor(skylineShift / 68) - 1;
  for (let column = first; column < first + 17; column += 1) {
    const x = column * 68 - skylineShift;
    const index = Math.abs(column);
    const roof = 368 - index * 53 % 93;
    const width = 28 + index * 17 % 38;
    ctx.fillStyle = theme.silhouette;
    ctx.fillRect(x, roof, width, 410 - roof);
    if (index % 4 === 1) {
      line(ctx, [[x + 5, roof], [x + 5, roof - 41], [x + 61, roof - 57], [x + 72, roof - 56]], theme.silhouette, 4);
      line(ctx, [[x + 63, roof - 56], [x + 63, roof - 28]], theme.silhouette, 1.6);
    }
    ctx.fillStyle = `${theme.lamp}c0`;
    for (let windowX = 7; windowX < width - 8; windowX += 11) {
      if ((index + windowX) % 3) ctx.fillRect(x + windowX, roof + 9, 4, 2.5);
    }
  }

  ctx.globalAlpha = 1;
  ctx.fillStyle = gradient(ctx, `${theme.sea}77`, '#101f32', 370, VIEW_H);
  ctx.fillRect(0, 372, VIEW_W, VIEW_H - 372);
  for (let index = 0; index < 31; index += 1) {
    const x = ((index * 127 + 50 - camera * (0.19 + 0.002 * index)) % 1080 + 1080) % 1080 - 60;
    const y = 377 + (index * 29) % 126;
    const drift = Math.sin(time * 0.8 + index) * 8;
    line(ctx, [[x + drift, y], [x + drift + 13 + (index * 19) % 63, y]], `${theme.foam}44`, 0.8);
  }
}

function paintWater(ctx, theme, height, camera, time) {
  if (height > VIEW_H + 18) return;
  ctx.beginPath();
  for (let x = -16; x < VIEW_W + 24; x += 12) {
    const world = x + camera;
    const wave = Math.sin(world * 0.043 - time * 2.23) * 2.5 + Math.sin(world * 0.014 + time * 1.61) * 1.5;
    if (x === -16) ctx.moveTo(x, height + wave);
    else ctx.lineTo(x, height + wave);
  }
  ctx.lineTo(VIEW_W + 22, VIEW_H + 24);
  ctx.lineTo(-16, VIEW_H + 24);
  ctx.closePath();
  ctx.fillStyle = gradient(ctx, `${theme.water}f0`, '#111f39', height, VIEW_H + 22);
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = theme.foam;
  ctx.stroke();
  ctx.save();
  ctx.clip();
  for (let index = 0; index < 35; index += 1) {
    const track = index * 163 + time * (18 + index % 7) - camera * 0.86;
    const x = ((track % 1060) + 1060) % 1060 - 35;
    const y = height + 11 + (index * 13) % 95;
    line(ctx, [[x, y], [x + 9 + (index * 11) % 45, y]], `${theme.foam}${y < height + 27 ? '80' : '32'}`, 1.2);
  }
  ctx.restore();
}

function paintPlatform(ctx, p, theme) {
  const { x, y, w, h } = p;
  const lower = Math.max(13, h);
  const narrow = p.oneWay || ['catwalk', 'pipe', 'bridge', 'beam'].includes(p.kind);
  const container = ['container', 'crate', 'cargo'].includes(p.kind);
  const paved = !narrow && p.kind === 'concrete';
  if (paved) {
    ctx.fillStyle = gradient(ctx, `${theme.plate}d9`, `${theme.plate}1c`, y + h, VIEW_H);
    ctx.fillRect(x + 2, y + lower - 1, w - 4, VIEW_H - y - lower + 1);
    for (let pier = x + 16; pier < x + w - 16; pier += 73) {
      ctx.fillStyle = `${INK}38`;
      ctx.fillRect(pier, y + lower, 11, Math.max(0, VIEW_H - y - lower));
    }
  }
  if (narrow) {
    ctx.fillStyle = `${theme.plate}c4`;
    ctx.fillRect(x + 12, y + 11, 6, Math.max(34, VIEW_H - y));
    ctx.fillRect(x + w - 17, y + 11, 6, Math.max(34, VIEW_H - y));
    line(ctx, [[x + 14, y + 16], [x + Math.min(w - 17, 55), y + 52]], `${theme.plate}a8`, 4);
    line(ctx, [[x + w - 15, y + 16], [x + Math.max(w - 52, 15), y + 52]], `${theme.plate}a8`, 4);
  }
  const side = gradient(ctx, container ? '#796d56' : theme.steel, theme.plate, y, y + lower);
  rounded(ctx, x, y, w, lower, narrow ? 3 : 5, side, INK, 2);
  ctx.fillStyle = container ? '#cfb279' : theme.edge;
  ctx.fillRect(x + 1, y, Math.max(0, w - 2), 4);
  ctx.fillStyle = '#132835';
  ctx.fillRect(x + 2, y + 8, Math.max(0, w - 4), 2);

  if (narrow) {
    for (let offset = 8; offset < w - 7; offset += 27) {
      polygon(ctx, [[x + offset, y + 10], [x + offset + 8, y + 10], [x + offset + 2, y + 15], [x + offset - 5, y + 15]], `${theme.lamp}a0`);
    }
    return;
  }

  const stride = container ? 13 : 63;
  for (let offset = 12; offset < w - 8; offset += stride) {
    line(ctx, [[x + offset, y + 12], [x + offset, y + lower - 3]], `${INK}87`, container ? 2 : 1.5);
    if (container) continue;
    circle(ctx, x + offset + 6, y + 16, 1.2, theme.edge);
    if (offset % 4 === 0 && lower >= 29) {
      ctx.fillStyle = `${theme.plate}ed`;
      ctx.fillRect(x + offset + 10, y + 25, Math.max(0, Math.min(21, w - offset - 16)), lower - 26);
    }
  }
}

function paintAnchor(ctx, anchor, targeted, time) {
  const { x, y } = anchor;
  line(ctx, [[x, y - 8], [x, y - 28], [x + 14, y - 42]], '#41515c', 4);
  circle(ctx, x, y, 12, INK, targeted ? '#e6ffef' : '#b28f60', targeted ? 2.4 : 1.5);
  if (targeted) {
    circle(ctx, x, y, 17 + Math.sin(time * 5) * 1.8, null, '#8ffbe188', 1.6);
  }
  ctx.beginPath();
  ctx.arc(x, y, 5.8, -0.2, Math.PI * 1.59);
  ctx.strokeStyle = targeted ? MINT : AMBER;
  ctx.lineWidth = 2.7;
  ctx.stroke();
  circle(ctx, x + 4, y - 5, 1.5, '#fbffec');
}

function paintPickup(ctx, pickup, time) {
  const { x, kind } = pickup;
  const y = pickup.y + Math.sin(time * 4 + x * 0.013) * 4;
  const main = kind === 'core' ? AMBER : MINT;
  const halo = ctx.createRadialGradient(x, y, 2, x, y, kind === 'core' ? 26 : 17);
  halo.addColorStop(0, `${main}70`);
  halo.addColorStop(1, `${main}00`);
  circle(ctx, x, y, kind === 'core' ? 26 : 17, halo);
  if (kind === 'core') {
    polygon(ctx, [[x, y - 15], [x + 14, y - 8], [x + 14, y + 8], [x, y + 15], [x - 14, y + 8], [x - 14, y - 8]], '#4c4541', main, 2);
    rounded(ctx, x - 8, y - 6, 16, 12, 3, main);
    line(ctx, [[x - 3, y + 4], [x + 1, y - 4], [x + 1, y + 1], [x + 5, y + 1]], '#704b2a', 2);
    circle(ctx, x, y, 20, null, '#ffc87553', 1);
    return;
  }
  polygon(ctx, [[x, y - 8], [x + 3, y - 2.7], [x + 8, y], [x + 3, y + 2.7], [x, y + 8], [x - 3, y + 2.7], [x - 8, y], [x - 3, y - 2.7]], main);
  circle(ctx, x, y, 1.9, '#eefff9');
}

function paintDrone(ctx, position, time, seed) {
  const { x, y } = position;
  const phase = time * 11 + seed;
  ctx.save();
  ctx.translate(x, y);
  const rotor = 5 + Math.abs(Math.sin(phase)) * 9;
  ctx.globalAlpha = 0.46;
  polygon(ctx, [[-10, 8], [10, 8], [24, 38], [-24, 38]], gradient(ctx, '#ee655970', '#ff845500', 8, 38));
  ctx.globalAlpha = 1;
  rounded(ctx, -23, -10, 12, 7, 2.4, '#79868b', INK, 1.6);
  rounded(ctx, 11, -10, 12, 7, 2.4, '#79868b', INK, 1.6);
  line(ctx, [[-17 - rotor, -12], [-17 + rotor, -12]], '#ced9dc', 1.6);
  line(ctx, [[17 - rotor, -12], [17 + rotor, -12]], '#ced9dc', 1.6);
  polygon(ctx, [[-14, -7], [-7, -13], [7, -13], [14, -7], [12, 7], [6, 11], [-8, 11], [-12, 6]], '#56646d', INK, 2);
  rounded(ctx, -9, -4, 18, 9, 2, '#252c3e');
  rounded(ctx, -6, -2.1, 12, 4.5, 2, '#f67a65');
  circle(ctx, Math.sin(phase * 0.14) * 3, 0.2, 1.8, '#fff4cd');
  ctx.restore();
}

function paintCheckpoint(ctx, rect, active, time) {
  const base = rect.y + rect.h;
  const x = rect.x + rect.w / 2;
  line(ctx, [[x - 10, base], [x - 10, base - 39]], '#a6b6af', 3);
  const wave = Math.sin(time * 3 + x * 0.03) * 3;
  polygon(ctx, [[x - 9, base - 39], [x + 17, base - 35 + wave], [x + 10, base - 27], [x + 16, base - 21 + wave], [x - 9, base - 24]], active ? MINT : '#829ba7', INK, 1.3);
  line(ctx, [[x - 4, base - 34], [x + 3, base - 33], [x + 3, base - 28]], active ? '#265b53' : '#b7c8cc', 2);
  rounded(ctx, x - 17, base - 6, 15, 6, 2, STEEL);
  if (active) circle(ctx, x - 10, base - 38, 3.2, '#ffffe1');
}

function paintExit(ctx, rect, hot, time) {
  const base = rect.y + rect.h;
  const left = rect.x + Math.max(0, (rect.w - 58) / 2);
  const roof = base - 68;
  const tint = hot ? MINT : AMBER;
  polygon(ctx, [[left, base], [left, roof + 10], [left + 10, roof], [left + 48, roof], [left + 58, roof + 10], [left + 58, base]], '#36515b', INK, 3);
  rounded(ctx, left + 7, roof + 23, 44, 47, [4, 4, 0, 0], gradient(ctx, '#132d3e', '#34555a', roof + 23, base), '#718786', 1.3);
  rounded(ctx, left + 12, roof + 7, 34, 8, 2.5, '#1a2836', '#78868c');
  const flash = hot ? 1 : 0.5 + Math.sin(time * 5.5) * 0.15;
  ctx.globalAlpha = flash;
  rounded(ctx, left + 17, roof + 9, 24, 4, 1.5, tint);
  ctx.globalAlpha = 1;
  line(ctx, [[left + 29, roof + 32], [left + 29, base - 5]], '#789588', 2);
  line(ctx, [[left + 19, roof + 45], [left + 25, roof + 50], [left + 19, roof + 55]], tint, 2.4);
  line(ctx, [[left + 39, roof + 45], [left + 33, roof + 50], [left + 39, roof + 55]], tint, 2.4);
  rounded(ctx, left - 5, base - 5, 68, 6, 2, '#1a2d3c', '#809695', 1.1);
}

function paintCourier(ctx, player, time, crouch, reducedMotion) {
  const { x, y, w, h, vx, vy, grounded, facing } = player;
  const settled = grounded || (!vx && !vy && !player.grapple && !player.dash);
  const look = facing < 0 ? -1 : 1;
  const sprint = Math.min(1, Math.abs(vx) / 180);
  const running = settled && sprint > 0.13;
  const stride = reducedMotion ? 0 : running ? Math.sin(x * 0.097) * 7.6 * sprint : 0;
  const fall = Math.max(-1, Math.min(1, vy / 360));
  const tuck = settled ? 0 : 4.8 + fall;
  const bob = reducedMotion ? 0 : settled ? running ? Math.abs(Math.cos(x * 0.097)) * 2 * sprint : Math.sin(time * 2.4) * 0.8 : 0;
  const stretch = reducedMotion ? 0 : Math.min(2.7, crouch * 21);
  const lean = reducedMotion ? 0 : player.dash > 0 ? 0.29 : grounded ? sprint * 0.14 : fall * 0.12;
  const injured = player.invulnerable > 0 && !reducedMotion && Math.floor(time * 19) % 2;
  ctx.save();
  ctx.translate(x + w / 2, y + h - 1);
  if (grounded) {
    ctx.beginPath();
    ctx.ellipse(0, 1, 17 + sprint * 2, 3.3, 0, 0, TAU);
    ctx.fillStyle = '#0a1a266c';
    ctx.fill();
  }
  ctx.scale(look, 1);
  ctx.translate(0, bob + stretch);
  ctx.rotate(lean);

  ctx.lineCap = 'round';
  const leftBoot = [-5 - stride, -stretch - tuck + Math.min(0, stride) * 0.4];
  const rightBoot = [6 + stride, -stretch - tuck * 0.55 - Math.max(0, stride) * 0.4];
  line(ctx, [[-4, -13], [-6 - stride * 0.44, -7 - tuck * 0.7], leftBoot], '#112230', 7);
  line(ctx, [[4, -13], [5 + stride * 0.44, -7 - tuck * 0.55], rightBoot], '#203444', 7);
  line(ctx, [[leftBoot[0] - 1, leftBoot[1] - 1], [leftBoot[0] + 4, leftBoot[1] - 1]], '#638b91', 2.2);
  line(ctx, [[rightBoot[0] - 1, rightBoot[1] - 1], [rightBoot[0] + 4, rightBoot[1] - 1]], '#7fa9a6', 2.2);

  const pack = player.grapple ? '#5f998e' : '#c98350';
  rounded(ctx, -14, -29, 9, 17, 3, pack, '#172733', 1.8);
  rounded(ctx, -13, -26, 4, 4, 1, player.grapple ? MINT : '#f3bf6e');
  polygon(ctx, [[-8, -30], [8, -29], [11, -21], [8, -12], [-8, -12], [-10, -21]], injured ? '#ffccb3' : '#e9ae58', '#152837', 1.7);
  line(ctx, [[-5, -27], [-3, -17], [6, -17]], '#fbda96', 2.2);
  line(ctx, [[-8, -16], [8, -16]], '#785646', 1.6);

  let hand = [11 - stride * 0.43, -17 - tuck];
  if (player.grapple) {
    const angle = Math.atan2(player.grapple.y - y - 12, Math.abs(player.grapple.x - x - w / 2));
    hand = [Math.cos(angle) * 13 + 4, -22 + Math.sin(angle) * 13];
  }
  line(ctx, [[6, -25], [10, -22], hand], '#152937', 7);
  line(ctx, [[6, -25], [10, -22], hand], injured ? '#ffe4bf' : '#ffc879', 4.7);
  rounded(ctx, hand[0] - 2.7, hand[1] - 2.1, 5.4, 4.2, 1.6, '#425768');

  rounded(ctx, -9, -40, 21, 16, 6, '#fac675', '#172c37', 2);
  rounded(ctx, -4, -37, 15, 8.5, 4, '#203b46');
  rounded(ctx, 0, -35, 3.3, 3.7, 1.4, '#c6fde2');
  rounded(ctx, 5.7, -35, 2.8, 3.7, 1.2, '#9fe3c6');
  line(ctx, [[-5, -39], [4, -40]], '#ffe7a9', 1.5);
  circle(ctx, -7.5, -32.5, 1.5, '#a06948');
  ctx.restore();
}

function paintGrapple(ctx, p, time) {
  const { x, y } = p.grapple;
  const origin = [p.x + p.w / 2 + (x < p.x + p.w / 2 ? -10 : 10), p.y + 14];
  line(ctx, [origin, [x, y]], '#142c39', 5.4);
  line(ctx, [origin, [x, y]], '#b4fbe0', 2.3);
  const fraction = (time * 3.5) % 1;
  circle(ctx, origin[0] + (x - origin[0]) * fraction, origin[1] + (y - origin[1]) * fraction, 3, '#f5ffe0');
}

function fitCanvas(canvas, ctx) {
  const bounds = canvas.getBoundingClientRect();
  const density = Math.min(2, globalThis.devicePixelRatio || 1);
  const cssWidth = bounds.width > 0 ? bounds.width : VIEW_W;
  const cssHeight = bounds.height > 0 ? bounds.height : cssWidth * VIEW_H / VIEW_W;
  const width = Math.max(1, Math.round(cssWidth * density));
  const height = Math.max(1, Math.round(cssHeight * density));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const viewWidth = Math.min(VIEW_W, (cssWidth / cssHeight) * VIEW_H);
  ctx.setTransform(width / viewWidth, 0, 0, height / VIEW_H, 0, 0);
  return viewWidth;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const image = new Image();
  image.decoding = 'async';
  image.src = new URL('./media/harbor.webp', document.baseURI).href;

  let lastRun;
  let lastTick = -1;
  let lastTime;
  let camera = 0;
  let landing = 0;
  let shake = 0;
  let particles = [];
  let echoes = [];

  function reset() {
    lastRun = undefined;
    lastTick = -1;
    lastTime = undefined;
    camera = 0;
    landing = 0;
    shake = 0;
    particles = [];
    echoes = [];
  }

  function recordEvents(run, reducedMotion, frameEvents) {
    const advanced = lastTick !== run.ticks;
    lastTick = run.ticks;
    for (const event of frameEvents ?? (advanced ? run.events : [])) {
      if (event.type === 'land') landing = 0.12;
      if (event.type === 'hit') shake = 0.16;
      const burst = BURSTS[event.type];
      if (!burst || reducedMotion) continue;
      const [count, color, speed] = burst;
      for (let index = 0; index < count; index += 1) {
        const angle = index * 2.399963 + run.ticks * 0.29;
        const force = speed * (0.49 + ((index * 37) % 11) * 0.075);
        const life = 0.22 + ((index * 27) % 13) * 0.031;
        particles.push({
          x: event.x, y: event.y, dx: Math.cos(angle) * force, dy: Math.sin(angle) * force - 37,
          life, total: life, size: 1.3 + (index * 37) % 4, color,
        });
      }
    }
    if (advanced && run.player.dash > 0 && !reducedMotion) {
      const { x, y, w, h, facing } = run.player;
      echoes.push({ x, y, w, h, facing, life: 0.19 });
    }
  }

  function paintEffects(dt) {
    particles = particles.filter(({ life }) => life > 0);
    for (const p of particles) {
      p.x += p.dx * dt;
      p.y += p.dy * dt;
      p.dy += 182 * dt;
      p.life -= dt;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.total));
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x, p.y, p.size * ctx.globalAlpha, p.size * ctx.globalAlpha);
    }
    ctx.globalAlpha = 1;
  }

  function paintEchoes(dt) {
    echoes = echoes.filter(({ life }) => life > 0);
    for (const echo of echoes) {
      echo.life -= dt;
      ctx.globalAlpha = Math.max(0, echo.life * 2.9);
      const center = echo.x + echo.w / 2;
      rounded(ctx, center - 7, echo.y + 3, 15, echo.h - 8, 4, '#d29861');
      line(ctx, [[center - echo.facing * 27, echo.y + 12], [center, echo.y + 12]], '#ffc883', 1.5);
    }
    ctx.globalAlpha = 1;
  }

  function draw(run, { frozen = false, reducedMotion = false, elapsed = run.time, started = true, events } = {}) {
    const viewWidth = fitCanvas(canvas, ctx);
    const { level, player } = run;
    const cameraLimit = Math.max(0, level.width - viewWidth);
    const cameraTarget = offset => Math.max(0, Math.min(cameraLimit, player.x - viewWidth * 0.31 + offset));
    if (lastRun !== run) {
      reset();
      lastRun = run;
      camera = cameraTarget(0);
    }
    const dt = frozen || lastTime === undefined ? 0 : Math.max(0, Math.min(0.04, elapsed - lastTime));
    lastTime = elapsed;
    const time = reducedMotion ? 0 : started ? run.time : elapsed;
    const theme = THEMES[level.theme] || THEMES.yard;
    const aimX = cameraTarget(player.vx * 0.26);
    camera = reducedMotion ? aimX : camera + (aimX - camera) * (1 - Math.exp(-dt * 9));
    landing = Math.max(0, landing - dt);
    shake = Math.max(0, shake - dt);
    recordEvents(run, reducedMotion, events);
    paintBackground(ctx, theme, image, camera, time);
    paintWater(ctx, theme, run.waterY, camera, time);

    const jolt = reducedMotion ? 0 : Math.sin(time * 101) * shake * 25;
    const onScreen = (x, width = 0) => x + width > camera - 85 && x < camera + viewWidth + 85;
    ctx.save();
    ctx.translate(-camera + jolt, jolt * 0.34);
    for (const p of level.platforms) if (onScreen(p.x, p.w)) paintPlatform(ctx, p, theme);
    for (const [index, rect] of level.checkpoints.entries()) {
      if (onScreen(rect.x, rect.w)) paintCheckpoint(ctx, rect, run.checkpoint >= index, time);
    }
    if (onScreen(level.exit.x, level.exit.w)) paintExit(ctx, level.exit, run.cores >= run.goalCores, time);
    const aimed = player.grapple ?? selectAnchor(run);
    for (const anchor of level.anchors) {
      if (onScreen(anchor.x)) paintAnchor(ctx, anchor, aimed?.x === anchor.x && aimed?.y === anchor.y, time);
    }
    for (const pickup of level.pickups) {
      if (!run.collected.has(pickup.id) && onScreen(pickup.x)) paintPickup(ctx, pickup, time);
    }
    for (const [index, drone] of level.drones.entries()) {
      if (run.defeated.has(drone.id)) continue;
      const position = dronePosition(drone, run.time);
      if (onScreen(position.x)) paintDrone(ctx, position, time, index);
    }
    paintEchoes(dt);
    if (player.grapple) paintGrapple(ctx, player, time);
    if (run.status !== 'dead') paintCourier(ctx, player, time, landing, reducedMotion);
    paintEffects(dt);
    ctx.restore();
  }

  return { draw, reset };
}
