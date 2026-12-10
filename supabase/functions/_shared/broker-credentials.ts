type SecretReader = (name: string) => string | undefined;

// New broker records store secret references only; legacy records keep working unchanged.
export function brokerCredential(value: string, readSecret: SecretReader): string | null {
  if (!value.startsWith('env:')) return value || null;
  const name = value.slice(4);
  if (!/^[A-Z][A-Z0-9_]{0,255}$/.test(name)) return null;
  return readSecret(name)?.trim() || null;
}

export function brokerKeyMatches(input: string, stored: string, readSecret: SecretReader): boolean {
  const resolved = brokerCredential(stored, readSecret);
  if (!resolved || !input) return false;
  const encoder = new TextEncoder(), a = encoder.encode(input), b = encoder.encode(resolved);
  let difference = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) difference |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return difference === 0;
}