export type LabExperimentId =
  | 'newton-prism'
  | 'double-slit'
  | 'einstein-photoelectric'
  | 'michelson-interferometer'
  | 'fiber-optic'
  | 'ruby-laser'
  | 'malus-polarization'
  | 'bohr-quantum'
  | 'optical-tweezers'
  | 'geometric-lens';

export type LabParamValues = Record<string, number>;

export interface LabPresetOption {
  label: string;
  value: number;
  sublabel?: string;
}

export interface LabParamDef {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  decimals?: number;
  isWavelength?: boolean;
  presets?: LabPresetOption[];
}

export interface LabExperimentPreset {
  id: LabExperimentId;
  scientistId: string;
  shortTitle: string;
  title: string;
  scientistName: string;
  yearLabel: string;
  isFree: boolean;
  summary: string;
  latexFormula: string;
  formulaCaption: string;
  params: LabParamDef[];
}

export type LabStatusKind = 'nominal' | 'active' | 'warning' | 'blocked';

export interface LabMetricReadout {
  label: string;
  value: string;
  unit?: string;
  highlight?: boolean;
}

export interface LabComputedResult {
  statusKind: LabStatusKind;
  statusText: string;
  metrics: LabMetricReadout[];
  /** Raw numeric outputs consumed directly by the 3D Three.js lab models */
  physics: Record<string, number>;
}

const HC_EV_NM = 1239.84193;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Physically motivated wavelength (200–750 nm) to sRGB color mapping.
 * Visible spectrum 380–750 nm uses Dan Bruton's spectral curve;
 * deep UV 200–380 nm renders as a restrained ultraviolet indigo-violet.
 */
export function wavelengthToRgb(nm: number): { r: number; g: number; b: number } {
  const w = Math.max(200, Math.min(760, nm));
  let r = 0;
  let g = 0;
  let b = 0;

  if (w < 380) {
    const t = (w - 200) / 180;
    r = 0.52 - t * 0.08;
    g = 0.22 + t * 0.04;
    b = 0.92;
    return { r, g, b };
  } else if (w < 440) {
    r = -(w - 440) / (440 - 380);
    g = 0;
    b = 1;
  } else if (w < 490) {
    r = 0;
    g = (w - 440) / (490 - 440);
    b = 1;
  } else if (w < 510) {
    r = 0;
    g = 1;
    b = -(w - 510) / (510 - 490);
  } else if (w < 580) {
    r = (w - 510) / (580 - 510);
    g = 1;
    b = 0;
  } else if (w < 645) {
    r = 1;
    g = -(w - 645) / (645 - 580);
    b = 0;
  } else {
    r = 1;
    g = 0;
    b = 0;
  }

  let factor = 1;
  if (w >= 380 && w < 420) {
    factor = 0.48 + (0.52 * (w - 380)) / (420 - 380);
  } else if (w > 700) {
    factor = 0.45 + (0.55 * (760 - w)) / (760 - 700);
  }

  const gamma = 0.84;
  return {
    r: r > 0 ? Math.pow(r * factor, gamma) : 0,
    g: g > 0 ? Math.pow(g * factor, gamma) : 0,
    b: b > 0 ? Math.pow(b * factor, gamma) : 0,
  };
}

