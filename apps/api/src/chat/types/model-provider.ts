// 统一维护当前支持的模型提供商，前后端都围绕这一组 provider 进行选择与校验。
export const SUPPORTED_MODEL_PROVIDERS = [
  'openai',
  'anthropic',
  'google',
  'qwen',
  'kimi',
] as const;

export type ModelProvider = (typeof SUPPORTED_MODEL_PROVIDERS)[number];

export const DEFAULT_MODEL_PROVIDER: ModelProvider = 'openai';
