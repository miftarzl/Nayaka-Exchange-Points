"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Wallet,
  Receipt,
  ShieldCheck,
  Building2,
  UserCog,
  Lock,
} from "lucide-react";
import type { UserRole } from "@/lib/rbac";
import { LogoutButton } from "@/components/LogoutButton";

interface DashboardShellProps {
  role: UserRole;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  href: string;
  label: string;
  allowedRoles: UserRole[];
  icon: typeof Wallet;
}[] = [
  {
    href: "/dashboard/user",
    label: "User Wallet",
    allowedRoles: ["USER"],
    icon: Wallet,
  },
  {
    href: "/dashboard/user/split-bill",
    label: "Split Bill",
    allowedRoles: ["USER"],
    icon: Receipt,
  },
  {
    href: "/dashboard/partner",
    label: "Partner Portal",
    allowedRoles: ["PARTNER"],
    icon: Building2,
  },
  {
    href: "/dashboard/admin",
    label: "Admin Ops",
    allowedRoles: ["ADMIN", "SUPERADMIN"],
    icon: ShieldCheck,
  },
  {
    href: "/dashboard/superadmin",
    label: "Superadmin",
    allowedRoles: ["SUPERADMIN"],
    icon: UserCog,
  },
];

const ROLE_PILL: Record<UserRole, string> = {
  USER: "bg-emerald-50 text-emerald-800 border-emerald-200",
  PARTNER: "bg-sky-50 text-sky-800 border-sky-200",
  ADMIN: "bg-amber-50 text-amber-800 border-amber-200",
  SUPERADMIN: "bg-rose-50 text-rose-800 border-rose-200",
};

export function DashboardShell({
  role,
  title,
  subtitle,
  children,
}: DashboardShellProps) {
  const [sessionRole, setSessionRole] = useState<UserRole>(role);
  const pathname = usePathname();
  const navItems = NAV_ITEMS.filter((item) =>
    item.allowedRoles.includes(sessionRole)
  );
  const activeNavHref = navItems
    .filter(
      (item) =>
        pathname === item.href || pathname.startsWith(`${item.href}/`)
    )
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;

  useEffect(() => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
    fetch(`${apiBase}/api/auth/me`, { credentials: "include" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user?.role) setSessionRole(data.user.role);
      })
      .catch(() => {});
  }, []);
  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#141413] flex flex-col md:flex-row antialiased">
      <aside className="w-full md:w-64 border-b md:border-b-0 md:border-r border-[#E4E2DC] bg-white p-5 flex flex-col justify-between">
        <div>
          <Link href="/" className="flex items-center mb-8 group">
            <Image
              src="/tukerin-logo.png"
              alt="Logo TUKERIN"
              width={180}
              height={36}
              className="h-9 w-[180px] object-contain object-left"
            />
          </Link>

          <p className="text-[11px] font-medium uppercase tracking-wider text-[#8C8A82] mb-2.5 px-2">
            Workspace Role
          </p>
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = item.href === activeNavHref;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                    active
                      ? "bg-[#141413] text-white"
                      : "text-[#575651] hover:bg-[#F1F0EB] hover:text-[#141413]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-8 pt-4 border-t border-[#E4E2DC] space-y-2.5">
          <LogoutButton role={sessionRole} />
          <div className="flex items-center justify-between">
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-md border text-[11px] font-semibold tracking-wide ${ROLE_PILL[sessionRole]}`}
            >
              {sessionRole}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-[#6B6A65]">
              <Lock className="h-3 w-3" /> TLS + WAF
            </span>
          </div>
          <p className="text-[11px] text-[#8C8A82]">
            PostgreSQL Ledger • Cloudflare R2
          </p>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-10 max-w-6xl w-full mx-auto">
        <header className="mb-8 pb-5 border-b border-[#E4E2DC] flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-[#141413]">
              {title}
            </h1>
            <p className="text-sm text-[#6B6A65] mt-1">{subtitle}</p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md self-start sm:self-auto">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
            Sistem Operasional
          </span>
        </header>
        {children}
      </main>
    </div>
  );
}
