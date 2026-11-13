# Project Plan

**Status**: Planning
**Created**: 2026-11-12
**Mode**: NEW

---

## 1. Project Overview

**Goal**: Build RIA Ledger as a multi-tenant internal ERP and unit-economics ledger across two repositories: a Next.js App Router frontend and a TypeScript Supabase backend. Deliver the workspace dashboard first slice, then harden migrations, atomic inventory/sales RPCs, strict RLS, authentication, Kobo BIGINT money handling, tests, and local validation. Every financial mutation must be auditable and tenant-scoped.

**App Type**: Full-stack SSR multi-tenant ERP

**API Login**: Yes

**Mode**: NEW

**Deployment Plan**: Vercel Hobby + Supabase Free Tier; deployment is a later phase

---

## 2. RIA Ledger backend — Supabase API and data layer

| Component | Technology |
|-----------|-----------|
| **Language** | TypeScript |
| **Runtime** | Node |
| **Framework** | Custom Supabase backend with SQL RPCs and server-side handlers |
| **Package Manager** | npm |
| **Test Runner** | vitest |
| **Mocking Library** | vi.mock |
| **Test Command** | npm test |
| **Database** | Supabase PostgreSQL with versioned SQL migrations, FORCE RLS, and transactional RPCs |
| **Security** | Authenticated tenant context, strict RLS, server-side authorization checks |
| **Money Representation** | Kobo as PostgreSQL `BIGINT`; API serialization must preserve integer precision; decimal.js for calculations |
| **Orchestration** | docker-compose |

## 3. RIA Ledger frontend — Web App

| Component | Technology |
|-----------|-----------|
| **Language** | TypeScript |
| **Runtime** | Node |
| **Framework** | Next.js App Router with Tailwind CSS and shadcn-style UI |
| **Package Manager** | npm |
| **Test Runner** | vitest |
| **Mocking Library** | vi.mock |
| **Test Command** | npm test |
| **Data and Visualization** | TanStack Table and Recharts |
| **Session UX** | Supabase Auth session handling and tenant-aware navigation |
| **Orchestration** | docker-compose |

## 4. Services Required

| Azure Service | Role in App | Environment Variable | Default Value (Local) | Classification |
|---------------|------------|---------------------|----------------------|----------------|
| Supabase PostgreSQL | Ledger, tenant membership, dashboard aggregates, migrations, RLS, and RPC transactions | `DATABASE_URL` | `postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@localhost:5432/ria_ledger` | Essential |
| Supabase Storage | Tenant-scoped document and receipt assets when enabled by the product flow | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Local Supabase project values | Enhancement |
| Supabase Auth | User sessions and authenticated tenant context | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Local Supabase project values | Essential |

## 5. Prerequisites

### Run

| Tool | Service(s) | Installed | Version |
|------|------------|-----------|---------|
| Node.js | frontend, backend | ✅ | v22.14.0 |
| npm | frontend, backend | ✅ | 10.9.2 |
| Docker | frontend, backend | ✅ | 29.3.1 |
| Supabase CLI | backend | ❓ | Not confirmed; use project-managed tooling if unavailable |
| PostgreSQL client (`psql`) | backend | ❓ | Not confirmed; optional when Supabase CLI supplies local database access |

### Debug

| Tool | Service(s) | Installed | Version |
|------|------------|-----------|---------|
| Docker Compose | frontend, backend | ❓ | Not separately confirmed; Docker is installed |
| VS Code JavaScript/TypeScript debugging | frontend, backend | ❓ | Not confirmed by environment scan |

Verify every `❓` tool before running or debugging the project.

## 6. Design System & UI

**Component Library**: shadcn/ui-style primitives with Tailwind CSS
**Style Direction**: A quiet, data-dense business console: deep ink navigation, warm ledger surfaces, crisp tabular numbers, restrained teal actions, and clear stock/profit signals. The dashboard should prioritize cash, inventory value, true profit, discounts, and workspace context over decorative chrome.
**Typography**: IBM Plex Sans, IBM Plex Mono

### Color Palette

