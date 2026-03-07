import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'

import type { McpDefinition, SkillDefinition } from '@/types/playground'

type PlaygroundStore = {
  apiBaseUrl: string
  model: string
  systemPrompt: string
  skills: SkillDefinition[]
  mcpServers: McpDefinition[]
  setApiBaseUrl: (value: string) => void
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
}

export const usePlaygroundStore = create<PlaygroundStore>()(
  persist(
    (set) => ({
      apiBaseUrl: '/api',
      model: 'gpt-4.1-mini',
      systemPrompt: '请把回答当成一次 agent 开发学习辅导。',
      skills: [demoSkill],
      mcpServers: [],
      setApiBaseUrl: (value) => set({ apiBaseUrl: value }),
      setModel: (value) => set({ model: value }),
      setSystemPrompt: (value) => set({ systemPrompt: value }),
      addSkill: (skill) => set((state) => ({ skills: [skill, ...state.skills] })),
      updateSkill: (skill) =>
        set((state) => ({
          skills: state.skills.map((item) => (item.id === skill.id ? skill : item)),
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
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        apiBaseUrl: state.apiBaseUrl,
        model: state.model,
        systemPrompt: state.systemPrompt,
        skills: state.skills,
        mcpServers: state.mcpServers,
      }),
    },
  ),
)
