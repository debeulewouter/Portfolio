// Installs Arc items straight from the Arc registry (https://uiarc.dev/r/<id>.json), the same files the
// shadcn CLI writes. Use it where the shadcn CLI cannot reach ui.shadcn.com:
//   node scripts/arc-add.mjs carousel site-header
// Files land in src/components/arc/. Existing files are left alone unless you pass --overwrite.

import { mkdir, writeFile, access } from "node:fs/promises";
import { dirname, join } from "node:path";

const args = process.argv.slice(2);
const overwrite = args.includes("--overwrite");
const ids = args.filter((arg) => !arg.startsWith("--"));
const seen = new Set();
const packages = new Set();

const urlFor = (id) => (id.startsWith("http") ? id : `https://uiarc.dev/r/${id.replace(/^@uiarc\//, "")}.json`);

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function add(id) {
  const url = urlFor(id);
  if (seen.has(url)) return;
  seen.add(url);

  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const item = await response.json();

  for (const dependency of item.dependencies ?? []) packages.add(dependency);
  for (const dependency of item.registryDependencies ?? []) await add(dependency);

  for (const file of item.files ?? []) {
    const target = (file.target ?? file.path).replace(/^@components\//, "src/components/").replace(/^~\//, "");
    const path = join(process.cwd(), target);
    if (!overwrite && (await exists(path))) continue;
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, file.content);
    console.log(`wrote ${target}`);
  }
}

for (const id of ids) await add(id);
console.log(`packages: ${[...packages].join(" ")}`);
