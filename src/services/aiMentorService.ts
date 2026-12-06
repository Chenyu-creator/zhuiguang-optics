import {
  LAB_EXPERIMENT_CONFIGS,
  ZHIHU_LAB_INSIGHTS,
  getDefaultLabParams,
  type LabExperimentId,
  type LabParamValues,
} from '../data/opticsLabPresets';
import { OPTICS_SCIENTISTS, getScientistDedicatedLab } from '../data/opticsScientists';

export interface AiMentorAction {
  type: 'switch_lab' | 'apply_params' | 'ab_compare';
  label: string;
  targetLabId?: LabExperimentId;
  params?: LabParamValues;
  compareParamsA?: LabParamValues;
  compareParamsB?: LabParamValues;
  description?: string;
}

export interface LiveZhihuReference {
  title: string;
  author: string;
  authorBadgeText?: string;
  upvotes?: number;
  takeaway: string;
  url?: string;
  channel?: 'zhihu_search' | 'global_search' | 'curated';
  authorityLevel?: string;
}

export interface AiMentorResponse {
  answer: string;
  reasoningContent?: string;
  actions: AiMentorAction[];
  zhihuReferences?: LiveZhihuReference[];
  relatedFormulas?: string[];
  sourceMode?: string;
}

export interface LiveZhihuInsightResponse {
  topic: string;
  sourceMode: string;
  consensus: string;
  references: LiveZhihuReference[];
}

/** Pre-computed domain question matchers for offline physical reasoning */
interface KnowledgeAnswer {
  keywords: string[];
  answer: string;
  targetLabId?: LabExperimentId;
  paramOverrides?: LabParamValues;
  actions?: AiMentorAction[];
  relatedFormulas?: string[];
}

