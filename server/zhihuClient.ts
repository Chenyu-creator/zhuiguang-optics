import type { LabExperimentId } from '../src/data/opticsLabPresets';
import type {
  ZhihuInsightBundle,
  ZhihuReferenceItem,
} from '../src/types/aiExplore';
import { CURATED_LAB_INSIGHTS } from './curatedOpticsKnowledge';

interface CacheEntry<T> {
  expiresAt: number;
  data: T;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const searchCache = new Map<string, CacheEntry<ZhihuReferenceItem[]>>();
const insightCache = new Map<string, CacheEntry<ZhihuInsightBundle>>();

export type ZhidaModelId = 'zhida-fast-1p5' | 'zhida-thinking-1p5' | 'zhida-agent';

export function getZhihuConfig() {
  const accessSecret = (process.env.ZHIHU_ACCESS_SECRET || '').trim();
  const baseUrl = (process.env.ZHIHU_API_BASE || 'https://developer.zhihu.com').replace(/\/+$/, '');
  const model = ((process.env.ZHIHU_ZHIDA_MODEL || 'zhida-fast-1p5').trim() ||
    'zhida-fast-1p5') as ZhidaModelId;
  return {
    configured: Boolean(accessSecret),
    accessSecret,
    baseUrl,
    model,
  };
}

function buildZhihuHeaders(accessSecret: string): Record<string, string> {
  return {
    Authorization: `Bearer ${accessSecret}`,
    'X-Request-Timestamp': String(Math.floor(Date.now() / 1000)),
    'Content-Type': 'application/json',
  };
}

interface RawZhihuSearchItem {
  Title?: string;
  Headline?: string;
  ContentType?: string;
  ContentID?: string;
  ContentText?: string;
  Url?: string;
  CommentCount?: number;
  VoteUpCount?: number;
  AuthorName?: string;
  AuthorAvatar?: string;
  AuthorBadgeText?: string;
  AuthorityLevel?: string;
  // 兼容小写回退字段
  title?: string;
  excerpt?: string;
  content?: string;
  url?: string;
  voteup_count?: number;
  comment_count?: number;
  author_name?: string;
}

interface RawZhihuSearchResponse {
  Code?: number;
  Message?: string;
  Data?: {
    HasMore?: boolean;
    SearchHashId?: string;
    Items?: RawZhihuSearchItem[];
    EmptyReason?: string;
  };
  data?: {
    items?: RawZhihuSearchItem[];
  };
}

function cleanSnippet(raw: string): string {
  return raw
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

function normalizeSearchItems(
  payload: unknown,
  channel: 'zhihu_search' | 'global_search',
): ZhihuReferenceItem[] {
  const root = payload as RawZhihuSearchResponse | null;
  if (!root || typeof root !== 'object') return [];

  if (typeof root.Code === 'number' && root.Code !== 0) {
    console.warn(`[zhihu] ${channel} business error Code=${root.Code} Message=${root.Message || ''}`);
    return [];
  }

  const items = root.Data?.Items ?? root.data?.items ?? [];
  if (!Array.isArray(items)) return [];

  const out: ZhihuReferenceItem[] = [];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    const title = String(item.Title || item.title || '').trim();
    const rawText = String(item.ContentText || item.excerpt || item.content || '').trim();
    const url = String(item.Url || item.url || '').trim();
    const author = String(item.AuthorName || item.author_name || '').trim();
    const authorBadgeText = String(item.AuthorBadgeText || '').trim();
    const contentType = String(item.ContentType || '').trim();
    const authorityLevel = item.AuthorityLevel ? String(item.AuthorityLevel).trim() : undefined;
    const voteCount =
      typeof item.VoteUpCount === 'number'
        ? item.VoteUpCount
        : typeof item.voteup_count === 'number'
          ? item.voteup_count
          : undefined;
    const commentCount =
      typeof item.CommentCount === 'number'
        ? item.CommentCount
        : typeof item.comment_count === 'number'
          ? item.comment_count
          : undefined;

    if (!title) continue;

    out.push({
      title,
      excerpt: cleanSnippet(rawText) || '来自知乎开放平台实时检索，点击查看完整讨论。',
      url:
        url ||
        `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(title)}`,
      author: author || (channel === 'global_search' ? '全网科普来源' : '知乎答主'),
      authorBadgeText: authorBadgeText || undefined,
      contentType: contentType || undefined,
      voteCount,
      commentCount,
      authorityLevel,
      sourceChannel: channel,
    });
    if (out.length >= 5) break;
  }

  return out;
}

/**
 * 1. 知乎站内搜索 API：
 * GET https://developer.zhihu.com/api/v1/content/zhihu_search?Query=...&Count=5&SortBy=VoteUpCount:desc
 */
export async function searchZhihuContent(
  query: string,
  options?: { count?: number; sortBy?: string },
): Promise<{
  items: ZhihuReferenceItem[];
  live: boolean;
}> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return { items: [], live: false };

