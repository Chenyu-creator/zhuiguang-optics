import type { LabExperimentId, LabParamValues } from '../data/opticsLabPresets';

export type EngineSourceMode =
  | 'gemini+zhihu'
  | 'gemini-live'
  | 'zhihu-live'
  | 'openai-live'
  | 'curated-fallback';

export interface AiSetLabAction {
  type: 'set_lab';
  experimentId: LabExperimentId;
  params: LabParamValues;
  label: string;
  description?: string;
}

export interface AiContrastLabAction {
  type: 'contrast_lab';
  experimentId: LabExperimentId;
  label: string;
  stepA: {
    label: string;
    params: LabParamValues;
  };
  stepB: {
    label: string;
    params: LabParamValues;
  };
}

export interface AiFocusScientistAction {
  type: 'focus_scientist';
  scientistId: string;
  label: string;
}

export type AiExploreAction =
  | AiSetLabAction
  | AiContrastLabAction
  | AiFocusScientistAction;

export interface ZhihuPerspective {
  stance: string;
  title: string;
  summary: string;
  tags: string[];
}

export interface ZhihuMisconception {
  myth: string;
  correction: string;
}

export interface ZhihuReferenceItem {
  title: string;
  excerpt: string;
  url: string;
  author?: string;
  authorBadgeText?: string;
  contentType?: string;
  voteCount?: number;
  commentCount?: number;
  authorityLevel?: string;
  sourceChannel?: 'zhihu_search' | 'global_search' | 'curated';
}

export interface ZhihuInsightBundle {
  topic: string;
  sourceMode: 'zhihu-live' | 'curated-fallback';
  consensus: string;
  perspectives: ZhihuPerspective[];
  misconceptions: ZhihuMisconception[];
  references: ZhihuReferenceItem[];
}

export interface PhysicsCardMetric {
  label: string;
  value: string;
  unit?: string;
  highlight?: boolean;
}

export interface PhysicsCardSnapshot {
  experimentTitle: string;
  statusKind: 'nominal' | 'active' | 'warning' | 'blocked';
  statusText: string;
  metrics: PhysicsCardMetric[];
}

export interface AiExploreMessage {
  role: 'user' | 'assistant';
  content: string;
  reasoningContent?: string;
  actions?: AiExploreAction[];
  zhihuRefs?: ZhihuReferenceItem[];
  followUps?: string[];
  sourceMode?: EngineSourceMode;
  physicsSummary?: string;
  physicsCard?: PhysicsCardSnapshot;
}

export interface AiExploreRequest {
  question: string;
  zhidaModel?: 'zhida-fast-1p5' | 'zhida-thinking-1p5' | 'zhida-agent';
  currentExperimentId?: LabExperimentId;
  currentParams?: LabParamValues;
  currentScientistId?: string | null;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface AiExploreResponse {
  answer: string;
  reasoningContent?: string;
  actions: AiExploreAction[];
  zhihuRefs: ZhihuReferenceItem[];
  followUps: string[];
  sourceMode: EngineSourceMode;
  physicsSummary?: string;
  physicsCard?: PhysicsCardSnapshot;
}

export interface LearningPathStep {
  order: number;
  title: string;
  scientistId?: string;
  experimentId?: LabExperimentId;
  suggestedParams?: LabParamValues;
  rationale: string;
  challengeQuestion: string;
}

export interface LearningPathResult {
  title: string;
  audience: string;
  summary: string;
  sourceMode: EngineSourceMode;
  steps: LearningPathStep[];
}

export interface BackendHealthStatus {
  ok: boolean;
  project: string;
  geminiConfigured: boolean;
  zhihuConfigured: boolean;
  openaiConfigured: boolean;
  activeMode: EngineSourceMode;
  geminiModel: string;
  zhihuModel: string;
}
