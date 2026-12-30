/* Shareable URL hash state encoder and decoder for SCM-Toolkit */

/**
 * Encode flat state object values (string, number, boolean) into a sorted hash query string.
 * Skips null, undefined, empty strings, non-finite numbers, and other types.
 */
export function encodeState(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return "";
  }

  const pairs = [];
  const sortedKeys = Object.keys(obj).sort();

  for (const key of sortedKeys) {
    const value = obj[key];
    if (value === null || value === undefined || value === "") {
      continue;
    }

    const type = typeof value;
    if (type === "number") {
      if (!Number.isFinite(value)) {
        continue;
      }
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    } else if (type === "string" || type === "boolean") {
      pairs.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
    }
  }

  return pairs.join("&");
}

function safeDecode(text) {
  try {
    return decodeURIComponent(text);
  } catch {
    return null;
  }
}

/**
 * Decode a URL hash string into a typed object using schema ({ key: "number" | "string" | "boolean" }).
 * Ignores leading "#", drops unknown or invalid entries, and never throws on malformed input.
 */
export function decodeState(hashString, schema = {}) {
  const result = {};

  if (typeof hashString !== "string" || !schema || typeof schema !== "object") {
    return result;
  }

  const cleaned = hashString.startsWith("#") ? hashString.slice(1) : hashString;
  if (cleaned === "") {
    return result;
  }

  const parts = cleaned.split("&");
  for (const part of parts) {
    if (part === "") {
      continue;
    }

    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) {
      continue;
    }

    const rawKey = safeDecode(part.slice(0, eqIndex));
    const rawValue = safeDecode(part.slice(eqIndex + 1));
    if (rawKey === null || rawValue === null) {
      continue;
    }

    if (!Object.prototype.hasOwnProperty.call(schema, rawKey)) {
      continue;
    }

    const expectedType = schema[rawKey];
    if (expectedType === "string") {
      if (rawValue !== "") {
        result[rawKey] = rawValue;
      }
    } else if (expectedType === "number") {
      if (rawValue.trim() === "") {
        continue;
      }
      const parsed = Number(rawValue);
      if (Number.isFinite(parsed)) {
        result[rawKey] = parsed;
      }
    } else if (expectedType === "boolean") {
      if (rawValue === "true") {
        result[rawKey] = true;
      } else if (rawValue === "false") {
        result[rawKey] = false;
      }
    }
  }

  return result;
}

/**
 * Read the current window.location.hash string, or "" outside a browser.
 */
export function readHash() {
  if (typeof window === "undefined" || !window.location) {
    return "";
  }
  return window.location.hash || "";
}

/**
 * Write state to the URL hash via history.replaceState. No-op outside a browser.
 */
export function writeHash(obj) {
  if (
    typeof window === "undefined" ||
    !window.location ||
    !window.history ||
    typeof window.history.replaceState !== "function"
  ) {
    return;
  }

  const encoded = encodeState(obj);
  const nextUrl = encoded
    ? `${window.location.pathname}${window.location.search}#${encoded}`
    : `${window.location.pathname}${window.location.search}`;

  try {
    window.history.replaceState(null, "", nextUrl);
  } catch {
    // Ignore history restrictions (for example opaque origins).
  }
}
