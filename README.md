# Agent Playground

一个用于学习 Agent 开发的前后端示例项目：

- 后端：`NestJS + TypeScript + pnpm + @openai/agents`
- 前端：`React 19 + TypeScript + Vite + shadcn 风格组件`
- 对话：前端调用后端流式接口，后端用 OpenAI Agents SDK 返回流式事件
- 配置：前端可创建 `Skill` 与 `MCP` 配置，并持久化到浏览器

## 项目结构

```text
apps/
  api/   Nest 后端，负责 Agent、Skill 注入、MCP 连接、SSE 流式输出
  web/   React 前端，负责聊天 UI、Skill/MCP 管理、流式 Markdown 渲染
docs/
  research.md  社区方案调研与选型说明
```

## 为什么这样设计

这个仓库刻意采用“容易学习、容易改造”的最小架构：

1. 前端不直接连接 OpenAI，而是统一走后端，便于学习 `agent runtime` 的组织方式。
2. `Skill` 使用“名称 + 描述 + 指令正文”的常见结构，并在后端拼接到 `instructions`。
3. `MCP` 优先支持当前主流的两类接入：
   - `streamable-http`：远端 MCP server
   - `stdio`：本地命令式 MCP server
4. 流式传输使用 `POST + SSE`，这样既能传复杂 JSON，又能持续返回 token / tool 事件。
5. 前端本地配置使用 `Zustand persist` 存到 `localStorage`，便于反复实验。

## 快速开始

### 1. 安装依赖

```bash
pnpm install
```

### 2. 配置 OpenAI Key

复制 `apps/api/.env.example` 为 `apps/api/.env`，并填写：

```env
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-4.1-mini
PORT=3000
```

### 3. 启动开发环境

```bash
pnpm dev
```

默认地址：

- 前端：<http://localhost:5173>
- 后端：<http://localhost:3000>

### 4. 构建

```bash
pnpm build
```

## 你能学到什么

### 前端

- 如何用 `fetch + ReadableStream + eventsource-parser` 解析 SSE
- 如何用 `Streamdown` 在 token 逐步到达时渲染 Markdown
- 如何用 `react-hook-form + zod` 管理 Skill / MCP 表单
- 如何用 `Zustand persist` 保存本地 agent 配置

### 后端

- 如何用 `@openai/agents` 创建一个基础 Agent
- 如何动态拼接 Skill 到 `instructions`
- 如何把前端传来的 MCP 配置翻译为 `MCPServerStreamableHttp` / `MCPServerStdio`
- 如何把 Agents SDK 的流式事件转成前端更容易消费的 SSE 事件

## 请求流说明

前端发送到后端的核心结构如下：

```json
{
  "message": "解释一下当前启用的 skill 和 MCP 怎么协作",
  "model": "gpt-4.1-mini",
  "systemPrompt": "请把回答当成一次 agent 开发辅导",
  "messages": [{ "role": "user", "content": "你好" }],
  "skills": [],
  "mcpServers": []
}
```

后端按以下顺序处理：

1. 校验请求
2. 连接启用的 MCP servers
3. 拼接 Skill / MCP 信息到 `instructions`
4. 启动 OpenAI Agent
5. 把 `token` / `tool` / `done` / `error` 事件通过 SSE 发回前端

## 注意事项

- `stdio` MCP 会在后端本机执行命令，使用前请确认命令来源可信。
- 当前是学习型实现，优先强调清晰结构与注释，不追求生产级鉴权与多租户隔离。
- 前端打包体积会因为 `Streamdown` / Markdown 相关依赖偏大，`vite build` 会给出 chunk size 警告；当前不影响功能。

## 相关文档

- 技术选型调研见 `docs/research.md`
