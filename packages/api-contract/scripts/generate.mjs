// Typed-client codegen (03-lld §1.1; DESIGN II.6.3): openapi.yaml → src/generated/schema.ts.
//
// The generated file is COMMITTED so consumers import plain TypeScript with no
// build-time generation step, and CI's api-contract job regenerates and diffs
// (`--check`) so the committed copy can never drift from the spec.
//
// Usage: node scripts/generate.mjs [--check]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';

const root = new URL('..', import.meta.url);
const specUrl = new URL('openapi.yaml', root);
const outUrl = new URL('src/generated/schema.ts', root);
const check = process.argv.includes('--check');

// No eslint-disable here on purpose: the repo lint policy reports unused
// directives, and the current output lints clean. If a future spec change
// makes the output trip a rule, fix the generator options, not the policy.
const HEADER = `// GENERATED FROM openapi.yaml — DO NOT EDIT.
// Regenerate: pnpm --filter @gateway/api-contract run generate
// The spec is the source of truth (DESIGN II.2.1); this file is its typed mirror.
`;

const ast = await openapiTS(specUrl, {
  // 3.1 null-typing is emitted as \`| null\`; enums become string-literal unions.
  alphabetize: false,
  // A property with a `default` is still optional on the wire (the server
  // applies the default); true would make e.g. PaymentCreateRequest.expires_in
  // required in the generated types.
  defaultNonNullable: false,
});
const generated = HEADER + astToString(ast);

if (check) {
  const current = existsSync(outUrl) ? readFileSync(outUrl, 'utf8') : '';
  if (current !== generated) {
    process.stderr.write(
      `::error::${fileURLToPath(outUrl)} is out of date with openapi.yaml. Run: pnpm --filter @gateway/api-contract run generate\n`,
    );
    process.exit(1);
  }
  process.stdout.write('generated types are up to date with openapi.yaml\n');
} else {
  mkdirSync(new URL('src/generated/', root), { recursive: true });
  writeFileSync(outUrl, generated);
  process.stdout.write(`wrote ${fileURLToPath(outUrl)} (${generated.length} bytes)\n`);
}