const DOMAIN_KNOWLEDGE_BASE: KnowledgeAnswer[] = [
  {
    keywords: ['为什么', '彩虹', '红在外', '紫在内', '色散', '棱镜', '折射率'],
    answer: `**白光色散的物理本质是光学介质对不同频率光波的相速度响应具有频散特性。**

$$n(\\lambda) = A + \\frac{B}{\\lambda^2} + \\frac{C}{\\lambda^4}$$

- **折射率频散**：短波长紫光（~410 nm）折射率显著高于长波长红光（~650 nm），在斜面上偏转角更大。
- **非线性展开**：柯西公式色散率 $dn/d\\lambda \\propto -\\lambda^{-3}$ 使紫端光谱偏折与展开幅度显著大于红端。
- **全内反射边界**：当入射角过小或棱镜折射率过大时，光束将在第二折射面达到临界角 $\\theta_c = \\arcsin(1/n)$ 发生全内反射。`,
    targetLabId: 'newton-prism',
    paramOverrides: { incidentAngle: 50, refractiveIndex: 1.6, dispersion: 0.08 },
    actions: [
      {
        type: 'switch_lab',
        label: '在 3D 棱镜中观察色散光谱展开',
        targetLabId: 'newton-prism',
        params: { incidentAngle: 50, refractiveIndex: 1.6, dispersion: 0.08 },
      },
    ],
    relatedFormulas: ['n(\\lambda) = A + \\frac{B}{\\lambda^2} + \\frac{C}{\\lambda^4}', '\\sin\\theta_1 = n \\sin\\theta_2'],
  },
  {
    keywords: ['单光子', '干涉', '自己和自己', '双缝', '塌缩', '观察者', '条纹间距'],
    answer: `**杨氏双缝干涉的物理本质是单光子量子几率幅在空间拓扑路径上的自我叠加。**

$$\\begin{gathered} \\Delta x = \\frac{\\lambda L}{d} \\\\[3pt] I(y) = I_0 \\cos^2\\!\\left(\\frac{\\pi d y}{\\lambda L}\\right) \\end{gathered}$$

- **几率幅干涉**：单光子同时感知两条狭缝的几何边界条件，几率幅 $\\psi = \\psi_1 + \\psi_2$ 自相干涉，时间累积显现明暗条纹。
- **条纹间距反比**：条纹宽度 $\\Delta x$ 与波长 $\\lambda$、屏距 $L$ 成正比，与双缝间距 $d$ 成严格反比。
- **路径测量塌缩**：一旦在狭缝处尝试探测光子具体路径，波函数瞬间坍缩，干涉条纹立即完全消失。`,
    targetLabId: 'double-slit',
    paramOverrides: { wavelength: 532, slitSeparation: 0.22, screenDistance: 1.4 },
    actions: [
      {
        type: 'switch_lab',
        label: '调至极窄双缝观察高密干涉条纹',
        targetLabId: 'double-slit',
        params: { wavelength: 532, slitSeparation: 0.2, screenDistance: 1.4 },
      },
      {
        type: 'ab_compare',
        label: 'A/B 对比：绿光(532nm) vs 红光(650nm) 条纹间距',
        targetLabId: 'double-slit',
        compareParamsA: { wavelength: 532, slitSeparation: 0.25 },
        compareParamsB: { wavelength: 650, slitSeparation: 0.25 },
        description: '红光波长更长，明暗条纹间距明显变宽！',
      },
    ],
    relatedFormulas: ['\\Delta x = \\frac{\\lambda L}{d}', 'I(\\theta) = I_0 \\cos^2\\left(\\frac{\\pi d \\sin\\theta}{\\lambda}\\right)'],
  },
  {
    keywords: ['红光', '再亮', '不出电子', '逸出功', '截止电压', '光电效应', '爱因斯坦', '截止频率'],
    answer: `**光电效应宣告了光的能量以离散量子包的形式产生与吸收，打破了经典连续波动的假象。**

$$h\\nu = W_0 + E_k = W_0 + e U_s$$

- **截止频率阈值**：单光子能量 $h\\nu$ 若低于金属逸出功 $W_0$，无论光强多大、照射多久，均绝无电子溢出。
- **瞬时吸收逸出**：电子与单个光子发生一对一全能量碰撞吸收，电子跃出响应时间小于 $10^{-9}$ 秒。
- **遏止电压线性**：反向遏止电压 $U_s$ 仅取决于入射光频率 $\\nu$ 与逸出功 $W_0$，与入射光强严格无关。`,
    targetLabId: 'einstein-photoelectric',
    paramOverrides: { wavelength: 280, intensity: 85, stoppingVoltage: 2.1, workFunction: 2.22 },
    actions: [
      {
        type: 'switch_lab',
        label: '调至高能紫外波长(280nm)激发密集光电子',
        targetLabId: 'einstein-photoelectric',
        params: { wavelength: 280, intensity: 90, stoppingVoltage: 1.8 },
      },
      {
        type: 'ab_compare',
        label: 'A/B 对比：红光高强(650nm) vs 紫外微光(280nm)',
        targetLabId: 'einstein-photoelectric',
        compareParamsA: { wavelength: 650, intensity: 100 },
        compareParamsB: { wavelength: 280, intensity: 20 },
        description: '红光虽然光强100%但无电子产生；紫外虽然仅20%光强但持续喷涌光电子！',
      },
    ],
    relatedFormulas: ['h\\nu = W_0 + E_k = W_0 + \\frac{1}{2}m v_{max}^2', 'e U_s = h\\nu - W_0'],
  },
  {
    keywords: ['以太', '以太漂移', '迈克尔逊', '零漂移', '相对论', '光速不变', '动镜'],
    answer: `**迈克尔逊干涉仪通过分振幅正交双臂光程差，以光波长级精度探测微弱空间扰动并证伪了以太。**

$$\\begin{gathered} \\Delta L = 2\\Delta d \\cos\\theta \\\\[3pt] N = \\frac{2\\Delta d}{\\lambda} \\end{gathered}$$

- **零以太漂移**：地球公转未对两臂往返光程差造成任何条纹位移，奠定了狭义相对论光速不变原理。
- **等倾干涉圆环**：两正交反射镜形成等效空气薄膜，入射角相同的光束干涉构成同心明暗圆环。
- **亚波长灵敏度**：动镜位移 $\\lambda/2$ 即可驱动条纹吞吐一个周期，成为现代引力波探测器 LIGO 的原型。`,
    targetLabId: 'michelson-interferometer',
    paramOverrides: { mirrorShift: 500, wavelength: 632.8 },
    actions: [
      {
        type: 'switch_lab',
        label: '在 3D 迈克尔逊干涉仪中微移反射镜',
        targetLabId: 'michelson-interferometer',
        params: { mirrorShift: 600, wavelength: 632.8 },
      },
    ],
    relatedFormulas: ['\\Delta \\Phi = \\frac{4\\pi \\Delta L}{\\lambda}', 'c = \\frac{1}{\\sqrt{\\epsilon_0 \\mu_0}}'],
  },
  {
    keywords: ['弯曲', '全反射', '光纤', '损耗', '高锟', '临界角', '数值孔径'],
    answer: `**光纤通信基于光密介质纤芯与光疏介质包层交界面的无损全内反射机制。**

$$\\begin{gathered} \\sin\\theta_{\\max} = \\mathrm{NA} = \\sqrt{n_1^2 - n_2^2} \\\\[3pt] \\theta_c = \\arcsin\\!\\left(\\frac{n_2}{n_1}\\right) \\end{gathered}$$

- **全反射传导**：当入射角小于最大接收角 $\\theta_{\\max}$ 时，光线在芯包界面的入射角大于临界角 $\\theta_c$，能量 100% 局域在纤芯内。
- **界面渐逝场**：包层内存在指数衰减的非辐射渐逝波，包层厚度需数倍于波长以避免能量隧穿泄漏。
- **高锟低损突破**：揭示玻璃吸收主要来自过渡金属离子杂质，提纯后光纤损耗降至 0.2 dB/km，开创全球光纤互联。`,
    targetLabId: 'fiber-optic',
    paramOverrides: { coreIndex: 1.48, claddingIndex: 1.44, entryAngle: 12 },
    actions: [
      {
        type: 'switch_lab',
        label: '查看光纤内全内反射光路',
        targetLabId: 'fiber-optic',
        params: { coreIndex: 1.48, claddingIndex: 1.44, entryAngle: 10 },
      },
    ],
    relatedFormulas: ['\\theta_c = \\arcsin\\left(\\frac{n_2}{n_1}\\right)', 'NA = \\sqrt{n_1^2 - n_2^2}'],
  },
  {
    keywords: ['激光', '阈值', '反转', '红宝石', '粒子数', '谐振腔', '梅曼'],
    answer: `**红宝石激光器利用光学泵浦实现三能级粒子数反转，并在谐振腔内诱发雪崩式受激辐射放大。**

$$\\begin{gathered} \\Delta N = N_2 - N_1 > 0 \\\\[3pt] P_{\\mathrm{out}} = \\eta\\,(P_{\\mathrm{pump}} - P_{\\mathrm{th}})(1 - R_2) \\end{gathered}$$

- **粒子数反转**：高压氙灯强光泵浦使铬离子突破基态耗尽，在亚稳态形成高能级聚集，满足起振阈值条件。
- **受激辐射克隆**：入射光子诱发同频率、同相位、同偏振、同传播方向的受激光子成倍雪崩放大。
- **光学谐振选模**：平行反射镜多次往返形成纵横驻波模式，由输出半透镜射出单色性与方向性极佳的 694.3 nm 激光。`,
    targetLabId: 'ruby-laser',
    paramOverrides: { pumpPower: 85, reflectivity: 95, wavelength: 694 },
    actions: [
      {
        type: 'switch_lab',
        label: '开启红宝石强激光受激振荡',
        targetLabId: 'ruby-laser',
        params: { pumpPower: 90, reflectivity: 96 },
      },
    ],
    relatedFormulas: ['R_1 R_2 e^{2(g - \\alpha)L} = 1', 'h\\nu = E_2 - E_1 = 694.3\\text{ nm}'],
  },
  {
    keywords: ['牛顿环', '等厚', '暗斑', '半波损失', '白光', '香柏油', '平凸'],
    answer: `**牛顿环中心呈暗斑源于下表面空气→玻璃反射附加 $\\lambda/2$ 半波损失，暗环半径按 $\\sqrt{k}$ 严格内疏外密。**

$$\\begin{gathered} \\Delta = 2 n e(r) + \\frac{\\lambda}{2} \\\\[3pt] r_k = \\sqrt{\\frac{k R \\lambda}{n}} \\end{gathered}$$

- **中心暗斑**：中心接触处膜厚为 $0$，但半波损失使两反射光严格反相相消。
- **白光彩环**：开启白光模式后不同波长级次错开，呈现 4～6 级虹彩圆环并逐渐白化。
- **滴液收缩**：向空气隙滴入香柏油（$n=1.50$）后，所有牛顿环严格按 $1/\\sqrt{n}$ 向中心收缩。`,
    targetLabId: 'newtons-rings',
    paramOverrides: { isWhiteLight: 1, filmIndex: 1.0, curvatureRadius: 2.0, centralGap: 0 },
    actions: [
      {
        type: 'switch_lab',
        label: '开启白光模式 · 观测自然光虹彩牛顿环',
        targetLabId: 'newtons-rings',
        params: { isWhiteLight: 1, filmIndex: 1.0, curvatureRadius: 2.0, centralGap: 0 },
      },
      {
        type: 'ab_compare',
        label: 'A/B 对比：空气膜(n=1.00) vs 滴入香柏油(n=1.50)',
        targetLabId: 'newtons-rings',
        compareParamsA: { isWhiteLight: 0, wavelength: 589, filmIndex: 1.0 },
        compareParamsB: { isWhiteLight: 0, wavelength: 589, filmIndex: 1.5 },
      },
    ],
    relatedFormulas: ['r_k = \\sqrt{\\frac{k R \\lambda}{n}}'],
  },
  {
    keywords: ['肥皂', '泡泡', '黑膜', '牛顿黑膜', '薄膜干涉', '马兰戈尼', '重力排液', '随角异色'],
    answer: `**肥皂泡的流光溢彩源于纳米级水膜内外反射光的多波长干涉，破裂前顶部的「牛顿黑膜」是全波段相消奇观。**

$$\\begin{gathered} \\Delta = 2 n d\\cos\\theta_t + \\frac{\\lambda}{2} \\\\[3pt] R(\\lambda) = \\sin^2\\!\\left(\\frac{2\\pi n d\\cos\\theta_t}{\\lambda}\\right) \\end{gathered}$$

- **牛顿黑膜**：重力排液使顶部膜厚薄至 $d < 35\\,\\mathrm{nm}$ 时，$2nd \\to 0$，半波损失导致全可见光波段相消变黑。
- **随角异色**：360° 拖动旋转 3D 视角改变折射角 $\\theta_t$，球面光谱色带随之实时流转。
- **上薄下厚**：重力排液与马兰戈尼表面张力涡流共同塑造出鲜活的彩色干涉条带。`,
    targetLabId: 'soap-bubble',
    paramOverrides: { baseThickness: 22, gravityDrain: 65, soapIndex: 1.34, marangoniSpeed: 30 },
    actions: [
      {
        type: 'switch_lab',
        label: '调至 22 nm 极薄区 · 观测牛顿黑膜消光',
        targetLabId: 'soap-bubble',
        params: { baseThickness: 22, gravityDrain: 65, soapIndex: 1.34, marangoniSpeed: 30 },
      },
      {
        type: 'ab_compare',
        label: 'A/B 对比：彩虹膜(340nm) vs 牛顿黑膜(22nm)',
        targetLabId: 'soap-bubble',
        compareParamsA: { baseThickness: 340, gravityDrain: 55 },
        compareParamsB: { baseThickness: 22, gravityDrain: 65 },
      },
    ],
    relatedFormulas: ['\\Delta = 2 n d \\cos\\theta_t + \\frac{\\lambda}{2}'],
  },
  {
    keywords: ['显微镜', '阿贝', '衍射极限', '油镜', '物镜', '目镜', '离焦', '分辨率', '数值孔径'],
    answer: `**复式显微镜经物镜、目镜两级放大，但清晰分辨极限被光的波动衍射锁死在阿贝极限。**

$$\\begin{gathered} \\frac{1}{u_o} + \\frac{1}{v_o} = \\frac{1}{f_o} \\\\[3pt] d_{\\min} = \\frac{0.61\\lambda}{\\mathrm{NA}} \\end{gathered}$$

- **两级倒立放大**：短焦物镜成倒立放大实像，长焦目镜二次放大为倒立虚像。
- **阿贝极限瓶颈**：单纯拉高倍率只会导致“空放大”，必须增大物镜数值孔径 $\\mathrm{NA}$（如浸油镜 $1.25$）或缩短波长 $\\lambda$ 才能清晰分开微米双线。
- **真实调焦弥散**：微移载物台离开焦面时，像面形成弥散圆导致视野画面由锐利变模糊。`,
    targetLabId: 'compound-microscope',
    paramOverrides: { stageFocus: 0, objectiveMag: 100, numericalAperture: 1.25, wavelength: 420 },
    actions: [
      {
        type: 'switch_lab',
        label: '切换油镜 NA=1.25 + 蓝紫光 · 看清微米双线',
        targetLabId: 'compound-microscope',
        params: { stageFocus: 0, objectiveMag: 100, numericalAperture: 1.25, wavelength: 420 },
      },
      {
        type: 'ab_compare',
        label: 'A/B 对比：低 NA 干镜(0.25) vs 油镜(1.25)',
        targetLabId: 'compound-microscope',
        compareParamsA: { stageFocus: 0, objectiveMag: 40, numericalAperture: 0.25, wavelength: 550 },
        compareParamsB: { stageFocus: 0, objectiveMag: 100, numericalAperture: 1.25, wavelength: 420 },
      },
    ],
    relatedFormulas: ['d_{\\min} = \\frac{0.61\\lambda}{\\mathrm{NA}}'],
  },
];

