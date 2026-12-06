# 追光（OpticsAsk）· AI 光学交互探索与知乎社区思辨实验室

> **知乎黑客松 S3 · 湾区共创季｜「AI × 知识与探索」赛道参赛作品**
>
> 从获知乎优秀奖的《Optics Lab》再出发——从解决光学的「看不见」，升维到与 AI、知乎社区一起解决知识探索的「探不深」。

---

## 一、核心亮点

1. **AI 追光导师 · 对话即调参（所问即所见）**
   - 接入 Google AI Studio（Gemini API）与知乎直答双引擎协同，用户用自然语言提问任意光学问题（如“为什么红光再亮也打不出钠金属的光电子？”“把光纤弯太狠为什么会漏光？”）；
   - AI 不仅给出严谨物理推导，更能通过结构化工具调用**直接切换 3D 实验台、实时调节入射角/波长/缝距/折射率/泵浦能量等参数**，并生成 **A/B 对比实验按钮**（如“满功率红光零发射 vs 紫外强逸出”），结合真实物理引擎解算数值杜绝大模型幻觉。
2. **接入知乎数据开放平台 · 社区多视角思辨与误区排雷**
   - 后端安全代理对接 `https://developer.zhihu.com`（统一 `Authorization: Bearer` + `X-Request-Timestamp` 鉴权），集成**知乎站内搜索 API**（`/api/v1/content/zhihu_search`）与**知乎直答 API**（`/v1/chat/completions`）；
   - 在每一位光学科学家档案与 6 组 3D 实验台内嵌 **「知乎社区视角与思辨对照」** 面板：提炼物理核心共识、多维专业视角对照、高频科普误区排雷（如“量子擦除改变过去”“意识坍缩”），并提供可点击溯源的知乎讨论链接。
3. **AI 个性化追光星轨规划**
   - 支持「硬核科普探索」「高中物理冲刺」「光电/物理本科」及任意自定义探索目标，由 AI 从 **53 位光学科学家独立星轨**与 **6 组 3D 实时实验台**中动态编排专属互动路线与动手验证题。
4. **全量零门槛开放的 3D 光学宇宙**
   - 涵盖公元前 400 年至 2023 年 53 位光学科学家星轨、22 组 Three.js 三维光学物理场景、6 组实时参数联动 3D 实验台、1920×1080 无水印光学纪念海报导出（`.png`）与 3D 交互录屏（`.webm`）。

---

## 二、快速运行与密钥配置

### 1. 安装依赖并启动

```bash
npm install
npm run build
npm start
# 浏览器访问 http://127.0.0.1:3001
```

开发模式（前端热更新 + 后端 API 代理）：

```bash
# 终端 1：启动后端 API（端口 3001）
npm run dev:api

# 终端 2：启动前端 Vite（端口 3000，已自动代理 /api -> 3001）
npm run dev
```

### 2. 配置真实 API 密钥（可选，不填也可完整演练）

复制 `.env.example` 为 `.env.local` 并填入密钥后重启服务端：

```env
# Google AI Studio / Gemini API（https://aistudio.google.com/apikey）
GEMINI_API_KEY=你的_GEMINI_API_KEY
GEMINI_MODEL=gemini-2.5-flash

# 知乎数据开放平台 Access Secret（https://developer.zhihu.com 个人中心获取）
ZHIHU_ACCESS_SECRET=你的_ZHIHU_ACCESS_SECRET
ZHIHU_API_BASE=https://developer.zhihu.com
ZHIHU_ZHIDA_MODEL=zhida-fast-1p5
```

> 当未配置密钥或遇到第三方接口限流时，后端会自动无缝切换至内置的「物理引擎演练 + 精选光学思辨库」，保障评委演示全程零报错可用；填入密钥后界面状态徽章将自动切换为 **「Gemini + 知乎双引擎直连」**。

---

## 三、技术架构

- **前端**：React 19 + TypeScript + Three.js（实时 WebGL 光学建模）+ KaTeX + Tailwind CSS v4 + Vite 8
- **后端**：Express + TypeScript（`server/dev-server.ts`、`server/aiExplorer.ts`、`server/zhihuClient.ts`）
- **核心接口**：
  - `GET /api/health`：查询当前双引擎配置与运行状态
  - `POST /api/ai/explore`：AI 追光导师问答 + 3D 实验台操控指令 + 知乎检索溯源
  - `POST /api/zhihu/insights`：生成实验或科学家的知乎多视角思辨与误区排雷卡片
  - `POST /api/ai/learning-path`：AI 个性化追光星轨学习路径生成

---

## 四、复用与原创说明

本项目前端的 3D 光学星河场景与基础光学实验台渲染底盘复用自作者个人自有视觉实验代码；所有 **AI 光学探索导师（对话自动操控 3D 实验台参数与 A/B 对比推演）、知乎开放平台检索/直答集成、多视角思辨与误区排雷面板、AI 个性化学习路径规划系统及全栈后端服务** 均为知乎黑客松 S3 赛期内全新设计与开发。
