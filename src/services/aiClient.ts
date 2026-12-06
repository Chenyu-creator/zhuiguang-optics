import type { LabExperimentId } from '../data/opticsLabPresets';
import type {
  AiExploreRequest,
  AiExploreResponse,
  BackendHealthStatus,
  LearningPathResult,
  ZhihuInsightBundle,
} from '../types/aiExplore';

export async function fetchBackendHealth(): Promise<BackendHealthStatus | null> {
  try {
    const resp = await fetch('/api/health');
    if (!resp.ok) return null;
    return (await resp.json()) as BackendHealthStatus;
  } catch {
    return null;
  }
}

export async function requestAiExplore(
  payload: AiExploreRequest,
): Promise<AiExploreResponse> {
  const resp = await fetch('/api/ai/explore', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `请求失败 (${resp.status})`);
  }
  return (await resp.json()) as AiExploreResponse;
}

export async function requestZhihuInsights(payload: {
  topic: string;
  experimentId?: LabExperimentId;
  scientistName?: string;
  contextSummary?: string;
}): Promise<ZhihuInsightBundle> {
  const resp = await fetch('/api/zhihu/insights', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `获取知乎思辨失败 (${resp.status})`);
  }
  return (await resp.json()) as ZhihuInsightBundle;
}

export async function requestLearningPath(payload: {
  audienceKey: 'highschool' | 'undergrad' | 'curious' | 'custom';
  customGoal?: string;
}): Promise<LearningPathResult> {
  const resp = await fetch('/api/ai/learning-path', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) {
    const err = (await resp.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error || `生成追光路径失败 (${resp.status})`);
  }
  return (await resp.json()) as LearningPathResult;
}
