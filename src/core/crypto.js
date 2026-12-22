/**
 * Tend Sealed Core Cryptography, 256-bit Local Vault & Integrity Seal
 *
 * Crypto-Agility Tag: v1-aes256gcm-pbkdf2-sha256-hashseal
 * - 256-bit symmetric authenticated encryption (AES-256-GCM) for vaults & backups
 *   (immune to prime-factorization and lattice breakthroughs; zero network egress).
 * - Multi-profile local storage isolation + Public/Library Leave-Zero-Trace RAM mode.
 * - Hash-based integrity seal verification (keeps user settings outside the seal).
 */

export const CRYPTO_VERSION = 'v1-aes256gcm-pbkdf2-sha256-hashseal';
export const PBKDF2_ITERATIONS = 120000;

const RECOVERY_WORDS = [
  'acorn','alder','amber','anchor','apple','apron','arbor','aspen',
  'autumn','baker','barley','basin','beacon','birch','blanket','bloom',
  'breeze','bridge','brook','cabin','candle','canyon','cedar','chalk',
  'cherry','clover','cobalt','compass','copper','coral','cotton','creek',
  'cypress','dawn','dewdrop','earth','elder','elm','ember','fable',
  'feather','fennel','fern','field','finch','flint','forest','garden',
  'gentle','ginger','glade','grain','granite','harbor','harvest','hazel',
  'hearth','heather','heron','hill','hollow','honey','horizon','island',
  'ivory','jasper','juniper','kettle','kindred','lantern','larch','laurel',
  'linen','linden','lotus','maple','marble','meadow','melody','millet',
  'moss','morning','mulberry','nectar','nest','nutmeg','oak','oatmeal',
  'olive','orchard','osprey','otter','pebble','peony','petal','pine',
  'planet','plum','poplar','prairie','quartz','quiet','rain','reed',
  'ribbon','ridge','ripple','river','robin','rosemary','saffron','sage',
  'sandal','satin','seedling','sequoia','shadow','shelter','shimmer','shore',
  'silver','skyline','slate','snowdrop','solace','sorrel','sparrow','spruce',
  'starlight','stone','stream','summer','sunbeam','swallow','sycamore','tamarind',
  'thistle','thrush','thyme','timber','topaz','trail','tulip','twilight',
  'valley','velvet','verbena','village','violet','walnut','warmth','water',
  'weaver','wheat','willow','wind','winter','wisteria','woodland','yarrow'
];

const enc = new TextEncoder();
const dec = new TextDecoder();

function getCrypto() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto && globalThis.crypto.subtle) {
    return globalThis.crypto;
  }
  throw new Error('Web Crypto API is required');
}

export function randomBytes(len) {
  const arr = new Uint8Array(len);
  getCrypto().getRandomValues(arr);
  return arr;
}

export function bytesToBase64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

export function base64ToBytes(b64) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function bytesToHex(bytes) {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(input) {
  const data = typeof input === 'string' ? enc.encode(input) : input;
  const digest = await getCrypto().subtle.digest('SHA-256', data);
  return bytesToHex(new Uint8Array(digest));
}

export function generateRecoveryWords(count = 12) {
  const rnd = randomBytes(count * 2);
  const words = [];
  for (let i = 0; i < count; i += 1) {
    const idx = ((rnd[i * 2] << 8) | rnd[i * 2 + 1]) % RECOVERY_WORDS.length;
    words.push(RECOVERY_WORDS[idx]);
  }
  return words;
}

async function deriveAesKey(secret, saltBytes) {
  const cryptoApi = getCrypto();
  const baseKey = await cryptoApi.subtle.importKey(
    'raw',
    enc.encode(secret),
    'PBKDF2',
    false,
    ['deriveKey']
  );
  return cryptoApi.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptVaultObject(obj, secret) {
  if (!secret || secret.length < 4) {
    throw new Error('Passphrase or PIN must be at least 4 characters.');
  }
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await deriveAesKey(secret, salt);
  const plaintext = enc.encode(JSON.stringify(obj));
  const ciphertext = await getCrypto().subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    plaintext
  );
  return {
    format: 'tend-vault-v1',
    cryptoVersion: CRYPTO_VERSION,
    iterations: PBKDF2_ITERATIONS,
    salt: bytesToBase64(salt),
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(ciphertext)),
    updatedUtc: new Date().toISOString().slice(0, 10) + 'T00:00:00Z'
  };
}

export async function decryptVaultObject(envelope, secret) {
  if (!envelope || envelope.format !== 'tend-vault-v1' || !envelope.ciphertext) {
    throw new Error('Invalid vault format.');
  }
  const salt = base64ToBytes(envelope.salt);
  const iv = base64ToBytes(envelope.iv);
  const cipherBytes = base64ToBytes(envelope.ciphertext);
  const key = await deriveAesKey(secret, salt);
  try {
    const plainBuf = await getCrypto().subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherBytes
    );
    return JSON.parse(dec.decode(plainBuf));
  } catch {
    throw new Error('Incorrect PIN, recovery words, or tampered vault.');
  }
}

/**
 * Hash-based release & pack seal verifier (Merkle-style deterministic hash tree,
 * zero reliance on prime numbers or lattice assumptions).
 */
export async function computeHashTreeSeal(entries) {
  const sorted = Object.keys(entries).sort();
  const leaves = [];
  for (const key of sorted) {
    const val = typeof entries[key] === 'string' ? entries[key] : JSON.stringify(entries[key]);
    const leafHash = await sha256Hex(`${key}:${val}`);
    leaves.push(`${key}=${leafHash}`);
  }
  const root = await sha256Hex(leaves.join('\n'));
  return {
    scheme: 'tend-hash-tree-v1-slh-ready',
    cryptoVersion: CRYPTO_VERSION,
    root,
    leafCount: leaves.length
  };
}

export async function verifyHashTreeSeal(entries, expectedRoot) {
  const computed = await computeHashTreeSeal(entries);
  return {
    valid: computed.root === expectedRoot,
    computedRoot: computed.root,
    expectedRoot
  };
}

/**
 * Isolated multi-profile storage adapter supporting Leave-Zero-Trace RAM mode.
 */
const memoryStore = new Map();

export function createVaultStorage(leaveZeroTrace = false) {
  const hasLocal = typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
  return {
    leaveZeroTrace,
    get(key) {
      if (leaveZeroTrace || !hasLocal) {
        return memoryStore.has(key) ? memoryStore.get(key) : null;
      }
      return globalThis.localStorage.getItem(key);
    },
    set(key, val) {
      if (leaveZeroTrace || !hasLocal) {
        memoryStore.set(key, val);
        return;
      }
      globalThis.localStorage.setItem(key, val);
    },
    remove(key) {
      memoryStore.delete(key);
      if (hasLocal) {
        globalThis.localStorage.removeItem(key);
      }
    },
    wipeAllTendKeys() {
      memoryStore.clear();
      if (hasLocal) {
        const toDelete = [];
        for (let i = 0; i < globalThis.localStorage.length; i += 1) {
          const k = globalThis.localStorage.key(i);
          if (k && k.startsWith('tend_')) toDelete.push(k);
        }
        toDelete.forEach((k) => globalThis.localStorage.removeItem(k));
      }
    }
  };
}
