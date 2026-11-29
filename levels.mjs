const platform = (x, y, w, kind = 'concrete') => ({ x, y, w, h: 22, kind, oneWay: kind === 'grate' });
const anchor = (x, y) => ({ x, y });
const drone = (id, x, y, amp, speed) => ({ id, x, y, amp, speed });
const checkpoint = (x, deckY) => ({ x, y: deckY - 62, w: 82, h: 62 });
const exit = (x, deckY) => ({ x, y: deckY - 80, w: 54, h: 80 });
const sign = (x, heading, body) => ({ x, heading, body });

function sparks(id, positions) {
  return positions.map(([x, y], index) => ({ id: `${id}-spark-${index + 1}`, x, y, kind: 'spark' }));
}

export const LEVELS = [
  {
    id: 'shipyard',
    name: '旧港抢修',
    brief: '越过断裂的码头，把调压核心带回撤离站。',
    theme: 'yard',
    width: 3200,
    spawn: { x: 58, y: 410 },
    water: { baseY: 522 },
    platforms: [
      platform(0, 448, 408),
      platform(499, 423, 233, 'steel'),
      platform(761, 445, 305),
      platform(793, 355, 104, 'grate'),
      platform(934, 313, 72, 'grate'),
      platform(1548, 421, 264, 'steel'),
      platform(1906, 400, 213),
      platform(2119, 437, 372),
      platform(2197, 334, 116, 'grate'),
      platform(2351, 313, 111, 'grate'),
      platform(2489, 348, 122, 'grate'),
      platform(2569, 414, 162, 'steel'),
      platform(2800, 433, 400),
    ],
    anchors: [anchor(1295, 270)],
    pickups: [
      ...sparks('shipyard', [
        [174, 421], [330, 418], [454, 358], [597, 393],
        [816, 415], [984, 288], [1288, 269], [1586, 394],
        [1860, 337], [2255, 306], [2543, 322], [2928, 404],
      ]),
      { id: 'yard-pressure-core', x: 2038, y: 375, kind: 'core' },
    ],
    drones: [
      drone('yard-patrol', 1712, 394, 48, 2.3),
      drone('yard-loader', 2416, 409, 39, 2.8),
      drone('yard-final', 3004, 405, 61, 2.1),
    ],
    checkpoints: [checkpoint(972, 445), checkpoint(1559, 421), checkpoint(2121, 437)],
    exit: exit(3134, 433),
    signs: [
      sign(89, '沿码头前进', '试试向右跑，跟着光点走。'),
      sign(322, '跨过缺口', '从边沿起跳，按住向右跳到对面。'),
      sign(966, '钩住吊臂', '靠近断口按一下钩索，自动飞向吊臂。掠过挂点时向右冲刺，飞到对岸。'),
      sign(1613, '冲破巡逻机', '接近巡逻机时冲刺穿过它。撞上会扣一格体力。'),
      sign(2060, '两条回程', '拿到核心后，走上层可以多捡光点，沿地面也能撤离。'),
    ],
  },
  {
    id: 'floodgate',
    name: '闸门追潮',
    brief: '潮水会淹过低路。抢回闸门电芯，从高处撤离。',
    theme: 'flood',
    width: 3360,
    spawn: { x: 54, y: 391 },
    water: { baseY: 554, delay: 3, rise: 12.5, minY: 439 },
    platforms: [
      platform(0, 429, 200),
      platform(115, 349, 91, 'grate'),
      platform(245, 354, 106, 'grate'),
      platform(229, 454, 200),
      platform(445, 378, 177, 'steel'),
      platform(700, 349, 278),
      platform(1060, 335, 263, 'steel'),
      platform(1547, 461, 103, 'steel'),
      platform(1755, 322, 283, 'steel'),
      platform(2093, 239, 148, 'grate'),
      platform(2074, 425, 315),
      platform(2304, 338, 259, 'grate'),
      platform(2645, 379, 213, 'steel'),
      platform(2931, 411, 429),
    ],
    anchors: [anchor(1533, 189), anchor(1721, 253)],
    pickups: [
      ...sparks('floodgate', [
        [114, 402], [180, 321], [286, 327], [360, 425],
        [531, 347], [658, 291], [805, 320], [1186, 307],
        [1533, 194], [1597, 431], [1848, 292], [2442, 309],
        [2751, 349], [3120, 380],
      ]),
      { id: 'floodgate-cell', x: 2189, y: 211, kind: 'core' },
    ],
    drones: [
      drone('floodgate-lookout', 901, 321, 51, 2.9),
      drone('floodgate-gantry', 1844, 291, 45, 3.5),
      drone('floodgate-exit', 3057, 384, 65, 3.7),
    ],
    checkpoints: [checkpoint(715, 349), checkpoint(1920, 322), checkpoint(2320, 338)],
    exit: exit(3291, 411),
    signs: [
      sign(86, '潮水在涨', '高处一直安全，低路上的光点要抢在涨潮前拿。'),
      sign(1100, '空中换钩', '钩过去后用冲刺续上速度。冲刺结束还能再抓一处挂点。'),
      sign(1946, '电芯在上层', '从钢梁边缘起跳，登上上方检修台。'),
      sign(2760, '撤离站就在前面', '先跳过水沟，再冲过最后一架巡逻机。'),
    ],
  },
];
