import {
  pgTable,
  uuid,
  text,
  bigint,
  boolean,
  timestamp,
  numeric,
  jsonb,
  pgEnum,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", [
  "USER",
  "PARTNER",
  "ADMIN",
  "SUPERADMIN",
]);

export const partnerStatusEnum = pgEnum("partner_status", [
  "ACTIVE",
  "SUSPENDED",
]);

export const voucherStatusEnum = pgEnum("voucher_status", [
  "ACTIVE",
  "CLAIMED",
  "EXPIRED",
  "REVOKED",
]);

export const txTypeEnum = pgEnum("tx_type", [
  "VOUCHER_CLAIM",
  "DIRECT_TRANSFER",
  "WITHDRAWAL_HOLD",
  "WITHDRAWAL_REFUND",
  "SPLIT_BILL_TRANSFER",
]);

export const withdrawalStatusEnum = pgEnum("withdrawal_status", [
  "PENDING",
  "PROCESSING",
  "SUCCESS",
  "FAILED",
  "REJECTED",
]);

export const splitBillStatusEnum = pgEnum("split_bill_status", [
  "OPEN",
  "SETTLED",
]);

export const splitBillMemberStatusEnum = pgEnum("split_bill_member_status", [
  "PENDING",
  "PAID",
  "DECLINED",
]);

export interface SplitBillLineItem {
  name: string;
  amount: number;
  consumerIds: string[];
}

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  phone: text("phone").notNull().unique(),
  fullName: text("full_name").notNull(),
  passwordHash: text("password_hash").notNull(),
  role: userRoleEnum("role").default("USER").notNull(),
  twoFactorEnabled: boolean("two_factor_enabled").default(false).notNull(),
  isActive: boolean("is_active").default(true).notNull(),
  partnerId: uuid("partner_id"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const sessions = pgTable("sessions", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull().unique(),
  userAgent: text("user_agent"),
  ipAddress: text("ip_address"),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const wallets = pgTable("wallets", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),
  balance: bigint("balance", { mode: "number" }).default(0).notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const partners = pgTable("partners", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  apiKey: text("api_key").notNull().unique(),
  apiSecretHash: text("api_secret_hash").notNull(),
  pointRate: numeric("point_rate", { precision: 12, scale: 4 })
    .default("1.0000")
    .notNull(),
  defaultExpiryHours: bigint("default_expiry_hours", { mode: "number" })
    .default(24)
    .notNull(),
  status: partnerStatusEnum("status").default("ACTIVE").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const vouchers = pgTable("vouchers", {
  id: uuid("id").defaultRandom().primaryKey(),
  partnerId: uuid("partner_id")
    .notNull()
    .references(() => partners.id),
  code: text("code").notNull().unique(),
  partnerTxId: text("partner_tx_id").notNull(),
  customerEmail: text("customer_email"),
  amount: bigint("amount", { mode: "number" }).notNull(),
  status: voucherStatusEnum("status").default("ACTIVE").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  claimedBy: uuid("claimed_by").references(() => users.id),
  claimedAt: timestamp("claimed_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const walletTransactions = pgTable(
  "wallet_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    walletId: uuid("wallet_id")
      .notNull()
      .references(() => wallets.id),
    partnerId: uuid("partner_id").references(() => partners.id),
    type: txTypeEnum("type").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    balanceBefore: bigint("balance_before", { mode: "number" }).notNull(),
    balanceAfter: bigint("balance_after", { mode: "number" }).notNull(),
    referenceId: text("reference_id").notNull(),
    idempotencyKey: text("idempotency_key"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("wallet_tx_partner_idemp_idx").on(
      table.partnerId,
      table.idempotencyKey
    ),
  ]
);

export const splitBills = pgTable("split_bills", {
  id: uuid("id").defaultRandom().primaryKey(),
  idempotencyKey: text("idempotency_key").notNull(),
  payerUserId: uuid("payer_user_id")
    .notNull()
    .references(() => users.id),
  title: text("title").notNull(),
  items: jsonb("items").$type<SplitBillLineItem[]>().notNull(),
  subtotal: bigint("subtotal", { mode: "number" }).notNull(),
  taxAmount: bigint("tax_amount", { mode: "number" }).default(0).notNull(),
  serviceAmount: bigint("service_amount", { mode: "number" }).default(0).notNull(),
  totalAmount: bigint("total_amount", { mode: "number" }).notNull(),
  status: splitBillStatusEnum("status").default("OPEN").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("split_bill_payer_idempotency_idx").on(
    table.payerUserId,
    table.idempotencyKey
  ),
]);

export const splitBillMembers = pgTable(
  "split_bill_members",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    billId: uuid("bill_id")
      .notNull()
      .references(() => splitBills.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    amount: bigint("amount", { mode: "number" }).notNull(),
    status: splitBillMemberStatusEnum("status").default("PENDING").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    respondedAt: timestamp("responded_at"),
  },
  (table) => [
    uniqueIndex("split_bill_member_bill_user_idx").on(
      table.billId,
      table.userId
    ),
    index("split_bill_member_user_status_idx").on(table.userId, table.status),
  ]
);

export const bankAccounts = pgTable("bank_accounts", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  bankCode: text("bank_code").notNull(),
  accountNumberEncrypted: text("account_number_encrypted").notNull(),
  accountNumberMasked: text("account_number_masked").notNull(),
  accountHolderName: text("account_holder_name").notNull(),
  isVerified: boolean("is_verified").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const withdrawals = pgTable("withdrawals", {
  id: uuid("id").defaultRandom().primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id),
  bankAccountId: uuid("bank_account_id")
    .notNull()
    .references(() => bankAccounts.id),
  amount: bigint("amount", { mode: "number" }).notNull(),
  serviceFee: bigint("service_fee", { mode: "number" }).notNull(),
  transferFee: bigint("transfer_fee", { mode: "number" }).notNull(),
  netAmount: bigint("net_amount", { mode: "number" }).notNull(),
  status: withdrawalStatusEnum("status").default("PENDING").notNull(),
  proofR2Key: text("proof_r2_key"),
  processedBy: uuid("processed_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const auditLogs = pgTable("audit_logs", {
  id: uuid("id").defaultRandom().primaryKey(),
  actorId: uuid("actor_id")
    .notNull()
    .references(() => users.id),
  actorRole: userRoleEnum("actor_role").notNull(),
  action: text("action").notNull(),
  targetType: text("target_type").notNull(),
  targetId: text("target_id").notNull(),
  metadata: text("metadata"),
  ipAddress: text("ip_address"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});
