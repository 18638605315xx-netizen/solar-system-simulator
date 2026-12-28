import * as THREE from "three";
import { getBody } from "@/lib/solar/sim";

const DAY_SECONDS = 7.5 * Math.pow(23.93 / 24, 0.38);
const Y = new THREE.Vector3(0, 1, 0);

export type CraftKind = "空间站" | "科学卫星" | "对地观测" | "气象卫星" | "导航卫星";

export type Craft = {
  id: string;
  name: string;
  en: string;
  kind: CraftKind;
  operator: string;
  blurb: string;
  swatch: string;
  radius: number;
  inc: number;
  periodDays: number;
  phase: number;
  node: number;
  marker: "iss" | "tiangong" | "hubble" | "obs" | "geo" | "nav" | "webb";
  anchor?: "l2";
  group?: string;
  stats: { label: string; value: string }[];
};

const minutes = (value: number) => value / 1440;
const hours = (value: number) => value / 24;

export const CRAFTS: Craft[] = [
  {
    id: "iss",
    name: "国际空间站",
    en: "ISS",
    kind: "空间站",
    operator: "美国、俄罗斯、欧洲、日本、加拿大",
    blurb: "2026 年 12 月仍在近地轨道有人值守，也是目前两座载人空间站里更早的一座。核心桁架加多个加压舱，1998 年开始组装，2000 年 11 月起持续有人。计划运行到 2030 年前后。",
    swatch: "#d7dde6",
    radius: 0.36,
    inc: 51.6 * Math.PI / 180,
    periodDays: minutes(92.9),
    phase: 0.4,
    node: 0.6,
    marker: "iss",
    stats: [
      { label: "高度", value: "约 420 km" },
      { label: "倾角", value: "51.6°" },
      { label: "周期", value: "93 分钟" },
      { label: "乘员", value: "通常 7 人" },
    ],
  },
  {
    id: "tiangong",
    name: "天宫空间站",
    en: "Tiangong",
    kind: "空间站",
    operator: "中国",
    blurb: "中国空间站，由天和核心舱、问天和梦天实验舱组成 T 形。核心舱 2021 年 4 月入轨，2022 年 6 月起持续有人。轨道比国际空间站更低，倾角也更小。天宫一号、二号早已再入，现在在轨的是这一座。",
    swatch: "#e7c56a",
    radius: 0.345,
    inc: 41.5 * Math.PI / 180,
    periodDays: minutes(92.5),
    phase: 2.2,
    node: 1.4,
    marker: "tiangong",
    stats: [
      { label: "高度", value: "约 390 km" },
      { label: "倾角", value: "41.5°" },
      { label: "周期", value: "92 分钟" },
      { label: "乘员", value: "通常 3 人" },
    ],
  },
  {
    id: "hubble",
    name: "哈勃",
    en: "Hubble",
    kind: "科学卫星",
    operator: "美国、欧洲",
    blurb: "1990 年升空的光学望远镜，在近地轨道上，不是拉格朗日点。高度大约 520 到 540 公里，倾角 28.5°，大约 95 分钟绕地球一圈。",
    swatch: "#c9d4e4",
    radius: 0.39,
    inc: 28.5 * Math.PI / 180,
    periodDays: minutes(95.4),
    phase: 1.1,
    node: 2.4,
    marker: "hubble",
    stats: [
      { label: "高度", value: "约 535 km" },
      { label: "倾角", value: "28.5°" },
      { label: "周期", value: "95 分钟" },
      { label: "入轨", value: "1990" },
    ],
  },
  {
    id: "landsat9",
    name: "陆地卫星 9 号",
    en: "Landsat 9",
    kind: "对地观测",
    operator: "美国",
    blurb: "美国地质调查局和 NASA 的陆地卫星，2021 年入轨。太阳同步轨道，大约 705 公里，16 天重复覆盖同一地点。",
    swatch: "#8fb8d6",
    radius: 0.405,
    inc: 98.2 * Math.PI / 180,
    periodDays: minutes(99),
    phase: 0.8,
    node: 0.2,
    marker: "obs",
    stats: [
      { label: "高度", value: "705 km" },
      { label: "倾角", value: "98.2°" },
      { label: "轨道", value: "太阳同步" },
      { label: "入轨", value: "2021" },
    ],
  },
  {
    id: "sentinel2a",
    name: "哨兵-2A",
    en: "Sentinel-2A",
    kind: "对地观测",
    operator: "欧洲",
    blurb: "哥白尼计划的光学卫星，2015 年入轨。大约 786 公里的太阳同步轨道，和哨兵-2B 配对，5 天可以重访同一地区。",
    swatch: "#7eb0c8",
    radius: 0.42,
    inc: 98.6 * Math.PI / 180,
    periodDays: minutes(100.6),
    phase: 3.4,
    node: 1.1,
    marker: "obs",
    stats: [
      { label: "高度", value: "786 km" },
      { label: "倾角", value: "98.6°" },
      { label: "轨道", value: "太阳同步" },
      { label: "入轨", value: "2015" },
    ],
  },
  {
    id: "gaofen7",
    name: "高分七号",
    en: "Gaofen-7",
    kind: "对地观测",
    operator: "中国",
    blurb: "高分专项里的立体测绘卫星，2019 年入轨。太阳同步轨道，大约 500 公里，用两台相机做亚米级立体测图。",
    swatch: "#e0b45a",
    radius: 0.375,
    inc: 97.5 * Math.PI / 180,
    periodDays: minutes(94.6),
    phase: 4.2,
    node: 2.8,
    marker: "obs",
    stats: [
      { label: "高度", value: "约 505 km" },
      { label: "倾角", value: "97.5°" },
      { label: "轨道", value: "太阳同步" },
      { label: "入轨", value: "2019" },
    ],
  },
  {
    id: "fengyun3",
    name: "风云三号",
    en: "Fengyun-3",
    kind: "气象卫星",
    operator: "中国",
    blurb: "极轨气象卫星系列。这里画的是黎明轨道上的代表星，大约 836 公里，给全球数值预报提供晨昏侧的探测。",
    swatch: "#d7a24a",
    radius: 0.435,
    inc: 98.8 * Math.PI / 180,
    periodDays: minutes(101.5),
    phase: 5.1,
    node: 0.9,
    marker: "obs",
    stats: [
      { label: "高度", value: "约 836 km" },
      { label: "倾角", value: "98.8°" },
      { label: "轨道", value: "极轨 / 晨昏" },
      { label: "系列", value: "风云三号" },
    ],
  },
  {
    id: "fengyun4a",
    name: "风云四号 A",
    en: "Fengyun-4A",
    kind: "气象卫星",
    operator: "中国",
    blurb: "静止轨道气象卫星，2016 年入轨，定点在东经 105° 附近，盯着亚洲和西太平洋。和极轨的风云三号不是同一层。",
    swatch: "#f0d48a",
    radius: 0.518,
    inc: 0,
    periodDays: hours(23.93),
    phase: 1.83,
    node: 0,
    marker: "geo",
    stats: [
      { label: "轨道", value: "地球静止" },
      { label: "高度", value: "35,786 km" },
      { label: "定点", value: "约东经 105°" },
      { label: "入轨", value: "2016" },
    ],
  },
  {
    id: "goes16",
    name: "GOES-16",
    en: "GOES-16",
    kind: "气象卫星",
    operator: "美国",
    blurb: "美国静止环境卫星，2016 年入轨，作为 GOES-East 定点在西经 75.2°，覆盖美洲和大西洋。",
    swatch: "#9ec4de",
    radius: 0.534,
    inc: 0,
    periodDays: hours(23.93),
    phase: 4.55,
    node: 0.1,
    marker: "geo",
    stats: [
      { label: "轨道", value: "地球静止" },
      { label: "高度", value: "35,786 km" },
      { label: "定点", value: "西经 75.2°" },
      { label: "入轨", value: "2016" },
    ],
  },
  {
    id: "jwst",
    name: "韦伯望远镜",
    en: "JWST",
    kind: "科学卫星",
    operator: "美国、欧洲、加拿大",
    blurb: "不绕地球。它在日地第二拉格朗日点附近做晕轨道，大约在地球外侧 150 万公里，主镜背对太阳。18 片六边形镜面镀金，下面是五层风筝形遮阳板，向阳一面偏粉紫，朝向望远镜的一面是银白色。",
    swatch: "#e4b15a",
    radius: 0.085,
    inc: 0,
    periodDays: 180,
    phase: 0.6,
    node: 0,
    marker: "webb",
    anchor: "l2",
    stats: [
      { label: "位置", value: "日地 L2 晕轨道" },
      { label: "距地", value: "约 150 万 km" },
      { label: "主镜", value: "18 片镀金六边形" },
      { label: "遮阳板", value: "五层" },
    ],
  },
];

