export function greet(name: string): string {
  return `Hello, ${name}!`;
}

export function capitalize(str: string): string {
  if (!str) return str;
  return str.charAt(0).toUpperCase() + str.slice(1);
}
