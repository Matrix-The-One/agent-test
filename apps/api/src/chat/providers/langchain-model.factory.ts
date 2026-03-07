import { ChatAnthropic } from '@langchain/anthropic';
import { ChatGoogleGenerativeAI } from '@langchain/google-genai';
import { ChatOpenAI } from '@langchain/openai';
import { ConfigService } from '@nestjs/config';
import {
  DEFAULT_MODEL_PROVIDER,
  type ModelProvider,
} from '../types/model-provider';
import { resolveModelProviderConfig } from './model-provider.config';

type LangChainChatModel = ChatAnthropic | ChatGoogleGenerativeAI | ChatOpenAI;

export type ResolvedChatModel = {
  provider: ModelProvider;
  model: string;
  client: LangChainChatModel;
};

type OpenAiCompatibleClientOptions = {
  baseURL: string;
};

// 这个工厂专门负责“根据 provider 选择正确的 LangChain ChatModel”。
// 这样后续如果你想继续接第三方兼容 OpenAI 的模型，只需要在这里新增分支。
export function createLangChainChatModel(
  configService: ConfigService,
  input: {
    provider?: ModelProvider;
    model?: string;
  },
): ResolvedChatModel {
  const provider = input.provider ?? DEFAULT_MODEL_PROVIDER;
  const providerConfig = resolveModelProviderConfig(provider);
  const apiKey = configService.get<string>(providerConfig.apiKeyEnv)?.trim();

  if (!apiKey) {
    throw new Error(
      `Missing ${providerConfig.apiKeyEnv}. Please configure it in apps/api/.env before calling ${providerConfig.label}.`,
    );
  }

  const model =
    input.model?.trim() ||
    configService.get<string>(providerConfig.modelEnv)?.trim() ||
    providerConfig.defaultModel;

  switch (provider) {
    case 'openai':
      return {
        provider,
        model,
        client: new ChatOpenAI({
          apiKey,
          model,
          temperature: 0.2,
          maxRetries: 2,
          configuration: buildOpenAiCompatibleConfig(
            getOptionalConfigValue(configService, providerConfig.baseUrlEnv),
          ),
        }),
      };
    case 'anthropic':
      return {
        provider,
        model,
        client: new ChatAnthropic({
          apiKey,
          model,
          temperature: 0.2,
          maxRetries: 2,
        }),
      };
    case 'google':
      return {
        provider,
        model,
        client: new ChatGoogleGenerativeAI({
          apiKey,
          model,
          temperature: 0.2,
          maxRetries: 2,
        }),
      };
    case 'qwen':
    case 'kimi': {
      const baseUrl =
        getOptionalConfigValue(configService, providerConfig.baseUrlEnv) ||
        providerConfig.defaultBaseUrl;

      return {
        provider,
        model,
        client: new ChatOpenAI({
          apiKey,
          model,
          temperature: 0.2,
          maxRetries: 2,
          configuration: buildOpenAiCompatibleConfig(baseUrl),
        }),
      };
    }
  }
}

function getOptionalConfigValue(
  configService: ConfigService,
  key?: string,
): string | undefined {
  if (!key) {
    return undefined;
  }

  return configService.get<string>(key)?.trim();
}

function buildOpenAiCompatibleConfig(
  baseUrl?: string,
): OpenAiCompatibleClientOptions | undefined {
  if (!baseUrl) {
    return undefined;
  }

  return {
    baseURL: baseUrl,
  } satisfies OpenAiCompatibleClientOptions;
}
