import { MockProvider } from '../src/llm/providers/mock';
import { createLLMProvider } from '../src/llm/client';

describe('LLM Client — createLLMProvider', () => {
  it('creates a MockProvider for provider="mock"', () => {
    const provider = createLLMProvider({ provider: 'mock', model: 'mock' });
    expect(provider.name).toBe('mock');
  });

  it('throws for an unknown provider', () => {
    expect(() => createLLMProvider({ provider: 'unknown' as any, model: 'x' })).toThrow();
  });
});

describe('MockProvider', () => {
  it('returns a non-empty string response', async () => {
    const provider = new MockProvider();
    const res = await provider.complete({ prompt: 'Explain this function.' });
    expect(typeof res.text).toBe('string');
    expect(res.text.length).toBeGreaterThan(0);
  });

  it('echoes part of the prompt in the response', async () => {
    const provider = new MockProvider();
    const res = await provider.complete({ prompt: 'Describe function parseUser' });
    expect(res.text).toContain('[mock]');
  });

  it('reports token counts', async () => {
    const provider = new MockProvider();
    const res = await provider.complete({ prompt: 'Hello' });
    expect(res.inputTokens).toBeGreaterThan(0);
    expect(res.outputTokens).toBeGreaterThan(0);
  });
});
