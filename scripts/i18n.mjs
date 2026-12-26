/**
 * Übersetzungen prüfen und en.client.json erzeugen (nur die Texte, die im Browser gebraucht werden).
 *   npm run i18n            → en.client.json neu schreiben und fehlende Übersetzungen melden
 *   npm run i18n -- --check → nur prüfen (Exit 1, wenn etwas fehlt oder veraltet ist)
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const SKIP = new Set(["generated", "i18n", "node_modules"]);
const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? (SKIP.has(e.name) ? [] : files(`${d}/${e.name}`)) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []);
const parse = (f) => ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, f.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
const directive = (s) => s.statements[0] && ts.isExpressionStatement(s.statements[0]) && ts.isStringLiteral(s.statements[0].expression) ? s.statements[0].expression.text : "";

export function analyse(root = process.cwd()) {
  process.chdir(root);
  const dict = JSON.parse(fs.readFileSync("src/lib/i18n/en.json", "utf8"));
  const sources = new Map(["src", "bot", "worker", "music"].flatMap(files).map((f) => [f, parse(f)]));
  const missing = [];
  for (const [f, s] of sources) {
    const walk = (n) => {
      if (ts.isCallExpression(n) && /^(t|tt|tb|tr)$/.test(n.expression.getText(s)) && n.arguments[0] && ts.isStringLiteralLike(n.arguments[0]) && dict[n.arguments[0].text] === undefined) missing.push(`${f}: ${n.arguments[0].text}`);
      ts.forEachChild(n, walk);
    };
    walk(s);
  }
  const resolve = (from, spec) => {
    const base = spec.startsWith("@/") ? `src/${spec.slice(2)}` : spec.startsWith(".") ? path.posix.join(path.posix.dirname(from), spec) : null;
    return base && [`${base}.tsx`, `${base}.ts`, `${base}/index.ts`, `${base}/index.tsx`, base].find((x) => sources.has(x));
  };
  const seen = new Set();
  const queue = [...sources].filter(([, s]) => directive(s) === "use client").map(([f]) => f);
  const client = {};
  while (queue.length) {
    const f = queue.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    const s = sources.get(f);
    if (directive(s) === "use server") continue; // Server Actions laufen nicht im Browser
    const walk = (n) => {
      if (ts.isStringLiteralLike(n) && dict[n.text] !== undefined && dict[n.text] !== n.text) client[n.text] = dict[n.text];
      if ((ts.isImportDeclaration(n) && !n.importClause?.isTypeOnly) || (ts.isExportDeclaration(n) && n.moduleSpecifier)) {
        const r = resolve(f, n.moduleSpecifier.text);
        if (r) queue.push(r);
      }
      ts.forEachChild(n, walk);
    };
    walk(s);
  }
  const json = JSON.stringify(Object.fromEntries(Object.entries(client).sort((a, b) => (a[0] < b[0] ? -1 : 1))), null, 1) + "\n";
  return { missing: [...new Set(missing)], json, count: Object.keys(client).length };
}

if (process.argv[1] && path.basename(process.argv[1]) === "i18n.mjs") {
  const r = analyse();
  const target = "src/lib/i18n/en.client.json";
  const stale = fs.readFileSync(target, "utf8").replace(/\r\n/g, "\n") !== r.json;
  if (r.missing.length) console.error(`Übersetzung fehlt (${r.missing.length}):\n${r.missing.join("\n")}`);
  if (process.argv.includes("--check")) {
    if (stale) console.error("en.client.json ist veraltet – bitte „npm run i18n“ ausführen.");
    process.exit(r.missing.length || stale ? 1 : 0);
  }
  fs.writeFileSync(target, r.json);
  console.log(`en.client.json: ${r.count} Texte`);
}
