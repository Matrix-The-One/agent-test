import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import {
  DEFAULT_MODEL_BY_PROVIDER,
  DEFAULT_PROVIDER,
} from '@/lib/model-providers'
import { normalizeSkillDefinition } from '@/lib/skill-package'
import type { McpDefinition, SkillDefinition } from '@/types/playground'

type PlaygroundStore = {
  apiBaseUrl: string
  useStreaming: boolean
  provider: 'openai' | 'anthropic' | 'google' | 'qwen' | 'kimi'
  model: string
  systemPrompt: string
  skills: SkillDefinition[]
  mcpServers: McpDefinition[]
  setApiBaseUrl: (value: string) => void
  setUseStreaming: (value: boolean) => void
  setProvider: (value: 'openai' | 'anthropic' | 'google' | 'qwen' | 'kimi') => void
  setModel: (value: string) => void
  setSystemPrompt: (value: string) => void
  addSkill: (skill: SkillDefinition) => void
  updateSkill: (skill: SkillDefinition) => void
  removeSkill: (skillId: string) => void
  toggleSkill: (skillId: string) => void
  addMcpServer: (server: McpDefinition) => void
  updateMcpServer: (server: McpDefinition) => void
  removeMcpServer: (serverId: string) => void
  toggleMcpServer: (serverId: string) => void
}

const demoSkill: SkillDefinition = {
  id: crypto.randomUUID(),
  name: 'Explain First',
  description: '回答前先解释技能与工具会如何协作。',
  instructions:
    '当用户提问与 agent 架构、技能系统、MCP 工具有关时，请先用 2~4 句话说明你准备如何回答，再给出正式内容。',
  enabled: true,
  scripts: [],
  references: [],
  assets: [],
  agents: [],
}

export const usePlaygroundStore = create<PlaygroundStore>()(
  persist(
    (set) => ({
      apiBaseUrl: '/api',
      useStreaming: true,
      provider: DEFAULT_PROVIDER,
      model: DEFAULT_MODEL_BY_PROVIDER[DEFAULT_PROVIDER],
      systemPrompt: '请把回答当成一次 agent 开发学习辅导。',
      skills: [normalizeSkillDefinition(demoSkill)],
      mcpServers: [],
      setApiBaseUrl: (value) => set({ apiBaseUrl: value }),
      setUseStreaming: (value) => set({ useStreaming: value }),
      setProvider: (value) =>
        set(() => ({
          provider: value,
          model: DEFAULT_MODEL_BY_PROVIDER[value],
        })),
      setModel: (value) => set({ model: value }),
      setSystemPrompt: (value) => set({ systemPrompt: value }),
      addSkill: (skill) =>
        set((state) => ({
          skills: [normalizeSkillDefinition(skill), ...state.skills],
        })),
      updateSkill: (skill) =>
        set((state) => ({
          skills: state.skills.map((item) =>
            item.id === skill.id ? normalizeSkillDefinition(skill) : item,
          ),
        })),
      removeSkill: (skillId) =>
        set((state) => ({
          skills: state.skills.filter((skill) => skill.id !== skillId),
        })),
      toggleSkill: (skillId) =>
        set((state) => ({
          skills: state.skills.map((skill) =>
            skill.id === skillId ? { ...skill, enabled: !skill.enabled } : skill,
          ),
        })),
      addMcpServer: (server) =>
        set((state) => ({ mcpServers: [server, ...state.mcpServers] })),
      updateMcpServer: (server) =>
        set((state) => ({
          mcpServers: state.mcpServers.map((item) =>
            item.id === server.id ? server : item,
          ),
        })),
      removeMcpServer: (serverId) =>
        set((state) => ({
          mcpServers: state.mcpServers.filter((server) => server.id !== serverId),
        })),
      toggleMcpServer: (serverId) =>
        set((state) => ({
          mcpServers: state.mcpServers.map((server) =>
            server.id === serverId
              ? { ...server, enabled: !server.enabled }
              : server,
          ),
        })),
    }),
    {
      name: 'agent-playground-storage',
      version: 3,
      storage: createJSONStorage(() => localStorage),
      migrate: (persistedState) => {
        const state = (persistedState as Partial<PlaygroundStore> | undefined) ?? {}

        return {
          ...state,
          useStreaming: state.useStreaming ?? true,
          skills: Array.isArray(state.skills)
            ? state.skills.map((skill) => normalizeSkillDefinition(skill))
            : [normalizeSkillDefinition(demoSkill)],
        }
      },
      partialize: (state) => ({
        apiBaseUrl: state.apiBaseUrl,
        useStreaming: state.useStreaming,
        provider: state.provider,
        model: state.model,
        systemPrompt: state.systemPrompt,
        skills: state.skills,
        mcpServers: state.mcpServers,
      }),
    },
  ),
)
