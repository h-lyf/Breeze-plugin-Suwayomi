import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { buildPluginInfo } from "../src/get-info";
async function main() {
  await writeFile(resolve(process.cwd(), "manifest.json"), JSON.stringify(buildPluginInfo(), null, 2) + "\n", "utf8");
  console.log("[manifest] generated");
}
void main().catch((error) => { console.error(error); process.exit(1); });
