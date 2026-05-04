import { LLMProvider } from './types';
import { LLMConfig } from '../config/schema';
import { MockProvider } from './providers/mock';
import { OpenAIProvider } from './providers/openai';
import { AnthropicProvider } from './providers/anthropic';
import { LocalProvider } from './providers/local';

export function createLLMProvider(config: LLMConfig): LLMProvider {
  switch (config.provider) {
    case 'openai':    return new OpenAIProvider(config);
    case 'anthropic': return new AnthropicProvider(config);
    case 'local':     return new LocalProvider(config);
    case 'mock':      return new MockProvider();
    default:
      throw new Error(`Unknown LLM provider: "${(config as any).provider}". Valid options: openai, anthropic, local, mock`);
  }
}
