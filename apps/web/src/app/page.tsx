import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Ticket,
  Zap,
  Banknote,
  Building2,
} from "lucide-react";

const PARTNERS = [
  "Telkomsel Poin",
  "Tokopedia",
  "Blibli Rewards",
  "Bank Mandiri",
  "GarudaMiles",
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-[#F6F5F1] text-[#141413] antialiased">
      {/* Top Navbar */}
      <header className="border-b border-[#E4E2DC] bg-white/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <Image
              src="/logo.png"
              alt="Nayaka Exchange Logo"
              width={32}
              height={32}
              className="h-8 w-8 rounded-lg object-contain"
            />
            <span className="font-semibold text-sm tracking-tight">
              Nayaka Exchange
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#575651]">
            <a href="#cara-kerja" className="hover:text-[#141413]">
              Cara Kerja
            </a>
            <Link href="/dashboard/user/withdraw" className="hover:text-[#141413]">
              Pencairan Bank
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/login"
              className="text-xs font-medium text-[#575651] hover:text-[#141413] px-3 py-2"
            >
              Masuk
            </Link>
            <Link
              href="/dashboard/user"
              className="text-xs font-medium bg-[#141413] text-white px-4 py-2 rounded-lg hover:bg-[#2C2C2A] transition-colors"
            >
              Buka Wallet
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-6xl mx-auto px-6 pt-14 pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-md bg-white border border-[#E4E2DC] text-xs font-medium text-[#575651] mb-6">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              Penukaran Poin Loyalitas &amp; Rewards
            </div>
            <h1 className="text-4xl md:text-5xl font-semibold tracking-tight text-[#141413] leading-[1.1]">
              Ubah Poin Loyalitas Jadi Saldo Tunai di Satu Wallet.
            </h1>
            <p className="text-base md:text-lg text-[#575651] mt-5 leading-relaxed max-w-xl">
              Tukarkan poin dari berbagai aplikasi favorit Anda melalui klaim
              kode voucher atau transfer langsung, lalu cairkan ke rekening bank
              kapan saja.
            </p>

            <div className="flex flex-wrap items-center gap-3 mt-8">
              <Link
                href="/dashboard/user"
                className="inline-flex items-center gap-2 bg-[#141413] text-white text-sm font-medium px-5 py-3 rounded-lg hover:bg-[#2C2C2A] transition-colors"
              >
                Mulai Klaim Poin <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/dashboard/user/withdraw"
                className="inline-flex items-center gap-2 bg-white border border-[#D6D4CC] text-[#141413] text-sm font-medium px-5 py-3 rounded-lg hover:border-[#141413] transition-colors"
              >
                Pencairan Bank
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-[#E4E2DC] bg-white p-2 shadow-sm">
              <Image
                src="/landing-hero.png"
                alt="Nayaka Exchange Point Illustration"
                width={640}
                height={480}
                priority
                className="w-full h-auto rounded-xl object-cover"
              />
            </div>
          </div>
        </div>

        {/* Partner Strip */}
        <div className="mt-14 pt-8 border-t border-[#E4E2DC]">
          <p className="text-[11px] font-medium uppercase tracking-wider text-[#8C8A82] mb-4">
            Tukar Poin Dari Berbagai Aplikasi
          </p>
          <div className="flex flex-wrap gap-3">
            {PARTNERS.map((name) => (
              <span
                key={name}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-white border border-[#E4E2DC] text-xs font-medium text-[#575651]"
              >
                <Building2 className="h-3.5 w-3.5 text-[#8C8A82]" />
                {name}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section id="cara-kerja" className="border-t border-[#E4E2DC] bg-white py-16">
        <div className="max-w-6xl mx-auto px-6">
          <h2 className="text-2xl font-semibold tracking-tight">
            Cara Kerja Nayaka Exchange
          </h2>
          <p className="text-sm text-[#6B6A65] mt-1">
            Tiga langkah mudah mengubah poin menjadi saldo tunai.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 mt-8">
            <div className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F6] p-6">
              <Ticket className="h-5 w-5 text-emerald-700 mb-4" />
              <h3 className="font-semibold text-sm">1. Klaim Voucher Partner</h3>
              <p className="text-xs text-[#575651] mt-2 leading-relaxed">
                Tukarkan poin di aplikasi partner untuk mendapatkan kode voucher,
                lalu masukkan kodenya di Nayaka Wallet Anda.
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F6] p-6">
              <Zap className="h-5 w-5 text-emerald-700 mb-4" />
              <h3 className="font-semibold text-sm">2. Transfer Poin Langsung</h3>
              <p className="text-xs text-[#575651] mt-2 leading-relaxed">
                Atau pilih fitur tukar ke Nayaka Wallet langsung dari aplikasi
                partner dan saldo otomatis bertambah.
              </p>
            </div>
            <div className="rounded-xl border border-[#E4E2DC] bg-[#FAF9F6] p-6">
              <Banknote className="h-5 w-5 text-emerald-700 mb-4" />
              <h3 className="font-semibold text-sm">3. Cairkan ke Rekening</h3>
              <p className="text-xs text-[#575651] mt-2 leading-relaxed">
                Minimal cair Rp50.000 ke rekening bank atas nama Anda sendiri
                dengan proses transfer BI-FAST.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
