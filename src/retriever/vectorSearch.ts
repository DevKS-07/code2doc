import { SemanticEmbeddings } from '../semantic/schema';

export interface SearchResult {
  id: string;
  score: number;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const dot = a.reduce((sum, ai, i) => sum + ai * b[i], 0);
  const magA = Math.sqrt(a.reduce((sum, ai) => sum + ai * ai, 0));
  const magB = Math.sqrt(b.reduce((sum, bi) => sum + bi * bi, 0));
  return magA && magB ? dot / (magA * magB) : 0;
}

export function vectorSearch(
  query: number[],
  embeddings: SemanticEmbeddings,
  topK = 5
): SearchResult[] {
  return Object.entries(embeddings.vectors)
    .map(([id, vec]) => ({ id, score: cosineSimilarity(query, vec) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}
