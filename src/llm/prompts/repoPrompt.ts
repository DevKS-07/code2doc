export function buildRepoPrompt(
  moduleNames: string[],
  moduleSummaries: Record<string, string>
): string {
  const summaryList = Object.entries(moduleSummaries)
    .slice(0, 20)
    .map(([mod, summary]) => `- ${mod}: ${summary.split('\n')[0]}`)
    .join('\n');

  return `You are a technical documentation writer. Generate a high-level README overview for this repository.

Total modules: ${moduleNames.length}
Key modules:
${summaryList}

Respond with:
1. A 2-3 sentence project overview
2. A brief architecture description
3. A bullet list of the most important modules and their roles

Be factual and concise.`;
}
