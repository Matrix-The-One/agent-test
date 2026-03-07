# 社区方案调研

## 1. 流式 Markdown 展示

### 方案 A：`Streamdown`

- 定位：Vercel 推出的 React Markdown 渲染库，专门面向 AI streaming 场景
- 特点：强调“drop-in replacement for react-markdown, designed for AI-powered streaming”
- 适合本项目的原因：
  - 专门处理“内容还没生成完”的 Markdown
  - 开源，且文档直接把自己定位到 AI streaming 场景
  - 与 React 19 兼容

链接：

- <https://github.com/vercel/streamdown>
- <https://streamdown.ai>

### 方案 B：`react-markdown`

- 定位：React 社区最广泛使用的 Markdown 渲染基础库之一
- 特点：生态成熟、插件多、适合静态或完整 Markdown
- 结论：它仍然是基础盘，但对“不完整 Markdown 的流式体验”不如 `Streamdown` 更贴题

链接：

- <https://github.com/remarkjs/react-markdown>

### 结论

本项目最终选择：`Streamdown`

原因：它更贴近“AI 对话 token 逐步到达、用户一边看一边生成”的核心场景。

## 2. 前端流式传输消费

### `eventsource-parser`

- 定位：社区常用的 SSE parser，可配合 `fetch` 的流式响应使用
- 适合原因：
  - 原生 `EventSource` 不支持 `POST`
  - 本项目需要在一个请求里携带 `message + history + skills + MCP` 的复杂 JSON
  - 因此采用 `POST + SSE + eventsource-parser` 是比较主流的折中方案

链接：

- <https://github.com/rexxars/eventsource-parser>

## 3. 浏览器本地存储方案

### `Zustand + persist`

- 定位：React 社区当前非常流行的轻量状态管理组合
- 适合原因：
  - Skill / MCP 配置是前端本地偏好数据
  - 不需要引入更重的服务端数据库或同步机制
  - `persist` 可以直接落到 `localStorage`
  - API 简洁，适合学习项目

链接：

- <https://zustand.docs.pmnd.rs/integrations/persisting-store-data>
- <https://github.com/pmndrs/zustand>

## 4. MCP 接入方案

### 当前主流 transport

根据 MCP 官方文档与 OpenAI Agents SDK 文档，当前最常见的两类方式是：

1. `streamable-http`
   - 远端 MCP server
   - 更适合服务化部署
2. `stdio`
   - 本地命令式 MCP server
   - 本地开发与桌面工具集成很常见

链接：

- <https://modelcontextprotocol.io/docs/concepts/transports>
- <https://openai.github.io/openai-agents-js/guides/mcp/>

### 结论

本项目优先实现 `streamable-http` + `stdio`，因为它们覆盖了绝大多数学习与实验场景。

## 5. OpenAI Agent 接入方案

### `@openai/agents`

- 定位：OpenAI 官方 JavaScript/TypeScript Agents SDK
- 优势：
  - 原生支持 Agent 抽象
  - 原生支持流式事件
  - 原生支持 MCP server
  - 比自己从 Responses API 手写 orchestration 更适合学习 Agent runtime

链接：

- <https://github.com/openai/openai-agents-js>
- <https://openai.github.io/openai-agents-js/>

## 6. 本项目最终技术决策

- Markdown 流式渲染：`Streamdown`
- SSE 客户端解析：`eventsource-parser`
- 浏览器本地存储：`Zustand persist`
- MCP 对接：`streamable-http` + `stdio`
- Agent SDK：`@openai/agents`

这套组合的重点不是“最轻”，而是“当前社区接受度高、并且特别适合教学演示”。
