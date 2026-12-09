const BACKUP_SCHEMA = 'campuspulse-account-backup-v1';
const DEFAULT_ITERATIONS = 100000;

function toBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function fromBase64(b64) {
  const bin = atob(String(b64 || '').trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function getSubtleCrypto() {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Encrypted backups require HTTPS or localhost secure browser context.');
  }
  return subtle;
}

export function isEncryptedBackup(rawText) {
  const trimmed = String(rawText || '').trim().replace(/^\uFEFF/, '');
  return trimmed.startsWith('{') && trimmed.includes(`"${BACKUP_SCHEMA}"`);
}

async function deriveAesGcmKey(password, saltBytes, iterations, usages) {
  const subtle = getSubtleCrypto();
  const enc = new TextEncoder();
  const keyMaterial = await subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    usages
  );
}

export async function encryptBackupJson(plaintextUtf8, password, iterations = DEFAULT_ITERATIONS) {
  if (!password) throw new Error('Account password is required to encrypt backup.');
  const salt = new Uint8Array(16);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(salt);
  globalThis.crypto.getRandomValues(iv);

  const key = await deriveAesGcmKey(password, salt, iterations, ['encrypt']);
  const enc = new TextEncoder();
  const cipherBuf = await getSubtleCrypto().encrypt(
    { name: 'AES-GCM', iv, tagLength: 128 },
    key,
    enc.encode(plaintextUtf8)
  );

  return JSON.stringify(
    {
      schema: BACKUP_SCHEMA,
      kdf: 'PBKDF2-SHA256',
      iterations,
      cipher: 'AES-256-GCM',
      saltB64: toBase64(salt),
      ivB64: toBase64(iv),
      ciphertextB64: toBase64(new Uint8Array(cipherBuf)),
    },
    null,
    2
  );
}

export async function decryptBackupJson(rawBackupText, password) {
  if (!password) throw new Error('Please enter your backup password.');
  const trimmed = String(rawBackupText || '').trim().replace(/^\uFEFF/, '');
  let root;
  try {
    root = JSON.parse(trimmed);
  } catch {
    throw new Error('Selected file is not valid JSON backup.');
  }
  if (root?.schema !== BACKUP_SCHEMA) {
    throw new Error('Selected file is not a valid CampusPulse encrypted account backup (.cpbackup).');
  }
  const iterations = Math.max(10000, Math.min(1000000, Number(root.iterations) || DEFAULT_ITERATIONS));
  const salt = fromBase64(root.saltB64);
  const iv = fromBase64(root.ivB64);
  const ciphertext = fromBase64(root.ciphertextB64);
  if (salt.length < 8 || iv.length !== 12 || ciphertext.length <= 16) {
    throw new Error('Backup file metadata is corrupted.');
  }

  const key = await deriveAesGcmKey(password, salt, iterations, ['decrypt']);
  try {
    const plainBuf = await getSubtleCrypto().decrypt(
      { name: 'AES-GCM', iv, tagLength: 128 },
      key,
      ciphertext
    );
    return new TextDecoder().decode(plainBuf);
  } catch {
    throw new Error('Incorrect password or corrupted backup file.');
  }
}
