import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRspackConfig } from "./rspack.shared";

const root = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")) as { name: string };
export default createRspackConfig(root, resolve(root, "dist"), `${pkg.name}.bundle.cjs`);
