export type UserRole = "USER" | "PARTNER" | "ADMIN" | "SUPERADMIN";

export type Permission =
  | "wallet:read"
  | "voucher:claim"
  | "withdraw:create"
  | "partner:metrics_read"
  | "partner:vouchers_read"
  | "partner:api_keys_view"
  | "admin:partners_manage"
  | "admin:vouchers_revoke"
  | "admin:withdrawals_process"
  | "admin:transactions_read"
  | "superadmin:admins_create"
  | "superadmin:admins_suspend"
  | "superadmin:audit_logs_read"
  | "superadmin:system_config";

export const ROLE_PERMISSIONS: Record<UserRole, readonly Permission[]> = {
  USER: ["wallet:read", "voucher:claim", "withdraw:create"],
  PARTNER: [
    "partner:metrics_read",
    "partner:vouchers_read",
    "partner:api_keys_view",
  ],
  ADMIN: [
    "admin:partners_manage",
    "admin:vouchers_revoke",
    "admin:withdrawals_process",
    "admin:transactions_read",
  ],
  SUPERADMIN: [
    "admin:partners_manage",
    "admin:vouchers_revoke",
    "admin:withdrawals_process",
    "admin:transactions_read",
    "superadmin:admins_create",
    "superadmin:admins_suspend",
    "superadmin:audit_logs_read",
    "superadmin:system_config",
  ],
};

export function hasPermission(role: UserRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function assertRole(
  actualRole: UserRole,
  allowedRoles: readonly UserRole[]
): void {
  if (!allowedRoles.includes(actualRole)) {
    throw new Error(`Forbidden: role ${actualRole} tidak memiliki akses.`);
  }
}
