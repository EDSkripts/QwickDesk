import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Deploy-Paket (Build-Ausgabe) und lokale Daten
    ".deploy/**",
    // Native App-Hüllen (eigene Pakete, eigene Build-Werkzeuge)
    "apps/**",
    ".data/**",
  ]),
]);

export default eslintConfig;
