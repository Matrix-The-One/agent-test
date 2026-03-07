# API 后端执行流程说明

这个目录是后端 API 项目，职责是：

- 接收前端发来的聊天请求
- 校验请求体并筛选启用的 `Skill` / `MCP Server`
- 调用 `@openai/agents` 创建并运行 Agent
- 将模型输出和工具调用过程通过 SSE 实时推回前端
- 在请求结束或中断时释放 MCP 连接等运行时资源

## 关键文件

```text
src/
  main.ts                    应用启动入口，配置 CORS / ValidationPipe / 监听端口
  app.module.ts              根模块，装配 ConfigModule 与 ChatModule
  chat/
    chat.module.ts           聊天能力模块
    chat.controller.ts       HTTP 入口，接收请求并处理断连取消
    chat.service.ts          核心编排：MCP 连接、Agent 创建、流式转发
    dto/chat-request.dto.ts  请求体结构定义与校验规则
```

## 接口入口

- 路由：`POST /api/chat/stream`
- 控制器：`src/chat/chat.controller.ts`
- 返回方式：`text/event-stream`（SSE）

前端会把当前会话需要的内容一起提交给后端，例如：

```json
{
  "message": "请解释这次请求的执行逻辑",
  "model": "gpt-4.1-mini",
  "systemPrompt": "请把回答当成一次 Agent 开发教学",
  "messages": [
    { "role": "user", "content": "你好" }
  ],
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

## 请求时序图

```mermaid
sequenceDiagram
    autonumber
    participant FE as 前端页面
    participant Controller as ChatController 控制器
    participant Service as ChatService 服务
    participant Config as ConfigService 配置
    participant MCP as MCP 运行时
    participant AgentSDK as OpenAI Agents SDK

    FE->>Controller: POST /api/chat/stream
    Controller->>Controller: 创建 AbortController
    Controller->>Service: 调用 streamChat(payload, response, signal)

    Service->>FE: 建立 SSE 响应头
    Service->>Config: 读取 OPENAI_API_KEY / OPENAI_MODEL
    Service->>Service: 过滤启用的 skills / mcpServers
    Service->>Service: 构建 MCPServer 实例
    Service->>MCP: connectMcpServers(...)

    alt MCP 部分连接失败
        MCP-->>Service: 返回 active 与 errors
        Service-->>FE: event: meta（附带 failedMcpServers / warnings）
    else MCP 全部连接成功
        MCP-->>Service: 返回 active
        Service-->>FE: event: meta（附带 activeMcpServers）
    end

    Service->>Service: 拼接 instructions
    Service->>AgentSDK: 创建 Agent
    Service->>AgentSDK: run(agent, inputItems, { stream: true, signal })

    loop 持续接收流式事件
        AgentSDK-->>Service: output_text_delta
        Service-->>FE: event: token

        AgentSDK-->>Service: tool_called / tool_output
        Service-->>FE: event: tool
    end

    AgentSDK-->>Service: completed + finalOutput
    Service-->>FE: event: done

    alt 运行出错且客户端未断开
        Service-->>FE: event: error
    else 客户端主动断开
        FE-xController: 关闭连接
        Controller->>Service: signal.abort()
    end

    Service->>MCP: close()
    Service-->>FE: response.end()
