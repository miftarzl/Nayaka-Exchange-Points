import { LoginForm } from "@/components/LoginForm";

export default function UserLoginPage() {
  return (
    <LoginForm
      portal="USER"
      badge="USER"
      title="Masuk ke Nayaka Wallet"
      subtitle="Akses khusus pengguna untuk klaim voucher & pencairan dana."
    />
  );
}
