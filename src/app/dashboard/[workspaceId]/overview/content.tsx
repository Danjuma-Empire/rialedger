"use client";

import { ArrowRight, CheckCircle2 } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

export default function WorkspaceOverviewContent() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  return <main className="workspace-created-page"><section className="workspace-created-card"><CheckCircle2 size={32} /><span className="section-kicker">Workspace ready</span><h1>Your real workspace is created</h1><p>Workspace <strong>{workspaceId}</strong> is now isolated in Supabase. Add your first product or cashbook entry to begin building live financial insights.</p><div className="workspace-created-actions"><Link className="primary-button" href="/inventory">Add first product <ArrowRight size={16} /></Link><Link className="outline-button" href="/cashbook">Record opening cash <ArrowRight size={16} /></Link></div></section></main>;
}
