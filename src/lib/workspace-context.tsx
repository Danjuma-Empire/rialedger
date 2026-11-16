"use client";

import { User } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "./supabase-browser";

export interface Workspace {
  id: string;
  business_name: string;
  industry_category: string;
  currency_code: string;
  is_active: boolean;
  created_at: string;
  role?: string;
}

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  platform_role: "USER" | "SUPER_ADMIN";
}

interface WorkspaceContextType {
  workspace: Workspace | null;
  workspaces: Workspace[];
  workspaceId: string;
  currency: string;
  user: User | null;
  profile: Profile | null;
  isLoading: boolean;
  error: string | null;
  switchWorkspace: (workspaceId: string) => void;
  refreshWorkspaces: () => Promise<void>;
  signOut: () => Promise<void>;
}

const WorkspaceContext = createContext<WorkspaceContextType | undefined>(undefined);

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchWorkspaceData = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    const client = getSupabaseBrowserClient();
    if (!client) {
      setIsLoading(false);
      return;
    }

    try {
      const {
        data: { user: currentUser },
      } = await client.auth.getUser();

      if (!currentUser) {
        setUser(null);
        setProfile(null);
        setWorkspace(null);
        setWorkspaces([]);
        setIsLoading(false);
        return;
      }

      setUser(currentUser);

      // Load profile
      const { data: profileData } = await client
        .from("profiles")
        .select("id, full_name, email, phone, platform_role")
        .eq("id", currentUser.id)
        .single();

      if (profileData) {
        setProfile(profileData as Profile);
      }

      // Load all workspaces where user is active member
      const { data: memberRows, error: memberError } = await client
        .from("workspace_members")
        .select("workspace_id, role, workspaces(id, business_name, industry_category, currency_code, is_active, created_at)")
        .eq("user_id", currentUser.id)
        .eq("is_active", true);

      if (memberError) {
        setError(memberError.message);
        setIsLoading(false);
        return;
      }

      interface RawMemberRow {
        workspace_id: string;
        role: string;
        workspaces: Workspace | Workspace[] | null;
      }

      const availableWorkspaces: Workspace[] = [];
      for (const row of (memberRows ?? []) as unknown as RawMemberRow[]) {
        const ws = Array.isArray(row.workspaces) ? row.workspaces[0] : row.workspaces;
        if (ws) {
          availableWorkspaces.push({ ...ws, role: row.role });
        }
      }

      setWorkspaces(availableWorkspaces);

      if (availableWorkspaces.length > 0) {
        const storedId =
          typeof window !== "undefined"
            ? localStorage.getItem("ria-ledger-active-workspace")
            : null;

        const matched =
          availableWorkspaces.find((w) => w.id === storedId) ?? availableWorkspaces[0];

        setWorkspace(matched);
        if (typeof window !== "undefined") {
          localStorage.setItem("ria-ledger-active-workspace", matched.id);
          document.cookie = `ria-active-workspace=${matched.id}; path=/; max-age=31536000; SameSite=Lax`;
        }
      } else {
        setWorkspace(null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load workspace context");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchWorkspaceData();
  }, [fetchWorkspaceData]);

  const switchWorkspace = useCallback(
    (newWorkspaceId: string) => {
      const target = workspaces.find((w) => w.id === newWorkspaceId);
      if (target) {
        setWorkspace(target);
        if (typeof window !== "undefined") {
          localStorage.setItem("ria-ledger-active-workspace", target.id);
          document.cookie = `ria-active-workspace=${target.id}; path=/; max-age=31536000; SameSite=Lax`;
        }
        router.refresh();
      }
    },
    [workspaces, router]
  );

  const signOut = useCallback(async () => {
    const client = getSupabaseBrowserClient();
    if (client) {
      await client.auth.signOut();
    }
    if (typeof window !== "undefined") {
      localStorage.removeItem("ria-ledger-active-workspace");
      document.cookie = "ria-active-workspace=; path=/; max-age=0";
    }
    setUser(null);
    setProfile(null);
    setWorkspace(null);
    setWorkspaces([]);
    router.push("/login");
  }, [router]);

  const currency = workspace?.currency_code || "NGN";
  const workspaceId = workspace?.id || "";

  return (
    <WorkspaceContext.Provider
      value={{
        workspace,
        workspaces,
        workspaceId,
        currency,
        user,
        profile,
        isLoading,
        error,
        switchWorkspace,
        refreshWorkspaces: fetchWorkspaceData,
        signOut,
      }}
    >
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const context = useContext(WorkspaceContext);
  if (context === undefined) {
    throw new Error("useWorkspace must be used within a WorkspaceProvider");
  }
  return context;
}
