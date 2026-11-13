import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RIA Ledger | Business intelligence",
  description: "Workspace finance, inventory, and investor reporting for RIA Ledger.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
