import { LLMProvider, LLMRequest, LLMResponse } from '../types';
import { LLMConfig } from '../../config/schema';

export class LocalProvider implements LLMProvider {
  readonly name = 'local';
  private readonly baseUrl: string;

  constructor(private readonly config: LLMConfig) {
    this.baseUrl = config.baseUrl ?? process.env.LOCAL_LLM_BASE_URL ?? 'http://localhost:11434';
  }

  async complete(request: LLMRequest): Promise<LLMResponse> {
    const prompt = request.systemPrompt
      ? `${request.systemPrompt}\n\n${request.prompt}`
      : request.prompt;

    const res = await fetch(`${this.baseUrl}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: this.config.model, prompt, stream: false }),
    });

    if (!res.ok) throw new Error(`Local LLM error: ${res.status} ${res.statusText}`);
    const data = (await res.json()) as { response?: string };
    return { text: data.response ?? '' };
  }
}
