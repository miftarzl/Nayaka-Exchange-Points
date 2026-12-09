import { LoginForm } from "@/components/LoginForm";

export default function AdminLoginPage() {
  return (
    <LoginForm
      portal="ADMIN"
      badge="ADMIN / SUPERADMIN"
      title="Internal Admin Login"
      subtitle="Akses khusus Admin & Superadmin Nayaka Exchange."
    />
  );
}
