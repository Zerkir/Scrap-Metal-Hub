# MetalX — B2B Scrap Metal Marketplace

A two-sided B2B marketplace for industrial scrap metal trading. Buyers post demands, sellers post listings, and a simulated escrow state machine governs the full trade lifecycle.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080, served at `/api`)
- `pnpm --filter @workspace/marketplace run dev` — run the frontend (port from `$PORT`, served at `/`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL`, `CLERK_SECRET_KEY`, `CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- API: Express 5 + Clerk Express middleware
- Frontend: React + Vite + Tailwind v4 + shadcn/ui + Wouter + TanStack Query
- Auth: Replit-managed Clerk (cookie-based, proxy at `/api/__clerk`)
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec in `lib/api-spec/openapi.yaml`)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — single source of truth for all API contracts
- `lib/db/src/schema/` — Drizzle table definitions (users, seller_profiles, listings, demands, allocations)
- `artifacts/api-server/src/routes/` — Express route handlers (users, listings, demands, allocations, admin)
- `artifacts/api-server/src/middlewares/requireAuth.ts` — Clerk auth + JIT user provisioning + role enforcement
- `artifacts/api-server/src/lib/deadlineCheck.ts` — auto-fails expired allocations (called on dashboard loads)
- `artifacts/marketplace/src/pages/` — React pages (buyer, seller, admin dashboards)
- `lib/api-client-react/src/generated/` — generated React Query hooks (do not edit)
- `lib/api-zod/src/generated/` — generated Zod schemas for server validation (do not edit)

## Architecture decisions

- **Contract-first API**: OpenAPI spec → codegen → typed hooks. Never write types by hand that codegen produces.
- **Simulated escrow**: No real payments. Payment gateway integration points are clearly marked in the allocation state machine (escrow, payout). Escrow fees: buyer pays ×1.01, seller receives ×0.99.
- **JIT user provisioning**: Clerk handles auth; on first API call, a local `users` row is created from Clerk session claims.
- **Atomic allocations**: `createAllocation` and `cancelAllocation` use raw pool transactions with `FOR UPDATE` row locking to prevent concurrent over-reservation.
- **Deadline enforcement**: No cron job — expired allocations are auto-failed transactionally whenever a dashboard loads.
- **Admin role protection**: Users cannot self-assign the `admin` role via API. Admin must be granted directly in the database.

## Product

- **Buyer**: Post demands (material/grade/qty/price band), browse ranked matching listings (price-sorted, non-blacklisted sellers), reserve quantity across multiple listings, fund escrow, confirm receipt, raise disputes.
- **Seller**: Post listings, view incoming allocations, mark shipments, raise disputes. Missed deliveries auto-increment `missedDeliveryCount`.
- **Admin**: Dispute resolution queue (release to seller → completed, or refund to buyer → refunded + seller missedDeliveryCount++), full seller list sorted by missed deliveries, manual blacklist toggle.

## Escrow State Machine

```
reserved → escrowed → shipped → completed
                    ↘ disputed → resolved (release) / refunded (buyer)
reserved/escrowed → failed_refunded  (deadline expired, auto)
reserved → cancelled  (pre-escrow buyer cancel)
```

## Gotchas

- After any `lib/db/src/schema/` change, run `pnpm run typecheck:libs` before checking artifacts (stale declarations cause TS2305 errors).
- `VITE_CLERK_PUBLISHABLE_KEY` is an empty string in dev (expected). Clerk loads with dev keys — normal behavior, not a bug.
- Clerk `pk_test` keys in console are expected in development. Only prod deployments use live keys.
- Payment gateway integration points (Razorpay Route / Cashfree) are marked with `// PAYMENT_GATEWAY_INTEGRATION_POINT` comments in allocations route.

## User preferences

_Populate as you build — explicit user instructions worth remembering across sessions._

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
- See the `clerk-auth` skill for auth setup and customization
