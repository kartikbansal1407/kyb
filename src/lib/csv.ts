export function serializeCsv(headers: string[], rows: Array<Record<string, unknown>>): string {
  const cells = [headers, ...rows.map((row) => headers.map((header) => row[header]))];
  return `\uFEFF${cells.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '""';
  const raw = typeof value === "object" && !(value instanceof Date)
    ? JSON.stringify(value)
    : value instanceof Date
      ? value.toISOString().slice(0, 10)
      : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}