```

## 执行流程拆解

### 1. 应用启动

入口在 `src/main.ts`：

1. 创建 Nest 应用实例
2. 开启 CORS，让前端可以直接访问 API
3. 注册全局 `ValidationPipe`
4. 监听端口，对外提供 HTTP 服务

这里的 `ValidationPipe` 很关键，它会在请求进入控制器前完成：

- DTO 校验
- 多余字段裁剪（`whitelist`）
- 基础类型转换（`transform`）
- 非白名单字段拦截（`forbidNonWhitelisted`）

### 2. 模块装配

模块关系如下：

- `AppModule`
  - 加载全局 `ConfigModule`
  - 挂载 `ChatModule`
- `ChatModule`
  - 暴露 `ChatController`
  - 注入 `ChatService`

也就是说，请求链路是：

`main.ts -> AppModule -> ChatModule -> ChatController -> ChatService`

### 3. 控制器接收请求

`ChatController` 只做协议层工作，不负责编排 Agent 逻辑：

1. 接收 `ChatRequestDto`
2. 为当前请求创建 `AbortController`
3. 监听 `request.close`
4. 若客户端断开，触发 `abortController.abort()`
5. 将 `payload + response + signal` 交给 `ChatService`

这样做的意义是：

- 浏览器中断请求时，后端能停止后续 Agent / MCP 调用
- 避免连接已经断开后还继续占用模型和工具资源

### 4. Service 建立 SSE 通道

`ChatService.streamChat()` 进入后，第一步不是直接调用模型，而是先：

1. 设置 `Content-Type: text/event-stream`
2. 设置 `Cache-Control: no-cache`
3. 设置 `Connection: keep-alive`
4. `flushHeaders()` 立刻把响应头发给前端

这样前端就能持续接收后续的 `meta`、`token`、`tool`、`done`、`error` 事件。

### 5. 校验运行条件

在真正运行 Agent 之前，会先检查：

- `OPENAI_API_KEY` 是否存在

如果缺失：

- 直接发送 `error` 事件
- 结束响应
- 不进入后续模型调用流程

这是一次典型的“前置失败”，避免把错误拖到更深层才暴露。

### 6. 过滤启用项并构建 MCP 实例

请求体里的 `skills`、`mcpServers` 可能很多，但真正参与本轮请求的只有：

- `enabled === true` 的 `skills`
- `enabled === true` 的 `mcpServers`

随后 `ChatService` 会把这些 MCP 配置转换成 SDK 实例：

- `streamable-http` -> `MCPServerStreamableHttp`
- `stdio` -> `MCPServerStdio`

如果某个 MCP 配置不完整：

- HTTP 类型缺 `url`
- stdio 类型缺 `command`

则不会直接抛异常，而是：

1. 写入 warning
2. 跳过该 MCP
3. 继续处理其他可用 MCP

这让系统具备“部分可用”的容错能力。

### 7. 建立 MCP 运行时连接

创建实例后，Service 调用 `connectMcpServers()` 建立真正的运行时连接。

当前策略是：

- `strict: false`
- `dropFailed: true`
- `connectInParallel: true`

含义分别是：

- 不要求所有 MCP 都成功
- 连接失败的 MCP 会被丢弃
- 多个 MCP 并行连接，减少等待时间

连接完成后，会拿到：

- `active`：真正可用的 MCP 列表
- `errors`：连接失败信息

然后马上向前端发送一条 `meta` 事件，帮助界面展示：

- 当前模型
- 启用的 skills
- 成功连接的 MCP
- 失败的 MCP
- 构建时 warning

### 8. 创建 Agent

运行上下文准备完成后，Service 会创建 `Agent`。创建时主要注入三类信息：

1. `model`
   - 优先用请求中的 `payload.model`
   - 否则使用环境变量 `OPENAI_MODEL`
   - 再否则回退到默认值

2. `instructions`
   - 系统提示词
   - 当前启用的 skill 描述和 instructions
   - 当前 MCP 列表摘要

3. `tools`
   - 额外注册一个 `list_runtime_capabilities` 工具
   - 让 Agent 在运行时可以查看本轮启用了哪些能力

同时把成功连接的 `runtimeMcpServers.active` 挂到 Agent 上，作为本轮可调用的外部能力。

### 9. 组装输入并运行 Agent

Service 会将：

- 历史消息 `messages`
- 当前用户输入 `message`

转换成 Agents SDK 需要的输入项，然后调用：

```ts
run(agent, inputItems, {
  stream: true,
  signal,
})
```

这里的关键点：

- `stream: true` 表示以流式方式返回事件
- `signal` 来自控制器的 `AbortController`
- 客户端断开时，这里可以尽早停止执行

### 10. 转发流式事件到前端

运行过程中，Service 会遍历 `result` 返回的异步流，并把 SDK 事件翻译成前端更容易消费的 SSE 事件。

#### `token`
当捕获到模型文本增量时：

- 读取 `output_text_delta`
- 发送 `event: token`
- 同时把增量拼接到 `accumulatedText`

#### `tool`
当捕获到工具调用时：

- `tool_called` -> 通知前端“哪个工具被调用了”
- `tool_output` -> 通知前端“工具输出了什么”

工具输出会做一次裁剪，避免返回过长内容撑爆前端显示。

### 11. 发送最终结果

流式事件读完以后，Service 还会等待：

- `await result.completed`

确认整次运行完全结束后，再发送：

- `event: done`

其中 `done.content` 的来源优先级是：

1. `result.finalOutput`
2. 如果 `finalOutput` 不是字符串，则回退到累计的 `accumulatedText`

这样前端既能实时看到过程，也能在结尾拿到一份完整答案。

### 12. 错误处理与资源释放

无论成功还是失败，`finally` 中都会执行：

1. `runtimeMcpServers?.close()`
2. 如果响应还没结束，则 `response.end()`

如果是普通错误：

- 发送 `event: error`

如果是用户主动断开触发的 `abort`：

- 不再额外写错误事件
- 直接走清理逻辑

这样可以避免“连接已经断了，后端还继续写响应”的问题。

## SSE 事件协议

后端当前会发出以下几类事件：

### `meta`
用于告诉前端本轮运行上下文：

```json
{
  "model": "gpt-4.1-mini",
  "activeSkills": ["code-review"],
  "activeMcpServers": ["filesystem"],
  "failedMcpServers": [],
  "warnings": []
}
```

### `token`
模型增量输出：

```json
{ "delta": "你好" }
```

### `tool`
工具调用过程：

```json
{ "phase": "called", "name": "search" }
```

或：

```json
{ "phase": "output", "output": "..." }
```

### `done`
最终完整结果：

```json
{ "content": "最终回答" }
```

### `error`
执行失败信息：

```json
{ "message": "错误描述" }
```

## 快速排查顺序

如果你要调试一条请求，建议按下面顺序看：

1. `src/main.ts`
   - 看全局启动配置是否影响请求进入
2. `src/chat/dto/chat-request.dto.ts`
   - 看请求体是否会在 DTO 校验阶段被拦截
3. `src/chat/chat.controller.ts`
   - 看是否创建了取消信号、是否把参数传对
4. `src/chat/chat.service.ts`
   - 看 MCP 构建、Agent 创建、SSE 转发和错误处理

## 本地运行

```bash
pnpm install
pnpm --filter api dev
```

默认端口：`3000`

## 构建与检查

```bash
pnpm --filter api build
pnpm --filter api test
pnpm --filter api test:e2e
```
