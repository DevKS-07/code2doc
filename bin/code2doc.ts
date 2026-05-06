#!/usr/bin/env node
import { buildCLI } from '../src/cli';

async function main(): Promise<void> {
  const program = buildCLI();
  await program.parseAsync(process.argv);
}

main().catch(err => {
  console.error(`\nFatal: ${(err as Error).message}`);
  process.exit(1);
});
