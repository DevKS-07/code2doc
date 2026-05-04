import { LLMProvider, LLMRequest, LLMResponse } from '../types';
import { LLMConfig } from '../../config/schema';

export class AnthropicProvider implements LLMProvider {
  readonly name = 'anthropic';
  private client: any;

  constructor(private readonly config: LLMConfig) {
    const Anthropic = require('@anthropic-ai/sdk');
    this.client = new Anthropic.default({ apiKey: config.apiKey ?? process.env.ANTHROPIC_API_KEY });
  }

  async complete(request: LLMRequest): Promise<LLMResponse> {
    const response = await this.client.messages.create({
      model: this.config.model,
      max_tokens: request.maxTokens ?? this.config.maxTokens ?? 2048,
      system: request.systemPrompt,
      messages: [{ role: 'user', content: request.prompt }],
    });

    const text = response.content.find((b: any) => b.type === 'text')?.text ?? '';
    return {
      text,
      inputTokens: response.usage?.input_tokens,
      outputTokens: response.usage?.output_tokens,
    };
  }
}
