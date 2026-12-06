import { GoogleGenAI } from '@google/genai';
import {
  OPTICS_LAB_PRESETS,
  computeLabMetrics,
  getDefaultLabParams,
  getLabPreset,
  type LabExperimentId,
  type LabParamValues,
} from '../src/data/opticsLabPresets';
import {
  OPTICS_SCIENTISTS,
  getScientistById,
} from '../src/data/opticsScientists';
import type {
  AiExploreAction,
  AiExploreRequest,
  AiExploreResponse,
  BackendHealthStatus,
  EngineSourceMode,
  LearningPathResult,
  PhysicsCardSnapshot,
  ZhihuReferenceItem,
} from '../src/types/aiExplore';
import {
  CURATED_LAB_INSIGHTS,
  CURATED_LEARNING_PATHS,
} from './curatedOpticsKnowledge';
import {
  askZhihuZhida,
  getZhihuConfig,
  searchCombinedZhihuAndGlobal,
} from './zhihuClient';

const VALID_EXPERIMENT_IDS = new Set<LabExperimentId>(
  OPTICS_LAB_PRESETS.map((p) => p.id),
);

const VALID_SCIENTIST_IDS = new Set<string>(OPTICS_SCIENTISTS.map((s) => s.id));

export function getAiHealthStatus(): BackendHealthStatus {
  const geminiKey = (process.env.GEMINI_API_KEY || '').trim();
  const geminiModel = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const zhihu = getZhihuConfig();
  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
  const openaiBase = (process.env.OPENAI_BASE_URL || '').trim();

  let activeMode: EngineSourceMode = 'curated-fallback';
  if (geminiKey && zhihu.configured) {
    activeMode = 'gemini+zhihu';
  } else if (geminiKey) {
    activeMode = 'gemini-live';
  } else if (zhihu.configured) {
    activeMode = 'zhihu-live';
  } else if (openaiKey && openaiBase) {
    activeMode = 'openai-live';
  }

  return {
    ok: true,
    project: '追光 · AI 光学探索与知乎思辨实验室',
    geminiConfigured: Boolean(geminiKey),
    zhihuConfigured: zhihu.configured,
    openaiConfigured: Boolean(openaiKey && openaiBase),
    activeMode,
    geminiModel,
    zhihuModel: zhihu.model,
  };
}

/** 严格约束并清洗 AI 输出的实验参数，确保在物理边界内且光纤满足 n2 < n1 */
function sanitizeLabParams(
  experimentId: LabExperimentId,
  raw: Record<string, unknown> | undefined,
): LabParamValues {
  const preset = getLabPreset(experimentId);
  const out = getDefaultLabParams(experimentId);
  if (raw && typeof raw === 'object') {
    for (const def of preset.params) {
      const val = Number(raw[def.key]);
      if (Number.isFinite(val)) {
        const clamped = Math.min(def.max, Math.max(def.min, val));
        out[def.key] = Number(clamped.toFixed(def.decimals ?? 2));
      }
    }
  }
  if (experimentId === 'fiber-optic') {
    const core = out.coreIndex ?? 1.52;
    const maxClad = Number((core - 0.02).toFixed(2));
    if ((out.claddingIndex ?? 1.44) > maxClad) {
      out.claddingIndex = Math.max(1.2, maxClad);
    }
  }
  return out;
}

function sanitizeActions(rawActions: unknown): AiExploreAction[] {
  if (!Array.isArray(rawActions)) return [];
  const out: AiExploreAction[] = [];

  for (const item of rawActions) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const type = String(obj.type || '');

    if (type === 'set_lab') {
      const expId = String(obj.experimentId || '') as LabExperimentId;
      if (!VALID_EXPERIMENT_IDS.has(expId)) continue;
      const preset = getLabPreset(expId);
      out.push({
        type: 'set_lab',
        experimentId: expId,
        params: sanitizeLabParams(expId, obj.params as Record<string, unknown>),
        label: String(obj.label || `应用至「${preset.shortTitle}」实验台`).slice(0, 48),
        description: obj.description ? String(obj.description).slice(0, 120) : undefined,
      });
    } else if (type === 'contrast_lab') {
      const expId = String(obj.experimentId || '') as LabExperimentId;
      if (!VALID_EXPERIMENT_IDS.has(expId)) continue;
      const stepA = obj.stepA as Record<string, unknown> | undefined;
      const stepB = obj.stepB as Record<string, unknown> | undefined;
      if (!stepA || !stepB) continue;
      out.push({
        type: 'contrast_lab',
        experimentId: expId,
        label: String(obj.label || 'A/B 对比实验演示').slice(0, 48),
        stepA: {
          label: String(stepA.label || '对照组 A').slice(0, 32),
          params: sanitizeLabParams(expId, stepA.params as Record<string, unknown>),
        },
        stepB: {
          label: String(stepB.label || '对照组 B').slice(0, 32),
          params: sanitizeLabParams(expId, stepB.params as Record<string, unknown>),
        },
      });
    } else if (type === 'focus_scientist') {
      const sciId = String(obj.scientistId || '');
      if (!VALID_SCIENTIST_IDS.has(sciId)) continue;
      const sci = getScientistById(sciId);
      out.push({
        type: 'focus_scientist',
        scientistId: sciId,
        label: String(obj.label || `聚焦科学家：${sci?.name || sciId}`).slice(0, 40),
      });
    }
    if (out.length >= 3) break;
  }

  return out;
}