type Plane = { group: string; name: string; en: string; operator: string; blurb: string; swatch: string; radius: number; inc: number; periodDays: number; count: string; nodes: number[] };

const PLANES: Plane[] = [
  {
    group: "gps",
    name: "GPS",
    en: "Navstar",
    operator: "美国",
    blurb: "美国全球定位系统，工作星大约 31 颗，在 6 个轨道面上。高度约 2.02 万公里，倾角 55°，11 小时 58 分一圈。画面每个轨道面只留一颗，用来看出星座，不是全部卫星。",
    swatch: "#9eb6d8",
    radius: 0.468,
    inc: 55 * Math.PI / 180,
    periodDays: hours(11.967),
    count: "约 31 颗工作星",
    nodes: [0, 1.05, 2.1, 3.14, 4.19, 5.24],
  },
  {
    group: "beidou",
    name: "北斗",
    en: "BeiDou",
    operator: "中国",
    blurb: "北斗三号的标称星座是 24 颗中圆轨道、3 颗倾斜同步和 3 颗静止轨道。中圆轨道大约 2.15 万公里，倾角 55°。画面只抽中圆轨道上的几颗。",
    swatch: "#e2b15a",
    radius: 0.484,
    inc: 55 * Math.PI / 180,
    periodDays: hours(12.88),
    count: "中圆轨道 24 颗",
    nodes: [0.4, 1.45, 2.5, 3.55],
  },
  {
    group: "galileo",
    name: "伽利略",
    en: "Galileo",
    operator: "欧洲",
    blurb: "欧洲导航星座，标称 24 颗工作星加备份，3 个轨道面。高度约 2.32 万公里，倾角 56°，14 小时左右一圈。",
    swatch: "#7fafc4",
    radius: 0.5,
    inc: 56 * Math.PI / 180,
    periodDays: hours(14.08),
    count: "标称 24+ 备份",
    nodes: [0.2, 2.29, 4.37],
  },
  {
    group: "glonass",
    name: "格洛纳斯",
    en: "GLONASS",
    operator: "俄罗斯",
    blurb: "俄罗斯导航星座，24 颗工作星分布在 3 个轨道面。比 GPS 略低，大约 1.91 万公里，倾角 64.8°，11 小时 16 分一圈。",
    swatch: "#d4897a",
    radius: 0.452,
    inc: 64.8 * Math.PI / 180,
    periodDays: hours(11.26),
    count: "24 颗工作星",
    nodes: [0.7, 2.79, 4.88],
  },
];

