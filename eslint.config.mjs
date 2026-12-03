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
    // copied from pdfjs-dist at install time (see scripts/copy-pdf-worker.mjs)
    "public/pdf.worker.min.mjs",
  ]),
  {
    rules: {
      // apostrophes in JSX text are fine
      "react/no-unescaped-entities": "off",
    },
  },
  {
    // Screens ported from the React app keep "latest value in a ref" and "load data in an effect"
    // patterns. They work, but the React Compiler can't optimise them; shown as warnings to tidy up later.
    files: ["src/client/**"],
    rules: {
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
    },
  },
]);

export default eslintConfig;
