import type { Configuration } from "@rspack/core";

export function createRspackConfig(rootDir: string, outPath: string, outFileName: string): Configuration {
  return {
    mode: "production",
    entry: `${rootDir}/src/index.ts`,
    target: "web",
    module: {
      rules: [{
        test: /\\.tsx?$/,
        exclude: /node_modules/,
        loader: "builtin:swc-loader",
        options: { jsc: { parser: { syntax: "typescript" }, target: "es2019" } }
      }]
    },
    resolve: { extensions: [".ts", ".tsx", ".mjs", ".js", ".json"] },
    output: {
      path: outPath,
      filename: outFileName,
      library: { type: "commonjs2" }
    },
    optimization: { minimize: true, usedExports: true, concatenateModules: true }
  };
}
