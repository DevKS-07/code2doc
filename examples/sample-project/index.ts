import { add, multiply } from './math';
import { greet } from './utils';

export function run(): void {
  const result = add(2, multiply(3, 4));
  console.log(greet('world'), result);
}
