"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";

interface LoginFormProps {
  portal: "USER" | "PARTNER" | "ADMIN";
  title: string;
  subtitle: string;
  badge: string;
}

export function LoginForm({ portal, title, subtitle, badge }: LoginFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const apiBase =
        process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";
      const res = await fetch(`${apiBase}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password, portal }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Login gagal");
        return;
      }
      const role = String(data.user?.role ?? "USER").toLowerCase();
      router.push(`/dashboard/${role}`);
    } catch {
      setError("Terjadi kesalahan jaringan");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#141413] flex flex-col justify-center items-center px-6 py-12 antialiased">
      <div className="w-full max-w-sm rounded-xl border border-[#E4E2DC] bg-white p-7">
        <div className="flex items-center justify-between mb-6">
          <Link href="/" className="flex items-center gap-2.5">
            <Image
              src="/tukerin-logo.png"
              alt="Logo TUKERIN"
              width={130}
              height={30}
              className="h-8 w-[130px] object-contain object-left"
            />
          </Link>
          <span className="text-[10px] font-semibold tracking-wide px-2 py-0.5 rounded-md bg-[#FAF9F6] border border-[#E4E2DC] text-[#575651]">
            {badge}
          </span>
        </div>

        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        <p className="text-xs text-[#6B6A65] mt-1">{subtitle}</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#575651] mb-1.5">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@nayaka.id"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#575651] mb-1.5">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg bg-[#FAF9F6] border border-[#D6D4CC] px-3.5 py-2.5 text-sm focus:outline-none focus:border-[#141413]"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-3">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-[#141413] hover:bg-[#2C2C2A] disabled:opacity-50 py-2.5 text-sm font-medium text-white transition-colors"
          >
            {loading ? "Memverifikasi..." : "Masuk"}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-[#E4E2DC] flex items-center justify-between text-[11px] text-[#8C8A82]">
          <span className="inline-flex items-center gap-1">
            <Lock className="h-3 w-3" /> Max 5x gagal / 15 menit
          </span>
          {portal === "USER" ? (
            <div className="flex items-center gap-3">
              <Link href="/reset-password" className="text-[#575651] hover:text-[#141413] hover:underline">
                Reset Password
              </Link>
              <Link href="/register" className="text-[#141413] font-medium hover:underline">
                Daftar Akun Baru
              </Link>
            </div>
          ) : (
            <Link href="/" className="hover:text-[#141413]">
              Kembali
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
