/* Single storage module for SCM-Toolkit.
 * This is the only module in the project allowed to touch localStorage.
 */

const APP_NAME = "scm-toolkit";
const KEY_PREFIX = `${APP_NAME}:`;
const SCHEMA_VERSION = 1;
const PROBE_KEY = `${KEY_PREFIX}__probe__`;

const TEXT = {
  invalidKey: "Storage key must be a non-empty string.",
  saveFailed: "Could not save data to storage.",
  invalidImportInput: "Import data must be a JSON string.",
  invalidJson: "Import data is not valid JSON.",
  invalidPayload: "Import data must be a JSON object.",
  wrongApp: `Import data is not for ${APP_NAME}.`,
  wrongVersion: `Unsupported import data version. Expected version ${SCHEMA_VERSION}.`,
  invalidItems: "Import data must contain an items object.",
  importWriteFailed: "Could not write imported data to storage."
};

/**
 * Create an in-memory backend matching the localStorage interface.
 */
function createMemoryBackend() {
  const store = new Map();

  return {
    get length() {
      return store.size;
    },
    key(index) {
      if (index < 0 || index >= store.size) {
        return null;
      }
      const allKeys = Array.from(store.keys());
      return allKeys[index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(key);
    }
  };
}

function getDefaultBackend() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      const candidate = window.localStorage;
      candidate.setItem(PROBE_KEY, "1");
      candidate.removeItem(PROBE_KEY);
      return candidate;
    }
  } catch {
    // Fall back to in-memory storage when localStorage is unavailable or blocked.
  }
  return createMemoryBackend();
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseEnvelope(raw) {
  if (typeof raw !== "string") {
    return { valid: false };
  }
  try {
    const parsed = JSON.parse(raw);
    if (
      isPlainObject(parsed) &&
      parsed.v === SCHEMA_VERSION &&
      Object.prototype.hasOwnProperty.call(parsed, "data")
    ) {
      return { valid: true, data: parsed.data };
    }
  } catch {
    // Corrupt JSON
  }
  return { valid: false };
}

/**
 * Create a scoped storage wrapper around a localStorage-compatible backend.
 */
export function createStorage(backend) {
  const target = backend || createMemoryBackend();

  function fullKey(key) {
    return `${KEY_PREFIX}${key}`;
  }

  function save(key, value) {
    if (typeof key !== "string" || key === "") {
      return { ok: false, error: TEXT.invalidKey };
    }
    try {
      const serialized = JSON.stringify({ v: SCHEMA_VERSION, data: value });
      target.setItem(fullKey(key), serialized);
      return { ok: true };
    } catch (err) {
      const message = err && typeof err.message === "string" && err.message !== ""
        ? err.message
        : TEXT.saveFailed;
      return { ok: false, error: message };
    }
  }

  function load(key, fallback = undefined) {
    if (typeof key !== "string" || key === "") {
      return fallback;
    }
    try {
      const raw = target.getItem(fullKey(key));
      const envelope = parseEnvelope(raw);
      return envelope.valid ? envelope.data : fallback;
    } catch {
      return fallback;
    }
  }

  function remove(key) {
    if (typeof key !== "string" || key === "") {
      return;
    }
    try {
      target.removeItem(fullKey(key));
    } catch {
      // Ignore storage removal errors.
    }
  }

  function keys() {
    const result = [];
    try {
      const count = Number(target.length) || 0;
      for (let i = 0; i < count; i += 1) {
        const rawKey = target.key(i);
        if (typeof rawKey === "string" && rawKey.startsWith(KEY_PREFIX)) {
          result.push(rawKey.slice(KEY_PREFIX.length));
        }
      }
    } catch {
      // Ignore storage iteration errors.
    }
    return result;
  }

  function exportAll() {
    const items = {};
    for (const appKey of keys()) {
      try {
        const raw = target.getItem(fullKey(appKey));
        const envelope = parseEnvelope(raw);
        if (envelope.valid) {
          items[appKey] = envelope.data;
        }
      } catch {
        // Skip unreadable entries.
      }
    }

    return JSON.stringify({
      app: APP_NAME,
      version: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      items
    });
  }

  function importAll(jsonString) {
    if (typeof jsonString !== "string") {
      return { ok: false, error: TEXT.invalidImportInput };
    }

    let parsed;
    try {
      parsed = JSON.parse(jsonString);
    } catch {
      return { ok: false, error: TEXT.invalidJson };
    }

    if (!isPlainObject(parsed)) {
      return { ok: false, error: TEXT.invalidPayload };
    }
    if (parsed.app !== APP_NAME) {
      return { ok: false, error: TEXT.wrongApp };
    }
    if (parsed.version !== SCHEMA_VERSION) {
      return { ok: false, error: TEXT.wrongVersion };
    }
    if (!isPlainObject(parsed.items)) {
      return { ok: false, error: TEXT.invalidItems };
    }

    const entries = Object.entries(parsed.items);
    const prepared = [];
    try {
      for (const [key, value] of entries) {
        if (key === "") {
          return { ok: false, error: TEXT.invalidKey };
        }
        prepared.push([key, JSON.stringify({ v: SCHEMA_VERSION, data: value })]);
      }
    } catch {
      return { ok: false, error: TEXT.importWriteFailed };
    }

    try {
      for (const [key, serialized] of prepared) {
        target.setItem(fullKey(key), serialized);
      }
      return { ok: true, count: prepared.length };
    } catch (err) {
      const message = err && typeof err.message === "string" && err.message !== ""
        ? err.message
        : TEXT.importWriteFailed;
      return { ok: false, error: message };
    }
  }

  return {
    save,
    load,
    remove,
    keys,
    exportAll,
    importAll
  };
}

export const storage = createStorage(getDefaultBackend());