export function wavelengthToHex(nm: number): string {
  const { r, g, b } = wavelengthToRgb(nm);
  const toHex = (v: number) =>
    Math.round(Math.max(0, Math.min(1, v)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/** Cauchy refractive index centered at 535 nm with calibrated 410nm-to-650nm spread = dispersion */
export function computeCauchyIndex(
  wavelengthNm: number,
  baseIndex: number,
  dispersionSpread: number,
): number {
  const invLam2 = 1 / (wavelengthNm * wavelengthNm);
  const invRef2 = 1 / (535 * 535);
  const invViolet2 = 1 / (410 * 410);
  const invRed2 = 1 / (650 * 650);
  const norm = (invLam2 - invRef2) / (invViolet2 - invRed2);
  return Math.max(1.05, baseIndex + dispersionSpread * norm);
}

/** Exact Snell ray deflection through an equilateral 60° flint glass prism */
export function solvePrismRay(
  incidentDeg: number,
  n: number,
  apexDeg = 60,
): {
  r1Rad: number;
  r2Rad: number;
  exitRad: number;
  deviationDeg: number;
  totalInternalReflection: boolean;
} {
  const i1 = incidentDeg * DEG_TO_RAD;
  const apex = apexDeg * DEG_TO_RAD;
  const sinR1 = Math.max(-0.999, Math.min(0.999, Math.sin(i1) / n));
  const r1Rad = Math.asin(sinR1);
  const r2Rad = apex - r1Rad;
  const sinExit = n * Math.sin(r2Rad);

  if (Math.abs(sinExit) >= 0.9995) {
    return {
      r1Rad,
      r2Rad,
      exitRad: Math.PI * 0.49,
      deviationDeg: 90,
      totalInternalReflection: true,
    };
  }

  const exitRad = Math.asin(sinExit);
  const deviationDeg = incidentDeg + exitRad * RAD_TO_DEG - apexDeg;
  return {
    r1Rad,
    r2Rad,
    exitRad,
    deviationDeg,
    totalInternalReflection: false,
  };
}

export const OPTICS_LAB_PRESETS: LabExperimentPreset[] = [
  {
    id: 'newton-prism',
    scientistId: 'newton',
    shortTitle: '三棱镜色散',
    title: '牛顿三棱镜色散',
    scientistName: '艾萨克·牛顿',
    yearLabel: '1666年',
    isFree: true,
    summary: '正白光射入等边火石玻璃棱镜，经双面斯涅尔折射展开为七色分明的连续光谱并投射至磨砂屏。',
    latexFormula:
      '\\begin{gathered} n(\\lambda) = A + \\frac{B}{\\lambda^2} \\\\[3pt] \\delta = \\theta_1 + \\theta_2\' - A_p \\end{gathered}',
    formulaCaption: '柯西色散公式与等边棱镜偏向角（顶角 A_p = 60°）',
    params: [
      {
        key: 'incidentAngle',
        label: '入射角 θ₁',
        unit: '°',
        min: 20,
        max: 75,
        step: 0.5,
        defaultValue: 48,
        decimals: 1,
      },
      {
        key: 'refractiveIndex',
        label: '基础折射率 n₀',
        unit: '',
        min: 1.35,
        max: 1.9,
        step: 0.01,
        defaultValue: 1.56,
        decimals: 2,
      },
      {
        key: 'dispersion',
        label: '色散强度 Δn',
        unit: '',
        min: 0.02,
        max: 0.12,
        step: 0.005,
        defaultValue: 0.075,
        decimals: 3,
      },
    ],
  },
  {
    id: 'double-slit',
    scientistId: 'young',
    shortTitle: '双缝干涉',
    title: '杨氏双缝干涉',
    scientistName: '托马斯·杨',
    yearLabel: '1801年',
    isFree: false,
    summary: '单色相干光经双狭缝叠加并受单缝衍射包络调制，中央零级最亮，两侧条纹自然衰减。',
    latexFormula:
      '\\begin{gathered} \\Delta x = \\frac{\\lambda L}{d} \\\\[3pt] I(y) = I_0\\cos^2\\!\\left(\\frac{\\pi d\\,y}{\\lambda L}\\right)\\operatorname{sinc}^2\\!\\left(\\frac{\\pi a\\,y}{\\lambda L}\\right) \\end{gathered}',
    formulaCaption: '双缝干涉条纹间距与单缝衍射调制光强分布',
    params: [
      {
        key: 'wavelength',
        label: '入射光波长 λ',
        unit: 'nm',
        min: 380,
        max: 750,
        step: 1,
        defaultValue: 532,
        decimals: 0,
        isWavelength: true,
      },
      {
        key: 'slitSeparation',
        label: '双缝间距 d',
        unit: 'mm',
        min: 0.1,
        max: 0.8,
        step: 0.01,
        defaultValue: 0.32,
        decimals: 2,
      },
      {
        key: 'screenDistance',
        label: '缝屏距离 L',
        unit: 'm',
        min: 0.5,
        max: 2.5,
        step: 0.05,
        defaultValue: 1.5,
        decimals: 2,
      },
    ],
  },
  {
    id: 'einstein-photoelectric',
    scientistId: 'einstein',
    shortTitle: '光电效应',
    title: '爱因斯坦光电效应',
    scientistName: '阿尔伯特·爱因斯坦',
    yearLabel: '1905年',
    isFree: false,
    summary: '单光子能量高于金属逸出功时方能击出光电子；低于截止频率时，增大光强仍零电子逸出。',
    latexFormula: 'E = \\frac{hc}{\\lambda},\\qquad E_{k,\\max} = E - W_0',
    formulaCaption: '爱因斯坦光电效应方程与截止波长判据',
    params: [
      {
        key: 'wavelength',
        label: '入射光波长 λ',
        unit: 'nm',
        min: 200,
        max: 700,
        step: 2,
        defaultValue: 320,
        decimals: 0,
        isWavelength: true,
      },
      {
        key: 'workFunction',
        label: '金属逸出功 W₀',
        unit: 'eV',
        min: 2.14,
        max: 5.65,
        step: 0.01,
        defaultValue: 2.28,
        decimals: 2,
        presets: [
          { label: '铯 Cs', value: 2.14, sublabel: '2.14 eV' },
          { label: '钠 Na', value: 2.28, sublabel: '2.28 eV' },
          { label: '锌 Zn', value: 4.3, sublabel: '4.30 eV' },
          { label: '铂 Pt', value: 5.65, sublabel: '5.65 eV' },
        ],
      },
      {
        key: 'intensity',
        label: '入射光强 I',
        unit: '%',
        min: 10,
        max: 100,
        step: 5,
        defaultValue: 70,
        decimals: 0,
      },
    ],
  },
  {
    id: 'michelson-interferometer',
    scientistId: 'michelson',
    shortTitle: '迈克尔逊干涉',
    title: '迈克尔逊干涉仪',
    scientistName: '阿尔伯特·迈克尔逊',
    yearLabel: '1887年',
    isFree: false,
    summary: '分光镜与平行补偿板平衡两臂玻璃光程，微调动镜 Δd 即可在屏心清晰观测等倾干涉环吞吐。',
    latexFormula:
      '\\begin{gathered} \\Delta L = 2\\Delta d,\\qquad \\Delta\\phi = \\frac{4\\pi\\Delta d}{\\lambda} \\\\[3pt] N = \\frac{2\\Delta d}{\\lambda} \\end{gathered}',
    formulaCaption: '双臂光程差、相位差与等倾干涉条纹移动计数',
    params: [
      {
        key: 'mirrorShift',
        label: '动镜微位移 Δd',
        unit: 'nm',
        min: 0,
        max: 2000,
        step: 5,
        defaultValue: 440,
        decimals: 0,
      },
      {
        key: 'wavelength',
        label: '光源波长 λ',
        unit: 'nm',
        min: 400,
        max: 700,
        step: 1,
        defaultValue: 589,
        decimals: 0,
        isWavelength: true,
      },
    ],
  },
  {
    id: 'fiber-optic',
    scientistId: 'kao',
    shortTitle: '光纤全反射',
    title: '光纤全内反射',
    scientistName: '高锟',
    yearLabel: '1966年',
    isFree: false,
    summary: '光由空气端面折射进入纤芯，仅当端面入射角不超过最大接收半角 θmax 时方能全内反射导光。',
    latexFormula:
      '\\begin{gathered} \\sin\\theta_{\\text{in}} = n_1\\sin\\theta_t,\\quad \\theta_i = 90^\\circ - \\theta_t \\\\[3pt] \\theta_c = \\arcsin\\!\\left(\\frac{n_2}{n_1}\\right),\\quad \\mathrm{NA} = \\sqrt{n_1^2 - n_2^2} \\end{gathered}',
    formulaCaption: '双界面斯涅尔折射定律、临界角与数值孔径（n₂ < n₁）',
    params: [
      {
        key: 'entryAngle',
        label: '空气端面入射角 θin',
        unit: '°',
        min: 0,
        max: 65,
        step: 0.5,
        defaultValue: 18,
        decimals: 1,
      },
      {
        key: 'coreIndex',
        label: '纤芯折射率 n₁',
        unit: '',
        min: 1.45,
        max: 1.8,
        step: 0.01,
        defaultValue: 1.52,
        decimals: 2,
      },
      {
        key: 'claddingIndex',
        label: '包层折射率 n₂',
        unit: '',
        min: 1.2,
        max: 1.6,
        step: 0.01,
        defaultValue: 1.44,
        decimals: 2,
      },
    ],
  },
  {
    id: 'ruby-laser',
    scientistId: 'maiman',
    shortTitle: '红宝石激光',
    title: '红宝石激光谐振腔',
    scientistName: '西奥多·梅曼',
    yearLabel: '1960年',
    isFree: false,
    summary: '氙灯泵浦突破 45% 反转阈值后，腔内受激辐射雪崩放大并射出高纯准直激光直击功率计靶盘。',
    latexFormula:
      '\\begin{gathered} G_{\\text{net}} = R_1 R_2\\,e^{2gL} > 1 \\\\[3pt] P_{\\text{pump}} \\ge 45\\% \\end{gathered}',
    formulaCaption: '光学谐振腔净增益起振条件与粒子数反转阈值',
    params: [
      {
        key: 'pumpPower',
        label: '泵浦能量 P',
        unit: '%',
        min: 0,
        max: 100,
        step: 1,
        defaultValue: 74,
        decimals: 0,
      },
      {
        key: 'reflectivity',
        label: '输出镜反射率 R',
        unit: '%',
        min: 50,
        max: 99,
        step: 1,
        defaultValue: 92,
        decimals: 0,
      },
      {
        key: 'wavelength',
        label: '增益介质 / 波长',
        unit: 'nm',
        min: 532,
        max: 694,
        step: 1,
        defaultValue: 694,
        decimals: 0,
        isWavelength: true,
        presets: [
          { label: '红宝石', value: 694, sublabel: '694 nm' },
          { label: '氦氖 He-Ne', value: 633, sublabel: '633 nm' },
          { label: 'Nd:YAG 倍频', value: 532, sublabel: '532 nm' },
        ],
      },
    ],
  },
  {
    id: 'malus-polarization',
    scientistId: 'malus',
    shortTitle: '偏振与旋光',
    title: '马吕斯偏振与法拉第磁光旋光',
    scientistName: '艾蒂安·马吕斯 / 迈克尔·法拉第',
    yearLabel: '1809 / 1845年',
    isFree: true,
    summary: '线偏振光穿过磁光玻璃后偏振面随磁场旋转，再经可转检偏器按 cos²θ 精确调制透射光强。',
    latexFormula: 'I = I_0 \\cos^2(\\theta - \\beta),\\qquad \\beta = V B L',
    formulaCaption: '马吕斯偏振消光定律与法拉第磁光旋光方程',
    params: [
      {
        key: 'analyzerAngle',
        label: '检偏器转角 θ',
        unit: '°',
        min: 0,
        max: 180,
        step: 1,
        defaultValue: 45,
        decimals: 0,
      },
      {
        key: 'magneticField',
        label: '法拉第磁场 B',
        unit: 'T',
        min: 0,
        max: 3.0,
        step: 0.1,
        defaultValue: 0.8,
        decimals: 1,
      },
      {
        key: 'wavelength',
        label: '偏振光波长 λ',
        unit: 'nm',
        min: 400,
        max: 700,
        step: 5,
        defaultValue: 532,
        decimals: 0,
        isWavelength: true,
      },
    ],
  },
  {
    id: 'bohr-quantum',
    scientistId: 'bohr',
    shortTitle: '能级与光谱',
    title: '玻尔原子能级跃迁与特征光谱',
    scientistName: '尼尔斯·玻尔 / 马克斯·普朗克',
    yearLabel: '1913年',
    isFree: true,
    summary: '电子在量子化定态轨道间跃迁，精准释放 ΔE = hν 特征光子，点亮氢原子巴尔末与莱曼谱系。',
    latexFormula: '\\Delta E = E_{n_2} - E_{n_1} = 13.6\\left(\\frac{1}{n_1^2}-\\frac{1}{n_2^2}\\right)\\mathrm{eV}',
    formulaCaption: '玻尔量子跃迁频率条件与里德伯光谱公式',
    params: [
      {
        key: 'upperLevel',
        label: '高能级始态 n₂',
        unit: '级',
        min: 2,
        max: 6,
        step: 1,
        defaultValue: 3,
        decimals: 0,
      },
      {
        key: 'lowerLevel',
        label: '低能级终态 n₁',
        unit: '级',
        min: 1,
        max: 3,
        step: 1,
        defaultValue: 2,
        decimals: 0,
      },
      {
        key: 'temperature',
        label: '黑体参考温度 T',
        unit: 'K',
        min: 2500,
        max: 7500,
        step: 100,
        defaultValue: 5778,
        decimals: 0,
      },
    ],
  },
  {
    id: 'optical-tweezers',
    scientistId: 'ashkin',
    shortTitle: '光镊与阿秒',
    title: '单光束激光光镊与阿秒超快脉冲',
    scientistName: '阿瑟·阿什金 / 阿秒先驱',
    yearLabel: '1986 / 2023年',
    isFree: true,
    summary: '紧聚焦高斯光束以光学梯度力非接触夹持微粒，叠加超快阿秒脉冲包络揭示光与微观粒子极端操控。',
    latexFormula: '\\vec{F}_{\\text{grad}} \\propto \\alpha \\nabla I(\\vec{r}),\\qquad \\Delta E\\cdot\\Delta t \\ge \\frac{\\hbar}{2}',
    formulaCaption: '光学梯度捕获力与超快阿秒脉冲时频测不准极限',
    params: [
      {
        key: 'trapOffset',
        label: '光阱焦点位置 x',
        unit: 'μm',
        min: -3.5,
        max: 3.5,
        step: 0.1,
        defaultValue: 0,
        decimals: 1,
      },
      {
        key: 'laserPower',
        label: '捕获激光功率 P',
        unit: 'mW',
        min: 10,
        max: 150,
        step: 5,
        defaultValue: 85,
        decimals: 0,
      },
      {
        key: 'pulseDuration',
        label: '脉冲宽度 τ',
        unit: 'as',
        min: 100,
        max: 900,
        step: 10,
        defaultValue: 250,
        decimals: 0,
      },
    ],
  },
  {
    id: 'geometric-lens',
    scientistId: 'mozi',
    shortTitle: '几何成像台',
    title: '几何光学小孔、透镜与望远镜成像',
    scientistName: '墨子 / 沈括 / 伽利略',
    yearLabel: '前400 – 1610年',
    isFree: true,
    summary: '自由调节物距 u、焦距 f 与光阑孔径，实时演示高斯成像方程与正倒立实虚像几何光路。',
    latexFormula: '\\frac{1}{u} + \\frac{1}{v} = \\frac{1}{f},\\qquad M = -\\frac{v}{u}',
    formulaCaption: '薄透镜高斯成像公式与横向放大率',
    params: [
      {
        key: 'objectDistance',
        label: '物距 u',
        unit: 'cm',
        min: 12,
        max: 60,
        step: 1,
        defaultValue: 34,
        decimals: 0,
      },
      {
        key: 'focalLength',
        label: '透镜焦距 f',
        unit: 'cm',
        min: 10,
        max: 30,
        step: 1,
        defaultValue: 18,
        decimals: 0,
      },
      {
        key: 'aperture',
        label: '光阑孔径 D',
        unit: '%',
        min: 20,
        max: 100,
        step: 5,
        defaultValue: 75,
        decimals: 0,
      },
    ],
  },
];

export function getLabPreset(id: LabExperimentId): LabExperimentPreset {
  return OPTICS_LAB_PRESETS.find((p) => p.id === id) ?? OPTICS_LAB_PRESETS[0];
}

export function getDefaultLabParams(id: LabExperimentId): LabParamValues {
  const preset = getLabPreset(id);
  const out: LabParamValues = {};
  for (const p of preset.params) {
    out[p.key] = p.defaultValue;
  }
  return out;
}

export function getAllDefaultLabParams(): Record<LabExperimentId, LabParamValues> {
  return {
    'newton-prism': getDefaultLabParams('newton-prism'),
    'double-slit': getDefaultLabParams('double-slit'),
    'einstein-photoelectric': getDefaultLabParams('einstein-photoelectric'),
    'michelson-interferometer': getDefaultLabParams('michelson-interferometer'),
    'fiber-optic': getDefaultLabParams('fiber-optic'),
    'ruby-laser': getDefaultLabParams('ruby-laser'),
    'malus-polarization': getDefaultLabParams('malus-polarization'),
    'bohr-quantum': getDefaultLabParams('bohr-quantum'),
    'optical-tweezers': getDefaultLabParams('optical-tweezers'),
    'geometric-lens': getDefaultLabParams('geometric-lens'),
  };
}

/** Pure physics solver driving both the right-hand readout instruments and 3D WebGL geometry */
export function computeLabMetrics(
  id: LabExperimentId,
  rawParams: LabParamValues,
): LabComputedResult {
  switch (id) {
    case 'newton-prism': {
      const incidentAngle = rawParams.incidentAngle ?? 48;
      const n0 = rawParams.refractiveIndex ?? 1.56;
      const dispersion = rawParams.dispersion ?? 0.075;

      const nRed = computeCauchyIndex(650, n0, dispersion);
      const nViolet = computeCauchyIndex(410, n0, dispersion);
      const redRay = solvePrismRay(incidentAngle, nRed, 60);
      const violetRay = solvePrismRay(incidentAngle, nViolet, 60);

      const anyTir = redRay.totalInternalReflection || violetRay.totalInternalReflection;
      const deltaSpread = anyTir
        ? 0
        : Math.max(0, violetRay.deviationDeg - redRay.deviationDeg);

      return {
        statusKind: anyTir ? 'warning' : 'active',
        statusText: anyTir
          ? '右斜面短波光触发全内反射，请增大入射角或降低折射率'
          : `七色光谱完整展开投射至接收屏 · 色散张角 ${deltaSpread.toFixed(2)}°`,
        metrics: [
          {
            label: '红光 δ (650nm)',
            value: redRay.totalInternalReflection ? '全反射' : `${redRay.deviationDeg.toFixed(2)}°`,
            highlight: false,
          },
          {
            label: '紫光 δ (410nm)',
            value: violetRay.totalInternalReflection ? '全反射' : `${violetRay.deviationDeg.toFixed(2)}°`,
            highlight: false,
          },
          {
            label: '色散张角 Δδ',
            value: anyTir ? '受限' : `${deltaSpread.toFixed(2)}°`,
            highlight: true,
          },
        ],
        physics: {
          incidentAngle,
          n0,
          dispersion,
          nRed,
          nViolet,
          redDevDeg: redRay.deviationDeg,
          violetDevDeg: violetRay.deviationDeg,
          deltaSpread,
          anyTir: anyTir ? 1 : 0,
        },
      };
    }

    case 'double-slit': {
      const wavelength = rawParams.wavelength ?? 532;
      const dMm = rawParams.slitSeparation ?? 0.32;
      const lM = rawParams.screenDistance ?? 1.5;

      const fringeSpacingMm = ((wavelength * 1e-9 * lM) / (dMm * 1e-3)) * 1e3;
      const angularSpacingMrad = ((wavelength * 1e-9) / (dMm * 1e-3)) * 1e3;
      const visibleOrders = Math.max(3, Math.round(22 / Math.max(0.35, fringeSpacingMm)));

      return {
        statusKind: 'active',
        statusText: '双缝干涉受单缝衍射包络调制 · 中央零级明纹最亮，两侧自然衰减',
        metrics: [
          {
            label: '条纹间距 Δx',
            value: fringeSpacingMm.toFixed(2),
            unit: 'mm',
            highlight: true,
          },
          {
            label: '角间距 Δθ',
            value: angularSpacingMrad.toFixed(2),
            unit: 'mrad',
          },
          {
            label: '视场级次',
            value: `±${Math.floor(visibleOrders / 2)}`,
            unit: '级',
          },
        ],
        physics: {
          wavelength,
          slitSeparation: dMm,
          screenDistance: lM,
          fringeSpacingMm,
          angularSpacingMrad,
        },
      };
    }

    case 'einstein-photoelectric': {
      const wavelength = rawParams.wavelength ?? 320;
      const workFunction = rawParams.workFunction ?? 2.28;
      const intensity = rawParams.intensity ?? 70;

      const photonEnergy = HC_EV_NM / wavelength;
      const cutoffWavelength = HC_EV_NM / workFunction;
      const isEmitting = photonEnergy > workFunction + 1e-4;
      const ekMax = isEmitting ? photonEnergy - workFunction : 0;
      const vMax10e5 = isEmitting ? 5.931 * Math.sqrt(ekMax) : 0;

      return {
        statusKind: isEmitting ? 'active' : 'blocked',
        statusText: isEmitting
          ? `已越过截止频率（λ < ${cutoffWavelength.toFixed(0)} nm），光电子以 ${ekMax.toFixed(2)} eV 最大动能逸出`
          : `未达截止频率，无光电子逸出（需 λ < ${cutoffWavelength.toFixed(0)} nm，提高光强仍零发射）`,
        metrics: [
          {
            label: '光子能量 E',
            value: photonEnergy.toFixed(2),
            unit: 'eV',
          },
          {
            label: '最大动能 Ek,max',
            value: isEmitting ? ekMax.toFixed(2) : '0.00',
            unit: 'eV',
            highlight: isEmitting,
          },
          {
            label: '截止波长 λ₀',
            value: cutoffWavelength.toFixed(0),
            unit: 'nm',
          },
          {
            label: '最大逸速 v',
            value: isEmitting ? `${vMax10e5.toFixed(2)}×10⁵` : '0',
            unit: isEmitting ? 'm/s' : '',
          },
        ],
        physics: {
          wavelength,
          workFunction,
          intensity,
          photonEnergy,
          cutoffWavelength,
          isEmitting: isEmitting ? 1 : 0,
          ekMax,
          vMaxNorm: isEmitting ? Math.min(2.2, Math.sqrt(ekMax)) : 0,
        },
      };
    }

    case 'michelson-interferometer': {
      const mirrorShift = rawParams.mirrorShift ?? 440;
      const wavelength = rawParams.wavelength ?? 589;

      const opdNm = 2 * mirrorShift;
      const fringeShift = opdNm / wavelength;
      const phaseRad = (2 * Math.PI * opdNm) / wavelength;
      const phasePi = phaseRad / Math.PI;
      const centerIntensity = Math.pow(Math.cos(phaseRad * 0.5), 2);

      return {
        statusKind: 'active',
        statusText:
          centerIntensity > 0.65
            ? '屏心处于相长干涉亮斑 · 移动动镜可观测等倾干涉环动态吞吐'
            : centerIntensity < 0.35
              ? '屏心处于相消干涉暗斑 · 圆心清晰呈现深黑暗斑'
              : '屏心处于明暗过渡相位 · 每移动 λ/2 吞吐 1 个完整干涉环',
        metrics: [
          {
            label: '光程差 2Δd',
            value: opdNm.toFixed(0),
            unit: 'nm',
          },
          {
            label: '相位差 Δφ',
            value: `${phasePi.toFixed(2)}π`,
          },
          {
            label: '条纹移动数 N',
            value: fringeShift.toFixed(2),
            unit: '条',
            highlight: true,
          },
        ],
        physics: {
          mirrorShift,
          wavelength,
          opdNm,
          phaseRad,
          fringeShift,
          centerIntensity,
        },
      };
    }

    case 'fiber-optic': {
      const entryAngle = rawParams.entryAngle ?? 18;
      const n1 = rawParams.coreIndex ?? 1.52;
      const n2 = Math.min(rawParams.claddingIndex ?? 1.44, Number((n1 - 0.02).toFixed(2)));

      const numericalAperture = Math.sqrt(Math.max(0, n1 * n1 - n2 * n2));
      const thetaMaxDeg =
        numericalAperture >= 1
          ? 90
          : Math.asin(Math.min(0.9999, numericalAperture)) * RAD_TO_DEG;
      const criticalAngle = Math.asin(Math.min(0.9999, n2 / n1)) * RAD_TO_DEG;

      // Interface 1: Air (n0 = 1.0) -> Core (n1): sin(θ_in) = n1 * sin(θ_t)
      const sinThetaT = Math.min(0.9995, Math.sin(entryAngle * DEG_TO_RAD) / n1);
      const thetaTDeg = Math.asin(sinThetaT) * RAD_TO_DEG;

      // Interface 2: Core (n1) -> Cladding (n2): θ_i = 90° - θ_t
      const thetaIDeg = 90 - thetaTDeg;
      const isTir = thetaIDeg >= criticalAngle - 1e-4;

      // Refracted angle into cladding measured from wall normal when θ_i < θ_c
      const sinClad = (n1 / n2) * Math.sin(thetaIDeg * DEG_TO_RAD);
      const cladRefractedDeg = isTir
        ? 90
        : Math.asin(Math.min(0.9995, sinClad)) * RAD_TO_DEG;

      return {
        statusKind: isTir ? 'active' : 'warning',
        statusText: isTir
          ? `满足全内反射（θin ≤ ${thetaMaxDeg.toFixed(1)}°，θi ≥ θc），激光在纤芯内完美折返导光`
          : `超过最大接收角（θi < ${criticalAngle.toFixed(1)}°），光束按斯涅尔定律穿透包层向外泄漏`,
        metrics: [
          {
            label: '最大接收角 θmax',
            value: `${thetaMaxDeg.toFixed(1)}°`,
          },
          {
            label: '当前界面角 θi',
            value: `${thetaIDeg.toFixed(1)}°`,
            highlight: true,
          },
          {
            label: '临界角 θc',
            value: `${criticalAngle.toFixed(1)}°`,
          },
          {
            label: '数值孔径 NA',
            value: numericalAperture.toFixed(3),
          },
        ],
        physics: {
          entryAngle,
          n1,
          n2,
          thetaTDeg,
          thetaIDeg,
          thetaMaxDeg,
          criticalAngle,
          numericalAperture,
          isTir: isTir ? 1 : 0,
          cladRefractedDeg,
        },
      };
    }

    case 'ruby-laser': {
      const pumpPower = rawParams.pumpPower ?? 74;
      const reflectivity = rawParams.reflectivity ?? 92;
      const wavelength = rawParams.wavelength ?? 694;

      const threshold = 45;
      const isLasing = pumpPower >= threshold;
      const excess = Math.max(0, (pumpPower - threshold) / (100 - threshold));
      const rFrac = reflectivity / 100;
      const cavityGainFactor = Math.pow(rFrac, 1.4) * (0.45 + (1 - rFrac) * 6.5);
      const outputPowerMw = isLasing ? Math.max(1.2, excess * 420 * cavityGainFactor) : 0;

      return {
        statusKind: isLasing ? 'active' : 'blocked',
        statusText: isLasing
          ? '已突破反转阈值，腔内受激放大并射出高纯准直激光直击功率计靶盘'
          : '低于粒子数反转阈值（45%），仅存暗红自发荧光，输出镜外无激光',
        metrics: [
          {
            label: '反转状态',
            value: isLasing ? '已起振' : '仅荧光',
            highlight: isLasing,
          },
          {
            label: '估算功率',
            value: isLasing ? outputPowerMw.toFixed(1) : '0.0',
            unit: 'mW',
            highlight: isLasing,
          },
          {
            label: '发射波长 λ',
            value: `${wavelength.toFixed(0)}`,
            unit: 'nm',
          },
        ],
        physics: {
          pumpPower,
          reflectivity,
          wavelength,
          threshold,
          isLasing: isLasing ? 1 : 0,
          excess,
          outputPowerMw,
        },
      };
    }

    case 'malus-polarization': {
      const analyzerAngle = rawParams.analyzerAngle ?? 45;
      const magneticField = rawParams.magneticField ?? 0.8;
      const wavelength = rawParams.wavelength ?? 532;
      const faradayDeg = magneticField * 22;
      const effDeg = analyzerAngle - faradayDeg;
      const cosVal = Math.cos(effDeg * DEG_TO_RAD);
      const transPct = cosVal * cosVal * 100;
      const isExtinguished = transPct < 3;

      return {
        statusKind: isExtinguished ? 'blocked' : 'active',
        statusText: isExtinguished
          ? `偏振面与检偏器近乎正交，实现偏振消光（法拉第旋光 ${faradayDeg.toFixed(1)}°）`
          : `经法拉第旋光 ${faradayDeg.toFixed(1)}° 与检偏调制，透射光强 ${transPct.toFixed(1)}%`,
        metrics: [
          { label: '法拉第旋角 β', value: `${faradayDeg.toFixed(1)}°` },
          { label: '有效夹角 Δθ', value: `${Math.abs(effDeg).toFixed(1)}°` },
          { label: '透射光强 I/I₀', value: `${transPct.toFixed(1)}%`, highlight: true },
        ],
        physics: {
          analyzerAngle,
          magneticField,
          wavelength,
          faradayDeg,
          effDeg,
          transFrac: cosVal * cosVal,
        },
      };
    }

    case 'bohr-quantum': {
      const rawUpper = Math.round(rawParams.upperLevel ?? 3);
      const rawLower = Math.round(rawParams.lowerLevel ?? 2);
      const n1 = Math.min(rawLower, rawUpper - 1);
      const n2 = Math.max(rawUpper, n1 + 1);
      const temperature = rawParams.temperature ?? 5778;

      const deltaEv = 13.6 * (1 / (n1 * n1) - 1 / (n2 * n2));
      const emitWavelength = HC_EV_NM / deltaEv;
      const wienPeakNm = 2897771 / temperature;
      const series = n1 === 1 ? '莱曼系·紫外' : n1 === 2 ? '巴尔末系·可见' : '帕邢系·红外';

      return {
        statusKind: 'active',
        statusText: `电子由 n=${n2} → n=${n1} 跃迁释放 ${emitWavelength.toFixed(0)} nm 特征光子（${series}）`,
        metrics: [
          { label: '跃迁能差 ΔE', value: deltaEv.toFixed(2), unit: 'eV', highlight: true },
          { label: '发射波长 λ', value: emitWavelength.toFixed(0), unit: 'nm', highlight: true },
          { label: '黑体峰值 λmax', value: wienPeakNm.toFixed(0), unit: 'nm' },
        ],
        physics: {
          n1,
          n2,
          deltaEv,
          emitWavelength,
          temperature,
          wienPeakNm,
        },
      };
    }

    case 'optical-tweezers': {
      const trapOffset = rawParams.trapOffset ?? 0;
      const laserPower = rawParams.laserPower ?? 85;
      const pulseDuration = rawParams.pulseDuration ?? 250;
      const trapForcePn = laserPower * 0.44;
      const bandwidthEv = 1825 / pulseDuration;

      return {
        statusKind: 'active',
        statusText: `高斯光阱以 ${trapForcePn.toFixed(1)} pN 梯度力牢锁微粒（位移 ${trapOffset.toFixed(1)} μm · ${pulseDuration} as 脉冲）`,
        metrics: [
          { label: '光学捕获力', value: trapForcePn.toFixed(1), unit: 'pN', highlight: true },
          { label: '阿秒脉宽 τ', value: pulseDuration.toFixed(0), unit: 'as', highlight: true },
          { label: '光谱带宽 ΔE', value: bandwidthEv.toFixed(1), unit: 'eV' },
        ],
        physics: {
          trapOffset,
          laserPower,
          pulseDuration,
          trapForcePn,
          bandwidthEv,
        },
      };
    }

    case 'geometric-lens': {
      const u = rawParams.objectDistance ?? 34;
      const f = rawParams.focalLength ?? 18;
      const aperture = rawParams.aperture ?? 75;
      const nearFocal = Math.abs(u - f) < 1.2;
      const v = nearFocal ? 999 : (u * f) / (u - f);
      const mag = nearFocal ? 9.9 : Math.abs(v / u);
      const isReal = u > f && !nearFocal;

      return {
        statusKind: nearFocal ? 'warning' : 'active',
        statusText: nearFocal
          ? '物体位于焦点处，经透镜折射后成为平行光束射向无穷远'
          : isReal
            ? `成清晰倒立实像（像距 v = ${v.toFixed(1)} cm，放大倍率 ${mag.toFixed(2)}×）`
            : `物在焦距内，透镜同侧成正立放大虚像（放大倍率 ${mag.toFixed(2)}×）`,
        metrics: [
          { label: '像距 v', value: nearFocal ? '∞' : v.toFixed(1), unit: nearFocal ? '' : 'cm', highlight: true },
          { label: '放大倍率 |M|', value: nearFocal ? '∞' : `${mag.toFixed(2)}×`, highlight: true },
          { label: '成像性质', value: nearFocal ? '平行光' : isReal ? '倒立实像' : '正立虚像' },
        ],
        physics: {
          u,
          f,
          aperture,
          v: nearFocal ? 120 : v,
          mag: Math.min(4, mag),
          isReal: isReal ? 1 : 0,
          nearFocal: nearFocal ? 1 : 0,
        },
      };
    }
  }
}
