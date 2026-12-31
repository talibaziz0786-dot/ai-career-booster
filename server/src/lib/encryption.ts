import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "node:crypto";

/* ============================================================
   Encryption at rest for per-user AI provider API keys
============================================================ */

const ENCRYPTION_ALGORITHM = "aes-256-gcm";
const KEY_LENGTH = 32;
const IV_LENGTH = 16;
const VERSION = "v1";

/* Minimum acceptable length for the environment-based secret. */
const MIN_SECRET_LENGTH = 32;

/*
 * Fixed derivation salt (not a secret; entropy comes from the secret itself).
 * Using a deterministic salt keeps decryption reproducible across restarts
 * as long as the same secret is provided.
 */
const DERIVATION_SALT = "careerboost-ai-user-ai-provider-settings";

export class EncryptionConfigurationError extends Error {
  public readonly code = "ENCRYPTION_NOT_CONFIGURED";

  constructor(message: string) {
    super(message);
    this.name = "EncryptionConfigurationError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class EncryptionError extends Error {
  public readonly code = "ENCRYPTION_FAILED";

  constructor(message: string) {
    super(message);
    this.name = "EncryptionError";
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Reads and validates the encryption secret from the environment.
 * Throws when the secret is missing or too weak.
 * Never falls back to plaintext.
 */
function getEncryptionSecret(): string {
  const secret = process.env.AI_USER_SETTINGS_ENCRYPTION_SECRET;

  if (
    typeof secret !== "string" ||
    secret.trim().length < MIN_SECRET_LENGTH
  ) {
    throw new EncryptionConfigurationError(
      "AI_USER_SETTINGS_ENCRYPTION_SECRET is missing or too weak. It must be at least 32 characters."
    );
  }

  return secret.trim();
}

function deriveKey(secret: string): Buffer {
  return scryptSync(secret, DERIVATION_SALT, KEY_LENGTH);
}

export interface EncryptedValue {
  version: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

function serialize(value: EncryptedValue): string {
  return `${value.version}:${value.iv}:${value.tag}:${value.ciphertext}`;
}

function parse(value: string): EncryptedValue {
  const parts = value.split(":");

  if (parts.length !== 4) {
    throw new EncryptionError("Unsupported encrypted value format.");
  }

  const [version, iv, tag, ciphertext] = parts;

  if (version !== VERSION) {
    throw new EncryptionError("Unsupported encryption version.");
  }

  return { version, iv, tag, ciphertext };
}

/**
 * Encrypts a plaintext API key using AES-256-GCM (authenticated encryption).
 * Every call uses a random IV, so the same key encrypts differently each time.
 */
export function encrypt(plaintext: string): string {
  if (typeof plaintext !== "string" || plaintext.length === 0) {
    throw new EncryptionError("Plaintext is required.");
  }

  const secret = getEncryptionSecret();
  const key = deriveKey(secret);
  const iv = randomBytes(IV_LENGTH);

  const cipher = createCipheriv(ENCRYPTION_ALGORITHM, key, iv);

  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);

  const tag = cipher.getAuthTag();

  return serialize({
    version: VERSION,
    iv: iv.toString("base64"),
    tag: tag.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  });
}

/**
 * Decrypts an encrypted value previously produced by `encrypt`.
 * Throws when the secret is missing/invalid, the payload is corrupted,
 * or the authentication tag does not match.
 */
export function decrypt(value: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new EncryptionError("Encrypted value is required.");
  }

  const secret = getEncryptionSecret();
  const key = deriveKey(secret);
  const { iv, tag, ciphertext } = parse(value);

  try {
    const decipher = createDecipheriv(
      ENCRYPTION_ALGORITHM,
      key,
      Buffer.from(iv, "base64")
    );

    decipher.setAuthTag(Buffer.from(tag, "base64"));

    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(ciphertext, "base64")),
      decipher.final(),
    ]);

    return plaintext.toString("utf8");
  } catch (error) {
    if (error instanceof EncryptionError) {
      throw error;
    }

    throw new EncryptionError(
      "Unable to decrypt the stored value. The encryption secret may be invalid or the data may be corrupted."
    );
  }
}

/**
 * Returns true when the encryption secret is configured, without throwing.
 * Safe to call during startup or health checks.
 */
export function isEncryptionConfigured(): boolean {
  try {
    getEncryptionSecret();
    return true;
  } catch {
    return false;
  }
}