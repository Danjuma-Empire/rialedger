# Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## RIA Ledger frontend

RIA Ledger is a multi-tenant internal ERP and unit-economics workspace for businesses such as RIA Luxe. The frontend is a Next.js App Router application with a finance-console dashboard designed around investor-ready reporting.

## Run locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Current dashboard slice

The first slice presents the workspace overview with:

- Liquid cash, unsold inventory value, true net profit, and discount leakage
- Monthly revenue versus net profit
- Units sold, average order value, gross margin, and business value created
- Recent sales, procurement, and OPEX activity
- Category-level margin performance
- An investor-pack entry point for the full date-filtered report flow

The reporting model is intentionally broader than a simple revenue report. The planned Investor Export Pack includes a P&L statement, cash flow summary, inventory valuation, units sold, COGS, gross and net margins, accounts receivable, discount leakage, category performance, and supporting procurement detail. Exports will be generated as Excel and PDF files from the same workspace-scoped report contract.

## Validation

```bash
npm run build
```

The backend schema and unit-economics calculations live in `../rialedger-backend`.

## Supabase environment setup

Copy `.env.example` to `.env.local` and fill in the values from Supabase Dashboard -> Project Settings -> API. Only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` belong in the frontend. The service-role key must never be placed in this repository's frontend environment or exposed to a client component.
