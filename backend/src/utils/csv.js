// Preserve numeric cells; untrusted textual formulas become literal text.
export const csvSafeValue = value => typeof value === "string" &&
  (/^[\s\uFEFF]*[=+\-@]/u.test(value) || /^[\t\r\n]/.test(value)) ? "'" + value : value;
