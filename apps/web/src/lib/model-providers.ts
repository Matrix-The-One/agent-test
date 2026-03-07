import type { ModelProvider } from '@/types/playground'

export const MODEL_PROVIDER_OPTIONS: Array<{
  value: ModelProvider
  label: string
  apiKeyEnv: string
  placeholderModel: string
  note: string
}> = [
  {
    value: 'openai',
    label: 'GPT / OpenAI',
    apiKeyEnv: 'OPENAI_API_KEY',
    placeholderModel: 'gpt-4.1-mini',
    note: '官方 OpenAI 模型，也支持你自定义 OPENAI_BASE_URL。',
  },
  {
    value: 'anthropic',
    label: 'Claude / Anthropic',
    apiKeyEnv: 'ANTHROPIC_API_KEY',
    placeholderModel: 'claude-3-7-sonnet-latest',
    note: '使用 LangChain 的 ChatAnthropic 直连 Claude。',
  },
  {
    value: 'google',
    label: 'Gemini / Google',
    apiKeyEnv: 'GOOGLE_API_KEY',
    placeholderModel: 'gemini-2.5-flash',
    note: '使用 LangChain 的 ChatGoogleGenerativeAI 调用 Gemini。',
  },
  {
    value: 'qwen',
    label: 'Qwen / DashScope',
    apiKeyEnv: 'QWEN_API_KEY',
    placeholderModel: 'qwen-max',
    note: '通过 OpenAI Compatible 接口接入，可用 QWEN_BASE_URL 覆盖默认地址。',
  },
  {
    value: 'kimi',
    label: 'Kimi / Moonshot',
    apiKeyEnv: 'KIMI_API_KEY',
    placeholderModel: 'moonshot-v1-8k',
    note: '通过 OpenAI Compatible 接口接入，可用 KIMI_BASE_URL 覆盖默认地址。',
  },
]

export const DEFAULT_PROVIDER: ModelProvider = 'openai'

export const DEFAULT_MODEL_BY_PROVIDER: Record<ModelProvider, string> = {
  openai: 'gpt-4.1-mini',
  anthropic: 'claude-3-7-sonnet-latest',
  google: 'gemini-2.5-flash',
  qwen: 'qwen-max',
  kimi: 'moonshot-v1-8k',
}

export function getProviderOption(provider: ModelProvider) {
  return MODEL_PROVIDER_OPTIONS.find((item) => item.value === provider)
}
