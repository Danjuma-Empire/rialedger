import { Suspense } from "react";
import WorkspaceOverviewContent from "./content";

export default function WorkspaceOverviewPage() {
  return <Suspense fallback={<main className="workspace-created-page"><section className="workspace-created-card"><span className="section-kicker">Loading workspace</span><h1>Preparing your workspace</h1></section></main>}><WorkspaceOverviewContent /></Suspense>;
}
