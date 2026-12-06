import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { LabExperimentId } from '../src/data/opticsLabPresets';
import type { AiExploreRequest } from '../src/types/aiExplore';
import {
  generateAiLearningPath,
  getAiHealthStatus,
  runAiOpticsExplore,
} from './aiExplorer';
import { fetchZhihuOpticsInsights } from './zhihuClient';

// 优先加载本地未入库的 .env.local，其次回退到 .env
const rootDir = process.cwd();
const envLocalPath = path.join(rootDir, '.env.local');
if (fs.existsSync(envLocalPath)) {
  dotenv.config({ path: envLocalPath });
}
dotenv.config();

const app = express();
const port = Number(process.env.PORT || process.env.API_PORT || 3001);

app.use(express.json({ limit: '64kb' }));

/** 运行状态与已配置引擎查询 */
app.get('/api/health', (_req, res) => {
  res.json(getAiHealthStatus());
});

/** AI 追光导师对话 + 3D 实验台参数自动联动 + 知乎搜索溯源 */
app.post('/api/ai/explore', async (req, res) => {
  try {
    const body = req.body as Partial<AiExploreRequest> | undefined;
    const question = typeof body?.question === 'string' ? body.question.trim() : '';
    if (!question) {
      res.status(400).json({ error: '请输入想探索的光学或物理问题' });
      return;
    }

    const result = await runAiOpticsExplore({
      question,
      zhidaModel: body?.zhidaModel,
      currentExperimentId: body?.currentExperimentId,
      currentParams: body?.currentParams,
      currentScientistId: body?.currentScientistId ?? null,
      history: Array.isArray(body?.history) ? body.history.slice(-6) : [],
    });
    res.json(result);
  } catch (err) {
    console.error('[server] /api/ai/explore error:', err);
    res.status(500).json({ error: 'AI 追光导师暂时繁忙，请稍后重试' });
  }
});

/** 知乎社区视角与思辨对照卡片（支持实时调用知乎开放平台 API + 精选兜底） */
app.post('/api/zhihu/insights', async (req, res) => {
  try {
    const body = req.body as {
      topic?: string;
      experimentId?: LabExperimentId;
      scientistName?: string;
      contextSummary?: string;
    };
    const topic = typeof body?.topic === 'string' ? body.topic.trim() : '';
    if (!topic) {
      res.status(400).json({ error: '缺少 topic 参数' });
      return;
    }

    const bundle = await fetchZhihuOpticsInsights({
      topic,
      experimentId: body.experimentId,
      scientistName: body.scientistName,
      contextSummary: body.contextSummary,
    });
    res.json(bundle);
  } catch (err) {
    console.error('[server] /api/zhihu/insights error:', err);
    res.status(500).json({ error: '获取知乎思辨洞察失败，请稍后重试' });
  }
});

/** AI 个性化追光星轨学习路径规划 */
app.post('/api/ai/learning-path', async (req, res) => {
  try {
    const body = req.body as {
      audienceKey?: 'highschool' | 'undergrad' | 'curious' | 'custom';
      customGoal?: string;
    };
    const audienceKey = body?.audienceKey || 'curious';
    const result = await generateAiLearningPath({
      audienceKey,
      customGoal: typeof body?.customGoal === 'string' ? body.customGoal : '',
    });
    res.json(result);
  } catch (err) {
    console.error('[server] /api/ai/learning-path error:', err);
    res.status(500).json({ error: '生成个性化追光路径失败，请稍后重试' });
  }
});

// 生产/预览模式下同时托管构建后的前端静态资源
const distDir = path.join(rootDir, 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(port, '0.0.0.0', () => {
  const status = getAiHealthStatus();
  console.log(
    `[追光] Server listening on http://127.0.0.1:${port} | mode=${status.activeMode} | gemini=${status.geminiConfigured} | zhihu=${status.zhihuConfigured}`,
  );
});
