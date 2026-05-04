import { LLMProvider, LLMRequest, LLMResponse } from '../types';
import { LLMConfig } from '../../config/schema';

export class OpenAIProvider implements LLMProvider {
  readonly name = 'openai';
  private client: any;

  constructor(private readonly config: LLMConfig) {
    // Lazy-require so the dep is optional at runtime
    const { OpenAI } = require('openai');
    this.client = new OpenAI({ apiKey: config.apiKey ?? process.env.OPENAI_API_KEY });
  }

  async complete(request: LLMRequest): Promise<LLMResponse> {
    const messages: Array<{ role: string; content: string }> = [];
    if (request.systemPrompt) messages.push({ role: 'system', content: request.systemPrompt });
    messages.push({ role: 'user', content: request.prompt });

    const response = await this.client.chat.completions.create({
      model: this.config.model,
      messages,
      max_tokens: request.maxTokens ?? this.config.maxTokens ?? 2048,
      temperature: request.temperature ?? this.config.temperature ?? 0.2,
    });

    return {
      text: response.choices[0]?.message?.content ?? '',
      inputTokens: response.usage?.prompt_tokens,
      outputTokens: response.usage?.completion_tokens,
    };
  }
}
