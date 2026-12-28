import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const manifestPath = path.join(root, "vendor", "assets", "manifest.json");
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

let count = 0;
for (const [rel, chunks] of Object.entries(manifest)) {
  if (!Array.isArray(chunks) || chunks.length === 0) {
    throw new Error(`Invalid manifest entry for ${rel}`);
  }
  const b64 = chunks
    .map((chunkRel) => fs.readFileSync(path.join(root, chunkRel), "utf8"))
    .join("")
    .replace(/\s+/g, "");
  const data = Buffer.from(b64, "base64");
  const dest = path.join(root, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, data);
  console.log(`restored ${rel} (${data.length} bytes)`);
  count += 1;
}

console.log(`restored ${count} files`);
