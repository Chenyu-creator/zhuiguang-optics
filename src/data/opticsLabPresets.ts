export type LabExperimentId =
  | 'newton-prism'
  | 'double-slit'
  | 'einstein-photoelectric'
  | 'michelson-interferometer'
  | 'fiber-optic'
  | 'ruby-laser'
  | 'newtons-rings'
  | 'soap-bubble'
  | 'compound-microscope';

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

export interface ZhihuMisconception {
  myth: string;
  reality: string;
}

export interface ZhihuLabInsight {
  question: string;
  voteCount: string;
  author: string;
  authorBio: string;
  headline: string;
  highVoteAnswer: string;
  misconceptions: ZhihuMisconception[];
  thoughtExperiment: {
    title: string;
    description: string;
  };
  suggestedQuestions: {
    text: string;
    actionExperimentId: LabExperimentId;
    actionParams: LabParamValues;
    actionLabel: string;
  }[];
}

const HC_EV_NM = 1239.84193;
const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

/**
 * Physically motivated wavelength (200–750 nm) to sRGB color mapping.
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

/** Cauchy refractive index centered at 535 nm */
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
    summary: '白光进入等边火石玻璃棱镜，介质中不同波长相速度不同导致折射率随波长变化，展开为七彩光谱。',
    latexFormula:
      '\\begin{gathered} n(\\lambda) \\approx n_0 + \\frac{B}{\\lambda^2} \\\\[3pt] \\sin\\theta_1 = n\\sin\\theta_2, \\quad \\delta = \\theta_1 + \\theta_4 - A \\end{gathered}',
    formulaCaption: '柯西色散经验关系式与等边三棱镜折射偏向角方程',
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
        label: '基准折射率 n₀',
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
    isFree: true,
    summary: '单色相干光波前经双狭缝分裂为两列子波，在观察屏上干涉叠加，受单缝夫琅禾费衍射因子包络调制。',
    latexFormula:
      '\\begin{gathered} \\Delta x = \\frac{\\lambda L}{d} \\\\[3pt] I(y) = I_0\\cos^2\\!\\left(\\frac{\\pi d\\,y}{\\lambda L}\\right) \\end{gathered}',
    formulaCaption: '双缝相干干涉条纹间距与单缝衍射调制光强分布',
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
        step: 0.02,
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
    isFree: true,
    summary: '光子能量与频率成正比，仅当光子能量大于靶材逸出功时电子逸出，光强决定单位时间逸出电子数。',
    latexFormula:
      '\\begin{gathered} E = h\\nu = \\frac{hc}{\\lambda} \\\\[3pt] E_{k,\\max} = h\\nu - W_0 = e V_s \\end{gathered}',
    formulaCaption: '爱因斯坦光电方程与截止遏止电压',
    params: [
      {
        key: 'wavelength',
        label: '入射光波长 λ',
        unit: 'nm',
        min: 200,
        max: 700,
        step: 2,
        defaultValue: 310,
        decimals: 0,
        isWavelength: true,
      },
      {
        key: 'workFunction',
        label: '靶材逸出功 W₀',
        unit: 'eV',
        min: 1.8,
        max: 6.0,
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
        key: 'stoppingVoltage',
        label: '反向截止电压 U',
        unit: 'V',
        min: 0,
        max: 4.5,
        step: 0.05,
        defaultValue: 0,
        decimals: 2,
      },
      {
        key: 'intensity',
        label: '入射光强度 P',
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
    isFree: true,
    summary: '分振幅干涉：半反半透镜分束并在两垂直光臂折返，两束光重合干涉形成等倾同心圆环。',
    latexFormula:
      '\\begin{gathered} \\Delta L = 2\\Delta d\\cos\\theta \\\\[3pt] \\Delta\\phi = \\frac{2\\pi}{\\lambda}\\Delta L, \\quad N = \\frac{2\\Delta d}{\\lambda} \\end{gathered}',
    formulaCaption: '动镜位移与相干光程差、条纹吞吐移动数',
    params: [
      {
        key: 'mirrorShift',
        label: '动镜位移 Δd',
        unit: 'nm',
        min: 0,
        max: 2000,
        step: 10,
        defaultValue: 440,
        decimals: 0,
      },
      {
        key: 'wavelength',
        label: '相干光波长 λ',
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
    shortTitle: '光纤全内反射',
    title: '光纤全内反射与导光',
    scientistName: '查尔斯·高锟',
    yearLabel: '1966年',
    isFree: true,
    summary: '高折射率纤芯与低折射率包层两层界面：光线入射角小于最大接收角时在芯包界面发生 100% 全反射。',
    latexFormula:
      '\\begin{gathered} \\sin\\theta_{\\max} = \\mathrm{NA} = \\sqrt{n_1^2 - n_2^2} \\\\[3pt] \\theta_c = \\arcsin\\!\\left(\\frac{n_2}{n_1}\\right) \\end{gathered}',
    formulaCaption: '光纤数值孔径 NA 与芯包界面全反射临界角',
    params: [
      {
        key: 'incidentAngle',
        label: '空气入射角 θ_in',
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
        max: 1.75,
        step: 0.01,
        defaultValue: 1.52,
        decimals: 2,
      },
      {
        key: 'claddingIndex',
        label: '包层折射率 n₂',
        unit: '',
        min: 1.35,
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
    shortTitle: '红宝石激光器',
    title: '红宝石激光谐振腔',
    scientistName: '西奥多·梅曼',
    yearLabel: '1960年',
    isFree: true,
    summary: '高压氙气闪光灯泵浦 Cr³⁺ 三能级系统，粒子数反转突破阈值后在光学谐振腔内受激雪崩放大。',
    latexFormula:
      '\\begin{gathered} \\Delta N = N_2 - N_1 > 0 \\\\[3pt] P_{\\mathrm{out}} = \\eta\\,(P_{\\mathrm{pump}} - P_{\\mathrm{th}})(1 - R_2) \\end{gathered}',
    formulaCaption: '三能级粒子数反转条件与输出激光功率方程',
    params: [
      {
        key: 'pumpPower',
        label: '泵浦电功率 P',
        unit: '%',
        min: 0,
        max: 100,
        step: 2,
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
        label: '受激辐射波长 λ',
        unit: 'nm',
        min: 690,
        max: 700,
        step: 1,
        defaultValue: 694,
        decimals: 0,
        isWavelength: true,
      },
    ],
  },
  {
    id: 'newtons-rings',
    scientistId: 'hooke',
    shortTitle: '牛顿环',
    title: '牛顿环等厚干涉',
    scientistName: '罗伯特·胡克 / 艾萨克·牛顿',
    yearLabel: '1672年',
    isFree: true,
    summary: '平凸透镜与平面玻璃形成空气薄膜，两束反射光产生等厚干涉，因半波损失呈现中心暗斑与内疏外密同心圆环。',
    latexFormula:
      '\\begin{gathered} \\Delta = 2 n e(r) + \\frac{\\lambda}{2}, \\quad e(r) \\approx \\frac{r^2}{2R} + e_0 \\\\[3pt] r_k = \\sqrt{\\frac{k R \\lambda}{n}} \\quad (k = 0, 1, 2, \\dots) \\end{gathered}',
    formulaCaption: '等厚干涉光程差与暗环半径公式（中心为零级暗斑）',
    params: [
      {
        key: 'wavelength',
        label: '入射单色光波长 λ',
        unit: 'nm',
        min: 380,
        max: 700,
        step: 2,
        defaultValue: 589,
        decimals: 0,
        isWavelength: true,
      },
      {
        key: 'isWhiteLight',
        label: '白光模式开关',
        unit: '',
        min: 0,
        max: 1,
        step: 1,
        defaultValue: 0,
        decimals: 0,
        presets: [
          { label: '单色光模式', value: 0 },
          { label: '白光自然光模式', value: 1, sublabel: '七彩虹斑' },
        ],
      },
      {
        key: 'curvatureRadius',
        label: '平凸透镜曲率半径 R',
        unit: 'm',
        min: 0.8,
        max: 4.5,
        step: 0.1,
        defaultValue: 2.0,
        decimals: 1,
      },
      {
        key: 'filmIndex',
        label: '接触薄膜折射率 n',
        unit: '',
        min: 1.0,
        max: 1.5,
        step: 0.01,
        defaultValue: 1.0,
        decimals: 2,
        presets: [
          { label: '空气 n=1.00', value: 1.0 },
          { label: '水 n=1.33', value: 1.33 },
          { label: '香柏油 n=1.50', value: 1.5 },
        ],
      },
      {
        key: 'centralGap',
        label: '中心微隙抬升 e₀',
        unit: 'nm',
        min: 0,
        max: 600,
        step: 10,
        defaultValue: 0,
        decimals: 0,
      },
    ],
  },
  {
    id: 'soap-bubble',
    scientistId: 'hooke',
    shortTitle: '肥皂泡',
    title: '肥皂泡薄膜干涉',
    scientistName: '罗伯特·胡克 / 艾萨克·牛顿',
    yearLabel: '1665年',
    isFree: true,
    summary: '光照射肥皂泡内外表面产生反射光干涉，重力排液导致上薄下厚膜厚梯度与马兰戈尼涡流，形成随角异色与牛顿黑膜。',
    latexFormula:
      '\\begin{gathered} \\Delta = 2 n d\\cos\\theta_t + \\frac{\\lambda}{2} \\\\[3pt] R(\\lambda) = \\sin^2\\!\\left(\\frac{2\\pi n d\\cos\\theta_t}{\\lambda}\\right) \\end{gathered}',
    formulaCaption: '薄膜干涉反射率方程与极薄区牛顿黑膜相消条件',
    params: [
      {
        key: 'baseThickness',
        label: '基准膜厚 d₀',
        unit: 'nm',
        min: 15,
        max: 1200,
        step: 5,
        defaultValue: 340,
        decimals: 0,
        presets: [
          { label: '牛顿黑膜 (25 nm)', value: 25, sublabel: '破裂前夕' },
          { label: '鲜艳彩虹 (340 nm)', value: 340, sublabel: '经典干涉' },
          { label: '高阶厚膜 (850 nm)', value: 850, sublabel: '银白淡色' },
        ],
      },
      {
        key: 'gravityDrain',
        label: '重力排液梯度',
        unit: '%',
        min: 0,
        max: 100,
        step: 2,
        defaultValue: 55,
        decimals: 0,
      },
      {
        key: 'soapIndex',
        label: '皂液折射率 n',
        unit: '',
        min: 1.33,
        max: 1.5,
        step: 0.01,
        defaultValue: 1.34,
        decimals: 2,
      },
      {
        key: 'marangoniSpeed',
        label: '马兰戈尼对流流速',
        unit: '%',
        min: 0,
        max: 100,
        step: 5,
        defaultValue: 40,
        decimals: 0,
      },
    ],
  },
  {
    id: 'compound-microscope',
    scientistId: 'abbe',
    shortTitle: '显微镜',
    title: '复式显微镜成像与阿贝极限',
    scientistName: '恩斯特·阿贝 / 列文虎克',
    yearLabel: '1873年',
    isFree: true,
    summary: '物镜将微观标本放大为倒立实像，目镜将其二次放大为倒立虚像。阿贝衍射极限决定了光学显微镜最高分辨本领。',
    latexFormula:
      '\\begin{gathered} \\frac{1}{u_o} + \\frac{1}{v_o} = \\frac{1}{f_o}, \\quad M = |\\beta_o| \\cdot \\frac{250}{f_e} \\\\[3pt] d_{\\min} = \\frac{0.61 \\lambda}{\\mathrm{NA}}, \\quad \\mathrm{NA} = n\\sin\\alpha \\end{gathered}',
    formulaCaption: '两级高斯成像总放大率与阿贝衍射分辨率极限方程',
    params: [
      {
        key: 'stageFocus',
        label: '载物台微调焦偏移',
        unit: 'mm',
        min: -1.0,
        max: 1.0,
        step: 0.02,
        defaultValue: 0.0,
        decimals: 2,
        presets: [
          { label: '欠焦 (-0.40 mm)', value: -0.4 },
          { label: '精准合焦 (0.00 mm)', value: 0.0 },
          { label: '过焦 (+0.40 mm)', value: 0.4 },
        ],
      },
      {
        key: 'objectiveMag',
        label: '物镜标称倍率',
        unit: '×',
        min: 10,
        max: 100,
        step: 1,
        defaultValue: 40,
        decimals: 0,
        presets: [
          { label: '低倍 10×', value: 10 },
          { label: '高倍 40×', value: 40 },
          { label: '油镜 100×', value: 100 },
        ],
      },
      {
        key: 'numericalAperture',
        label: '物镜数值孔径 NA',
        unit: '',
        min: 0.25,
        max: 1.3,
        step: 0.05,
        defaultValue: 0.65,
        decimals: 2,
        presets: [
          { label: '低倍干镜 (NA 0.25)', value: 0.25 },
          { label: '高倍干镜 (NA 0.65)', value: 0.65 },
          { label: '高分辨油镜 (NA 1.25)', value: 1.25 },
        ],
      },
      {
        key: 'wavelength',
        label: '照明光源波长 λ',
        unit: 'nm',
        min: 400,
        max: 680,
        step: 5,
        defaultValue: 535,
        decimals: 0,
        isWavelength: true,
      },
    ],
  },
];

export function getLabPreset(id: LabExperimentId): LabExperimentPreset {
  return OPTICS_LAB_PRESETS.find((p) => p.id === id) ?? OPTICS_LAB_PRESETS[0];
}

export const LAB_EXPERIMENT_CONFIGS: Record<LabExperimentId, LabExperimentPreset> = Object.fromEntries(
  OPTICS_LAB_PRESETS.map((p) => [p.id, p]),
) as Record<LabExperimentId, LabExperimentPreset>;

export function getDefaultLabParams(id: LabExperimentId): LabParamValues {
  const preset = getLabPreset(id);
  const out: LabParamValues = {};
  preset.params.forEach((p) => {
    out[p.key] = p.defaultValue;
  });
  return out;
}

export function getAllDefaultLabParams(): Record<LabExperimentId, LabParamValues> {
  const map = {} as Record<LabExperimentId, LabParamValues>;
  OPTICS_LAB_PRESETS.forEach((p) => {
    map[p.id] = getDefaultLabParams(p.id);
  });
  return map;
}

export function computeLabMetrics(
  id: LabExperimentId,
  rawParams: LabParamValues,
): LabComputedResult {
  switch (id) {
    case 'newton-prism': {
      const incidentAngle = rawParams.incidentAngle ?? 48;
      const baseIndex = rawParams.refractiveIndex ?? 1.56;
      const dispersion = rawParams.dispersion ?? 0.075;

      const nRed = computeCauchyIndex(650, baseIndex, dispersion);
      const nViolet = computeCauchyIndex(410, baseIndex, dispersion);

      const redRay = solvePrismRay(incidentAngle, nRed, 60);
      const violetRay = solvePrismRay(incidentAngle, nViolet, 60);

      const isTir = redRay.totalInternalReflection || violetRay.totalInternalReflection;
      const deltaDispersion = Math.abs(violetRay.deviationDeg - redRay.deviationDeg);

      return {
        statusKind: isTir ? 'blocked' : 'active',
        statusText: isTir
          ? '发生全反射（TIR）：入射角偏小，光束未在出射斜面折射出棱镜'
          : `成功色散：出射光谱张角 Δδ = ${deltaDispersion.toFixed(2)}°，红紫分明展开`,
        metrics: [
          {
            label: '红光 δ (650nm)',
            value: isTir ? '全反射' : `${redRay.deviationDeg.toFixed(1)}°`,
            highlight: !isTir,
          },
          {
            label: '紫光 δ (410nm)',
            value: isTir ? '全反射' : `${violetRay.deviationDeg.toFixed(1)}°`,
            highlight: !isTir,
          },
          {
            label: '色散角 Δδ',
            value: isTir ? '——' : `${deltaDispersion.toFixed(2)}°`,
            highlight: !isTir,
          },
        ],
        physics: {
          incidentAngle,
          baseIndex,
          dispersion,
          nRed,
          nViolet,
          devRed: redRay.deviationDeg,
          devViolet: violetRay.deviationDeg,
          deltaDispersion,
          isTir: isTir ? 1 : 0,
        },
      };
    }

    case 'double-slit': {
      const wavelength = rawParams.wavelength ?? 532;
      const dMm = rawParams.slitSeparation ?? 0.32;
      const lM = rawParams.screenDistance ?? 1.5;

      const fringeSpacingMm = (wavelength * 1e-6 * lM) / (dMm * 1e-3);
      const firstMinimaAngleDeg = (wavelength * 1e-6 / (dMm * 1e-3)) * RAD_TO_DEG;

      return {
        statusKind: 'active',
        statusText: `波长与缝距匹配良好，接收屏呈现清晰明暗交替的 cos² 干涉条纹`,
        metrics: [
          {
            label: '条纹间距 Δx',
            value: `${fringeSpacingMm.toFixed(2)}`,
            unit: 'mm',
            highlight: true,
          },
          {
            label: '一级衍射角 θ₁',
            value: `${firstMinimaAngleDeg.toFixed(3)}°`,
          },
          {
            label: '光强分布',
            value: 'cos²·sinc²',
          },
        ],
        physics: {
          wavelength,
          dMm,
          lM,
          fringeSpacingMm,
          firstMinimaAngleDeg,
        },
      };
    }

    case 'einstein-photoelectric': {
      const wavelength = rawParams.wavelength ?? 310;
      const workFunction = rawParams.workFunction ?? 2.28;
      const intensity = rawParams.intensity ?? 70;
      const stoppingVoltage = rawParams.stoppingVoltage ?? 0;

      const photonEnergy = HC_EV_NM / Math.max(1, wavelength);
      const cutoffWavelength = HC_EV_NM / Math.max(0.01, workFunction);
      const canEmit = photonEnergy > workFunction;
      const maxKineticEnergy = Math.max(0, photonEnergy - workFunction);
      const stoppingPotential = maxKineticEnergy; // In Volts (e = 1 eV/V)
      const isCutoffByVoltage = stoppingVoltage >= stoppingPotential - 1e-4;
      const isReachingAnode = canEmit && !isCutoffByVoltage;

      // Residual kinetic energy when electrons strike the anode
      const residualEk = isReachingAnode ? Math.max(0, maxKineticEnergy - stoppingVoltage) : 0;
      // Real circuit photocurrent (0 - 45 μA saturation)
      const satCurrentUa = (intensity / 100) * 45;
      const currentUa = isReachingAnode
        ? satCurrentUa * (stoppingPotential > 0.001 ? Math.sqrt(residualEk / stoppingPotential) : 1.0)
        : 0;

      const vMaxNorm = canEmit ? Math.min(1, Math.sqrt(maxKineticEnergy / 4.0)) : 0;

      let statusKind: 'active' | 'warning' | 'blocked' = 'active';
      let statusText = '';
      if (!canEmit) {
        statusKind = 'blocked';
        statusText = `低于红限截止频率（hν < W₀，λ > ${cutoffWavelength.toFixed(0)}nm），无任何光电子逸出，微安表指针归零`;
      } else if (isCutoffByVoltage) {
        statusKind = 'warning';
        statusText = `反向电压突破遏止极限（U ≥ ${stoppingPotential.toFixed(2)}V），所有电子中途减速至零并折返回阴极，光电流归零`;
      } else {
        statusKind = 'active';
        statusText = `光电回路导通：光电子克服反向电场抵达收集阳极，实时光电流 I = ${currentUa.toFixed(1)} μA`;
      }

      return {
        statusKind,
        statusText,
        metrics: [
          {
            label: '光子能量 E',
            value: `${photonEnergy.toFixed(2)}`,
            unit: 'eV',
            highlight: canEmit,
          },
          {
            label: '最大初动能 Ek',
            value: canEmit ? `${maxKineticEnergy.toFixed(2)}` : '0.00',
            unit: 'eV',
            highlight: canEmit,
          },
          {
            label: '遏止电压 Vs',
            value: canEmit ? `${stoppingPotential.toFixed(2)}` : '0.00',
            unit: 'V',
          },
          {
            label: '回路光电流 I',
            value: currentUa.toFixed(1),
            unit: 'μA',
            highlight: currentUa > 0.1,
          },
        ],
        physics: {
          wavelength,
          workFunction,
          intensity,
          stoppingVoltage,
          photonEnergy,
          maxKineticEnergy,
          stoppingPotential,
          cutoffWavelength,
          isEmitting: canEmit ? 1 : 0,
          isCutoffByVoltage: isCutoffByVoltage ? 1 : 0,
          isReachingAnode: isReachingAnode ? 1 : 0,
          currentUa,
          residualEk,
          vMaxNorm,
        },
      };
    }

    case 'michelson-interferometer': {
      const mirrorShift = rawParams.mirrorShift ?? 440;
      const wavelength = rawParams.wavelength ?? 589;

      const opticalPathDiff = 2 * mirrorShift;
      const fringeShifts = opticalPathDiff / Math.max(1, wavelength);
      const phaseRad = (2 * Math.PI * opticalPathDiff) / Math.max(1, wavelength);

      return {
        statusKind: 'active',
        statusText: `两臂光程差 2Δd = ${opticalPathDiff.toFixed(0)} nm，探测屏形成高反差同心圆环`,
        metrics: [
          {
            label: '光程差 2Δd',
            value: `${opticalPathDiff.toFixed(0)}`,
            unit: 'nm',
            highlight: true,
          },
          {
            label: '条纹移动数 N',
            value: `${fringeShifts.toFixed(2)}`,
            highlight: true,
          },
          {
            label: '相位差 Δφ',
            value: `${(phaseRad % (2 * Math.PI)).toFixed(2)}`,
            unit: 'rad',
          },
        ],
        physics: {
          mirrorShift,
          wavelength,
          opticalPathDiff,
          fringeShifts,
          phaseRad,
        },
      };
    }

    case 'fiber-optic': {
      const entryAngle = rawParams.incidentAngle ?? 18;
      const n1 = rawParams.coreIndex ?? 1.52;
      const n2 = Math.min(rawParams.claddingIndex ?? 1.44, Number((n1 - 0.02).toFixed(2)));

      const numericalAperture = Math.sqrt(Math.max(0, n1 * n1 - n2 * n2));
      const thetaMaxDeg =
        numericalAperture >= 1.0
          ? 90
          : Math.asin(Math.min(0.9999, numericalAperture)) * RAD_TO_DEG;
      const criticalAngle = Math.asin(Math.min(0.9999, n2 / n1)) * RAD_TO_DEG;

      const sinThetaT = Math.min(0.9995, Math.sin(entryAngle * DEG_TO_RAD) / n1);
      const thetaTDeg = Math.asin(sinThetaT) * RAD_TO_DEG;
      const thetaIDeg = 90 - thetaTDeg;
      const isTir = thetaIDeg >= criticalAngle - 1e-4;

      const sinClad = (n1 / n2) * Math.sin(thetaIDeg * DEG_TO_RAD);
      const cladRefractedDeg = isTir ? 90 : Math.asin(Math.min(0.9995, sinClad)) * RAD_TO_DEG;

      let fresnelR = 1.0;
      if (!isTir) {
        const cosI = Math.cos(thetaIDeg * DEG_TO_RAD);
        const cosT = Math.cos(cladRefractedDeg * DEG_TO_RAD);
        const rPerp = (n1 * cosI - n2 * cosT) / (n1 * cosI + n2 * cosT);
        const rPara = (n2 * cosI - n1 * cosT) / (n2 * cosI + n1 * cosT);
        fresnelR = Math.max(0.05, Math.min(0.95, 0.5 * (rPerp * rPerp + rPara * rPara)));
      }

      return {
        statusKind: isTir ? 'active' : 'warning',
        statusText: isTir
          ? `满足全反射条件（θi ≥ ${criticalAngle.toFixed(1)}°），光束在纤芯内 100% 无损导光，界面激发倏逝波`
          : `超过最大接收角（θin > ${thetaMaxDeg.toFixed(1)}°），在界面分叉折射漏光（单次反射率 R = ${(fresnelR * 100).toFixed(0)}%）`,
        metrics: [
          {
            label: '最大接收角 θmax',
            value: `${thetaMaxDeg.toFixed(1)}°`,
          },
          {
            label: '界面角 θi',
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
          fresnelR,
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
          ? '已达粒子数反转阈值，谐振腔受激雪崩放大，输出高纯准直红色激光'
          : '低于起振阈值（45%），仅自发荧光，腔外无受激激光输出',
        metrics: [
          {
            label: '反转状态',
            value: isLasing ? '已起振' : '未起振',
            highlight: isLasing,
          },
          {
            label: '估算功率',
            value: isLasing ? outputPowerMw.toFixed(1) : '0.0',
            unit: 'mW',
            highlight: isLasing,
          },
          {
            label: '受激波长 λ',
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

    case 'newtons-rings': {
      const wavelength = rawParams.wavelength ?? 589;
      const isWhiteLight = (rawParams.isWhiteLight ?? 0) > 0.5;
      const curvatureRadius = rawParams.curvatureRadius ?? 2.0; // R in meters
      const filmIndex = rawParams.filmIndex ?? 1.0;
      const centralGap = rawParams.centralGap ?? 0; // e0 in nm

      const lamM = wavelength * 1e-9;
      const e0M = centralGap * 1e-9;
      // Phase difference at center: 4*pi*n*e0/lambda + pi
      const centerPhase = (4 * Math.PI * filmIndex * e0M) / lamM + Math.PI;
      const isCenterDark = centralGap === 0;

      // Dark rings radii in mm: r_k = sqrt( (k * lambda * R) / n )
      const r1Mm = Math.sqrt(Math.max(0, (1 * lamM * curvatureRadius) / filmIndex)) * 1e3;
      const r4Mm = Math.sqrt(Math.max(0, (4 * lamM * curvatureRadius) / filmIndex)) * 1e3;

      let statusKind: LabStatusKind = 'active';
      let statusText = '';
      if (centralGap > 0) {
        statusKind = 'warning';
        statusText = `平凸透镜抬升间隙 e₀ = ${centralGap.toFixed(0)} nm，圆环向中心收缩吞没，中心经历周期性明暗交替`;
      } else if (isWhiteLight) {
        statusKind = 'nominal';
        statusText = '白光自然光模式：全光谱多波长干涉叠加，中心深黑，展开 4～6 级绚丽彩环后过渡为均匀白光';
      } else {
        statusKind = 'active';
        statusText = `单色光等厚干涉：λ = ${wavelength} nm，因底板半波损失中心严格为零级暗斑，暗环满足 rₖ ∝ √k`;
      }

      return {
        statusKind,
        statusText,
        metrics: [
          {
            label: '中心状态',
            value: isCenterDark ? '零级暗斑 (0.0mm)' : '明暗交替',
            highlight: isCenterDark,
          },
          {
            label: '一级暗环 r₁',
            value: `${r1Mm.toFixed(3)}`,
            unit: 'mm',
          },
          {
            label: '四级暗环 r₄',
            value: `${r4Mm.toFixed(3)}`,
            unit: 'mm',
          },
          {
            label: '薄膜介质',
            value: filmIndex <= 1.05 ? '空气 (1.00)' : filmIndex <= 1.38 ? '水膜 (1.33)' : '油膜 (1.50)',
            highlight: filmIndex > 1.05,
          },
        ],
        physics: {
          wavelength,
          isWhiteLight: isWhiteLight ? 1 : 0,
          curvatureRadius,
          filmIndex,
          centralGap,
          r1Mm,
          r4Mm,
          centerPhase,
        },
      };
    }

    case 'soap-bubble': {
      const baseThickness = rawParams.baseThickness ?? 340; // d0 in nm
      const gravityDrain = rawParams.gravityDrain ?? 55; // 0 - 100%
      const soapIndex = rawParams.soapIndex ?? 1.34;
      const marangoniSpeed = rawParams.marangoniSpeed ?? 40;

      const drainFrac = gravityDrain / 100;
      const topThickness = Math.max(10, baseThickness * Math.max(0.015, 1 - drainFrac * 0.92));
      const botThickness = baseThickness * (1 + drainFrac * 0.85);

      const isNewtonBlackFilm = topThickness < 35;

      let statusKind: LabStatusKind = 'active';
      let statusText = '';
      if (isNewtonBlackFilm) {
        statusKind = 'nominal';
        statusText = `顶部极薄区 (d = ${topThickness.toFixed(0)} nm < 35 nm) 发生全可见光相消干涉，形成深黑透明「牛顿黑膜」！`;
      } else if (baseThickness > 800) {
        statusKind = 'active';
        statusText = `高阶厚膜 (d₀ = ${baseThickness.toFixed(0)} nm)：多级次干涉光谱重叠平均，随角异色弱化，呈现柔和珠光银白`;
      } else {
        statusKind = 'active';
        statusText = `薄膜干涉彩虹：光程差随厚度梯度与视线倾角连续改变，表面呈现绚丽马兰戈尼随角异色`;
      }

      return {
        statusKind,
        statusText,
        metrics: [
          {
            label: '顶部厚度 d_top',
            value: `${topThickness.toFixed(0)}`,
            unit: 'nm',
            highlight: isNewtonBlackFilm,
          },
          {
            label: '底端厚度 d_bot',
            value: `${botThickness.toFixed(0)}`,
            unit: 'nm',
          },
          {
            label: '顶区状态',
            value: isNewtonBlackFilm ? '牛顿黑膜 (消光)' : '彩虹干涉',
            highlight: isNewtonBlackFilm,
          },
          {
            label: '皂液折射率 n',
            value: soapIndex.toFixed(2),
          },
        ],
        physics: {
          baseThickness,
          gravityDrain,
          soapIndex,
          marangoniSpeed,
          topThickness,
          botThickness,
          isNewtonBlackFilm: isNewtonBlackFilm ? 1 : 0,
        },
      };
    }

    case 'compound-microscope': {
      const stageFocus = rawParams.stageFocus ?? 0.0; // mm offset
      const objectiveMag = rawParams.objectiveMag ?? 40; // 10, 40, 100
      const numericalAperture = rawParams.numericalAperture ?? 0.65;
      const wavelength = rawParams.wavelength ?? 535; // nm

      // Total magnification (10x eyepiece standard)
      const totalMag = objectiveMag * 10;
      // Abbe diffraction limit d_min = 0.61 * lambda / NA (in micrometers)
      const dMinUm = (0.61 * (wavelength * 1e-3)) / Math.max(0.1, numericalAperture);
      const isFocused = Math.abs(stageFocus) <= 0.05;

      let statusKind: LabStatusKind = 'active';
      let statusText = '';
      if (isFocused) {
        statusKind = 'nominal';
        statusText = `精准合焦：物距处于最佳焦平面，阿贝极限 d_min = ${dMinUm.toFixed(2)} μm，视野标本与微米双线清晰分辨`;
      } else {
        statusKind = 'warning';
        statusText = `微调焦离焦 (偏移 ${stageFocus >= 0 ? '+' : ''}${stageFocus.toFixed(2)} mm)：光束失焦导致弥散圆扩大，目镜视野高斯模糊`;
      }

      return {
        statusKind,
        statusText,
        metrics: [
          {
            label: '系统总放大率 M',
            value: `${totalMag}×`,
            highlight: totalMag >= 400,
          },
          {
            label: '阿贝极限 d_min',
            value: `${dMinUm.toFixed(2)}`,
            unit: 'μm',
            highlight: dMinUm < 0.4,
          },
          {
            label: '调焦状态',
            value: isFocused ? '精准合焦' : `离焦 ${Math.abs(stageFocus).toFixed(2)}mm`,
            highlight: isFocused,
          },
          {
            label: '物镜数值孔径 NA',
            value: `${numericalAperture.toFixed(2)}`,
          },
        ],
        physics: {
          stageFocus,
          objectiveMag,
          numericalAperture,
          wavelength,
          totalMag,
          dMinUm,
          isFocused: isFocused ? 1 : 0,
        },
      };
    }
  }
}

/**
 * Zhihu Knowledge & Deep Exploration Insights for 6 core optical experiments.
 */
export const ZHIHU_LAB_INSIGHTS: Record<LabExperimentId, ZhihuLabInsight> = {
  'newton-prism': {
    question: '牛顿当年用三棱镜分解太阳光，为什么是科学史上最伟大的「思想与实验闭环」？',
    voteCount: '1.4 万赞同',
    author: '光学物理探索者',
    authorBio: '中国科学院光学工程博士 · 知乎物理学优秀答主',
    headline: '牛顿最绝的一步不是「把白光分成七彩」，而是「倒置第二块棱镜把七彩重新合成白光」。',
    highVoteAnswer: `很多人以为牛顿只是碰巧拿三棱镜玩出了彩虹，其实在他之前，亚里士多德学派一直坚信：**“白色是光最纯洁的本质，彩色是光被介质污染暗化后的副产物”**。

牛顿为了彻底击碎这一千年偏见，设计了精妙绝伦的**「双棱镜反证闭环」**：
1. **第一块棱镜色散**：将太阳光展宽为红到紫的光谱；
2. **小孔单色分离**：用挡板单孔只截取纯红光，让纯红光再次穿过第二块棱镜——发现它**依然是红光，偏折角度不变，绝不再产生其他颜色**！这证明单色光不可再分。
3. **第二块倒置棱镜重聚**：将色散展开的全部七色光重新汇聚入另一块棱镜，**瞬间重构回纯净无暇的白光**！

这一步在认识论上完成了不可逆的质变：**白光不是纯粹的基态，而是全部可见波长复合成的宏观感知**。柯西色散公式 $n(\\lambda) = A + B/\\lambda^2$ 进一步揭示了介质中电磁响应与波长反比的微观机理。`,
    misconceptions: [
      {
        myth: '三棱镜给光染上了七种颜色。',
        reality: '三棱镜没有创造任何颜色，只是因为玻璃中不同波长的相速度 $v = c/n(\\lambda)$ 不同，通过折射角差把光中本来就有的频率成分在空间上分离开。',
      },
      {
        myth: '彩虹的七种颜色在物理上有明确的隔断线。',
        reality: '波长在 380nm 到 750nm 是连续实数谱，所谓的“七色”是人类视网膜三种视锥细胞（S/M/L）在演化中的心理物理学感知分类。',
      },
    ],
    thoughtExperiment: {
      title: '如果宇宙没有色散，我们看到的世界会怎样？',
      description: '若所有介质折射率与波长无关（$dn/d\\lambda = 0$），相机镜头将不再有任何色差（Chromatic Aberration），但自然界也将彻底消失彩虹、棱镜光谱与光纤波分复用（WDM）通信。',
    },
    suggestedQuestions: [
      {
        text: '调大入射角观察红紫分离度变化',
        actionExperimentId: 'newton-prism',
        actionParams: { incidentAngle: 62, refractiveIndex: 1.65, dispersion: 0.1 },
        actionLabel: '测试大角度极限色散',
      },
      {
        text: '降低入射角触发棱镜出射面全反射',
        actionExperimentId: 'newton-prism',
        actionParams: { incidentAngle: 25, refractiveIndex: 1.7, dispersion: 0.08 },
        actionLabel: '观察出射面全内反射消光',
      },
    ],
  },

  'double-slit': {
    question: '在杨氏双缝干涉中，单个光子真的能「同时穿过两条缝并与自己干涉」吗？',
    voteCount: '2.8 万赞同',
    author: '量子观察者',
    authorBio: '理论物理学者 · 关注量子力学解释与基础实验',
    headline: '干涉不是光子与光子碰撞出来的，而是单个光子的量子几率幅（Probability Amplitude）在空间中的自我叠加。',
    highVoteAnswer: `这是费曼所说的**“包含量子力学全部核心谜团”**的终极实验。

在经典电磁学里，双缝干涉是麦克斯韦波动方程波前的叠加：两列波程差 $\\Delta L = d \\sin\\theta$，当 $\\Delta L = m\\lambda$ 时相长干涉，光强分布严格遵循：
$$I(y) = I_0 \\cos^2\\!\\left(\\frac{\\pi d y}{\\lambda L}\\right) \\operatorname{sinc}^2\\!\\left(\\frac{\\pi a y}{\\lambda L}\\right)$$

但当我们将激光强度衰减到**每个时刻宇宙中只有一颗光子**穿过仪器时，奇异的事情发生了：
- 感光屏上每一个光子砸上去都是一个**确凿的微小斑点**（粒子性）；
- 当成千上万颗光子依次单独穿过后，这些随机点聚集起来，依然形成了**明暗交替的干涉条纹**！

这确凿地证明：**单光子的几率幅 $\\psi = \\psi_1 + \\psi_2$ 同时感受了两条狭缝的拓扑边界条件**。一旦你在狭缝处安装探测器去窥探“它到底走了哪条缝”，干涉条纹立即坍缩消失！`,
    misconceptions: [
      {
        myth: '必须有大量光子相互撞击才会形成干涉条纹。',
        reality: '单光子依次发射实验证明，哪怕一次只放一个光子，只要不测量路径，时间累积依然呈现完美干涉条纹，干涉源自单个量子态几率幅的自我干涉。',
      },
      {
        myth: '只要缝隙足够细，任意间距都能看到清晰条纹。',
        reality: '如果双缝间距 $d$ 过大，条纹间距 $\\Delta x = \\lambda L / d$ 将小于光的波长尺度或探测器分辨率极限，条纹将退化为平滑光斑。',
      },
    ],
    thoughtExperiment: {
      title: '惠勒延迟选择思想实验（Wheeler\'s Delayed-Choice）',
      description: '若在光子已经穿过双缝之后、即将到达接收屏的前一皮秒，再决定是否插入探测路径的镜头，光子是否能“穿越时空”改变自己穿过缝隙时的状态？现代物理实验证实：实在性并不预先独立于测量。',
    },
    suggestedQuestions: [
      {
        text: '将波长调至蓝紫光 (410nm) 对比条纹间距',
        actionExperimentId: 'double-slit',
        actionParams: { wavelength: 410, slitSeparation: 0.32, screenDistance: 1.5 },
        actionLabel: '观察短波长高密度条纹',
      },
      {
        text: '将双缝间距拉大至 0.65mm 观察密集化',
        actionExperimentId: 'double-slit',
        actionParams: { wavelength: 650, slitSeparation: 0.65, screenDistance: 1.8 },
        actionLabel: '拉大缝距压缩条纹',
      },
    ],
  },

  'einstein-photoelectric': {
    question: '爱因斯坦为什么凭借「光电效应」而非「相对论」获得诺贝尔奖？它的物理震撼力在哪？',
    voteCount: '1.9 万赞同',
    author: '理论物理漫谈',
    authorBio: '物理学科研工作者 · 著有量子先驱史系列',
    headline: '光电效应打碎了经典连续物理的最后幻觉，宣告了光子能量与频率的硬性离散锁定。',
    highVoteAnswer: `在 19 世纪末，麦克斯韦电磁理论如日中天，经典物理学家一致认为**光是波，光的能量由电场振幅（光强）决定**。
按照经典波动理论推导：
1. 即使光的频率很低，只要光照足够强，电子总能持续吸收波的能量直到逸出；
2. 微弱的光照应当需要数秒甚至数小时的“能量积蓄时间”。

然而实验结果彻底打了经典物理的脸：
- **存在铁一般的截止频率 $\\nu_0$**：哪怕用千万瓦级的强红光直射金属板，只要频率低于截止频率，**一个电子都打不出来**！
- **响应瞬间发生**：只要频率超过截止频率，哪怕光极其微弱，电子在 $10^{-9}$ 秒内瞬间逸出！
- **逸出动能只由波长决定**：$E_{k,\\max} = h\\nu - W_0$，光强只决定单位时间打出的电子数量。

爱因斯坦借此大胆提出：**光的能量不是连续流体，而是由离散的能量包（量子）组成**。正是这一篇论文，为整个 20 世纪的现代物理学拉开了量子大幕。`,
    misconceptions: [
      {
        myth: '提高光强可以让原本打不出来的电子飞出来。',
        reality: '光强只决定每秒到达的光子总数，若单个光子能量 $h\\nu < W_0$，千万个光子撞上去依然无法提供单个电子跃出所需的电势垒能量。',
      },
      {
        myth: '光电效应中的光子被电子吸收后还会反弹出来。',
        reality: '光电效应是光子的完全湮灭与能量完全转移：光子消失，其全部能量转化为电子克服逸出功后的动能。',
      },
    ],
    thoughtExperiment: {
      title: '如果普朗克常量 $h$ 比现在大 1000 倍？',
      description: '可见光光子的能量将高达数千电子伏特（堪比硬X射线），我们日常看到的阳光将具有极强电离辐射能力，所有室外金属表面在可见光下都将剧烈发射电子。',
    },
    suggestedQuestions: [
      {
        text: '换用高逸出功金属铂 (Pt, 5.65eV) 观察截止消光',
        actionExperimentId: 'einstein-photoelectric',
        actionParams: { wavelength: 400, workFunction: 5.65, intensity: 100 },
        actionLabel: '强光下无电子逸出状态',
      },
      {
        text: '用深紫外 (220nm) 照射活泼金属铯 (Cs) 激发极速电子',
        actionExperimentId: 'einstein-photoelectric',
        actionParams: { wavelength: 220, workFunction: 2.14, intensity: 85 },
        actionLabel: '产生高动能光电子流',
      },
    ],
  },

  'michelson-interferometer': {
    question: '迈克尔逊干涉仪测出「以太漂移零结果」，为何被称为物理学史上最成功的「失败实验」？',
    voteCount: '1.2 万赞同',
    author: '时空探针',
    authorBio: '引力波与高精度干涉测量方向博士后',
    headline: '迈克尔逊原本想证明以太的存在，却亲手为以太钉下了棺材板，孕育了狭义相对论与当今引力波天文台。',
    highVoteAnswer: `1887 年，迈克尔逊与莫雷为了探测地球在绝对静止“以太风”中的运动速度，建造了世界上最灵敏的十字干涉仪。
如果以太存在，两垂直光臂顺风逆风往返的光程差应当随仪器旋转而改变：
$$\\Delta N = \\frac{2(L_1+L_2)}{\\lambda} \\cdot \\frac{v^2}{c^2}$$
他们的仪器精度足以探测到预期移动量的数十分之一，然而结果是：**干涉圆环稳如泰山，移动量严格为零！**

这一“零结果”震动了整个物理学界，迫使爱因斯坦直接确立了狭义相对论的核心基石：**光速各向同性且在所有惯性系中恒定不变**。

今天，迈克尔逊干涉仪的光学构型进化为 4 公里臂长的 LIGO/Virgo 探测器，利用纳米级的等倾干涉环吞吐量测量质子直径万分之一的时空涟漪——引力波！`,
    misconceptions: [
      {
        myth: '迈克尔逊干涉仪只能测量光速是否变化。',
        reality: '它通过纳米级的相位差 $\\Delta\\phi = 4\\pi\\Delta d / \\lambda$ 灵敏感知极其微小的位移、折射率扰动、气压微变与空间几何形变。',
      },
      {
        myth: '干涉仪两臂长度必须完全绝对相等才能看到圆环。',
        reality: '只要两臂光程差在光源相干长度（Coherence Length）之内即可观察到干涉环；补偿板的作用是消除分光镜玻璃厚度引入的附加色散。',
      },
    ],
    thoughtExperiment: {
      title: '如果把迈克尔逊干涉仪放进黑洞视界边缘？',
      description: '强引力场下的时空张量畸变将使两臂固有距离不对称拉伸，干涉条纹将以极高频率剧烈吞吐，直至视界处时间膨胀导致相位冻结。',
    },
    suggestedQuestions: [
      {
        text: '微调动镜观察干涉同心圆环动态吞吐',
        actionExperimentId: 'michelson-interferometer',
        actionParams: { mirrorShift: 1200, wavelength: 589 },
        actionLabel: '微位移条纹吞吐',
      },
      {
        text: '切换为短波长紫光 (420nm) 提高干涉环密度',
        actionExperimentId: 'michelson-interferometer',
        actionParams: { mirrorShift: 880, wavelength: 420 },
        actionLabel: '短波长高灵敏度干涉',
      },
    ],
  },

  'fiber-optic': {
    question: '光纤通信全反射中，光线真的百分之百没有光子漏到外界吗？高锟的伟大在哪里？',
    voteCount: '1.6 万赞同',
    author: '光电芯片工程师',
    authorBio: '硅光子与现代光纤网络研发工程师',
    headline: '全反射在宏观上能量反射率确实是 100%，但在微观界面处存在悄无声息的「渐逝波（Evanescent Wave）」。',
    highVoteAnswer: `在经典光学中，当光线从光密介质射向光疏介质且入射角 $\\theta_i > \\theta_c = \\arcsin(n_2/n_1)$ 时，斯涅尔定律预言所有能量全反射回纤芯。

但麦克斯韦方程组的严格解告诉我们：**电磁场在包层中并没有瞬间断崖式降为零**！而是在包层界面外约一个波长深度内存在指数衰减的**渐逝波**：
$$E(z) = E_0 e^{-\\kappa z} e^{i(k_x x - \\omega t)}$$
只要包层足够厚，渐逝波不会带走净能量；但若有高折射率介质靠近包层，光子就会借由量子隧穿效应“漏”出去。

高锟先生的伟大在于：在 1966 年全世界光纤损耗高达 1000 dB/km、所有人都认为玻璃不可能用于长途通信时，他敏锐地指出**高损耗不是二氧化硅玻璃的本质物理极限，而是过渡金属杂质吸收引起的**！只要提纯杂质至 ppm 级，光纤损耗可降至 20 dB/km 以下，一举奠定了现代互联网信息高速公路的基础。`,
    misconceptions: [
      {
        myth: '光纤外面不用包层也可以实现全反射，包层只是保护套。',
        reality: '裸纤暴露在空气中，灰尘与指纹油脂（折射率 > 1.4）会直接侵入渐逝波场破坏全反射条件；包层锁定了折射率差并把渐逝波安全束缚在内。',
      },
      {
        myth: '光在光纤中是瞬间传播的。',
        reality: '光在石英玻璃中的相速度 $v = c/n \\approx 200,000\\text{ km/s}$，比真空光速慢了约 31%，横跨太平洋光缆约需几十毫秒延迟。',
      },
    ],
    thoughtExperiment: {
      title: '如果将光纤包层剥离至仅 100 纳米厚？',
      description: '渐逝波将暴露在外，成为超灵敏的光学生物传感器——只要单个病毒分子贴附在表面，就会瞬间调制光纤内部光的透射相位与振幅。',
    },
    suggestedQuestions: [
      {
        text: '调大入射角超越最大接收角观察折射漏光',
        actionExperimentId: 'fiber-optic',
        actionParams: { incidentAngle: 42, coreIndex: 1.52, claddingIndex: 1.44 },
        actionLabel: '观察包层折射泄漏',
      },
      {
        text: '缩小芯包折射率差降低数值孔径 NA',
        actionExperimentId: 'fiber-optic',
        actionParams: { incidentAngle: 12, coreIndex: 1.48, claddingIndex: 1.46 },
        actionLabel: '小孔径单模光纤模式',
      },
    ],
  },

  'ruby-laser': {
    question: '为什么普通白炽灯再亮也无法点燃火柴，而几毫瓦的激光却能轻易切割材料？',
    voteCount: '2.1 万赞同',
    author: '激光聚变实验室科研人员',
    authorBio: '超强超短激光物理科研人员',
    headline: '普通光源是千军万马各自乱步的踩踏，而激光是同一频率、同一相位、同一方向统一步调的光子雪崩。',
    highVoteAnswer: `自然界中的绝大多数发光都是**自发辐射（Spontaneous Emission）**：处于高能级的原子随机、无序、各自独立地掉落并发射光子，频率不同、偏振不同、传播方向各异。

爱因斯坦在 1917 年预言了另一种奇迹——**受激辐射（Stimulated Emission）**：当一个具有特定频率的光子掠过处于受激态的原子时，能诱导该原子跃迁并释放出**完全克隆的光子**（相同波长、相同相位、相同偏振、相同方向）！

梅曼在 1960 年制造的第一台红宝石激光器实现了人类历史上的第一次受激受控雪崩：
1. **光学泵浦**：脉冲氙气灯强力抽运，将红宝石中的铬离子大量搬运至亚稳能级，实现**粒子数反转 $\\Delta N = N_2 - N_1 > 0$**；
2. **谐振腔选模**：两面严格平行的全反镜与输出镜，只允许垂直于反射镜的光波在腔内反复弹跳穿梭数千次；
3. **连锁放大雪崩**：一个光子诱发两个，两个诱发四个，瞬间形成高空间相干、高时间相干的激光束。`,
    misconceptions: [
      {
        myth: '激光器凭空制造出了原本没有的超高能量。',
        reality: '激光器没有创造能量，它是一个“能量品质转换器”，把数百焦耳漫射杂乱的电能与泵浦光集中压缩到纳秒和微米尺度的极高光子简并态中。',
      },
      {
        myth: '红宝石激光器发射的是红外隐形激光。',
        reality: '三价铬离子 $Cr^{3+}$ 在氧化铝晶格中能级跃迁发射的是 694.3 nm 的纯正深红可见激光。',
      },
    ],
    thoughtExperiment: {
      title: '如果在地球表面向月球发射一束普通聚光手电 vs 激光？',
      description: '普通手电筒的光束到达月球表面时已扩散到覆盖整个大洲且极其微弱无法探测；而衍射极限激光束到达月球时散开直径仅几公里，仍能被阿波罗留在月球的角反射器准确弹回地球。',
    },
    suggestedQuestions: [
      {
        text: '降低泵浦功率至阈值以下 (35%) 观察起振熄灭',
        actionExperimentId: 'ruby-laser',
        actionParams: { pumpPower: 35, reflectivity: 92, wavelength: 694 },
        actionLabel: '观察阈值以下荧光态',
      },
      {
        text: '将输出镜反射率设为 96% 并在 90% 泵浦下满功率激射',
        actionExperimentId: 'ruby-laser',
        actionParams: { pumpPower: 90, reflectivity: 96, wavelength: 694 },
        actionLabel: '观察大功率受激雪崩激射',
      },
    ],
  },

  'newtons-rings': {
    question: '为什么牛顿环中心严格是「暗斑」，滴入一滴水后圆环为什么会突然向内收缩？',
    voteCount: '1.9 万赞同',
    author: '薄膜精密干涉测量工程师',
    authorBio: '精密计量与光学表面面形检测高级工程师',
    headline: '中心暗斑是波动光学「半波损失」的最纯粹铁证，牛顿坚守粒子说一辈子都无法给出自洽解释。',
    highVoteAnswer: `牛顿当年用极其精密的千分尺量出了牛顿环暗环半径满足 $r_k \\propto \\sqrt{k}$，却无法解释最诡异的问题：**透镜与平晶紧密接触的中心零厚度处，为什么不是最亮的，反而是一块纯黑的死斑？**

如果光是纯粒子流，两块玻璃贴在一起没有厚度阻挡，光子应当直接穿透，怎么会变黑？

真相直到托马斯·杨才被彻底揭开——**光反射时的半波损失（Phase Inversion by $\\pi$）**：
1. **上表面反射**：光从玻璃透镜射向空气膜（光密到光疏），没有相位突变；
2. **下表面反射**：光从空气膜射向底板玻璃（光疏到光密），反射光波发生**突变 $\\pi$ 相位跃迁，相当于额外产生了 $\\lambda/2$ 的光程差**！
3. **中心相消**：当薄膜厚度 $e \\to 0$ 时，总光程差严格等于 $\\Delta = 2 n e + \\lambda/2 = \\lambda/2$，两列光波波峰遇波谷，发生绝对相消干涉，形成永恒的暗斑！

当你在两块玻璃间滴入一滴水（$n=1.33$）或香柏油（$n=1.50$）时：
暗环半径公式为 $r_k = \\sqrt{\\frac{k R \\lambda}{n}}$。因为介质折射率 $n$ 增大，光在膜内波长被压缩为 $\\lambda/n$，所有干涉圆环会**瞬间向中心显著收缩**！这一原理至今用于极精密的光学元件表面曲率检测。`,
    misconceptions: [
      {
        myth: '牛顿环中心发黑是因为透镜压在底板上把光给挡住了。',
        reality: '两块都是完全透明的光学石英玻璃，中心没有遮光，是两列反射波在此处相位差正好为 180° 产生的破坏性相消干涉。',
      },
      {
        myth: '白光照射下的牛顿环所有级次都能看清。',
        reality: '白光因相干长度限制，只有前 4～6 级能看清绚丽彩环，更外侧不同颜色的明暗环互相重叠叠加，很快退化为均匀的白光背景。',
      },
    ],
    thoughtExperiment: {
      title: '如果底板玻璃的折射率比薄膜介质还要小（如玻璃-高折射油-低折射底板）？',
      description: '此时下表面是从光密到光疏反射，不再有半波损失！总光程差变为 Δ = 2ne，中心厚度为零处两束光同相，中心将立刻由暗斑反转为极其明亮的亮斑！',
    },
    suggestedQuestions: [
      {
        text: '开启白光模式观察自然光多波长彩虹干涉',
        actionExperimentId: 'newtons-rings',
        actionParams: { isWhiteLight: 1, curvatureRadius: 2.0, filmIndex: 1.0, centralGap: 0, wavelength: 589 },
        actionLabel: '切换白光彩虹干涉',
      },
      {
        text: '滴入香柏油 (n=1.50) 观察圆环向中心剧烈收缩',
        actionExperimentId: 'newtons-rings',
        actionParams: { filmIndex: 1.5, curvatureRadius: 2.0, isWhiteLight: 0, centralGap: 0, wavelength: 589 },
        actionLabel: '注入油膜观察收缩',
      },
    ],
  },

  'soap-bubble': {
    question: '肥皂泡在破裂前夕的几秒钟，为什么最顶部会变成完全透明的深黑色？',
    voteCount: '3.2 万赞同',
    author: '流体界面物理研究员',
    authorBio: '软物质与胶体物理博士 · 知乎物理话题优秀答主',
    headline: '那个神秘的深黑区域被称为「牛顿黑膜」，是肥皂泡在用量子相消干涉向世界宣告它即将消逝。',
    highVoteAnswer: `你一定注意过：刚吹出的肥皂泡色彩斑斓，在阳光下流光溢彩，但在它破裂前 2～5 秒，最顶端会悄然蔓延出一块**几乎没有颜色的深黑透明区域**。

这不是脏东西，而是经典光学史上最著名的奇观之一——**牛顿黑膜（Newton's Black Film）**。

其背后的物理机理是**重力排液（Gravity Drainage）与极薄膜消光**的联袂上演：
1. **重力排液与毛细吸力**：在重力与表面张力作用下，泡膜内的液体不断从顶端向底座滑落，泡泡呈现极其显著的**「上薄下厚」**梯度；
2. **随角异色与马兰戈尼涡流**：光在薄膜前后表面反射，光程差 $\\Delta = 2nd\\cos\\theta_t + \\lambda/2$，观察视线夹角 $\\theta_i$ 与厚度微小变化都会剧烈改变反射光谱，呈现出随角异色；
3. **黑膜降临**：当顶端膜厚被抽拉至薄于可见光波长的几十分之一（$d < 35\\,\\text{nm}$ 甚至达到分子双层膜极限 $\\sim 5\\,\\text{nm}$）时：
$$2 n d \\cos\\theta_t \\ll \\lambda$$
由于前表面反射有 $\\lambda/2$ 半波损失而内表面没有，前后表面反射光波的光程差几乎**严格只剩下 $\\lambda/2$**！
这意味着**红、橙、黄、绿、青、蓝、紫所有波长的可见光在顶部反射时全部相消干涉**，没有任何光能反射进人眼，顶部膜层因此变得像空气一样深黑透光！黑膜一旦扩散，泡泡随即破裂。`,
    misconceptions: [
      {
        myth: '肥皂泡上的彩虹是由于水把白光折射色散了（像三棱镜一样）。',
        reality: '肥皂泡颜色并非色散，而是薄膜内外表面两束相干反射光在不同厚度与角度下的干涉加强与相消。',
      },
      {
        myth: '肥皂泡越厚颜色越艳丽。',
        reality: '当膜厚超过 1 微米（1000 nm）后，各波长的干涉级次互相重叠混合，色彩反而退化消失，呈现淡淡的银白灰透明。',
      },
    ],
    thoughtExperiment: {
      title: '如果在空间站微重力环境下吹一个肥皂泡？',
      description: '没有重力排液，肥皂泡将不再形成“上薄下厚”的垂直梯度，膜厚在表面张力下分布均匀，寿命显著延长，不会出现自顶向下扩散的牛顿黑膜，而是呈现全局缓慢的马兰戈尼混沌对流纹理。',
    },
    suggestedQuestions: [
      {
        text: '将基准膜厚调至 25 nm 观察破裂前夕的牛顿黑膜',
        actionExperimentId: 'soap-bubble',
        actionParams: { baseThickness: 25, gravityDrain: 70, soapIndex: 1.34, marangoniSpeed: 20 },
        actionLabel: '触发牛顿黑膜消光态',
      },
      {
        text: '调节膜厚至 340 nm 与高重力梯度观察绚丽随角异色',
        actionExperimentId: 'soap-bubble',
        actionParams: { baseThickness: 340, gravityDrain: 65, soapIndex: 1.34, marangoniSpeed: 50 },
        actionLabel: '展现鲜艳干涉流动彩虹',
      },
    ],
  },

  'compound-microscope': {
    question: '阿贝衍射极限为何是光学显微镜无法逾越的物理天花板？显微镜里的标本为何上下左右全颠倒？',
    voteCount: '2.5 万赞同',
    author: '显微光学仪器专家',
    authorBio: '蔡司合作光学研发工程师 · 显微成像技术专栏作者',
    headline: '放大率可以靠镜片无限堆叠，但「分辨率」由光的波动衍射本性锁死在半个波长。',
    highVoteAnswer: `很多人小时候玩显微镜都有两个困惑：
1. **为什么推载玻片向左，视野里的细胞却往右跑？**
2. **既然能做 1000 倍放大，为什么不能做 100000 倍把原子看清楚？**

**一、两级成像与完全倒立的几何光学真谛**：
复式显微镜由两组凸透镜构成：
- **物镜（短焦距 $f_o$）**：标本置于 $f_o < u_o < 2f_o$ 处，成**倒立、放大的实像**在镜筒内部；
- **目镜（长焦距 $f_e$）**：充当放大镜，将内部的倒立实像置于其焦点内侧，二次放大为**人眼看到的倒立放大虚像**；
因为只经历了一次实像倒转，所以最终视野不仅**上下颠倒，左右也完全相反**！

**二、阿贝衍射极限：光的物理天花板**：
恩斯特·阿贝在 1873 年证明：任何光学透镜都有孔径限制，点光源穿过透镜必然发生**夫琅禾费圆孔衍射**，在像面上形成具有一定尺寸的**爱里斑（Airy Disk）**。
当两个细胞结构的距离小于爱里斑中心到第一暗环的半径时，两个光斑重叠混为一团，无论放大多少倍，看到的都只是模糊的一大片光晕（这被称为**无效放大**）！

阿贝给出的最高分辨本领公式为：
$$d_{\\min} = \\frac{0.61 \\lambda}{\\mathrm{NA}} = \\frac{0.61 \\lambda}{n \\sin\\alpha}$$

在可见光（$\\lambda \\sim 550\\,\\text{nm}$）下：
- 普通干物镜（$\\mathrm{NA} \\approx 0.65$）：$d_{\\min} \\approx 0.5\\,\\mu\\text{m}$；
- 顶级香柏油浸油镜（$n=1.515, \\mathrm{NA} \\approx 1.25$）：$d_{\\min} \\approx 0.25\\,\\mu\\text{m}$（约 200 纳米）！
要突破 200 nm 观察病毒与蛋白质，人类直到发明超分辨荧光显微术（STED/PALM，获 2014 年诺贝尔化学奖）才以荧光分子开关巧妙绕开了阿贝极限。`,
    misconceptions: [
      {
        myth: '只要目镜倍数够大，显微镜就能看清病毒和 DNA。',
        reality: '单靠提高倍率只能把模糊的衍射爱里斑继续放大（无效放大），无法分辨小于阿贝极限（~200nm）的结构。',
      },
      {
        myth: '油镜滴油只是为了润滑透镜防止刮伤。',
        reality: '香柏油折射率与盖玻片一致（n≈1.515），消除了玻片与空气界面的全反射漏光，大幅增大了物镜收集大角度衍射光线的数值孔径 NA。',
      },
    ],
    thoughtExperiment: {
      title: '如果用深紫外光（200 nm）甚至 X 射线来做显微镜？',
      description: '缩短波长 λ 确实能成倍缩小 d_min，但极短波长对绝大多数玻璃透镜是不透明且具有极强电离辐射的，活体细胞在照射下会瞬间死亡解体，因此现代纳米科学发展了电子显微镜（利用电子的高速德布罗意物质波）。',
    },
    suggestedQuestions: [
      {
        text: '切换油镜 (NA 1.25) 与短波长观察微米双线精细分辨',
        actionExperimentId: 'compound-microscope',
        actionParams: { numericalAperture: 1.25, objectiveMag: 100, wavelength: 420, stageFocus: 0 },
        actionLabel: '切换油镜与高分辨蓝光',
      },
      {
        text: '微调物距使载物台离焦 0.4 mm 体验高斯模糊弥散',
        actionExperimentId: 'compound-microscope',
        actionParams: { stageFocus: 0.4, objectiveMag: 40, numericalAperture: 0.65, wavelength: 535 },
        actionLabel: '体验离焦弥散圆',
      },
    ],
  },
};
