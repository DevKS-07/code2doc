import { LLMProvider, LLMRequest, LLMResponse } from '../types';

export class MockProvider implements LLMProvider {
  readonly name = 'mock';

  async complete(request: LLMRequest): Promise<LLMResponse> {
    const preview = request.prompt.split('\n')[0].slice(0, 60);
    return {
      text: `[mock] Auto-generated documentation for: ${preview}...`,
      inputTokens: request.prompt.length,
      outputTokens: 50,
    };
  }
}