/** Retrieve suggested high-curiosity questions for a given 3D optical lab (10-14 chars max each) */
export function getRecommendedQuestions(labId: LabExperimentId): string[] {
  switch (labId) {
    case 'newton-prism':
      return ['调大折射率看色散', '改变入射角看光谱', '棱镜出射面全反射'];
    case 'double-slit':
      return ['双缝间距如何影响条纹', '波长变化与条纹间距', '单光子如何与自己干涉'];
    case 'einstein-photoelectric':
      return ['红光再强为何不出电子', '调大波长看截止消光', '金属逸出功与遏止电压'];
    case 'michelson-interferometer':
      return ['微移动镜看条纹吞吐', '以太漂移为何严格为零', '两臂光程差与相位干涉'];
    case 'fiber-optic':
      return ['调大入射角看折射漏光', '纤芯包层折射率与全反射', '高锟如何降低光纤损耗'];
    case 'ruby-laser':
      return ['调高泵浦功率看激光激射', '阈值与三能级粒子数反转', '光学谐振腔如何受激雪崩'];
    case 'newtons-rings':
      return ['开启白光看自然光彩环', '滴入香柏油看圆环向心收缩', '为什么中心一定是暗斑'];
    case 'soap-bubble':
      return ['调薄膜厚看破裂前牛顿黑膜', '旋转视角看马兰戈尼随角异色', '重力排液为何上薄下厚'];
    case 'compound-microscope':
      return ['切换油镜看微米双线清晰分辨', '微调载物台物距体验离焦弥散', '阿贝衍射极限为何限制倍率'];
    default:
      return ['核心物理定律是什么', '如何调节出极致光效', '历史先驱贡献与原理'];
  }
}

