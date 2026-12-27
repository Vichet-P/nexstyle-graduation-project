export const csvSafeValue = value => typeof value === "string" &&
  (/^[\s\uFEFF]*[=+\-@]/u.test(value) || /^[\t\r\n]/.test(value)) ? "'" + value : value;
export const csvCell = value => '"' + String(csvSafeValue(value) ?? "").replaceAll('"', '""') + '"';
