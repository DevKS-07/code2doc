import { logger } from '../utils/logger';

export type Task<T> = () => Promise<T>;

export async function runTask<T>(name: string, task: Task<T>): Promise<T> {
  logger.info(`${name}...`);
  const start = Date.now();
  try {
    const result = await task();
    const elapsed = ((Date.now() - start) / 1000).toFixed(2);
    logger.success(`${name} (${elapsed}s)`);
    return result;
  } catch (err) {
    logger.error(`${name} failed — ${(err as Error).message}`);
    throw err;
  }
}

export async function runTasks<T>(
  tasks: Array<{ name: string; task: Task<T> }>
): Promise<T[]> {
  const results: T[] = [];
  for (const { name, task } of tasks) {
    results.push(await runTask(name, task));
  }
  return results;
}
