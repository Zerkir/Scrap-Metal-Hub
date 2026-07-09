---
name: Admin role assignment pattern (marketplace / api-server)
description: How admin users are created and how admin routes must be protected in this project.
---

The `admin` role is never self-assignable through the API. `PATCH /me` explicitly rejects
`role: "admin"` with a 403 — the only way to grant it is out-of-band, directly in the database
(`UPDATE users SET role = 'admin' WHERE ...`).

**Why:** prevents any authenticated user from escalating themselves to admin through the normal
onboarding/role-selection flow.

**How to apply:** any new admin-only route group (e.g. price-terminal's price-admin routes) must
mount `requireAuth` + `requireAdmin` middleware (from `middlewares/requireAuth.ts`) before being
considered production-safe — do not ship "admin panels" without this, even for internal tools.
To test an admin panel locally, manually set a user's role to admin in the DB after they sign up.
