/**
 * How a provider's credential reference is authored.
 *
 * `env` is deliberately absent: the console must never write an
 * environment-sourced storage credential. This gateway serves many tenants, and
 * a tenant's object-storage key pair belongs to that tenant's provider account
 * (sealed in the account center and resolved per request), not to a container
 * variable. The server rejects `env:` outright, so offering the mode here would
 * only produce a form that cannot be saved.
 */
export type CredentialInputMode = 'direct' | 'secret';

export interface DirectCredentialValues {
  accessKey: string;
  secretKey: string;
  sessionToken?: string;
}

/**
 * Legacy read-only shape.
 *
 * An `env:` reference may still exist on a provider written before the mode was
 * removed. It is parsed so the editor can show what is stored and prompt for an
 * account binding, but it is never *built*.
 */
export interface EnvCredentialValues {
  accessKeyEnv: string;
  secretKeyEnv: string;
  sessionTokenEnv?: string;
}

export interface SecretCredentialValues {
  secretRef: string;
}

export interface ParsedCredentialRef {
  mode: CredentialInputMode;
  direct?: DirectCredentialValues;
  env?: EnvCredentialValues;
  secret?: SecretCredentialValues;
}

const MASKED_REF_PATTERN = /^(plain|env|secret|kms|vault):\*{2,3}$/;

export function isCredentialRefMasked(credentialRef?: string): boolean {
  if (!credentialRef) return false;
  return MASKED_REF_PATTERN.test(credentialRef.trim());
}

export function parseCredentialRef(credentialRef: string): ParsedCredentialRef | undefined {
  const trimmed = credentialRef.trim();
  if (!trimmed || isCredentialRefMasked(trimmed)) {
    return undefined;
  }

  if (trimmed.startsWith('plain:')) {
    const parts = trimmed.slice('plain:'.length).split(':');
    if (parts.length < 2) return undefined;
    const [accessKey, secretKey, sessionToken] = parts;
    if (!accessKey || !secretKey) return undefined;
    return {
      mode: 'direct',
      direct: { accessKey, secretKey, sessionToken: sessionToken || undefined },
    };
  }

  if (trimmed.startsWith('env:')) {
    const parts = trimmed.slice('env:'.length).split(':');
    if (parts.length < 2) return undefined;
    const [accessKeyEnv, secretKeyEnv, sessionTokenEnv] = parts;
    if (!accessKeyEnv || !secretKeyEnv) return undefined;
    return {
      // A stored `env:` reference is surfaced as a secret-style ref the operator
      // must replace; it is never round-tripped back to the server.
      mode: 'secret',
      env: { accessKeyEnv, secretKeyEnv, sessionTokenEnv: sessionTokenEnv || undefined },
    };
  }

  if (trimmed.startsWith('secret:')) {
    const secretRef = trimmed.slice('secret:'.length).trim();
    if (!secretRef) return undefined;
    return { mode: 'secret', secret: { secretRef } };
  }

  if (trimmed.startsWith('kms:') || trimmed.startsWith('vault:')) {
    const secretRef = trimmed.split(':').slice(1).join(':').trim();
    if (!secretRef) return undefined;
    return { mode: 'secret', secret: { secretRef: trimmed } };
  }

  return undefined;
}

export function buildCredentialRef(
  mode: CredentialInputMode,
  values: DirectCredentialValues | EnvCredentialValues | SecretCredentialValues,
): string | undefined {
  if (mode === 'direct') {
    const { accessKey, secretKey, sessionToken } = values as DirectCredentialValues;
    if (!accessKey.trim() || !secretKey.trim()) return undefined;
    const base = `plain:${accessKey.trim()}:${secretKey.trim()}`;
    return sessionToken?.trim() ? `${base}:${sessionToken.trim()}` : base;
  }

  const { secretRef } = values as SecretCredentialValues;
  const ref = secretRef.trim();
  if (!ref) return undefined;
  if (ref.startsWith('secret:') || ref.startsWith('kms:') || ref.startsWith('vault:')) {
    return ref;
  }
  return `secret:${ref}`;
}
