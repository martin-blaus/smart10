// Avatars players can pick from.
export const TOKENS = ["🦊", "🦉", "🐢", "🐺", "🦁", "🐸", "🦜", "🐙", "🦔", "🐴", "🦩", "🐳"];

// `wanted` if nobody has it, else the first free one.
export function freeToken(taken: readonly string[], wanted?: string): string {
  if (wanted && !taken.includes(wanted)) return wanted;
  return TOKENS.find((t) => !taken.includes(t)) ?? TOKENS[0];
}