  const count = Math.min(10, Math.max(1, options?.count ?? 5));
  const sortBy = options?.sortBy ?? 'VoteUpCount:desc';
  const cacheKey = `zhihu|${cleanQuery}|${count}|${sortBy}`;

  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { items: cached.data, live: true };
  }

  const cfg = getZhihuConfig();
  if (!cfg.configured) {
    return { items: [], live: false };
  }

  try {
    const qs = new URLSearchParams({
      Query: cleanQuery,
      Count: String(count),
      SortBy: sortBy,
    });
    const url = `${cfg.baseUrl}/api/v1/content/zhihu_search?${qs.toString()}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const resp = await fetch(url, {
      method: 'GET',
      headers: buildZhihuHeaders(cfg.accessSecret),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) {
      console.warn(`[zhihu] zhihu_search HTTP ${resp.status}`);
      return { items: [], live: false };
    }

    const json = (await resp.json()) as unknown;
    const items = normalizeSearchItems(json, 'zhihu_search');
    if (items.length > 0) {
      searchCache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        data: items,
      });
      return { items, live: true };
    }
    return { items: [], live: false };
  } catch (err) {
    console.warn('[zhihu] zhihu_search failed:', err instanceof Error ? err.message : err);
    return { items: [], live: false };
  }
}

/**
 * 2. 全网搜索 API：
 * GET https://developer.zhihu.com/api/v1/content/global_search?Query=...&Count=5&SearchDB=all
 */
export async function searchGlobalContent(
  query: string,
  options?: { count?: number; searchDB?: 'all' | 'realtime' | 'static'; filter?: string },
): Promise<{
  items: ZhihuReferenceItem[];
  live: boolean;
}> {
  const cleanQuery = query.trim();
  if (!cleanQuery) return { items: [], live: false };

  const count = Math.min(20, Math.max(1, options?.count ?? 4));
  const searchDB = options?.searchDB ?? 'all';
  const cacheKey = `global|${cleanQuery}|${count}|${searchDB}|${options?.filter || ''}`;

  const cached = searchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { items: cached.data, live: true };
  }

  const cfg = getZhihuConfig();
  if (!cfg.configured) {
    return { items: [], live: false };
  }

  try {
    const qs = new URLSearchParams({
      Query: cleanQuery,
      Count: String(count),
      SearchDB: searchDB,
    });
    if (options?.filter) {
      qs.set('Filter', options.filter);
    }
    const url = `${cfg.baseUrl}/api/v1/content/global_search?${qs.toString()}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const resp = await fetch(url, {
      method: 'GET',
      headers: buildZhihuHeaders(cfg.accessSecret),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) {
      console.warn(`[zhihu] global_search HTTP ${resp.status}`);
      return { items: [], live: false };
    }

    const json = (await resp.json()) as unknown;
    const items = normalizeSearchItems(json, 'global_search');
    if (items.length > 0) {
      searchCache.set(cacheKey, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        data: items,
      });
      return { items, live: true };
    }
    return { items: [], live: false };
  } catch (err) {
    console.warn('[zhihu] global_search failed:', err instanceof Error ? err.message : err);
    return { items: [], live: false };
  }
}

