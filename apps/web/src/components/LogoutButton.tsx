"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import type { UserRole } from "@/lib/rbac";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

export function LogoutButton({ role }: { role: UserRole }) {
  const router = useRouter();

  async function handleLogout() {
    await fetch(`${API_BASE}/api/auth/logout`, {
      method: "POST",
      credentials: "include",
    }).catch(() => {});

    if (role === "PARTNER") router.push("/partner");
    else if (role === "ADMIN" || role === "SUPERADMIN") router.push("/admin");
    else router.push("/login");
  }

  return (
    <button
      onClick={handleLogout}
      className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 transition-colors"
    >
      <LogOut className="h-3.5 w-3.5" /> Keluar (Logout)
    </button>
  );
}
