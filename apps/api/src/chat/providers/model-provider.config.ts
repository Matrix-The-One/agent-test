import type { ModelProvider } from '../types/model-provider';

type ModelProviderConfig = {
  label: string;
  apiKeyEnv: string;
  modelEnv: string;
  baseUrlEnv?: string;
  defaultBaseUrl?: string;
  defaultModel: string;
};

// 这里把“运行一个模型需要哪些环境变量”集中起来，便于学习多提供商接入时的差异。
export const MODEL_PROVIDER_CONFIG: Record<ModelProvider, ModelProviderConfig> =
  {
    openai: {
      label: 'OpenAI / GPT',
      apiKeyEnv: 'OPENAI_API_KEY',
      modelEnv: 'OPENAI_MODEL',
      baseUrlEnv: 'OPENAI_BASE_URL',
      defaultModel: 'gpt-4.1-mini',
    },
    anthropic: {
      label: 'Anthropic / Claude',
      apiKeyEnv: 'ANTHROPIC_API_KEY',
      modelEnv: 'ANTHROPIC_MODEL',
      defaultModel: 'claude-3-7-sonnet-latest',
    },
    google: {
      label: 'Google / Gemini',
      apiKeyEnv: 'GOOGLE_API_KEY',
      modelEnv: 'GOOGLE_MODEL',
      defaultModel: 'gemini-2.5-flash',
    },
    qwen: {
      label: 'Qwen / DashScope Compatible',
      apiKeyEnv: 'QWEN_API_KEY',
      modelEnv: 'QWEN_MODEL',
      baseUrlEnv: 'QWEN_BASE_URL',
      defaultBaseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      defaultModel: 'qwen-max',
    },
    kimi: {
      label: 'Moonshot / Kimi Compatible',
      apiKeyEnv: 'KIMI_API_KEY',
      modelEnv: 'KIMI_MODEL',
      baseUrlEnv: 'KIMI_BASE_URL',
      defaultBaseUrl: 'https://api.moonshot.cn/v1',
      defaultModel: 'moonshot-v1-8k',
    },
  };

export function resolveModelProviderConfig(provider: ModelProvider) {
  return MODEL_PROVIDER_CONFIG[provider];
}
