import fs from "node:fs";
import path from "node:path";

const target = path.join(process.cwd(), ".next");
try {
  fs.rmSync(target, { recursive: true, force: true });
  console.log("Removed .next — run npm run dev again.");
} catch (e) {
  const msg = e instanceof Error ? e.message : String(e);
  console.error("Could not remove .next. Stop `npm run dev` and any File Explorer windows inside .next, then retry.");
  console.error(msg);
  process.exit(1);
}