PLANES.forEach((plane) => {
  plane.nodes.forEach((node, index) => {
    CRAFTS.push({
      id: `${plane.group}-${index + 1}`,
      name: plane.name,
      en: plane.en,
      kind: "导航卫星",
      operator: plane.operator,
      blurb: plane.blurb,
      swatch: plane.swatch,
      radius: plane.radius,
      inc: plane.inc,
      periodDays: plane.periodDays,
      phase: index * 1.7,
      node,
      marker: "nav",
      group: plane.group,
      stats: [
        { label: "星座", value: plane.count },
        { label: "画面", value: "每个轨道面一颗" },
        { label: "倾角", value: `${(plane.inc * 180 / Math.PI).toFixed(1)}°` },
        { label: "运营", value: plane.operator },
      ],
    });
  });
});

export const CRAFT_BY_ID = Object.fromEntries(CRAFTS.map((craft) => [craft.id, craft])) as Record<string, Craft>;

export const CRAFT_GROUPS = PLANES.map((plane) => ({
  id: plane.group,
  name: plane.name,
  en: plane.en,
  operator: plane.operator,
  blurb: plane.blurb,
  swatch: plane.swatch,
  stats: [
    { label: "星座", value: plane.count },
    { label: "运营", value: plane.operator },
    { label: "画面", value: "轨道面上各一颗" },
  ],
}));

