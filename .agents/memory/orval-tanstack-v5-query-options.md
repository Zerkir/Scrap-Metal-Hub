---
name: Orval hooks + TanStack Query v5 query options
description: Passing query-level options (e.g. refetchInterval) to Orval-generated hooks fails strict typecheck under TanStack Query v5.
---

Orval-generated hooks type their `options.query` param as full `UseQueryOptions<...>`, which in
TanStack Query v5 requires `queryKey` as a field on that type — even though the hook fills in the
real `queryKey` internally and discards whatever you pass.

**Why:** the generated type doesn't use `Omit<UseQueryOptions, 'queryKey'>`, so passing a partial
object like `{ refetchInterval: 30000 }` fails with "Property 'queryKey' is missing".

**How to apply:** when you need to pass `refetchInterval` or similar query options to a generated
hook, cast the object: `{ query: { refetchInterval: 30000 } as any }`. This is a known Orval
codegen quirk in this project, not a bug in your usage.
