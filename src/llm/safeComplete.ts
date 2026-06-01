import { LLMProvider, LLMRequest, LLMResponse } from './types';
import { logger } from '../utils/logger';

// Wraps llm.complete so a provider failure (network error, rate limit, etc.)
// degrades gracefully to `fallback` instead of aborting the whole run — the
// static documentation (file tree, stats, diagrams, JSDoc, heuristics) is
// produced without any LLM call and should always be written.
export async function safeComplete(
  llm: LLMProvider,
  request: LLMRequest,
  fallback = '',
): Promise<LLMResponse> {
  try {
    return await llm.complete(request);
  } catch (err) {
    logger.warn(`LLM completion failed (${llm.name}): ${(err as Error).message}`);
    return { text: fallback };
  }
}