export const GROUP_BY_ID = Object.fromEntries(CRAFT_GROUPS.map((group) => [group.id, group]));

const angles = new Map(CRAFTS.map((craft) => [craft.id, craft.phase]));
const positions = new Map(CRAFTS.map((craft) => [craft.id, new THREE.Vector3()]));
const tangents = new Map(CRAFTS.map((craft) => [craft.id, new THREE.Vector3(1, 0, 0)]));
const local = new THREE.Vector3();
const radial = new THREE.Vector3();
const side = new THREE.Vector3();
const bin = new THREE.Vector3();
const ahead = new THREE.Vector3();

function placeCraft(craft: Craft, angle: number, earth: THREE.Vector3, target: THREE.Vector3) {
  if (craft.anchor === "l2") {
    radial.copy(earth);
    if (radial.lengthSq() < 1e-6) radial.set(1, 0, 0);
    radial.normalize();
    side.set(0, 1, 0).cross(radial);
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0).cross(radial);
    side.normalize();
    bin.crossVectors(radial, side);
    target
      .copy(earth)
      .addScaledVector(radial, 1.22)
      .addScaledVector(side, Math.cos(angle) * craft.radius)
      .addScaledVector(bin, Math.sin(angle) * craft.radius * 0.62);
    return;
  }
  const x = Math.cos(angle) * craft.radius;
  const z0 = Math.sin(angle) * craft.radius;
  local.set(x, z0 * Math.sin(craft.inc), z0 * Math.cos(craft.inc));
  if (craft.node) local.applyAxisAngle(Y, craft.node);
  target.copy(earth).add(local);
}

export function stepCraft(dt: number, speed: number, paused: boolean) {
  const earth = getBody("earth").position;
  const step = paused || speed <= 0 ? 0 : Math.min(dt, 0.05) * speed;
  for (const craft of CRAFTS) {
    const angle = (angles.get(craft.id) ?? 0) + (Math.PI * 2 * step) / (craft.periodDays * DAY_SECONDS * 96);
    angles.set(craft.id, angle);
    const point = positions.get(craft.id);
    if (!point) continue;
    placeCraft(craft, angle, earth, point);
    placeCraft(craft, angle + 0.08, earth, ahead);
    tangents.get(craft.id)?.copy(ahead).sub(point).normalize();
  }
}

export function craftPosition(id: string) {
  return positions.get(id) ?? positions.get("iss")!;
}

export function craftTangent(id: string) {
  return tangents.get(id) ?? tangents.get("iss")!;
}

export function craftApproach(id: string) {
  const craft = CRAFT_BY_ID[id];
  if (!craft) return 0.2;
  if (craft.marker === "webb") return 0.12;
  if (craft.marker === "iss" || craft.marker === "tiangong") return 0.16;
  return 0.1;
}

export function isCraft(id: string | null) {
  return !!id && id in CRAFT_BY_ID;
}

export function isCraftGroup(id: string | null) {
  return !!id && id in GROUP_BY_ID;
}

stepCraft(0, 0, true);