/** 融合检索：优先知乎站内高赞，必要时并行补充全网高权威资料并去重 */
export async function searchCombinedZhihuAndGlobal(query: string): Promise<{
  items: ZhihuReferenceItem[];
  live: boolean;
}> {
  const cfg = getZhihuConfig();
  if (!cfg.configured) return { items: [], live: false };

  const [zhihuRes, globalRes] = await Promise.all([
    searchZhihuContent(query, { count: 4, sortBy: 'VoteUpCount:desc' }),
    searchGlobalContent(query, { count: 3, searchDB: 'all' }),
  ]);

  const seenUrls = new Set<string>();
  const merged: ZhihuReferenceItem[] = [];
  for (const item of [...zhihuRes.items, ...globalRes.items]) {
    const key = item.url.split('?')[0] || item.title;
    if (seenUrls.has(key)) continue;
    seenUrls.add(key);
    merged.push(item);
    if (merged.length >= 5) break;
  }

  return {
    items: merged,
    live: zhihuRes.live || globalRes.live,
  };
}

/**
 * 3. 知乎直答 API：
 * POST https://developer.zhihu.com/v1/chat/completions
 * 严格遵循官方文档：仅传递 model / messages / stream 三个保障语义字段，
 * 并提取 content 与 reasoning_content（深度思考过程）。
 */
