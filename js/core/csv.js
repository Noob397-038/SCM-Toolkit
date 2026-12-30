/* CSV serialization and browser download helper for SCM-Toolkit */

const FORMULA_PREFIX = /^[=+\-@]/;
const NEEDS_QUOTES = /[",\r\n]/;

function formatCell(value) {
  if (value === null || value === undefined) {
    return "";
  }

  if (typeof value === "number") {
    if (!Number.isFinite(value)) {
      return "";
    }
    return Object.is(value, -0) ? "0" : String(value);
  }

  let text = String(value);

  // Guard against spreadsheet formula injection on string values only.
  if (FORMULA_PREFIX.test(text)) {
    text = `'${text}`;
  }

  if (NEEDS_QUOTES.test(text)) {
    return `"${text.replace(/"/g, "\"\"")}"`;
  }

  return text;
}

/**
 * Convert an array of row arrays into an RFC 4180 CSV string with CRLF endings.
 * Pure function: safe to call and test in Node.
 */
export function toCsv(rows) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return "";
  }

  return rows
    .map((row) => (Array.isArray(row) ? row.map(formatCell).join(",") : ""))
    .join("\r\n");
}

/**
 * Trigger a browser download of the given rows as a UTF-8 CSV file.
 */
export function downloadCsv(filename, rows) {
  if (typeof document === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") {
    return;
  }

  const csvText = toCsv(rows);
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
  const objectUrl = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename || "export.csv";
  link.style.display = "none";

  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => {
      URL.revokeObjectURL(objectUrl);
    }, 0);
  }
}
