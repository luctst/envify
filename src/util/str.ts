// ─── Hex ─────────────────────────────────────────────────────────────────────

/**
 * Encode a Buffer to a lowercase hex string.
 */
export function toHex(buf: Buffer): string {
  return buf.toString('hex');
}

/**
 * Decode a hex string to a Buffer.
 * Throws if the string is not valid hex or has an odd length.
 */
export function fromHex(hex: string): Buffer {
  if (hex.length % 2 !== 0) {
    throw new Error(`Invalid hex string: odd length (${hex.length})`);
  }
  if (!/^[0-9a-fA-F]+$/.test(hex)) {
    throw new Error(`Invalid hex string: contains non-hex characters`);
  }
  return Buffer.from(hex, 'hex');
}

/**
 * Check if a string is a valid hex string of an expected byte length.
 */
export function isHex(s: string, expectedBytes?: number): boolean {
  if (!/^[0-9a-fA-F]+$/.test(s) || s.length % 2 !== 0) return false;
  if (expectedBytes !== undefined) return s.length === expectedBytes * 2;
  return true;
}

// ─── Base64 ───────────────────────────────────────────────────────────────────

/**
 * Encode a Buffer to a base64 string.
 */
export function toBase64(buf: Buffer): string {
  return buf.toString('base64');
}

/**
 * Decode a base64 string to a Buffer.
 * Throws if the decoded length is unexpected.
 */
export function fromBase64(b64: string, expectedBytes?: number): Buffer {
  const buf = Buffer.from(b64, 'base64');
  if (expectedBytes !== undefined && buf.length !== expectedBytes) {
    throw new Error(
      `Base64 decoded to ${buf.length} bytes, expected ${expectedBytes}`
    );
  }
  return buf;
}

/**
 * Check if a string looks like valid base64 encoding of a specific byte length.
 */
export function isBase64(s: string, expectedBytes?: number): boolean {
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(s)) return false;
  if (expectedBytes !== undefined) {
    try {
      return Buffer.from(s, 'base64').length === expectedBytes;
    } catch {
      return false;
    }
  }
  return true;
}

// ─── String helpers ───────────────────────────────────────────────────────────

/**
 * Trim leading and trailing whitespace.
 */
export function trim(s: string): string {
  return s.trim();
}

/**
 * Normalize a project name to a safe filename component.
 * Lowercase, replace non [a-z0-9.-] with -, cap at 64 chars.
 */
export function normalizeProjectName(project: string): string {
  return project
    .toLowerCase()
    .replace(/[^a-z0-9.-]/g, '-')
    .replace(/-+/g, '-')      // collapse multiple dashes
    .replace(/^-|-$/g, '')    // trim leading/trailing dashes
    .slice(0, 64);
}

/**
 * Check if a string is a valid env variable name.
 * Must start with a letter or underscore, followed by letters/digits/underscores.
 */
export function isValidEnvKey(key: string): boolean {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key);
}

/**
 * Redact a value if the secret flag is set.
 */
export function redactValue(value: string, secret: boolean): string {
  return secret ? '[redacted]' : value;
}

/**
 * Truncate a string to a max length with an ellipsis suffix.
 */
export function truncate(s: string, maxLen: number): string {
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen - 3)}...`;
}

/**
 * Pad a string on the right to a fixed width (for aligned output).
 */
export function padEnd(s: string, width: number): string {
  return s.padEnd(width, ' ');
}

/**
 * Parse a raw stdin buffer (e.g. piped hex/base64 key).
 * Trims whitespace and normalizes newlines.
 */
export function parseStdinBuffer(buf: Buffer): string {
  return buf.toString('utf-8').trim().replace(/\r?\n/g, '');
}
