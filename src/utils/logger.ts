import chalk from 'chalk';

type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVELS: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3 };

let currentLevel: LogLevel = 'info';

export const logger = {
  setLevel(level: LogLevel): void {
    currentLevel = level;
  },

  debug(msg: string): void {
    if (LEVELS[currentLevel] <= 0) console.log(chalk.gray(`[debug] ${msg}`));
  },

  info(msg: string): void {
    if (LEVELS[currentLevel] <= 1) console.log(chalk.blue(`[info]  ${msg}`));
  },

  success(msg: string): void {
    if (LEVELS[currentLevel] <= 1) console.log(chalk.green(`[ok]    ${msg}`));
  },

  warn(msg: string): void {
    if (LEVELS[currentLevel] <= 2) console.warn(chalk.yellow(`[warn]  ${msg}`));
  },

  error(msg: string): void {
    if (LEVELS[currentLevel] <= 3) console.error(chalk.red(`[error] ${msg}`));
  },
};
