# API 后端执行流程说明

这个目录是后端 API 项目，职责是：

- 接收前端发来的聊天请求
- 校验请求体并筛选启用的 `Skill` / `MCP Server`
- 用 `LangChain` 创建并运行 Agent
- 根据 `provider` 切换 `GPT / Claude / Gemini / Qwen / Kimi`
- 按需通过 SSE 实时推回，或以 JSON 一次性返回最终结果
- 在请求结束或中断时释放 MCP 连接等运行时资源

## 关键文件

```text
src/
  main.ts                                 应用启动入口，配置 CORS / ValidationPipe / 监听端口
  app.module.ts                           根模块，装配 ConfigModule 与 ChatModule
  chat/
    chat.module.ts                        聊天能力模块
    chat.controller.ts                    HTTP 入口，接收请求并处理断连取消
    chat.service.ts                       核心编排：模型工厂、MCP runtime、Agent、SSE
    dto/chat-request.dto.ts               请求体结构定义与校验规则
    types/model-provider.ts               provider 类型定义
    providers/model-provider.config.ts    provider 配置表
    providers/langchain-model.factory.ts  LangChain 模型工厂
    runtime/agent-system-prompt.ts        系统提示词拼装
    runtime/skill-instructions.ts         Skill 提示拼装
    runtime/runtime-capabilities.tool.ts  运行时能力 Tool
    runtime/mcp-runtime.factory.ts        MCP -> LangChain tools
    runtime/langchain-message.utils.ts    LangChain 消息 / 流式事件转换
```

## 接口入口

- 路由：`POST /api/chat`
- 返回方式：`application/json`
- 路由：`POST /api/chat/stream`
- 返回方式：`text/event-stream`（SSE）
- 控制器：`src/chat/chat.controller.ts`

## 请求体示例

```json
{
  "message": "请解释这次请求的执行逻辑",
  "stream": false,
  "provider": "openai",
  "model": "gpt-4.1-mini",
  "systemPrompt": "请把回答当成一次 Agent 开发教学",
  "messages": [{ "role": "user", "content": "你好" }],
  "skills": [
    {
      "id": "skill-1",
      "name": "code-review",
      "description": "解释代码检查流程",
      "instructions": "优先解释步骤和原因",
      "enabled": true
    }
  ],
  "mcpServers": []
}
```

## 执行流程

`ChatService.chat()` 与 `ChatService.streamChat()` 共用同一套 Agent 准备逻辑，差别只在执行方式：

- `stream: true` 时走 `agent.streamEvents()`，逐条转发 `meta / token / tool / done / error`
- `stream: false` 时走 `agent.invoke()`，等待 Agent 结束后一次性返回 `{ meta, content }`

流式分支 `ChatService.streamChat()` 的核心步骤是：

1. 打开 SSE 通道
2. 过滤启用的 `skills` 与 `mcpServers`
3. 根据 `provider + model` 构造 LangChain `ChatModel`
4. 把 MCP 配置转换成 LangChain tools
5. 组合系统提示词
6. 创建 LangChain Agent
7. 把 LangChain 流式事件转成 `meta / token / tool / done / error`
8. 请求结束后关闭 MCP 连接

## 支持的环境变量

至少需要填写你当前要调用的那一组：

```env
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4.1-mini
OPENAI_BASE_URL=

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
```

## 为什么要拆文件

这次后端没有把所有逻辑都塞进 `chat.service.ts`，而是拆成：

- `providers/*`：解决“选哪个模型、怎么初始化”
- `runtime/*tool.ts`：解决“有哪些工具给 Agent 用”
- `runtime/*mcp*.ts`：解决“MCP 怎样连接并暴露成 tools”
- `runtime/*prompt*.ts`：解决“Skill 怎样影响 Agent 提示词”

这样你在学习时，可以把 Agent 系统拆成 4 个维度去看：

1. 模型层
2. Prompt 层
3. Tool 层
4. Runtime 编排层

## 本轮已验证

- `pnpm --filter api build`
- `pnpm --filter api exec jest --runInBand --passWithNoTests`

如果你要继续扩展：

- 新增 provider：优先改 `src/chat/providers/`
- 新增教学型 Tool：优先改 `src/chat/runtime/runtime-capabilities.tool.ts` 或新增同目录文件
- 新增 Skill 拼装规则：优先改 `src/chat/runtime/skill-instructions.ts`
- 新增 MCP 连接策略：优先改 `src/chat/runtime/mcp-runtime.factory.ts`

## Skill Package Runtime

`Skill` 现在支持更接近真实 skill 目录的结构：

```json
{
  "id": "skill-1",
  "name": "frontend-reviewer",
  "description": "Review packaged frontend skills",
  "instructions": "Prefer packaged scripts and references when they help.",
  "enabled": true,
  "scripts": [
    {
      "id": "script-1",
      "path": "summarize.ts",
      "description": "Summarize stdin as markdown",
      "content": "const chunks: string[] = []",
      "enabled": true,
      "language": "typescript",
      "inputSchema": "{ \"type\": \"object\", \"properties\": { \"topic\": { \"type\": \"string\" } }, \"required\": [\"topic\"] }",
      "outputSchema": "{ \"type\": \"object\", \"properties\": { \"summary\": { \"type\": \"string\" } }, \"required\": [\"summary\"] }"
    }
  ],
  "references": [
    {
      "id": "ref-1",
      "path": "guide.md",
      "description": "Review checklist",
      "content": "# Guide",
      "enabled": true
    }
  ],
  "assets": [],
  "agents": [
    {
      "id": "agent-1",
      "path": "openai.yaml",
      "description": "UI metadata",
      "content": "display_name: Frontend Reviewer",
      "enabled": true
    }
  ]
}
```

### Runtime rules

- 后端会为每个启用的 skill 创建一个临时目录，并写入 `SKILL.md`、`scripts/`、`references/`、`assets/`、`agents/`。
- 启用的 `scripts/` 文件会注册成 LangChain 动态 Tool；目前支持 `javascript`、`typescript`、`python`。
- `scripts[].inputSchema` 可选；配置后会以 JSON Schema 形式暴露结构化 Tool 参数，并在运行时校验入参。
- `scripts[].outputSchema` 可选；配置后脚本必须输出合法 JSON，运行时会按 schema 校验后再返回。
- `typescript` 脚本会在运行前转译为可执行 JS，再由 Node.js 执行。
- `references/`、`assets/`、`agents/` 中启用的文件可通过 `read_skill_package_file` Tool 按需读取。
- 所有 package 文件都会写入临时目录，因此脚本可以通过相对路径读取同 skill 下的 references/assets/agents，即便这些文件未暴露给 Agent。
- 脚本会在后端宿主机上执行；生产化前应补充隔离、超时、鉴权与审计策略。

## 本轮已验证

- `pnpm --filter api test -- --runInBand skill-runtime.factory.spec.ts`
- `pnpm --filter api build`
- `pnpm --filter web build`
