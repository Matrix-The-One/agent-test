# Agent Playground

一个用于学习 Agent 开发的前后端示例项目。

- 后端：`NestJS + TypeScript + pnpm + LangChain`
- 前端：`React 19 + TypeScript + Vite + shadcn 风格组件`
- 对话：前端调用后端流式接口，后端用 `LangChain Agent + SSE` 返回流式事件
- 配置：前端可创建 `Skill` 与 `MCP` 配置，并持久化到浏览器
- 模型：支持 `GPT / Claude / Gemini / Qwen / Kimi`

## 项目结构

```text
apps/
  api/   Nest 后端，负责模型选择、Skill 注入、MCP 连接、SSE 流式输出
  web/   React 前端，负责聊天 UI、Provider/Model 选择、Skill/MCP 管理
docs/
  research.md  社区方案调研与选型说明
```

## 当前实现重点

这次版本做了两类关键改造：

1. 把原来的 `@openai/agents` 改成 `LangChain`。
2. 把原来集中在一个文件里的 `tool / mcp / skill prompt` 封装拆到了独立文件。

这样做的好处是：

- 更容易继续扩展新的模型提供商
- 更容易理解 Agent 运行时的分层
- 更适合学习“应用层 Agent 编排”而不是只看 SDK 黑盒

## 后端拆分后的关键文件

```text
apps/api/src/chat/
  chat.service.ts                        只负责总编排
  dto/chat-request.dto.ts                请求体结构
  types/model-provider.ts                provider 类型定义
  providers/model-provider.config.ts     各 provider 的环境变量与默认配置
  providers/langchain-model.factory.ts   根据 provider 构造 LangChain ChatModel
  runtime/agent-system-prompt.ts         组装系统提示词
  runtime/skill-instructions.ts          组装 Skill 说明
  runtime/runtime-capabilities.tool.ts   运行时能力摘要 Tool
  runtime/mcp-runtime.factory.ts         MCP -> LangChain tools
  runtime/langchain-message.utils.ts     LangChain 流式事件与消息转换
```

## 为什么这样设计

这个仓库刻意采用“容易学习、容易改造”的最小架构：

1. 前端不直接连接模型提供商，而是统一走后端，便于学习 `agent runtime` 的组织方式。
2. `Skill` 使用“名称 + 描述 + 指令正文 + 可选 JSON Schema”的常见结构，并在后端拼接到系统提示词。
3. `MCP` 优先支持两类接入：
   - `streamable-http`：远端 MCP server
   - `stdio`：本地命令式 MCP server
4. 流式传输使用 `POST + SSE`，这样既能传复杂 JSON，又能持续返回 token / tool 事件。
5. 模型选择采用 `provider + model` 双字段，便于你理解“同一个 Agent 编排层如何切换不同大模型”。

## 快速开始

### 1. 安装依赖

```bash
pnpm install
```

### 2. 配置环境变量

复制 `apps/api/.env.example` 为 `apps/api/.env`。

你不需要一次性填完所有提供商，只需要填你当前想实验的那一组即可。

示例：

```env
OPENAI_API_KEY=your_openai_api_key_here
OPENAI_MODEL=gpt-4.1-mini

ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=claude-3-7-sonnet-latest

GOOGLE_API_KEY=
GOOGLE_MODEL=gemini-2.5-flash

QWEN_API_KEY=
QWEN_MODEL=qwen-max
QWEN_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1

KIMI_API_KEY=
KIMI_MODEL=moonshot-v1-8k
KIMI_BASE_URL=https://api.moonshot.cn/v1

PORT=3000
```

### 3. 启动开发环境

```bash
pnpm dev
```

默认地址：

- 前端：[http://localhost:5173](http://localhost:5173)
- 后端：[http://localhost:3000](http://localhost:3000)

### 4. 构建

```bash
pnpm build
```

## 你能学到什么

### 前端

- 如何用 `fetch + ReadableStream + eventsource-parser` 解析 SSE
- 如何把 `provider + model` 作为可切换的 Agent 运行参数
- 如何用 `Streamdown` 在 token 逐步到达时渲染 Markdown
- 如何用 `react-hook-form + zod` 管理 Skill / MCP 表单
- 如何用 `Zustand persist` 保存本地 agent 配置

### 后端

- 如何用 `LangChain createAgent()` 创建一个基础 Agent
- 如何为不同 provider 构造不同的 `ChatModel`
- 如何把 Qwen / Kimi 这类 OpenAI-compatible 平台接到统一工厂里
- 如何动态拼接 Skill 到系统提示词
- 如何把前端传来的 MCP 配置翻译成 LangChain tools
- 如何把 LangChain 的流式事件转成前端更容易消费的 SSE 事件

## 请求结构

前端发送到后端的核心结构如下：

```json
{
  "message": "解释一下当前启用的 skill 和 MCP 怎么协作",
  "provider": "openai",
  "model": "gpt-4.1-mini",
  "systemPrompt": "请把回答当成一次 agent 开发辅导",
  "messages": [{ "role": "user", "content": "你好" }],
  "skills": [],
  "mcpServers": []
}
```

后端按以下顺序处理：

1. 校验请求
2. 根据 `provider` 构造 LangChain ChatModel
3. 连接启用的 MCP servers
4. 拼接 Skill / MCP 信息到系统提示词
5. 创建 LangChain Agent
6. 把 `meta` / `token` / `tool` / `done` / `error` 事件通过 SSE 发回前端

## 注意事项

- `stdio` MCP 会在后端本机执行命令，使用前请确认命令来源可信。
- 当前是学习型实现，优先强调清晰结构与注释，不追求生产级鉴权与多租户隔离。
- 当前版本已移除 `zod / resolver` 对前端构建的阻塞；本轮已确认前后端构建通过，且后端技能运行测试通过。

## 相关文档

- 技术选型调研见 `docs/research.md`
- 后端执行说明见 `apps/api/README.md`

## Skill Package 升级说明

现在的 `Skill` 不再只是“名称 + 描述 + 指令正文”，而是会在后端被组装成一个临时 skill package：

- `scripts/`：支持 `js`、`ts`、`py` 三类脚本；启用后会注册成动态 Tool，也可选配 `inputSchema / outputSchema` 做结构化 I/O。
- `references/`：补充文档、规则、领域知识，可通过 `read_skill_package_file` 按需读取。
- `assets/`：模板、样板代码、输出骨架；脚本运行时也可按相对路径读取。
- `agents/`：常见用法是放 `agents/openai.yaml` 一类 UI 元数据文件。

### 脚本运行约定

- 未配置 `inputSchema` 时，Agent 调用脚本 Tool 会把一个 `input` 字符串写入脚本 `stdin`。
- 配置 `inputSchema` 后，Tool 会按 JSON Schema 暴露结构化参数，运行时会把参数 JSON 写入 `stdin`。
- 未配置 `outputSchema` 时，脚本的 `stdout` 会作为 Tool 输出文本返回给 Agent。
- 配置 `outputSchema` 后，脚本必须向 `stdout` 输出合法 JSON；运行时会先校验，再把结果返回给 Agent。
- 脚本运行目录包含当前 skill 的 `scripts/`、`references/`、`assets/`、`agents/`。
- 关闭“暴露”后，文件仍会保留在 skill package 中，便于其他脚本 import 或读取，但不会直接暴露给 Agent。
- 由于脚本会在后端宿主机执行，请只启用可信代码。