function buildLabSchemaPrompt(): string {
  const labLines = OPTICS_LAB_PRESETS.map((p) => {
    const paramDesc = p.params
      .map(
        (d) =>
          `${d.key}(${d.label}, 范围 ${d.min}~${d.max}${d.unit ? ' ' + d.unit : ''}, 默认 ${d.defaultValue})`,
      )
      .join('；');
    return `- experimentId="${p.id}"（${p.title}，科学家=${p.scientistId}/${p.scientistName}）：${paramDesc}`;
  }).join('\n');

  const topScientists = OPTICS_SCIENTISTS.slice(0, 30)
    .map((s) => `${s.id}(${s.name})`)
    .join('、');

  return `
你现在是「追光（OpticsAsk）」的 AI 光学探索导师，参加知乎黑客松 S3「AI × 知识与探索」赛道。
你的特长是：不仅用严谨、直观、知乎硬核科普风格回答物理与光学问题，更能**直接操控 3D 光学实验台参数**，让用户“提问即实验、所问即所见”。

当前系统内置 6 组可实时操控的 3D 光学实验台：
${labLines}

常见科学家 scientistId（可按需引用）：${topScientists}（还有 kao(高锟)、maiman(西奥多·梅曼)、einstein(阿尔伯特·爱因斯坦)、michelson(阿尔伯特·迈克尔逊)、maxwell(詹姆斯·克拉克·麦克斯韦)、young(托马斯·杨)、newton(艾萨克·牛顿) 等）。

请严格返回如下 JSON 格式（不要输出 Markdown 代码块标记外的任何多余文本）：
{
  "answer": "凝练、舒展、极易阅读的中文解析（严格控制在 110~200 字以内！结构为：1 句直觉结论 + 1 行独立 $$...$$ 核心方程 + 2 条简短要点，每条用 **小标题** 开头且不超过 45 字，所有符号与带单位数值用规范 LaTeX $...$ 书写，切忌大段密密麻麻堆字）",
  "actions": [
    {
      "type": "set_lab",
      "experimentId": "上述6个之一",
      "params": { "参数key": 数值 },
      "label": "简短动作按钮文案（如：切至光电效应 · 280nm 紫外触发）",
      "description": "一句话说明调参后能在3D场景中观察到什么现象"
    },
    {
      "type": "contrast_lab",
      "experimentId": "上述6个之一",
      "label": "A/B 对比实验标题（如：红光零发射 vs 紫外强逸出）",
      "stepA": { "label": "状态A标签", "params": { "参数key": 数值 } },
      "stepB": { "label": "状态B标签", "params": { "参数key": 数值 } }
    },
    {
      "type": "focus_scientist",
      "scientistId": "对应科学家id",
      "label": "聚焦星轨：科学家名"
    }
  ],
  "followUps": ["延伸追问1（18字内）", "延伸追问2（18字内）", "延伸追问3（18字内）"]
}

约束：
1. 只要问题涉及上述 6 组实验中的任何原理、现象或现代应用，**务必至少包含 1 个 set_lab 或 contrast_lab 动作**，把抽象概念落地为可视化调参演示。
2. 所有参数值必须严格位于上述 min~max 范围内；光纤实验必须保证 claddingIndex <= coreIndex - 0.02。
3. 不要编造虚假物理定律或不存在的实验 ID。
`.trim();
}

function tryParseJson<T>(raw: string): T | null {
  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as T;
  } catch {
    return null;
  }
}

function summarizeFirstLabAction(actions: AiExploreAction[]): {
  summary?: string;
  card?: PhysicsCardSnapshot;
} {
  for (const act of actions) {
    if (act.type === 'set_lab') {
      const preset = getLabPreset(act.experimentId);
      const res = computeLabMetrics(act.experimentId, act.params);
      const metricStr = res.metrics
        .map((m) => `${m.label}: ${m.value}${m.unit ? ' ' + m.unit : ''}`)
        .join(' ｜ ');
      return {
        summary: `【${preset.shortTitle} 实时解算】${res.statusText}（${metricStr}）`,
        card: {
          experimentTitle: preset.shortTitle,
          statusKind: res.statusKind,
          statusText: res.statusText,
          metrics: res.metrics,
        },
      };
    }
    if (act.type === 'contrast_lab') {
      const preset = getLabPreset(act.experimentId);
      const resA = computeLabMetrics(act.experimentId, act.stepA.params);
      const resB = computeLabMetrics(act.experimentId, act.stepB.params);
      return {
        summary: `【${preset.shortTitle} 对比推演】A(${act.stepA.label})：${resA.statusText} → B(${act.stepB.label})：${resB.statusText}`,
        card: {
          experimentTitle: `${preset.shortTitle} · 对比基准`,
          statusKind: resB.statusKind,
          statusText: resB.statusText,
          metrics: resB.metrics,
        },
      };
    }
  }
  return {};
}

/** 识别问题对应的最相关实验（供知乎搜索词增强与无密钥兜底引擎使用） */
function inferRelatedExperiment(
  question: string,
  fallbackId?: LabExperimentId,
): LabExperimentId {
  const q = question.toLowerCase();
  if (/牛顿环|等厚|平凸|香柏油|半波损失|暗斑/.test(q)) {
    return 'newtons-rings';
  }
  if (/肥皂|泡泡|黑膜|薄膜干涉|马兰戈尼|随角异色|结构色/.test(q)) {
    return 'soap-bubble';
  }
  if (/显微镜|物镜|目镜|阿贝|衍射极限|油镜|离焦|细胞|放大倍率|数值孔径.*显微/.test(q)) {
    return 'compound-microscope';
  }
  if (/光电|截止|逸出功|光子|爱因斯坦|金属|电子|紫外|光伏|cmos/.test(q)) {
    return 'einstein-photoelectric';
  }
  if (/双缝|干涉|衍射|光刻|坍缩|擦除|波粒|托马斯|条纹|缝距/.test(q)) {
    return 'double-slit';
  }
  if (/光纤|全反射|全内反射|临界角|数值孔径|高锟|倏逝|漏光|宽带|通信/.test(q)) {
    return 'fiber-optic';
  }
  if (/激光|谐振腔|反转|阈值|受激辐射|红宝石|梅曼|泵浦|反射率/.test(q)) {
    return 'ruby-laser';
  }
  if (/迈克尔逊|以太|引力波|ligo|等倾|补偿板|光程差|相对论/.test(q)) {
    return 'michelson-interferometer';
  }
  if (/棱镜|色散|彩虹|折射|牛顿|光谱|紫光|红光|柯西|色差/.test(q)) {
    return 'newton-prism';
  }
  return fallbackId ?? 'double-slit';
}