| Token | Hex | Usage |
|-------|-----|-------|
| `primary` | `#0F766E` | Tenant navigation, primary actions, selected controls, and positive ledger links |
| `accent`  | `#D97706` | Pending reconciliation, attention states, and key financial highlights |
| `surface` | `#F7F5EF` | Main dashboard canvas and ledger page background |
| `text`    | `#17211F` | Balances, headings, row labels, and high-priority values |
| `muted`   | `#687570` | Dates, supporting descriptions, audit metadata, and secondary labels |
| `border`  | `#D8DED8` | Table rules, panel boundaries, inputs, and tenant switcher separation |

### Pages

| Page | Route | Purpose | Layout |
|------|-------|---------|--------|
| Workspace Overview | `/dashboard/[workspaceId]/overview` | Show liquid cash, inventory value, true net profit, discount leakage, monthly performance, and recent activity. | `header, nav, sidebar, main, grid, table, chart, actions` |
| Inventory | `/dashboard/[workspaceId]/inventory` | Manage catalog items, prices, stock, weighted average costs, and low-stock alerts. | `header, nav, sidebar, main, table, filters, actions` |
| Procurement | `/dashboard/[workspaceId]/procurement` | Record sourcing batches and preview equal-unit or value-weighted landed costs. | `header, nav, sidebar, main, form, table, modal` |
| Sales | `/dashboard/[workspaceId]/sales` | Record sales with discounts, payment status, customer balances, and immutable COGS snapshots. | `header, nav, sidebar, main, form, table, actions` |
| Cashbook | `/dashboard/[workspaceId]/cashbook` | Record capital injections, owner drawings, OPEX, and other income without mixing equity and revenue. | `header, nav, sidebar, main, form, table, actions` |
| Reports | `/dashboard/[workspaceId]/reports` | Produce date-filtered P&L, cash flow, inventory valuation, Excel, and PDF exports. | `header, nav, sidebar, main, filters, tables, charts, actions` |
| Platform Admin | `/admin` | Founder-only platform adoption, business directory, activity, and system health view. | `header, nav, main, grid, table, filters` |

### Sample Content

RIA Ledger Dashboard — workspace summary:
| Metric | Value | Period | Status |
|---|---:|---|---|
| Liquid cash | NGN 4,820,500.00 | Today | Healthy |
| Unsold inventory | NGN 1,245,000.00 | Current | On track |
| True net profit | NGN 892,450.00 | This month | Reviewed |
| Discount leakage | NGN 125,000.00 | This month | Attention |

Sales — ledger entry:
| Reference | Description | Amount (Kobo) | State |
|---|---|---:|---|
| ORD-10482 | Luxury watch sale | 45000000 | Paid |
| ORD-10481 | Sunglasses order | 18500000 | Partial |
| ORD-10480 | Perfume order | 125000 | Unpaid |

Procurement — recent batch:
| Reference | Supplier/Market | Amount | Date | State |
|---|---|---:|---:|---|
| BATCH-2026-009 | Lagos Island Market | NGN 1,250,000.00 | Today | Posted |
| BATCH-2026-008 | Supplier Direct | NGN 750,000.00 | 5 days | Posted |
| BATCH-2026-007 | Dubai Sourcing | NGN 1,850,000.00 | 8 days | Posted |

Workspace Settings — defaults: Active workspace: `RIA Luxe` · Base currency: `NGN` · Display precision: `2 decimal places`

## 7. Project Structure

