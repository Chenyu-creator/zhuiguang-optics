import type { LabExperimentId, LabParamValues } from './opticsLabPresets';

export interface Scientist3DLabProfile {
  scientistId: string;
  experimentId: LabExperimentId;
  customTitle: string;
  focusNote: string;
  params: LabParamValues;
}

/**
 * 全部 53 位光学科学家 → 10 大真 Three.js 3D 光学实验台专属配置映射：
 * 在 3D 实验室中切换任意一位科学家，3D 装置立即切至对应仪器并加载该科学家的经典历史物理参数！
 */
export const SCIENTIST_3D_LAB_MAP: Record<string, Scientist3DLabProfile> = {
  // 几何光学与启蒙（15 位）
  mozi: {
    scientistId: 'mozi',
    experimentId: 'geometric-lens',
    customTitle: '墨子 · 《墨经》小孔倒立成像光路',
    focusNote: '将光阑孔径压窄至 25%，观察光沿直线交错穿越小孔成清晰倒立实像。',
    params: { objectDistance: 36, focalLength: 16, aperture: 25 },
  },
  euclid: {
    scientistId: 'euclid',
    experimentId: 'geometric-lens',
    customTitle: '欧几里得 · 几何光线直线传播公理台',
    focusNote: '通过几何对称光路验证光程对称性与理想成像角关系。',
    params: { objectDistance: 36, focalLength: 18, aperture: 70 },
  },
  ptolemy: {
    scientistId: 'ptolemy',
    experimentId: 'newton-prism',
    customTitle: '托勒密 · 空气-水-玻璃折射角实测',
    focusNote: '调节入射角与水/玻璃折射率（n₀=1.35），观测经典界面折光规律。',
    params: { incidentAngle: 45, refractiveIndex: 1.38, dispersion: 0.03 },
  },
  alhazen: {
    scientistId: 'alhazen',
    experimentId: 'geometric-lens',
    customTitle: '海什木 · 《光学书》暗箱控制变量实验',
    focusNote: '收紧暗箱孔径验证多光束互不干扰独立成像，终结“目发光线说”。',
    params: { objectDistance: 32, focalLength: 16, aperture: 35 },
  },
  'shen-kuo': {
    scientistId: 'shen-kuo',
    experimentId: 'geometric-lens',
    customTitle: '沈括 · 《梦溪笔谈》阳燧焦点成像实测',
    focusNote: '将物距拖过焦距 f（“碍”）前后，亲眼见证正立虚像与倒立实像反转。',
    params: { objectDistance: 28, focalLength: 15, aperture: 80 },
  },
  'roger-bacon': {
    scientistId: 'roger-bacon',
    experimentId: 'geometric-lens',
    customTitle: '培根 · 球面玻璃透镜放大矫视实验',
    focusNote: '将物距置于焦距之内（u=14 < f=22），体验正立放大阅读虚像。',
    params: { objectDistance: 14, focalLength: 22, aperture: 85 },
  },
  kepler: {
    scientistId: 'kepler',
    experimentId: 'geometric-lens',
    customTitle: '开普勒 · 视网膜倒像与天文望远镜光路',
    focusNote: '大孔径远物距会聚成像，重现视网膜成像与开普勒望远镜聚焦。',
    params: { objectDistance: 56, focalLength: 20, aperture: 95 },
  },
  galileo: {
    scientistId: 'galileo',
    experimentId: 'geometric-lens',
    customTitle: '伽利略 · 30 倍天文折射望远镜聚焦',
    focusNote: '远距星光经大口径物镜汇聚，重温 1609 年观测木星四卫星时刻。',
    params: { objectDistance: 58, focalLength: 24, aperture: 90 },
  },
  snell: {
    scientistId: 'snell',
    experimentId: 'newton-prism',
    customTitle: '斯涅尔 · 双界面折射正弦定律验证',
    focusNote: '精确观测光线进出玻璃介质的双面斯涅尔偏折关系。',
    params: { incidentAngle: 52, refractiveIndex: 1.52, dispersion: 0.025 },
  },
  descartes: {
    scientistId: 'descartes',
    experimentId: 'newton-prism',
    customTitle: '笛卡尔 · 雨滴 42° 彩虹色散偏折',
    focusNote: '以水介质折射率（n₀=1.35）模拟主虹色散张角形成机理。',
    params: { incidentAngle: 56, refractiveIndex: 1.36, dispersion: 0.065 },
  },
  fermat: {
    scientistId: 'fermat',
    experimentId: 'fiber-optic',
    customTitle: '费马 · 最小时间原理与光程极值路径',
    focusNote: '双介质界面折射角与全内反射临界边界均源自光程变分极值。',
    params: { entryAngle: 22, coreIndex: 1.56, claddingIndex: 1.44 },
  },
  grimaldi: {
    scientistId: 'grimaldi',
    experimentId: 'double-slit',
    customTitle: '格里马尔迪 · 暗室阴影边缘衍射条纹',
    focusNote: '观察光波绕过窄缝边缘产生的单缝衍射包络与亮暗条纹。',
    params: { wavelength: 560, slitSeparation: 0.18, screenDistance: 2.0 },
  },
  hooke: {
    scientistId: 'hooke',
    experimentId: 'double-slit',
    customTitle: '胡克 · 《显微图谱》光学波动干涉雏形',
    focusNote: '调节入射光波长感受不同色光相干叠加产生的周期明暗分布。',
    params: { wavelength: 589, slitSeparation: 0.28, screenDistance: 1.6 },
  },
  newton: {
    scientistId: 'newton',
    experimentId: 'newton-prism',
    customTitle: '牛顿 · 1666 暗室三棱镜七色光谱展开',
    focusNote: '点击 3D 火石玻璃三棱镜可就地调节折射率与色散强度！',
    params: { incidentAngle: 48, refractiveIndex: 1.58, dispersion: 0.085 },
  },
  roemer: {
    scientistId: 'roemer',
    experimentId: 'michelson-interferometer',
    customTitle: '罗默 · 有限光速与光程延迟精密测量',
    focusNote: '改变光程长度 ΔL 直观感受有限光速带来的相位与时间延迟。',
    params: { mirrorShift: 880, wavelength: 589 },
  },

  // 波动光学与光谱（9 位）
  huygens: {
    scientistId: 'huygens',
    experimentId: 'malus-polarization',
    customTitle: '惠更斯 · 方解石双折射与偏振分离',
    focusNote: '点击旋转 3D 检偏器观察寻常光与非寻常光的偏振消光规律。',
    params: { analyzerAngle: 60, magneticField: 0, wavelength: 550 },
  },
  herschel: {
    scientistId: 'herschel',
    experimentId: 'newton-prism',
    customTitle: '赫歇尔 · 棱镜红光外端红外热辐射发现',
    focusNote: '拉大三棱镜色散张角，聚焦红光（650nm）外侧的不可见红外热区。',
    params: { incidentAngle: 50, refractiveIndex: 1.64, dispersion: 0.11 },
  },
  ritter: {
    scientistId: 'ritter',
    experimentId: 'einstein-photoelectric',
    customTitle: '里特 · 紫光外侧高能紫外光化学效应',
    focusNote: '将入射光推入 260nm 不可见紫外区，感受高能短波激发效应。',
    params: { wavelength: 260, workFunction: 2.28, intensity: 80 },
  },
  young: {
    scientistId: 'young',
    experimentId: 'double-slit',
    customTitle: '托马斯·杨 · 1801 双缝干涉经典实验',
    focusNote: '直接点击 3D 双缝板、光源或观察屏可就地调节 d、λ、L！',
    params: { wavelength: 532, slitSeparation: 0.32, screenDistance: 1.5 },
  },
  malus: {
    scientistId: 'malus',
    experimentId: 'malus-polarization',
    customTitle: '马吕斯 · 反射起偏与 I = I₀cos²θ 定律',
    focusNote: '直接点击 3D 检偏器转至 90°，见证完美偏振消光！',
    params: { analyzerAngle: 45, magneticField: 0, wavelength: 532 },
  },
  fraunhofer: {
    scientistId: 'fraunhofer',
    experimentId: 'double-slit',
    customTitle: '夫琅禾费 · 远场衍射光谱与高分辨条纹',
    focusNote: '拉大缝屏距 L=2.4m 并切至钠黄光 589nm，观测远场锐利干涉条纹。',
    params: { wavelength: 589, slitSeparation: 0.48, screenDistance: 2.4 },
  },
  brewster: {
    scientistId: 'brewster',
    experimentId: 'malus-polarization',
    customTitle: '布儒斯特 · 56.5° 完全线偏振角验证',
    focusNote: '以线偏振检偏器验证布儒斯特角反射光的 100% 偏振纯度。',
    params: { analyzerAngle: 56, magneticField: 0, wavelength: 488 },
  },
  fresnel: {
    scientistId: 'fresnel',
    experimentId: 'double-slit',
    customTitle: '菲涅耳 · 波动相干叠加与衍射包络调制',
    focusNote: '近距离精细调节狭缝参数，观测波动衍射与相干叠加的完整图景。',
    params: { wavelength: 470, slitSeparation: 0.24, screenDistance: 1.1 },
  },
  fizeau: {
    scientistId: 'fizeau',
    experimentId: 'michelson-interferometer',
    customTitle: '菲索 · 地面光学往返测光速与相移',
    focusNote: '通过精密往返光程变化 ΔL = 2Δd 直观理解高速光脉冲相移测速。',
    params: { mirrorShift: 1200, wavelength: 532 },
  },

  // 电磁统一与精密干涉（9 位）
  faraday: {
    scientistId: 'faraday',
    experimentId: 'malus-polarization',
    customTitle: '法拉第 · 1845 磁光旋光效应实验',
    focusNote: '点击 3D 电磁铁线圈调节磁场 B，亲眼看磁场扭转光的偏振面！',
    params: { analyzerAngle: 90, magneticField: 2.0, wavelength: 510 },
  },
  foucault: {
    scientistId: 'foucault',
    experimentId: 'newton-prism',
    customTitle: '傅科 · 介质光速减慢判决实验',
    focusNote: '调高介质折射率 n₀=1.78，折射率越大代表光在介质中相速越慢。',
    params: { incidentAngle: 46, refractiveIndex: 1.78, dispersion: 0.04 },
  },
  kirchhoff: {
    scientistId: 'kirchhoff',
    experimentId: 'bohr-quantum',
    customTitle: '基尔霍夫 · 炽热辐射与元素特征谱线',
    focusNote: '联动高温黑体辐射与量子特征跃迁谱线，验证发射吸收一一对应。',
    params: { upperLevel: 4, lowerLevel: 2, temperature: 5800 },
  },
  maxwell: {
    scientistId: 'maxwell',
    experimentId: 'malus-polarization',
    customTitle: '麦克斯韦 · 电磁横波偏振矢量场传播',
    focusNote: '观察 3D 电磁横波电场矢量振动方向随偏振器与磁场实时演化。',
    params: { analyzerAngle: 30, magneticField: 1.2, wavelength: 460 },
  },
  rayleigh: {
    scientistId: 'rayleigh',
    experimentId: 'double-slit',
    customTitle: '瑞利 · 蓝光短波衍射与圆孔分辨判据',
    focusNote: '切换 440nm 短波蓝光，体验缩短波长如何压缩衍射角并提升分辨率。',
    params: { wavelength: 440, slitSeparation: 0.62, screenDistance: 1.8 },
  },
  abbe: {
    scientistId: 'abbe',
    experimentId: 'double-slit',
    customTitle: '阿贝 · 光学显微衍射极限 d = λ/(2NA)',
    focusNote: '拉近波长至 405nm 紫蓝光，直观理解高数值孔径与短波突破显微极限。',
    params: { wavelength: 405, slitSeparation: 0.7, screenDistance: 1.2 },
  },
  hertz: {
    scientistId: 'hertz',
    experimentId: 'einstein-photoelectric',
    customTitle: '赫兹 · 1887 紫外光触发火花隙光电现象',
    focusNote: '赫兹在验证电磁波时首次发现紫外光让金属电极更易起弧放电！',
    params: { wavelength: 250, workFunction: 4.3, intensity: 85 },
  },
  michelson: {
    scientistId: 'michelson',
    experimentId: 'michelson-interferometer',
    customTitle: '迈克尔逊 · 1887 以太零结果精密干涉仪',
    focusNote: '直接点击 3D 动镜 M₂ 或激光头微调 Δd 与 λ，观测等倾干涉环吞吐！',
    params: { mirrorShift: 589, wavelength: 589 },
  },
  roentgen: {
    scientistId: 'roentgen',
    experimentId: 'bohr-quantum',
    customTitle: '伦琴 · 高能内壳层跃迁与短波 X 射线',
    focusNote: '切换跃迁终态至 n₁=1 高能短波紫外/X 射线级跃迁，感受高能光子。',
    params: { upperLevel: 6, lowerLevel: 1, temperature: 7500 },
  },

  // 量子光学与全息（8 位）
  planck: {
    scientistId: 'planck',
    experimentId: 'bohr-quantum',
    customTitle: '普朗克 · 黑体辐射量子化与维恩蓝移',
    focusNote: '点击右侧光谱屏调节黑体炉温度 T（2500~7500K），看峰值波长蓝移！',
    params: { upperLevel: 3, lowerLevel: 2, temperature: 6400 },
  },
  einstein: {
    scientistId: 'einstein',
    experimentId: 'einstein-photoelectric',
    customTitle: '爱因斯坦 · 1905 光量子与光电效应方程',
    focusNote: '直接点击 3D 金属阴极切换铯/钠/锌/铂靶材，点光束调波长验证门限！',
    params: { wavelength: 310, workFunction: 2.28, intensity: 75 },
  },
  bohr: {
    scientistId: 'bohr',
    experimentId: 'bohr-quantum',
    customTitle: '玻尔 · 1913 氢原子量子轨道跃迁台',
    focusNote: '直接点击 3D 电子轨道环切换 n₂ → n₁，发射红/青/蓝紫巴尔末谱线！',
    params: { upperLevel: 3, lowerLevel: 2, temperature: 5778 },
  },
  compton: {
    scientistId: 'compton',
    experimentId: 'einstein-photoelectric',
    customTitle: '康普顿 · 高能短波光子撞击电子动量实证',
    focusNote: '将波长推至 200nm 极短波高能光子，撞出高初动能反冲电子束。',
    params: { wavelength: 200, workFunction: 2.14, intensity: 95 },
  },
  'de-broglie': {
    scientistId: 'de-broglie',
    experimentId: 'double-slit',
    customTitle: '德布罗意 · 物质波与量子双缝相干衍射',
    focusNote: '波粒二象性普适于一切微观粒子，调节“波长”看物质波干涉条纹。',
    params: { wavelength: 420, slitSeparation: 0.36, screenDistance: 1.6 },
  },
  raman: {
    scientistId: 'raman',
    experimentId: 'bohr-quantum',
    customTitle: '拉曼 · 非弹性分子光散射指纹频移',
    focusNote: '跃迁能差对应分子振动能级指纹，点亮不同波长的特征散射光子。',
    params: { upperLevel: 5, lowerLevel: 2, temperature: 4800 },
  },
  zernike: {
    scientistId: 'zernike',
    experimentId: 'michelson-interferometer',
    customTitle: '泽尼克 · λ/4 相移干涉与相衬波前成像',
    focusNote: '将动镜微移 λ/4（约 147nm），让不可见的相位差转化为明暗对比！',
    params: { mirrorShift: 147, wavelength: 589 },
  },
  gabor: {
    scientistId: 'gabor',
    experimentId: 'michelson-interferometer',
    customTitle: '伽博 · 相干参考光全息波前记录与再现',
    focusNote: '通过两束高度相干的物光与参考光干涉锁存三维波前相位信息。',
    params: { mirrorShift: 633, wavelength: 633 },
  },

  // 激光、光纤、光镊与阿秒前沿（12 位）
  townes: {
    scientistId: 'townes',
    experimentId: 'ruby-laser',
    customTitle: '汤斯 · 受激辐射光学谐振腔起振理论',
    focusNote: '将泵浦精确推至 48% 刚过反转阈值，观测腔内净增益起振相变。',
    params: { pumpPower: 52, reflectivity: 95, wavelength: 633 },
  },
  maiman: {
    scientistId: 'maiman',
    experimentId: 'ruby-laser',
    customTitle: '梅曼 · 1960 世界首台红宝石激光谐振腔',
    focusNote: '点击 3D 红宝石氙灯调泵浦能量，点击输出镜调反射率 R 观察功率博弈！',
    params: { pumpPower: 78, reflectivity: 92, wavelength: 694 },
  },
  'wang-daheng': {
    scientistId: 'wang-daheng',
    experimentId: 'geometric-lens',
    customTitle: '王大珩 · 大型精密长焦光电经纬仪系统',
    focusNote: '以满孔径（100%）长焦光学物镜精准捕获远距高速目标影像。',
    params: { objectDistance: 54, focalLength: 26, aperture: 100 },
  },
  bloembergen: {
    scientistId: 'bloembergen',
    experimentId: 'ruby-laser',
    customTitle: '布隆伯根 · 非线性倍频 532nm 绿光激光',
    focusNote: '切至 532nm Nd:YAG 倍频绿光并拉高泵浦，体验强场非线性频率转换！',
    params: { pumpPower: 92, reflectivity: 88, wavelength: 532 },
  },
  glauber: {
    scientistId: 'glauber',
    experimentId: 'ruby-laser',
    customTitle: '格劳伯 · 激光高度量子相干态光场',
    focusNote: '对比阈下混沌热光（自发荧光）与阈上高度相干激光态的本质跃迁。',
    params: { pumpPower: 84, reflectivity: 94, wavelength: 633 },
  },
  kao: {
    scientistId: 'kao',
    experimentId: 'fiber-optic',
    customTitle: '高锟 · 1966 低损耗石英光纤全内反射',
    focusNote: '点击 3D 光纤纤芯调折射率 n₁/n₂，点击入射光束测漏光临界角！',
    params: { entryAngle: 18, coreIndex: 1.52, claddingIndex: 1.44 },
  },
  ashkin: {
    scientistId: 'ashkin',
    experimentId: 'optical-tweezers',
    customTitle: '阿什金 · 单光束激光光镊微粒捕获台',
    focusNote: '直接点击 3D 悬浮微粒拖动光阱焦点，点击物镜调激光捕获功率！',
    params: { trapOffset: 0.0, laserPower: 110, pulseDuration: 500 },
  },
  mourou: {
    scientistId: 'mourou',
    experimentId: 'optical-tweezers',
    customTitle: '莫鲁 · CPA 啁啾脉冲放大极端强光',
    focusNote: '拉满激光峰值功率（150mW）并压缩脉宽，感受拍瓦级超快光场！',
    params: { trapOffset: 0.4, laserPower: 150, pulseDuration: 150 },
  },
  strickland: {
    scientistId: 'strickland',
    experimentId: 'fiber-optic',
    customTitle: '斯特里克兰 · 光纤色散展宽 + CPA 脉冲放大',
    focusNote: '利用高折射差单模光纤先将超短脉冲安全展宽千倍，再放大压缩！',
    params: { entryAngle: 14, coreIndex: 1.58, claddingIndex: 1.46 },
  },
  lhuillier: {
    scientistId: 'lhuillier',
    experimentId: 'optical-tweezers',
    customTitle: '吕利耶 · 强场高次谐波（HHG）极紫外发射',
    focusNote: '强驱动激光轰击原子气体，压缩出 180 阿秒高次谐波脉冲能量包络。',
    params: { trapOffset: -0.6, laserPower: 140, pulseDuration: 180 },
  },
  agostini: {
    scientistId: 'agostini',
    experimentId: 'optical-tweezers',
    customTitle: '阿戈斯蒂尼 · 250 阿秒光脉冲串（RABBITT）',
    focusNote: '锁相合成 250 阿秒（2.5×10⁻¹⁶ 秒）超快极紫外脉冲光环。',
    params: { trapOffset: 0.0, laserPower: 120, pulseDuration: 250 },
  },
  krausz: {
    scientistId: 'krausz',
    experimentId: 'optical-tweezers',
    customTitle: '克劳斯 · 650 阿秒孤立光脉冲实时测控',
    focusNote: '观测 650 阿秒孤立单发闪光，定格原子内部电子跃迁的实时轨迹。',
    params: { trapOffset: 0.8, laserPower: 130, pulseDuration: 650 },
  },
};

export function getScientist3DLabProfile(scientistId: string): Scientist3DLabProfile {
  return SCIENTIST_3D_LAB_MAP[scientistId] ?? SCIENTIST_3D_LAB_MAP.newton;
}