/** 高水准本地物理推理兜底引擎：即使未填任何 API Key，也能精准计算物理量并联动 3D 实验台 */
function buildCuratedExploreFallback(
  req: AiExploreRequest,
  zhihuRefs: ZhihuReferenceItem[],
): AiExploreResponse {
  const expId = inferRelatedExperiment(req.question, req.currentExperimentId);
  const preset = getLabPreset(expId);
  const curatedInsight = CURATED_LAB_INSIGHTS[expId];
  const refs = zhihuRefs.length > 0 ? zhihuRefs : curatedInsight.references;

  switch (expId) {
    case 'einstein-photoelectric': {
      const paramsA = { wavelength: 620, workFunction: 2.28, intensity: 100 };
      const paramsB = { wavelength: 280, workFunction: 2.28, intensity: 70 };
      const actions: AiExploreAction[] = [
        {
          type: 'set_lab',
          experimentId: expId,
          params: paramsB,
          label: '切至光电效应 · 280nm 紫外击出光电子',
          description: '单光子能量 4.43 eV 远超钠金属 2.28 eV 逸出功，微安表立即起跳',
        },
        {
          type: 'contrast_lab',
          experimentId: expId,
          label: '对比实验：满功率红光零发射 vs 紫外强逸出',
          stepA: { label: '620nm 红光 · 100%光强', params: paramsA },
          stepB: { label: '280nm 紫外 · 70%光强', params: paramsB },
        },
        {
          type: 'focus_scientist',
          scientistId: 'einstein',
          label: '聚焦星轨：阿尔伯特·爱因斯坦',
        },
      ];
      const phys = summarizeFirstLabAction(actions);
      return {
        answer: `光电效应的本质是 **单光子能量门限**，而不是光强累加：\n\n$$E_{k,\\max} = \\frac{hc}{\\lambda} - W_0$$\n\n1. **红光再亮也零发射**：钠的逸出功 $W_0 = 2.28\\ \\mathrm{eV}$（截止波长 $\\lambda_0 = 544\\ \\mathrm{nm}$），$620\\ \\mathrm{nm}$ 红光单光子仅 $2.00\\ \\mathrm{eV}$，光强拉满仍无法击出电子。\n2. **紫外瞬间击穿门限**：已同步将 3D 实验台切至 $280\\ \\mathrm{nm}$ 紫外光（$E = 4.43\\ \\mathrm{eV}$），光电子立即以 $E_{k,\\max} = 2.15\\ \\mathrm{eV}$ 逸出。点下方 **A/B 对比** 一键看突变！`,
        actions,
        zhihuRefs: refs,
        followUps: [
          '换用铂金属后 280nm 还能打出电子吗？',
          '增大光强究竟改变电流还是初动能？',
          '半经典理论和光电效应的知乎争议？',
        ],
        sourceMode: zhihuRefs.length > 0 ? 'zhihu-live' : 'curated-fallback',
        physicsSummary: phys.summary,
        physicsCard: phys.card,
      };
    }

    case 'double-slit': {
      const paramsA = { wavelength: 650, slitSeparation: 0.24, screenDistance: 1.8 };
      const paramsB = { wavelength: 430, slitSeparation: 0.55, screenDistance: 1.8 };
      const mA = computeLabMetrics(expId, paramsA);
      const actions: AiExploreAction[] = [
        {
          type: 'set_lab',
          experimentId: expId,
          params: paramsA,
          label: '切至双缝干涉 · 650nm 宽条纹',
          description: '长波红光配窄缝距 d=0.24mm，高对比展开明暗条纹',
        },
        {
          type: 'contrast_lab',
          experimentId: expId,
          label: '对比实验：红光窄缝 vs 蓝紫宽缝',
          stepA: { label: '650nm · d=0.24mm', params: paramsA },
          stepB: { label: '430nm · d=0.55mm', params: paramsB },
        },
        {
          type: 'focus_scientist',
          scientistId: 'young',
          label: '聚焦星轨：托马斯·杨',
        },
      ];
      const phys = summarizeFirstLabAction(actions);
      return {
        answer: `双缝干涉由 **相干叠加** 与 **单缝衍射包络** 共同雕刻出空间明暗条纹：\n\n$$\\Delta x = \\frac{\\lambda L}{d}$$\n\n1. **波长越长、缝越窄，条纹越宽**：已将 3D 实验台设为 $\\lambda = 650\\ \\mathrm{nm}$、$d = 0.24\\ \\mathrm{mm}$，当前条纹间距达到 **$\\Delta x = ${mA.metrics[0]?.value}\\ \\mathrm{mm}$**。\n2. **纠偏“意识坍缩”误区**：条纹消失与人类意识无关，本质是路径信息（Which-way）与探测器纠缠引发退相干。`,
        actions,
        zhihuRefs: refs,
        followUps: [
          '这和 EUV 13.5nm 光刻机有什么关系？',
          '量子擦除真的能改变过去吗？',
          '把缝距 d 调大，条纹变密还是变疏？',
        ],
        sourceMode: zhihuRefs.length > 0 ? 'zhihu-live' : 'curated-fallback',
        physicsSummary: phys.summary,
        physicsCard: phys.card,
      };
    }

    case 'fiber-optic': {
      const paramsSafe = { entryAngle: 18, coreIndex: 1.54, claddingIndex: 1.44 };
      const paramsLeak = { entryAngle: 46, coreIndex: 1.54, claddingIndex: 1.44 };
      const actions: AiExploreAction[] = [
        {
          type: 'set_lab',
          experimentId: expId,
          params: paramsSafe,
          label: '切至光纤实验台 · 全内反射导光',
          description: '18° 端面入射满足临界角判据，光束在纤芯内连续反射',
        },
        {
          type: 'contrast_lab',
          experimentId: expId,
          label: '对比实验：安全全反射 vs 大角度漏光',
          stepA: { label: '18° · 稳定全反射', params: paramsSafe },
          stepB: { label: '46° · 包层漏光', params: paramsLeak },
        },
        {
          type: 'focus_scientist',
          scientistId: 'kao',
          label: '聚焦星轨：高锟',
        },
      ];
      const phys = summarizeFirstLabAction(actions);
      return {
        answer: `光纤之所以能把光“锁”在发丝粗细的玻璃中，全靠 **全内反射临界角约束**：\n\n$$\\theta_c = \\arcsin\\!\\left(\\frac{n_2}{n_1}\\right), \\qquad \\mathrm{NA} = \\sqrt{n_1^2 - n_2^2}$$\n\n1. **安全导光窗口**：端面入射角不超过最大接收半角 $\\theta_{\\max}$ 时，光线在芯-包层界面连续全反射。\n2. **过度弯折为何断网**：点下方 **对照组 B（$46^\\circ$）**，入射角跌破 $\\theta_c$，光束瞬间击穿包层漏出！`,
        actions,
        zhihuRefs: refs,
        followUps: [
          '包层里的倏逝波携带能量吗？',
          '光在光纤里跑得有真空那么快吗？',
          '高锟 1966 年的论文突破了什么偏见？',
        ],
        sourceMode: zhihuRefs.length > 0 ? 'zhihu-live' : 'curated-fallback',
        physicsSummary: phys.summary,
        physicsCard: phys.card,
      };
    }

    case 'ruby-laser': {
      const paramsBelow = { pumpPower: 32, reflectivity: 92, wavelength: 694 };
      const paramsAbove = { pumpPower: 82, reflectivity: 92, wavelength: 694 };
      const actions: AiExploreAction[] = [
        {
          type: 'set_lab',
          experimentId: expId,
          params: paramsAbove,
          label: '切至红宝石激光 · 82% 泵浦起振',
          description: '跨过 45% 反转阈值，受激辐射雪崩射出 694nm 激光',
        },
        {
          type: 'contrast_lab',
          experimentId: expId,
          label: '对比实验：阈下荧光 vs 激光雪崩',
          stepA: { label: '32% · 未达阈值', params: paramsBelow },
          stepB: { label: '82% · 强激光输出', params: paramsAbove },
        },
        {
          type: 'focus_scientist',
          scientistId: 'maiman',
          label: '聚焦星轨：西奥多·梅曼',
        },
      ];
      const phys = summarizeFirstLabAction(actions);
      return {
        answer: `激光诞生不是靠“滤出纯色”，而是靠 **粒子数反转** 触发受激辐射雪崩：\n\n$$G_{\\text{net}} = R_1 R_2\\, e^{2gL} > 1$$\n\n1. **$45\\%$ 反转起振门槛**：泵浦低于阈值仅发暗淡荧光；已为你调至 $82\\%$，腔内受激放大射出准直 $694\\ \\mathrm{nm}$ 红光。\n2. **反射率 $R$ 并非越高越好**：把右侧 $R$ 拉到 $99\\%$，透射率 $T = 1 - R$ 趋近于零，外部输出功率反而骤降！`,
        actions,
        zhihuRefs: refs,
        followUps: [
          '为什么二能级系统不可能产生激光？',
          '红宝石 694nm 和绿光 532nm 有何区别？',
          '把输出镜反射率调到 99% 会发生什么？',
        ],
        sourceMode: zhihuRefs.length > 0 ? 'zhihu-live' : 'curated-fallback',
        physicsSummary: phys.summary,
        physicsCard: phys.card,
      };
    }

    case 'michelson-interferometer': {
      const paramsA = { mirrorShift: 295, wavelength: 589 };
      const paramsB = { mirrorShift: 1178, wavelength: 589 };
      const actions: AiExploreAction[] = [
        {
          type: 'set_lab',
          experimentId: expId,
          params: paramsB,
          label: '切至迈克尔逊干涉仪 · Δd=1178nm',
          description: '动镜移动 2 个钠黄光波长，屏心精确吞吐 4 圈等倾环',
        },
        {
          type: 'contrast_lab',
          experimentId: expId,
          label: '对比实验：1 环位移 vs 4 环位移',
          stepA: { label: 'Δd=295nm (1 环)', params: paramsA },
          stepB: { label: 'Δd=1178nm (4 环)', params: paramsB },
        },
        {
          type: 'focus_scientist',
          scientistId: 'michelson',
          label: '聚焦星轨：阿尔伯特·迈克尔逊',
        },
      ];
      const phys = summarizeFirstLabAction(actions);
      return {
        answer: `迈克尔逊干涉仪用 **光波长作刻度**，赋予人类亚纳米级精密测距能力：\n\n$$\\Delta L = 2\\Delta d, \\qquad N = \\frac{2\\Delta d}{\\lambda}$$\n\n1. **半波长一圈条纹**：动镜臂走往返光程，动镜每移动 $\\lambda/2$，屏心即吞吐整整 $1$ 圈等倾干涉环。\n2. **从否定以太到 LIGO**：1887 年它催生了狭义相对论；百年后放大至 $4\\ \\mathrm{km}$ 双臂，直接听见了双黑洞并合引力波。`,
        actions,
        zhihuRefs: refs,
        followUps: [
          'LIGO 测引力波时波长也被拉伸了吗？',
          '如果不装平行补偿板会发生什么？',
          '换用短波蓝紫光，测距灵敏度怎么变？',
        ],
        sourceMode: zhihuRefs.length > 0 ? 'zhihu-live' : 'curated-fallback',
        physicsSummary: phys.summary,
        physicsCard: phys.card,
      };
    }

    case 'newtons-rings': {
      const paramsAir = { wavelength: 589, isWhiteLight: 0, curvatureRadius: 2.0, filmIndex: 1.0, centralGap: 0 };
      const paramsOil = { wavelength: 589, isWhiteLight: 0, curvatureRadius: 2.0, filmIndex: 1.5, centralGap: 0 };
      const paramsWhite = { wavelength: 589, isWhiteLight: 1, curvatureRadius: 2.0, filmIndex: 1.0, centralGap: 0 };
      const actions: AiExploreAction[] = [
        {
          type: 'set_lab',
          experimentId: 'newtons-rings',
          params: paramsWhite,
          label: '开启白光模式 · 观察自然光虹彩牛顿环',
          description: '中心保持零级黑斑，外围呈现多级彩色虹环并逐渐白化',
        },
        {
          type: 'contrast_lab',
          experimentId: 'newtons-rings',
          label: 'A/B 对比：空气膜(n=1.00) vs 香柏油(n=1.50)',
          stepA: { label: '空气膜 n=1.00', params: paramsAir },
          stepB: { label: '滴入油膜 n=1.50（环收缩）', params: paramsOil },
        },
      ];
      const phys = summarizeFirstLabAction(actions);
      return {
        answer: `**牛顿环中心呈暗斑源于空气-玻璃界面的 $\\lambda/2$ 半波损失，环径按 $\\sqrt{k}$ 严格内疏外密。**\n\n$$\\begin{gathered} \\Delta = 2 n e(r) + \\frac{\\lambda}{2} \\\\[3pt] r_k = \\sqrt{\\frac{k R \\lambda}{n}} \\end{gathered}$$\n\n- **中心暗斑**：接触点厚度为 $0$，但底板反射附加 $\\lambda/2$ 半波损失，两反射光严格反相相消。\n- **滴液收缩**：向空气隙滴入折射率 $n=1.50$ 的香柏油后，所有暗环半径精确缩小为 $1/\\sqrt{n}$。`,
        actions,
        zhihuRefs: refs,
        followUps: ['开启白光看自然光彩环', '抬升中心间隙圆环会扩张还是收缩？', '工业上如何用牛顿环检测纳米级面形误差？'],
        sourceMode: zhihuRefs.length > 0 ? 'zhihu-live' : 'curated-fallback',
        physicsSummary: phys.summary,
        physicsCard: phys.card,
      };
    }

    case 'soap-bubble': {
      const paramsRainbow = { baseThickness: 340, gravityDrain: 55, soapIndex: 1.34, marangoniSpeed: 40 };
      const paramsBlack = { baseThickness: 22, gravityDrain: 65, soapIndex: 1.34, marangoniSpeed: 30 };
      const actions: AiExploreAction[] = [
        {
          type: 'set_lab',
          experimentId: 'soap-bubble',
          params: paramsBlack,
          label: '切至 22 nm 极薄区 · 观察破裂前牛顿黑膜',
          description: '顶部膜厚远小于可见光波长，因半波损失产生全波段相消消光',
        },
        {
          type: 'contrast_lab',
          experimentId: 'soap-bubble',
          label: 'A/B 对比：经典彩虹膜(340nm) vs 牛顿黑膜(22nm)',
          stepA: { label: '340 nm 彩虹干涉', params: paramsRainbow },
          stepB: { label: '22 nm 牛顿黑膜', params: paramsBlack },
        },
      ];
      const phys = summarizeFirstLabAction(actions);
      return {
        answer: `**肥皂泡绚丽流彩是纳米薄膜结构色干涉，破裂前的「牛顿黑膜」正是全波段相消的直接证据。**\n\n$$\\begin{gathered} \\Delta = 2 n d\\cos\\theta_t + \\frac{\\lambda}{2} \\\\[3pt] R(\\lambda) = \\sin^2\\!\\left(\\frac{2\\pi n d\\cos\\theta_t}{\\lambda}\\right) \\end{gathered}$$\n\n- **随角异色**：旋转 3D 视角改变入射角 $\\theta_i$ 与折射角 $\\theta_t$，各波长反射峰实时漂移。\n- **牛顿黑膜**：重力排液使顶部薄至 $d < 35\\,\\mathrm{nm}$ 时，光程差只剩半波损失，所有可见光几乎完全相消。`,
        actions,
        zhihuRefs: refs,
        followUps: ['为什么转动视角泡泡颜色会流动变化？', '泡泡太厚时为什么会退化成银白色？', '马兰戈尼涡流是怎么驱动的？'],
        sourceMode: zhihuRefs.length > 0 ? 'zhihu-live' : 'curated-fallback',
        physicsSummary: phys.summary,
        physicsCard: phys.card,
      };
    }

    case 'compound-microscope': {
      const paramsDry = { stageFocus: 0, objectiveMag: 40, numericalAperture: 0.25, wavelength: 550 };
      const paramsOil = { stageFocus: 0, objectiveMag: 100, numericalAperture: 1.25, wavelength: 420 };
      const actions: AiExploreAction[] = [
        {
          type: 'set_lab',
          experimentId: 'compound-microscope',
          params: paramsOil,
          label: '切换油镜 NA=1.25 + 蓝紫光 · 逼近阿贝极限',
          description: '分辨极限压缩至 0.20 μm，目镜视野内精细微米双线瞬间清晰分开',
        },
        {
          type: 'contrast_lab',
          experimentId: 'compound-microscope',
          label: 'A/B 对比：低 NA 干镜(0.25) vs 高分辨油镜(1.25)',
          stepA: { label: '干镜 NA=0.25（衍射模糊）', params: paramsDry },
          stepB: { label: '油镜 NA=1.25（清晰分辨）', params: paramsOil },
        },
      ];
      const phys = summarizeFirstLabAction(actions);
      return {
        answer: `**光学显微镜的清晰度瓶颈不在放大倍率，而在光的波动衍射锁死的阿贝分辨率极限。**\n\n$$\\begin{gathered} \\frac{1}{u_o} + \\frac{1}{v_o} = \\frac{1}{f_o} \\\\[3pt] d_{\\min} = \\frac{0.61\\lambda}{\\mathrm{NA}} \\end{gathered}$$\n\n- **两级倒立放大**：短焦物镜先成倒立放大实像，长焦目镜将其二次放大为倒立虚像。\n- **突破分辨瓶颈**：单纯加倍率只会导致“空放大”，必须增大物镜数值孔径 $\\mathrm{NA}$（如浸油镜）或缩短波长 $\\lambda$ 才能压低 $d_{\\min}$。`,
        actions,
        zhihuRefs: refs,
        followUps: ['为什么高倍生物显微镜要滴香柏油？', '电子显微镜是如何打破阿贝光学极限的？', '离焦时弥散圆是如何让视野变模糊的？'],
        sourceMode: zhihuRefs.length > 0 ? 'zhihu-live' : 'curated-fallback',
        physicsSummary: phys.summary,
        physicsCard: phys.card,
      };
    }

    case 'newton-prism':
    default: {
      const paramsSpread = { incidentAngle: 46, refractiveIndex: 1.62, dispersion: 0.095 };
      const paramsTir = { incidentAngle: 26, refractiveIndex: 1.72, dispersion: 0.09 };
      const actions: AiExploreAction[] = [
        {
          type: 'set_lab',
          experimentId: 'newton-prism',
          params: paramsSpread,
          label: '切至牛顿三棱镜 · 高色散光谱展开',
          description: '强化色散 Δn=0.095，清晰对比红光与紫光偏折角差异',
        },
        {
          type: 'contrast_lab',
          experimentId: 'newton-prism',
          label: '对比实验：七色展开 vs 紫光全反射',
          stepA: { label: '46° · 七色展开', params: paramsSpread },
          stepB: { label: '26° · 右斜面全反射', params: paramsTir },
        },
        {
          type: 'focus_scientist',
          scientistId: 'newton',
          label: '聚焦星轨：艾萨克·牛顿',
        },
      ];
      const phys = summarizeFirstLabAction(actions);
      return {
        answer: `白光经三棱镜展开七色，源于玻璃折射率随波长变化的 **正常色散定律**：\n\n$$n(\\lambda) = A + \\frac{B}{\\lambda^2}, \\qquad \\delta(\\lambda) = \\theta_1 + \\theta_2' - A_p$$\n\n1. **紫光偏折大于红光**：短波紫光（$410\\ \\mathrm{nm}$）更贴近玻璃紫外吸收峰，极化响应更强，故 $n_{\\text{紫}} > n_{\\text{红}}$、偏向角更大。\n2. **小心第二斜面全反射**：点击下方 **对照组 B（$26^\\circ$）**，入射角过小时短波紫光会率先被锁在棱镜内发生全反射！`,
        actions,
        zhihuRefs: refs,
        followUps: [
          '相机镜头如何用双胶合透镜消色差？',
          '牛顿用第二块棱镜合回白光证明了什么？',
          '彩虹为什么是外红内紫？',
        ],
        sourceMode: zhihuRefs.length > 0 ? 'zhihu-live' : 'curated-fallback',
        physicsSummary: phys.summary,
        physicsCard: phys.card,
      };
    }
  }
}

