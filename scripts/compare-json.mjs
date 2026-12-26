import { readFile } from "node:fs/promises";

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value).sort().map((key) => [key, canonical(value[key])])
    );
  }
  return value;
}

const expected = JSON.parse(await readFile(process.argv[2], "utf8"));
const actual = JSON.parse(await readFile(process.argv[3], "utf8"));
if (JSON.stringify(canonical(expected)) !== JSON.stringify(canonical(actual))) {
  process.exitCode = 1;
}
