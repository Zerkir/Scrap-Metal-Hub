---
name: MetalX marketplace buyer/seller information asymmetry
description: Which auth guard to use for new market/pricing endpoints in artifacts/api-server so sellers never see competitor pricing.
---

The marketplace uses a single fixed DB `role` per user (`buyer`/`seller`/`admin`, set once at onboarding). Most `/my/*` endpoints (demands, listings, allocations) use the broad `requireTrader` guard (any non-admin) because they are **ownership-scoped** — a request only ever returns the caller's own rows, so it's safe regardless of role.

Any new endpoint that returns **other users' market data** (competitor ask prices, price distributions/trends, bulk listing exports) is a different category — it is not ownership-scoped and must use `requireBuyer`, not `requireTrader`, or a seller account can query it directly and see other sellers' prices, breaking the core marketplace promise.

**Why:** caught in code review — `/market/price-distribution`, `/market/price-trend`, `/listings/export`, and `/my/price-alerts` were initially built with `requireTrader` and leaked competitor pricing to sellers before being tightened to `requireBuyer`.

**How to apply:** before adding a new market-data endpoint, ask "does this return rows the caller doesn't own?" If yes, gate it by the role the data is meant for (`requireBuyer`/`requireSeller`), not `requireTrader`. Anonymized aggregate counts with no prices/identities (e.g. `/market/activity`) are fine on `requireTrader`.