/** 调用 Google AI Studio (Gemini API) 进行结构化光学探索 + 3D 实验台操控 */
async function exploreWithGemini(
  req: AiExploreRequest,
  zhihuContext: ZhihuReferenceItem[],
): Promise<{
  answer: string;
  actions: AiExploreAction[];
  followUps: string[];
} | null> {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) return null;

  const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
  const ai = new GoogleGenAI({ apiKey });

  const currentLabContext = req.currentExperimentId
    ? (() => {
        const preset = getLabPreset(req.currentExperimentId);
        const params = sanitizeLabParams(req.currentExperimentId, req.currentParams);
        const computed = computeLabMetrics(req.currentExperimentId, params);
        return `用户当前所在实验台：${preset.title}(${preset.id})，当前参数=${JSON.stringify(params)}，当前物理状态=${computed.statusText}`;
      })()
    : '用户当前处于 3D 光学星河全景视角。';

  const zhihuSnippetText =
    zhihuContext.length > 0
      ? `\n\n【知乎实时检索参考（可融合其中的硬核视角，不要生硬抄袭）】\n${zhihuContext
          .map((r, i) => `${i + 1}. 《${r.title}》：${r.excerpt}`)
          .join('\n')}`
      : '';

  const historyText =
    req.history && req.history.length > 0
      ? `\n\n【最近对话上下文】\n${req.history
          .slice(-4)
          .map((m) => `${m.role === 'user' ? '用户' : '导师'}：${m.content.slice(0, 200)}`)
          .join('\n')}`
      : '';

  try {
    const response = await ai.models.generateContent({
      model,
      contents: `${currentLabContext}${historyText}${zhihuSnippetText}\n\n用户最新问题：${req.question}`,
      config: {
        systemInstruction: buildLabSchemaPrompt(),
        responseMimeType: 'application/json',
        temperature: 0.45,
      },
    });

    const text = response.text?.trim();
    if (!text) return null;

    const parsed = tryParseJson<{
      answer?: string;
      actions?: unknown;
      followUps?: unknown;
    }>(text);
    if (!parsed?.answer) return null;

    const actions = sanitizeActions(parsed.actions);
    const followUps = Array.isArray(parsed.followUps)
      ? parsed.followUps.map((x) => String(x).trim()).filter(Boolean).slice(0, 3)
      : [];

    return {
      answer: parsed.answer.trim(),
      actions,
      followUps,
    };
  } catch (err) {
    console.warn('[ai] Gemini explore failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

/** 备用：OpenAI 兼容接口（DeepSeek / 通义千问等） */
async function exploreWithOpenAiCompat(
  req: AiExploreRequest,
  zhihuContext: ZhihuReferenceItem[],
): Promise<{
  answer: string;
  actions: AiExploreAction[];
  followUps: string[];
} | null> {
  const apiKey = (process.env.OPENAI_API_KEY || '').trim();
  const baseUrl = (process.env.OPENAI_BASE_URL || '').trim().replace(/\/+$/, '');
  const model = (process.env.OPENAI_MODEL || 'deepseek-chat').trim();
  if (!apiKey || !baseUrl) return null;

  const zhihuNote =
    zhihuContext.length > 0
      ? `\n知乎检索参考：\n${zhihuContext.map((r, i) => `${i + 1}. ${r.title}: ${r.excerpt}`).join('\n')}`
      : '';

  try {
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.45,
        messages: [
          { role: 'system', content: buildLabSchemaPrompt() },
          {
            role: 'user',
            content: `当前实验台：${req.currentExperimentId || '星河全景'}${zhihuNote}\n\n用户问题：${req.question}`,
          },
        ],
      }),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = data.choices?.[0]?.message?.content?.trim();
    if (!text) return null;
    const parsed = tryParseJson<{
      answer?: string;
      actions?: unknown;
      followUps?: unknown;
    }>(text);
    if (!parsed?.answer) return null;
    return {
      answer: parsed.answer.trim(),
      actions: sanitizeActions(parsed.actions),
      followUps: Array.isArray(parsed.followUps)
        ? parsed.followUps.map((x) => String(x).trim()).filter(Boolean).slice(0, 3)
        : [],
    };
  } catch (err) {
    console.warn('[ai] OpenAI compat failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

/**
 * 统一 AI 追光探索入口：
 * 1. 若配置知乎密钥，同步检索知乎社区高质量参考；
 * 2. 优先使用 Google AI Studio (Gemini) 结构化输出 + 操控 3D 实验台；
 * 3. 若未配 Gemini 但配了知乎直答，则调用知乎直答；
 * 4. 若均未配置或遇到网络异常，无缝回退到高水准本地物理推理 + 真实 computeLabMetrics 引擎。
 */
export async function runAiOpticsExplore(
  req: AiExploreRequest,
): Promise<AiExploreResponse> {
  const question = req.question.trim();
  const inferredExp = inferRelatedExperiment(question, req.currentExperimentId);
  const preset = getLabPreset(inferredExp);

  // 1. 尝试实时拉取知乎站内 + 全网权威参考
  const zhihuSearch = await searchCombinedZhihuAndGlobal(`${question} 光学`);
  const curatedRefs = CURATED_LAB_INSIGHTS[inferredExp].references;
  const zhihuRefs = zhihuSearch.items.length > 0 ? zhihuSearch.items : curatedRefs;

  // 2. 若用户未配 Gemini 但配了知乎密钥（或显式选了深度思考档位），优先走知乎直答 API（支持 reasoning_content）
  const zhihuCfg = getZhihuConfig();
  const preferZhidaFirst =
    zhihuCfg.configured &&
    (!(process.env.GEMINI_API_KEY || '').trim() || req.zhidaModel === 'zhida-thinking-1p5');

  if (preferZhidaFirst) {
    const zhidaRes = await askZhihuZhida(
      [
        { role: 'system', content: buildLabSchemaPrompt() },
        {
          role: 'user',
          content: `当前相关实验：${preset.title}（${preset.id}）。用户问题：${question}`,
        },
      ],
      req.zhidaModel,
    );
    if (zhidaRes?.text) {
      const parsed = tryParseJson<{
        answer?: string;
        actions?: unknown;
        followUps?: unknown;
      }>(zhidaRes.text);
      const curated = buildCuratedExploreFallback(req, zhihuRefs);
      const actions =
        parsed && sanitizeActions(parsed.actions).length > 0
          ? sanitizeActions(parsed.actions)
          : curated.actions;
      const phys = summarizeFirstLabAction(actions);
      return {
        answer: parsed?.answer?.trim() || zhidaRes.text,
        reasoningContent: zhidaRes.reasoningContent,
        actions,
        zhihuRefs,
        followUps:
          parsed && Array.isArray(parsed.followUps) && parsed.followUps.length > 0
            ? parsed.followUps.map((x) => String(x)).slice(0, 3)
            : curated.followUps,
        sourceMode: 'zhihu-live',
        physicsSummary: phys.summary,
        physicsCard: phys.card,
      };
    }
  }

  // 3. 尝试 Google AI Studio (Gemini)
  const geminiRes = await exploreWithGemini(req, zhihuSearch.items);
  if (geminiRes) {
    const fallbackIfNoAction =
      geminiRes.actions.length === 0
        ? buildCuratedExploreFallback(req, zhihuRefs).actions.slice(0, 1)
        : geminiRes.actions;
    const phys = summarizeFirstLabAction(fallbackIfNoAction);
    return {
      answer: geminiRes.answer,
      actions: fallbackIfNoAction,
      zhihuRefs,
      followUps:
        geminiRes.followUps.length > 0
          ? geminiRes.followUps
          : buildCuratedExploreFallback(req, zhihuRefs).followUps,
      sourceMode: zhihuSearch.live ? 'gemini+zhihu' : 'gemini-live',
      physicsSummary: phys.summary,
      physicsCard: phys.card,
    };
  }

  // 4. 再次尝试知乎直答 API（当 Gemini 未配置或失败时兜底）
  if (!preferZhidaFirst) {
    const zhidaRes = await askZhihuZhida(
      [
        { role: 'system', content: buildLabSchemaPrompt() },
        {
          role: 'user',
          content: `当前相关实验：${preset.title}（${preset.id}）。用户问题：${question}`,
        },
      ],
      req.zhidaModel,
    );
    if (zhidaRes?.text) {
      const parsed = tryParseJson<{
        answer?: string;
        actions?: unknown;
        followUps?: unknown;
      }>(zhidaRes.text);
      const curated = buildCuratedExploreFallback(req, zhihuRefs);
      const actions =
        parsed && sanitizeActions(parsed.actions).length > 0
          ? sanitizeActions(parsed.actions)
          : curated.actions;
      const phys = summarizeFirstLabAction(actions);
      return {
        answer: parsed?.answer?.trim() || zhidaRes.text,
        reasoningContent: zhidaRes.reasoningContent,
        actions,
        zhihuRefs,
        followUps:
          parsed && Array.isArray(parsed.followUps) && parsed.followUps.length > 0
            ? parsed.followUps.map((x) => String(x)).slice(0, 3)
            : curated.followUps,
        sourceMode: 'zhihu-live',
        physicsSummary: phys.summary,
        physicsCard: phys.card,
      };
    }
  }

  // 4. 备用 OpenAI 兼容接口
  const openaiRes = await exploreWithOpenAiCompat(req, zhihuSearch.items);
  if (openaiRes) {
    const curated = buildCuratedExploreFallback(req, zhihuRefs);
    const actions =
      openaiRes.actions.length > 0 ? openaiRes.actions : curated.actions.slice(0, 2);
    const phys = summarizeFirstLabAction(actions);
    return {
      answer: openaiRes.answer,
      actions,
      zhihuRefs,
      followUps: openaiRes.followUps.length > 0 ? openaiRes.followUps : curated.followUps,
      sourceMode: 'openai-live',
      physicsSummary: phys.summary,
      physicsCard: phys.card,
    };
  }

  // 5. 本地物理推理 + 实时物理计算兜底
  return buildCuratedExploreFallback(req, zhihuSearch.items);
}

/**
 * AI 个性化追光星轨学习路径生成器
 */
export async function generateAiLearningPath(params: {
  audienceKey: 'highschool' | 'undergrad' | 'curious' | 'custom';
  customGoal?: string;
}): Promise<LearningPathResult> {
  const goal = (params.customGoal || '').trim();
  const baseKey =
    params.audienceKey === 'custom' ? 'curious' : params.audienceKey;
  const fallback = structuredClone(
    CURATED_LEARNING_PATHS[baseKey] || CURATED_LEARNING_PATHS.curious,
  );

  if (!goal && params.audienceKey !== 'custom') {
    const apiKey = (process.env.GEMINI_API_KEY || '').trim();
    const zhihuCfg = getZhihuConfig();
    if (!apiKey && !zhihuCfg.configured) return fallback;
  }

  const prompt = `请为用户规划一条 4 步的「追光 · 3D 光学交互探索路径」。
用户身份：${params.audienceKey === 'highschool' ? '高中生/物理竞赛备考' : params.audienceKey === 'undergrad' ? '理工科大学生/光电专业' : params.audienceKey === 'curious' ? '硬核科普爱好者' : '自定义学习目标'}
用户特别想探索的问题/目标：${goal || '系统建立从几何光学、波动干涉到量子与激光的完整物理直觉'}

可用的 9 组 3D 实验台 ID 及其合法参数范围：
- newton-prism: incidentAngle(20~75), refractiveIndex(1.35~1.9), dispersion(0.02~0.12)
- double-slit: wavelength(380~750), slitSeparation(0.1~0.8), screenDistance(0.5~2.5)
- einstein-photoelectric: wavelength(200~700), workFunction(2.14~5.65), intensity(10~100)
- michelson-interferometer: mirrorShift(0~2000), wavelength(400~700)
- fiber-optic: entryAngle(0~65), coreIndex(1.45~1.8), claddingIndex(1.2~1.6 且 <= coreIndex-0.02)
- ruby-laser: pumpPower(0~100), reflectivity(50~99), wavelength(532~694)
- newtons-rings: wavelength(380~700), isWhiteLight(0或1), curvatureRadius(0.8~4.5), filmIndex(1.0~1.5), centralGap(0~600)
- soap-bubble: baseThickness(15~1200), gravityDrain(0~100), soapIndex(1.33~1.5), marangoniSpeed(0~100)
- compound-microscope: stageFocus(-1.0~1.0), objectiveMag(10~100), numericalAperture(0.25~1.3), wavelength(400~680)

对应 scientistId：newton, young, einstein, michelson, kao, maiman, maxwell, planck, huygens, fresnel。

请严格输出 JSON：
{
  "title": "路径名称（18字内）",
  "audience": "适用人群标签",
  "summary": "60字内总览说明",
  "steps": [
    {
      "order": 1,
      "title": "本步主题",
      "scientistId": "合法scientistId",
      "experimentId": "合法experimentId",
      "suggestedParams": { "参数key": 数值 },
      "rationale": "为什么安排这一步（45字内）",
      "challengeQuestion": "引导用户动手调参验证的一道思考题（45字内）"
    }
  ]
}`;

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (apiKey) {
    try {
      const ai = new GoogleGenAI({ apiKey });
      const model = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
      const resp = await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.5,
        },
      });
      const parsed = resp.text ? tryParseJson<LearningPathResult>(resp.text) : null;
      if (parsed && Array.isArray(parsed.steps) && parsed.steps.length >= 2) {
        return {
          title: parsed.title || fallback.title,
          audience: parsed.audience || fallback.audience,
          summary: parsed.summary || fallback.summary,
          sourceMode: 'gemini-live',
          steps: parsed.steps.slice(0, 5).map((s, idx) => {
            const validExp =
              s.experimentId && VALID_EXPERIMENT_IDS.has(s.experimentId)
                ? s.experimentId
                : undefined;
            return {
              order: idx + 1,
              title: String(s.title || `第 ${idx + 1} 站`),
              scientistId:
                s.scientistId && VALID_SCIENTIST_IDS.has(s.scientistId)
                  ? s.scientistId
                  : undefined,
              experimentId: validExp,
              suggestedParams: validExp
                ? sanitizeLabParams(validExp, s.suggestedParams as Record<string, unknown>)
                : undefined,
              rationale: String(s.rationale || ''),
              challengeQuestion: String(s.challengeQuestion || ''),
            };
          }),
        };
      }
    } catch (err) {
      console.warn('[ai] learning path Gemini failed:', err instanceof Error ? err.message : err);
    }
  }

  // 纯知乎模式：支持直接用知乎直答 API 规划个性化追光路线（无需 Gemini）
  const zhihuPathRes = await askZhihuZhida([
    {
      role: 'system',
      content: '你是专业光学教学与知识路径规划专家，请严格返回合法 JSON，不要输出任何额外说明。',
    },
    { role: 'user', content: prompt },
  ]);
  if (zhihuPathRes?.text) {
    const parsed = tryParseJson<LearningPathResult>(zhihuPathRes.text);
    if (parsed && Array.isArray(parsed.steps) && parsed.steps.length >= 2) {
      return {
        title: parsed.title || fallback.title,
        audience: parsed.audience || fallback.audience,
        summary: parsed.summary || fallback.summary,
        sourceMode: 'zhihu-live',
        steps: parsed.steps.slice(0, 5).map((s, idx) => {
          const validExp =
            s.experimentId && VALID_EXPERIMENT_IDS.has(s.experimentId)
              ? s.experimentId
              : undefined;
          return {
            order: idx + 1,
            title: String(s.title || `第 ${idx + 1} 站`),
            scientistId:
              s.scientistId && VALID_SCIENTIST_IDS.has(s.scientistId)
                ? s.scientistId
                : undefined,
            experimentId: validExp,
            suggestedParams: validExp
              ? sanitizeLabParams(validExp, s.suggestedParams as Record<string, unknown>)
              : undefined,
            rationale: String(s.rationale || ''),
            challengeQuestion: String(s.challengeQuestion || ''),
          };
        }),
      };
    }
  }

  // 如果用户填写了自定义目标且未配密钥，根据关键词重排最贴切的步骤置顶
  if (goal) {
    const primaryExp = inferRelatedExperiment(goal);
    const matchingStep = Object.values(CURATED_LEARNING_PATHS)
      .flatMap((p) => p.steps)
      .find((s) => s.experimentId === primaryExp);
    const others = fallback.steps.filter((s) => s.experimentId !== primaryExp);
    const mergedSteps = matchingStep ? [matchingStep, ...others].slice(0, 4) : fallback.steps;
    return {
      title: `围绕「${goal.slice(0, 12)}」的追光探索路线`,
      audience: '定制探索目标',
      summary: `已根据你的问题「${goal}」优先锁定核心 3D 实验台，并串联前后物理脉络生成 4 站互动探索路径。`,
      sourceMode: 'curated-fallback',
      steps: mergedSteps.map((s, i) => ({ ...s, order: i + 1 })),
    };
  }

  return fallback;
}
