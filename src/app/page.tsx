"use client";

import React, { Suspense } from "react";
import WorkspaceOverviewContent from "./dashboard/[workspaceId]/overview/content";

export default function Home() {
  return (
    <Suspense
      fallback={
        <div style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}>
          <span>Loading workspace…</span>
        </div>
      }
    >
      <WorkspaceOverviewContent />
    </Suspense>
  );
}
