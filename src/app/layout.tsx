import type { Metadata } from "next";
import React from "react";
import { WorkspaceProvider } from "../lib/workspace-context";
import "./globals.css";

export const metadata: Metadata = {
  title: "RIA Ledger | Business intelligence",
  description: "Workspace finance, inventory, and investor reporting for RIA Ledger.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <WorkspaceProvider>{children}</WorkspaceProvider>
      </body>
    </html>
  );
}