/**
 * Intelligent AI Optics Mentor reasoning service.
 * Supports natural language queries, deep physics concept explanation,
 * Zhihu community thought experiments, and executable 3D lab actions.
 */
export async function queryAiMentor(
  question: string,
  currentLabId: LabExperimentId,
  currentParams: LabParamValues,
): Promise<AiMentorResponse> {
  const qClean = question.trim().toLowerCase();

  // Try calling live server-side Zhihu Open Platform + Zhida LLM API proxy
  try {
    const res = await fetch('/api/ai/explore', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        currentExperimentId: currentLabId,
        currentParams,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data && typeof data.answer === 'string' && data.answer.trim()) {
        const mappedActions: AiMentorAction[] = [];
        if (Array.isArray(data.actions)) {
          for (const act of data.actions) {
            if (!act || typeof act !== 'object') continue;
            if (act.type === 'set_lab' && act.experimentId) {
              mappedActions.push({
                type: 'switch_lab',
                label: String(act.label || '在 3D 实验台中验证'),
                targetLabId: act.experimentId as LabExperimentId,
                params: act.params as LabParamValues | undefined,
                description: act.description ? String(act.description) : undefined,
              });
            } else if (act.type === 'contrast_lab' && act.experimentId && act.stepA && act.stepB) {
              mappedActions.push({
                type: 'ab_compare',
                label: String(act.label || 'A/B 参数对照验证'),
                targetLabId: act.experimentId as LabExperimentId,
                compareParamsA: act.stepA.params as LabParamValues,
                compareParamsB: act.stepB.params as LabParamValues,
                description: `${act.stepA.label || '对照组 A'} vs ${act.stepB.label || '对照组 B'}`,
              });
            } else if (act.type === 'switch_lab' || act.type === 'apply_params' || act.type === 'ab_compare') {
              mappedActions.push(act as AiMentorAction);
            }
          }
        }

        const rawRefs = Array.isArray(data.zhihuRefs)
          ? data.zhihuRefs
          : Array.isArray(data.zhihuReferences)
            ? data.zhihuReferences
            : [];
        const zhihuReferences: LiveZhihuReference[] = rawRefs
          .slice(0, 4)
          .map((r: Record<string, unknown>) => ({
            title: String(r.title || ''),
            author: String(r.author || '知乎答主'),
            authorBadgeText: r.authorBadgeText ? String(r.authorBadgeText) : undefined,
            upvotes: typeof r.voteCount === 'number' ? r.voteCount : typeof r.upvotes === 'number' ? r.upvotes : undefined,
            takeaway: String(r.excerpt || r.takeaway || ''),
            url: r.url ? String(r.url) : undefined,
            channel: (r.channel as LiveZhihuReference['channel']) || undefined,
            authorityLevel: r.authorityLevel ? String(r.authorityLevel) : undefined,
          }))
          .filter((r: LiveZhihuReference) => Boolean(r.title));

        return {
          answer: data.answer,
          reasoningContent: typeof data.reasoningContent === 'string' ? data.reasoningContent : undefined,
          actions: mappedActions,
          zhihuReferences: zhihuReferences.length > 0 ? zhihuReferences : undefined,
          sourceMode: typeof data.sourceMode === 'string' ? data.sourceMode : 'zhihu-live',
        };
      }
    }
  } catch {
    // Graceful offline fallback to client-side domain physical engine
  }

  // 1. Check domain knowledge base keywords
  let bestMatch: KnowledgeAnswer | null = null;
  let maxScore = 0;

  for (const item of DOMAIN_KNOWLEDGE_BASE) {
    let score = 0;
    for (const kw of item.keywords) {
      if (qClean.includes(kw.toLowerCase())) score += 2;
    }
    if (item.targetLabId === currentLabId) score += 1;
    if (score > maxScore) {
      maxScore = score;
      bestMatch = item;
    }
  }

  const currentCfg = LAB_EXPERIMENT_CONFIGS[currentLabId];
  const zhihuData = ZHIHU_LAB_INSIGHTS[currentLabId];

  if (bestMatch && maxScore >= 2) {
    return {
      answer: bestMatch.answer,
      actions: bestMatch.actions ?? [
        {
          type: 'apply_params',
          label: '一键应用推荐探索参数',
          targetLabId: bestMatch.targetLabId ?? currentLabId,
          params: bestMatch.paramOverrides ?? currentParams,
        },
      ],
      zhihuReferences: zhihuData
        ? [
            {
              title: zhihuData.question,
              author: zhihuData.author,
              upvotes: parseInt(zhihuData.voteCount) || 12000,
              takeaway: zhihuData.highVoteAnswer.slice(0, 85) + '...',
            },
          ]
        : undefined,
      relatedFormulas: bestMatch.relatedFormulas ?? [currentCfg.latexFormula],
    };
  }

  // 2. Default contextual mentor reply for the current lab
  const currentScientists = OPTICS_SCIENTISTS.filter((s) => {
    const lab = getScientistDedicatedLab(s);
    return lab.labId === currentLabId;
  });
  const scientistNames = currentScientists.map((s) => s.name).slice(0, 3).join('、');

  return {
    answer: `**在「${currentCfg.title}」中，物理核心机理严格受控于基本光学方程。**

$$${currentCfg.latexFormula}$$

- **历史先驱**：${scientistNames || '近代物理先驱'} 曾在此领域做出里程碑式的重大奠基贡献。
- **物理机理**：${currentCfg.summary}
- **交互指引**：可随时 360° 旋转观察 3D 光路，或直接点击场景中的核心光学器件快速直调参数。`,
    actions: [
      {
        type: 'apply_params',
        label: '恢复当前实验标准物理预设',
        targetLabId: currentLabId,
        params: getDefaultLabParams(currentLabId),
      },
    ],
    zhihuReferences: zhihuData
      ? [
          {
            title: zhihuData.question,
            author: zhihuData.author,
            upvotes: parseInt(zhihuData.voteCount) || 12000,
            takeaway: zhihuData.misconceptions[0]?.reality || zhihuData.headline,
          },
        ]
      : undefined,
    relatedFormulas: [currentCfg.latexFormula],
  };
}