export async function askZhihuZhida(
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  modelOverride?: ZhidaModelId,
): Promise<{ text: string; reasoningContent?: string; modelUsed: string; live: boolean } | null> {
  const cfg = getZhihuConfig();
  if (!cfg.configured) return null;

  const model = modelOverride || cfg.model;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), model === 'zhida-thinking-1p5' ? 35000 : 22000);
    const resp = await fetch(`${cfg.baseUrl}/v1/chat/completions`, {
      method: 'POST',
      headers: buildZhihuHeaders(cfg.accessSecret),
      body: JSON.stringify({
        model,
        messages,
        stream: false,
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      console.warn(`[zhihu] zhida (${model}) HTTP ${resp.status}: ${errText.slice(0, 160)}`);
      return null;
    }

    const json = (await resp.json()) as {
      choices?: Array<{
        message?: {
          content?: string;
          reasoning_content?: string;
        };
      }>;
      error?: { message?: string; code?: string };
    };
    if (json.error) {
      console.warn(`[zhihu] zhida error: ${json.error.code || ''} ${json.error.message || ''}`);
      return null;
    }

    const msg = json.choices?.[0]?.message;
    const text = msg?.content?.trim();
    if (!text) return null;

    return {
      text,
      reasoningContent: msg?.reasoning_content?.trim() || undefined,
      modelUsed: model,
      live: true,
    };
  } catch (err) {
    console.warn('[zhihu] zhida failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

function tryParseJsonObject<T>(raw: string): T | null {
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

/**
 * 为任意光学实验或科学家生成「知乎社区视角与思辨对照」结构化洞察卡片。
 */
export async function fetchZhihuOpticsInsights(params: {
  topic: string;
  experimentId?: LabExperimentId;
  scientistName?: string;
  contextSummary?: string;
}): Promise<ZhihuInsightBundle> {
  const cacheKey = `${params.experimentId || 'custom'}::${params.topic}`;
  const cached = insightCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const baseFallback: ZhihuInsightBundle = params.experimentId
    ? structuredClone(CURATED_LAB_INSIGHTS[params.experimentId])
    : {
        topic: params.topic,
        sourceMode: 'curated-fallback',
        consensus: `${params.topic}是光学演进中的核心里程碑：${params.contextSummary || '它将抽象光学现象提炼为可定量验证的物理规律与现代光电工程基石。'}`,
        perspectives: [
          {
            stance: '物理原理视角',
            title: '从直观现象到定量方程',
            summary: `知乎高赞物理科普普遍强调将「${params.topic}」放回“几何→波动→量子”的范式脉络里理解，把握物理图像而非死背公式。`,
            tags: ['物理范式', '定量模型'],
          },
          {
            stance: '光电工程视角',
            title: '通向芯片、激光与精密传感',
            summary: `这一原理直接支撑了现代光谱仪、光通信、光刻与量子探测系统，展现了基础光学跨越百年的生命力。`,
            tags: ['光电工程', '产业应用'],
          },
        ],
        misconceptions: [
          {
            myth: `仅凭一句通俗结论记忆「${params.topic}」，忽略适用前提。`,
            correction:
              '光学定律依赖严格近似边界（如近轴、单色相干、线性介质）；进入强场或微观尺度时需回到波动/量子方程。',
          },
        ],
        references: [
          {
            title: `知乎站内探索：${params.topic}`,
            excerpt: '点击直达知乎社区查看高赞物理答主的深度剖析与前沿思辨。',
            url: `https://www.zhihu.com/search?type=content&q=${encodeURIComponent(params.topic)}`,
            author: '知乎站内检索',
            sourceChannel: 'curated',
          },
        ],
      };

  const cfg = getZhihuConfig();
  if (!cfg.configured) {
    return baseFallback;
  }

  // 聚焦具体物理现象关键词，避免被科学家姓名斜杠稀释相关性
  const cleanTopic = params.topic.replace(/[·/｜|]/g, ' ').trim();
  const searchQuery = `${cleanTopic} 物理 原理`;

  const [searchRes, zhidaRes] = await Promise.all([
    searchCombinedZhihuAndGlobal(searchQuery),
    askZhihuZhida([
      {
        role: 'system',
        content:
          '你是知乎硬核物理与光学领域的思辨梳理专家。请严格返回 JSON，不要输出任何额外解释文本。JSON 字段：{"consensus":string,"perspectives":[{"stance":string,"title":string,"summary":string,"tags":string[]}],"misconceptions":[{"myth":string,"correction":string}]}。要求：文字精炼有呼吸感，每个 summary 不超过 65 字，公式用规范 LaTeX ($...$)。',
      },
      {
        role: 'user',
        content: `请围绕主题「${params.topic}」${params.scientistName ? `（科学家：${params.scientistName}）` : ''}生成 2-3 个知乎社区多视角思辨对照与 1-2 个高频物理误区排雷。背景：${params.contextSummary || '无'}`,
      },
    ]),
  ]);

  const parsed = zhidaRes?.text
    ? tryParseJsonObject<{
        consensus?: string;
        perspectives?: ZhihuInsightBundle['perspectives'];
        misconceptions?: ZhihuInsightBundle['misconceptions'];
      }>(zhidaRes.text)
    : null;

  const isLive = Boolean(searchRes.live || parsed);
  const merged: ZhihuInsightBundle = {
    topic: params.topic,
    sourceMode: isLive ? 'zhihu-live' : 'curated-fallback',
    consensus: parsed?.consensus?.trim() || baseFallback.consensus,
    perspectives:
      Array.isArray(parsed?.perspectives) && parsed.perspectives.length > 0
        ? parsed.perspectives.slice(0, 3)
        : baseFallback.perspectives,
    misconceptions:
      Array.isArray(parsed?.misconceptions) && parsed.misconceptions.length > 0
        ? parsed.misconceptions.slice(0, 2)
        : baseFallback.misconceptions,
    references:
      searchRes.items.length > 0 ? searchRes.items : baseFallback.references,
  };

  if (isLive) {
    insightCache.set(cacheKey, {
      expiresAt: Date.now() + CACHE_TTL_MS,
      data: merged,
    });
  }
  return merged;
}