```text
RIA-LEDGER/
├── rialedger/                         # Next.js App Router frontend
│   ├── .azure/
│   │   ├── requirements.json
│   │   └── project-plan.md
│   ├── app/
│   │   ├── (auth)/login/page.tsx
│   │   ├── (auth)/signup/page.tsx
│   │   ├── onboarding/page.tsx
│   │   ├── dashboard/[workspaceId]/overview/page.tsx
│   │   ├── dashboard/[workspaceId]/inventory/page.tsx
│   │   ├── dashboard/[workspaceId]/procurement/page.tsx
│   │   ├── dashboard/[workspaceId]/sales/page.tsx
│   │   ├── dashboard/[workspaceId]/cashbook/page.tsx
│   │   ├── dashboard/[workspaceId]/reports/page.tsx
│   │   ├── admin/page.tsx
│   │   ├── api/health/route.ts
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/
│   │   ├── dashboard/
│   │   ├── ledger/
│   │   ├── navigation/
│   │   └── ui/
│   ├── lib/
│   │   ├── auth.ts
│   │   ├── workspace.ts
│   │   ├── money.ts
│   │   └── backend-client.ts
│   ├── tests/
│   ├── package.json
│   └── vitest.config.ts
└── rialedger-backend/                 # TypeScript handlers and Supabase SQL
    ├── supabase/
    │   ├── migrations/
    │   ├── functions/
    │   └── seed.sql
    ├── src/
    │   ├── auth/
    │   ├── tenants/
    │   ├── ledger/
    │   ├── dashboard/
    │   ├── money/
    │   └── server.ts
    ├── tests/
    │   ├── unit/
    │   ├── integration/
    │   └── security/
    ├── package.json
    └── vitest.config.ts
```

## 8. Route Definitions

| # | Method | Path | Description | Request Body | Response Body | Status Codes |
|---|--------|------|-------------|-------------|--------------|-------------|
| 1 | GET | `/api/health` | Verify backend and database connectivity without exposing tenant data | — | `{ status, services }` | 200, 503 |
| 2 | GET | `/api/workspaces/:workspaceId/overview` | Return workspace-scoped dashboard aggregates | — | `{ workspace, kpis, monthlyPerformance, categoryMargins, recentActivity }` | 200, 401, 403, 500 |
| 3 | POST | `/api/workspaces/:workspaceId/procurement` | Create a sourcing batch and update WAC atomically | `{ batch, items }` | `{ batch, items, inventory }` | 201, 401, 403, 409, 422 |
| 4 | POST | `/api/workspaces/:workspaceId/sales` | Create a sale, snapshot COGS, and decrement stock atomically | `{ order, items }` | `{ order, items, balances }` | 201, 401, 403, 409, 422 |
| 5 | POST | `/api/workspaces/:workspaceId/sales/:saleId/void` | Void a sale, reverse stock, and preserve the audit trail atomically | `{ voidReason }` | `{ order, reversal }` | 200, 401, 403, 409, 422 |
| 6 | GET | `/api/workspaces/:workspaceId/reports/pnl` | Return date-filtered net revenue, COGS, gross profit, OPEX, and net profit | query: `from`, `to` | `{ revenue, cogs, grossProfit, opex, netProfit }` | 200, 401, 403, 400 |
| 7 | GET | `/api/admin/overview` | Return founder-only platform metrics and business directory data | query: `search` | `{ metrics, businesses }` | 200, 401, 403 |

## 9. Next Steps

1. **Phase 1 — backend foundation**: define profiles, workspaces, memberships, catalog, procurement, customers, sales, and cashbook schema; add versioned Supabase SQL migrations; encode all money as `BIGINT`; add FORCE RLS and policy tests.
2. **Phase 2 — accounting transactions**: implement equal-unit/value-weighted landed-cost allocation, WAC updates, immutable COGS snapshots, atomic sale/procurement/void RPCs, and server-side authorization.
3. **Phase 3 — dashboard first slice**: build the Next.js App Router shell, tenant routing, session states, dashboard cards/table/chart, Kobo formatting, loading/error/empty states, and responsive shadcn-style controls.
4. **Phase 4 — operating workflows**: add inventory, procurement, sales, cashbook, reports/exports, onboarding, and Super Admin routes while preserving the same workspace boundary and API contracts.
5. **Phase 5 — tests and local validation**: run frontend and backend unit tests, integration tests against local Supabase/PostgreSQL, RLS cross-tenant denial tests, RPC atomicity tests, typechecks, lint, health checks, and a dashboard smoke test.
6. Run **azure-project-integrate** to wire live data, create or complete migrations, and smoke-test the backend.
7. Run **azure-debug-plan** → **azure-debug-generate** for Docker emulators and VS Code debugging.
8. Run the **azure-deploy** agent when ready; it uses **azure-app-onboard** for architecture, cost estimation, IaC generation, provisioning, and health verification.
