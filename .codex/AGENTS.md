# AGENTS

## 项目概览
- 项目名称: `agent-playground-workspace`（界面名为 `Agent Playground`）
- 项目目标: 提供一个面向学习与实验的 Agent 全栈 Playground，支持聊天、Skill 配置、MCP Server 配置与流式响应展示。
- 运行形态: 基于 `pnpm workspace` 的前后端单仓库，包含 `apps/api` 与 `apps/web` 两个应用。
- 核心能力: 前端管理 Skill/MCP 配置并持久化；后端拼接 Agent 指令、连接 MCP Server，并以 SSE 输出流式事件。

## 技术栈
- Monorepo / 包管理: `pnpm workspace`
- 后端: NestJS 11 + TypeScript + `@openai/agents` + OpenAI SDK
- 前端: React 19 + TypeScript + Vite 7
- 表单与状态: `react-hook-form`、`zod`、`zustand`
- UI 与渲染: shadcn 风格组件、Radix UI、`Streamdown`
- 样式: Tailwind CSS 4

## 目录约定
- `apps/api/src/chat`: 聊天接口、DTO、Agent / MCP 集成入口
- `apps/web/src/components`: 聊天区、Skill 管理、MCP 管理与 UI 组件
- `apps/web/src/lib`: API 请求与通用工具
- `apps/web/src/store`: Playground 本地配置持久化
- `apps/web/src/types`: 前后端交互类型
- `docs/research.md`: 方案调研与设计说明
- `.codex/skills/shadcn`: shadcn 相关 Skill 与规则

## 常用命令
- 安装依赖: `pnpm install`
- 同时启动前后端: `pnpm dev`
- 启动后端: `pnpm dev:api`
- 启动前端: `pnpm dev:web`
- 全量构建检查: `pnpm build`
- 工作区检查: `pnpm check`
- 后端测试: `pnpm --filter api test`
- 前端 lint: `pnpm --filter web lint`

## 开发约束
- 变更优先小步提交，避免无关重构。
- 涉及聊天请求结构、Skill 或 MCP 配置结构变更时，同步更新 `apps/api` 的 DTO / 服务逻辑与 `apps/web` 的表单、状态、类型定义。
- 涉及流式协议事件变更时，同步更新前端消费逻辑与后端 SSE 输出。
- 涉及目录结构、运行方式、环境变量或关键依赖变更时，同步更新 `README.md`。
- `.codex/AGENTS.md` 仅用于维护项目规则，不记录任务日志。

## 验证要求
- 至少执行与本次变更直接相关的验证，默认优先 `pnpm build`。
- 仅修改 `apps/api` 时，优先执行 `pnpm --filter api build`，必要时补充 `pnpm --filter api test`。
- 仅修改 `apps/web` 时，优先执行 `pnpm --filter web build`。
- 仅修改 `.codex` 或文档配置时，至少核对目标文件存在、结构完整且内容落位正确。
- 无法执行的检查项必须在结果中明确说明原因与风险。

## 提交约定
- 仅在用户明确要求或任务流程明确要求时创建 commit。
- 每次 commit 仅包含当前任务相关文件，不混入并行任务改动。
- commit message 使用英文类型前缀；冒号后描述语言默认跟随项目文档与本轮用户提问的主要语言。
