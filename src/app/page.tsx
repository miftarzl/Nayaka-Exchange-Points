import Link from "next/link";
import {
  Wallet,
  Building2,
  ShieldCheck,
  UserCog,
  ArrowUpRight,
  Lock,
} from "lucide-react";

const PORTALS = [
  {
    href: "/dashboard/user",
    title: "User Wallet",
    desc: "Cek saldo aktif, klaim kode voucher partner, dan ajukan pencairan dana (min. Rp50.000, biaya layanan 5% + BI-FAST).",
    icon: Wallet,
    badge: "USER",
  },
  {
    href: "/dashboard/partner",
    title: "Partner Portal",
    desc: "Pantau penerbitan voucher, volume direct transfer poin, serta dokumentasi API Key & HMAC-SHA256.",
    icon: Building2,
    badge: "PARTNER",
  },
  {
    href: "/dashboard/admin",
    title: "Admin Operations",
    desc: "Verifikasi & proses pencairan dana, kelola partner aktif, serta monitoring dan revoke voucher.",
    icon: ShieldCheck,
    badge: "ADMIN",
  },
  {
    href: "/dashboard/superadmin",
    title: "Superadmin Governance",
    desc: "Buat akun Admin baru, atur matriks batasan hak akses (RBAC), dan pantau Audit Log sensitif.",
    icon: UserCog,
    badge: "SUPERADMIN",
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#141413] flex flex-col justify-center px-6 py-16 antialiased">
      <div className="max-w-5xl mx-auto w-full">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-white border border-[#E4E2DC] text-[#575651] text-xs font-medium mb-6">
          <Lock className="h-3.5 w-3.5 text-emerald-700" />
          Next.js • Drizzle ORM • PostgreSQL Ledger • Cloudflare R2
        </div>

        <h1 className="text-3xl md:text-5xl font-semibold tracking-tight text-[#141413]">
          Nayaka Exchange Point
        </h1>
        <p className="text-[#575651] mt-3 max-w-2xl text-base leading-relaxed">
          Platform agregator penukaran poin loyalitas &amp; rewards multi-partner
          menjadi saldo Nayaka Wallet dengan integrasi Voucher Claim dan Direct
          Transfer API.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-10">
          {PORTALS.map((p) => {
            const Icon = p.icon;
            return (
              <Link
                key={p.href}
                href={p.href}
                className="group rounded-xl border border-[#E4E2DC] bg-white p-6 hover:border-[#141413] transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-5">
                    <div className="h-10 w-10 rounded-lg bg-[#F6F5F1] border border-[#E4E2DC] text-[#141413] flex items-center justify-center group-hover:bg-[#141413] group-hover:text-white transition-colors">
                      <Icon className="h-4 w-4" />
                    </div>
                    <span className="text-[11px] font-semibold tracking-wide px-2.5 py-0.5 rounded-md bg-[#F6F5F1] border border-[#E4E2DC] text-[#575651]">
                      {p.badge}
                    </span>
                  </div>
                  <h2 className="text-base font-semibold text-[#141413] flex items-center justify-between">
                    {p.title}
                    <ArrowUpRight className="h-4 w-4 text-[#8C8A82] group-hover:text-[#141413] transition-colors" />
                  </h2>
                  <p className="text-sm text-[#6B6A65] mt-2 leading-relaxed">
                    {p.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
