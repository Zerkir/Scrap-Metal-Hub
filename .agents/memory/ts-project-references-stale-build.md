---
name: Stale TS project references after schema/lib changes
description: Consumers of a referenced lib package can fail typecheck with false "no exported member" errors until the lib is rebuilt.
---

This monorepo uses TypeScript project references (`references` in tsconfig.json) between
artifacts and shared libs (e.g. `artifacts/api-server` → `lib/db`). When you add new exports to a
referenced lib (e.g. a new schema file re-exported from `lib/db/src/schema/index.ts`), consumers
can still fail typecheck with `Module has no exported member 'X'` even though the export is
correct in source.

**Why:** TS project references resolve against the referenced project's emitted declarations
(gated by its `.tsbuildinfo` incremental cache), not by re-reading its `.ts` source directly. A
stale `.tsbuildinfo` means the consumer sees the old shape of the lib.

**How to apply:** after adding exports to a referenced lib package, clear and rebuild its
project-reference output before trusting a consumer's typecheck failure:
`rm -f lib/<pkg>/.tsbuildinfo artifacts/<consumer>/.tsbuildinfo && pnpm --filter @workspace/<pkg> exec tsc -b --force`.