/**
 * 调用后端知乎开放平台（知乎站内搜索 + 全网权威检索）实时拉取当前实验的知乎高赞问答与可溯源 UTM 链接
 */
export async function fetchLiveZhihuInsights(
  experimentId: LabExperimentId,
  topic: string,
  scientistName?: string,
): Promise<LiveZhihuInsightResponse | null> {
  try {
    const res = await fetch('/api/zhihu/insights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        topic,
        experimentId,
        scientistName,
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data || !Array.isArray(data.references)) return null;
    return {
      topic: String(data.topic || topic),
      sourceMode: String(data.sourceMode || 'curated-fallback'),
      consensus: String(data.consensus || ''),
      references: data.references.slice(0, 5).map((r: Record<string, unknown>) => ({
        title: String(r.title || ''),
        author: String(r.author || '知乎答主'),
        authorBadgeText: r.authorBadgeText ? String(r.authorBadgeText) : undefined,
        upvotes: typeof r.voteCount === 'number' ? r.voteCount : undefined,
        takeaway: String(r.excerpt || ''),
        url: r.url ? String(r.url) : undefined,
        channel: (r.channel as LiveZhihuReference['channel']) || undefined,
        authorityLevel: r.authorityLevel ? String(r.authorityLevel) : undefined,
      })),
    };
  } catch {
    return null;
  }
}
