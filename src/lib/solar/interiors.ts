export type MatterKind = "rock" | "magma" | "melt" | "iron" | "gas" | "metal" | "ice" | "plasma" | "ember" | "core";

export type InteriorLayer = {
  name: string;
  detail: string;
  radius: number;
  color: string;
  kind: MatterKind;
};

/** Outer radius as a fraction of the body. Thin shells are thickened so they can be seen. */
export const INTERIORS: Record<string, InteriorLayer[]> = {
  sun: [
    { name: "对流层", detail: "热气翻涌，形成米粒", radius: 1, color: "#f0b060", kind: "plasma" },
    { name: "辐射层", detail: "能量缓慢向外渗透", radius: 0.7, color: "#e07a32", kind: "ember" },
    { name: "核心", detail: "氢聚变成氦", radius: 0.25, color: "#fff1c9", kind: "core" },
  ],
  mercury: [
    { name: "壳与幔", detail: "很薄的岩石外壳", radius: 1, color: "#b7b1a8", kind: "rock" },
    { name: "外核", detail: "巨大，且部分熔融", radius: 0.8, color: "#e08a3a", kind: "melt" },
    { name: "内核", detail: "固态铁", radius: 0.42, color: "#f0d7a8", kind: "iron" },
  ],
  venus: [
    { name: "地壳", detail: "玄武岩壳", radius: 1, color: "#c4b39a", kind: "rock" },
    { name: "地幔", detail: "炽热的岩石", radius: 0.94, color: "#d05a28", kind: "magma" },
    { name: "外核", detail: "熔融的铁", radius: 0.54, color: "#e39a42", kind: "melt" },
    { name: "内核", detail: "可能为固态", radius: 0.18, color: "#f3e6c4", kind: "iron" },
  ],
  earth: [
    { name: "地壳", detail: "海洋与大陆之下的岩石", radius: 1, color: "#b7a48a", kind: "rock" },
    { name: "地幔", detail: "缓慢流动的岩石", radius: 0.94, color: "#d05a28", kind: "magma" },
    { name: "外核", detail: "液态铁镍，产生磁场", radius: 0.55, color: "#e39a42", kind: "melt" },
    { name: "内核", detail: "固态铁镍", radius: 0.19, color: "#f3e6c4", kind: "iron" },
  ],
  moon: [
    { name: "月壳", detail: "布满环形山的岩石", radius: 1, color: "#c8c2b8", kind: "rock" },
    { name: "月幔", detail: "已经冷却的岩石", radius: 0.9, color: "#9a9186", kind: "rock" },
    { name: "月核", detail: "很小，部分熔融", radius: 0.24, color: "#e39a42", kind: "melt" },
  ],
  mars: [
    { name: "地壳", detail: "比地球更厚的岩石", radius: 1, color: "#c46a45", kind: "rock" },
    { name: "地幔", detail: "曾经更加活跃", radius: 0.9, color: "#d05a28", kind: "magma" },
    { name: "核心", detail: "液态铁，偏大", radius: 0.5, color: "#e39a42", kind: "melt" },
  ],
  ceres: [
    { name: "壳", detail: "岩石、冰与盐", radius: 1, color: "#c8c4ba", kind: "rock" },
    { name: "卤水", detail: "壳下残留的咸水", radius: 0.9, color: "#8eb8b4", kind: "ice" },
    { name: "岩核", detail: "含水的岩石", radius: 0.52, color: "#8a7358", kind: "rock" },
  ],
  vesta: [
    { name: "玄武岩壳", detail: "熔岩冷却后的石壳", radius: 1, color: "#cfc6b8", kind: "rock" },
    { name: "岩幔", detail: "橄榄石质岩石", radius: 0.86, color: "#8d7358", kind: "rock" },
    { name: "铁核", detail: "约占半径四成", radius: 0.42, color: "#d7c4a4", kind: "iron" },
  ],
  pallas: [
    { name: "暗色壳", detail: "原始、多坑的表面", radius: 1, color: "#5c5954", kind: "rock" },
    { name: "含水岩石", detail: "没有完全分异", radius: 0.9, color: "#6e624e", kind: "rock" },
    { name: "致密内核", detail: "是否有金属核仍不确定", radius: 0.28, color: "#b7a888", kind: "rock" },
  ],
  hygiea: [
    { name: "碳质壳", detail: "很暗，反照率低", radius: 1, color: "#3a3834", kind: "rock" },
    { name: "含水岩石", detail: "大体均匀，分层很弱", radius: 0.9, color: "#4a4338", kind: "rock" },
  ],
  juno: [
    { name: "石质外壳", detail: "普通球粒陨石一类的岩石", radius: 1, color: "#b19780", kind: "rock" },
    { name: "碎石内部", detail: "没有拆成铁核", radius: 0.72, color: "#8d735c", kind: "rock" },
  ],
  psyche: [
    { name: "金属与岩石", detail: "表面混着镍铁和石块", radius: 1, color: "#9aa3aa", kind: "metal" },
    { name: "富金属内部", detail: "铁镍更多，但仍夹着岩石", radius: 0.62, color: "#d9c7a4", kind: "iron" },
  ],
  apophis: [
    { name: "碎石表面", detail: "尚未钻探，可能是碎石堆", radius: 1, color: "#c4b39a", kind: "rock" },
  ],
  bennu: [
    { name: "松散碎石", detail: "碳质砾石，结合很松", radius: 1, color: "#6e6a64", kind: "rock" },
    { name: "空隙", detail: "内部有空洞，不是整块岩石", radius: 0.62, color: "#4a463f", kind: "rock" },
  ],
  ryugu: [
    { name: "碎石壳", detail: "碳质碎石堆成的陀螺形", radius: 1, color: "#4a4844", kind: "rock" },
    { name: "松散内部", detail: "密度低，空隙很多", radius: 0.6, color: "#3a3834", kind: "rock" },
  ],
  eros: [
    { name: "碎裂岩石", detail: "一整块被撞裂的石质体", radius: 1, color: "#b7a48a", kind: "rock" },
  ],
  phaethon: [
    { name: "烤热的岩石", detail: "每次近日点都被太阳猛烈加热", radius: 1, color: "#8a8178", kind: "rock" },
  ],
  didymos: [
    { name: "碎石主星", detail: "卫星狄莫弗斯也是碎石", radius: 1, color: "#6a655e", kind: "rock" },
  ],
  dimorphos: [
    { name: "碎石", detail: "松散的扁球体", radius: 1, color: "#7a746c", kind: "rock" },
  ],
  jupiter: [
    { name: "分子氢", detail: "云带之下的气体", radius: 1, color: "#d2c0a0", kind: "gas" },
    { name: "金属氢", detail: "高压下像液态金属", radius: 0.8, color: "#8ea0b8", kind: "metal" },
    { name: "内核", detail: "岩冰混合，边界模糊", radius: 0.2, color: "#c4a882", kind: "rock" },
  ],
  saturn: [
    { name: "分子氢", detail: "最外层气体", radius: 1, color: "#ead7b0", kind: "gas" },
    { name: "金属氢", detail: "范围比木星小", radius: 0.58, color: "#d2c09a", kind: "metal" },
    { name: "内核", detail: "岩石与冰", radius: 0.25, color: "#e4d2b0", kind: "rock" },
  ],
  uranus: [
    { name: "氢氦大气", detail: "淡蓝绿色气体", radius: 1, color: "#d5efec", kind: "gas" },
    { name: "冰幔", detail: "水、氨与甲烷", radius: 0.8, color: "#7ec0d4", kind: "ice" },
    { name: "岩核", detail: "岩石与金属", radius: 0.22, color: "#cbb892", kind: "rock" },
  ],
  neptune: [
    { name: "氢氦大气", detail: "深蓝气体外层", radius: 1, color: "#6d8ed0", kind: "gas" },
    { name: "冰幔", detail: "高温的流体冰", radius: 0.78, color: "#4f86b4", kind: "ice" },
    { name: "岩核", detail: "岩石与金属", radius: 0.25, color: "#d2c0a0", kind: "rock" },
  ],
  pluto: [
    { name: "氮冰壳", detail: "心形平原是流动的氮冰，其实极薄", radius: 1, color: "#e6d2c0", kind: "ice" },
    { name: "水冰幔", detail: "底部可能有一层咸的海洋", radius: 0.94, color: "#b7d0dc", kind: "ice" },
    { name: "岩核", detail: "大约占半径的七成", radius: 0.7, color: "#8d7358", kind: "rock" },
  ],
  charon: [
    { name: "水冰壳", detail: "北方被暗红的有机物染过", radius: 1, color: "#b7b4b0", kind: "ice" },
    { name: "冻结的海洋", detail: "年轻时可能有水，现在多半冻上了", radius: 0.74, color: "#7ea4b4", kind: "ice" },
    { name: "岩核", detail: "岩石，大约一半半径", radius: 0.55, color: "#8a7560", kind: "rock" },
  ],
  haumea: [
    { name: "水冰壳", detail: "几乎是纯水冰，另有一块暗红斑", radius: 1, color: "#d5e6ee", kind: "ice" },
    { name: "岩核", detail: "密度高，核很大。转得太快，所以外形是椭的", radius: 0.74, color: "#a09078", kind: "rock" },
  ],
  makemake: [
    { name: "甲烷冰", detail: "甲烷和氮的霜，颜色偏红", radius: 1, color: "#c4624a", kind: "ice" },
    { name: "水冰幔", detail: "内部几乎没有直接探测", radius: 0.9, color: "#b7c8d0", kind: "ice" },
    { name: "岩核", detail: "按密度估计有岩石核", radius: 0.68, color: "#8d7358", kind: "rock" },
  ],
  eris: [
    { name: "甲烷霜", detail: "很亮的一层霜，反照率接近 1", radius: 1, color: "#e7eef2", kind: "ice" },
    { name: "冰壳", detail: "比冥王星薄", radius: 0.94, color: "#c5d4de", kind: "ice" },
    { name: "岩核", detail: "密度高，大部分是岩石", radius: 0.86, color: "#b7a48a", kind: "rock" },
  ],
  sedna: [
    { name: "有机物壳", detail: "被宇宙线晒得很红，没有照片", radius: 1, color: "#8a3a30", kind: "rock" },
    { name: "冰岩混合物", detail: "没有探测，按同类天体估计", radius: 0.88, color: "#6e5a48", kind: "ice" },
    { name: "岩核", detail: "是否分层仍不确定", radius: 0.52, color: "#8a7560", kind: "rock" },
  ],
  halley: [
    { name: "尘壳", detail: "很暗的一层尘土", radius: 1, color: "#3a342e", kind: "rock" },
    { name: "脏冰", detail: "水冰、尘埃和气孔", radius: 0.9, color: "#c5d0d2", kind: "ice" },
    { name: "内核", detail: "更密实的冰与岩石", radius: 0.42, color: "#8d8478", kind: "rock" },
  ],
  "alpha-cen-a": [
    { name: "对流层", detail: "和太阳相近的米粒组织", radius: 1, color: "#f0b060", kind: "plasma" },
    { name: "辐射层", detail: "能量缓慢向外渗透", radius: 0.7, color: "#e07a32", kind: "ember" },
    { name: "核心", detail: "氢聚变成氦", radius: 0.24, color: "#fff1c9", kind: "core" },
  ],
  "alpha-cen-b": [
    { name: "对流层", detail: "比太阳更深的对流外壳", radius: 1, color: "#e09048", kind: "plasma" },
    { name: "辐射层", detail: "范围比 A 星小", radius: 0.62, color: "#d06828", kind: "ember" },
    { name: "核心", detail: "氢聚变，光度较低", radius: 0.2, color: "#ffe2b0", kind: "core" },
  ],
  proxima: [
    { name: "对流层", detail: "整颗星几乎都在对流，耀斑频繁", radius: 1, color: "#d05838", kind: "plasma" },
    { name: "核心", detail: "缓慢的氢聚变", radius: 0.28, color: "#ffb080", kind: "core" },
  ],
  "proxima-d": [
    { name: "岩壳", detail: "尚未直接成像，按岩质小行星估计", radius: 1, color: "#8d8174", kind: "rock" },
    { name: "岩幔", detail: "内部没有探测", radius: 0.88, color: "#a07058", kind: "magma" },
    { name: "核心", detail: "可能有较小的金属核", radius: 0.4, color: "#d7c4a4", kind: "iron" },
  ],
  "proxima-b": [
    { name: "岩壳", detail: "潮汐锁定，昼夜两面温差很大", radius: 1, color: "#b78462", kind: "rock" },
    { name: "岩幔", detail: "可能仍有地质活动", radius: 0.9, color: "#c45a32", kind: "magma" },
    { name: "核心", detail: "按类地行星估计的铁核", radius: 0.48, color: "#e0c090", kind: "iron" },
  ],
  "proxima-c": [
    { name: "大气", detail: "若存在，可能是厚大气的超级地球", radius: 1, color: "#8aa0b4", kind: "gas" },
    { name: "冰岩幔", detail: "候选天体，内部只是估计", radius: 0.78, color: "#6a8498", kind: "ice" },
    { name: "岩核", detail: "质量大约七倍地球", radius: 0.42, color: "#c4b090", kind: "rock" },
  ],
  "sirius-a": [
    { name: "光球", detail: "蓝白色 A 型星大气，对流很弱", radius: 1, color: "#dce7ff", kind: "plasma" },
    { name: "辐射层", detail: "能量以辐射向外传", radius: 0.72, color: "#9eb6e8", kind: "ember" },
    { name: "对流核心", detail: "氢聚变发生在对流的核心里", radius: 0.22, color: "#f4f7ff", kind: "core" },
  ],
  "sirius-b": [
    { name: "氢大气", detail: "很薄的纯氢光球，光谱只有巴耳末线", radius: 1, color: "#f4f7ff", kind: "plasma" },
    { name: "简并层", detail: "电子简并压支撑整颗星", radius: 0.92, color: "#c5d4f0", kind: "ice" },
    { name: "碳氧核", detail: "冷却中的碳氧核心", radius: 0.55, color: "#e8eefc", kind: "core" },
  ],
};
