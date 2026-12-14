import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { authRoutes } from "@/routes/auth";
import { walletRoutes } from "@/routes/wallet";
import { partnerRoutes } from "@/routes/partner";
import { adminRoutes } from "@/routes/admin";
import { superadminRoutes } from "@/routes/superadmin";
import { splitBillRoutes } from "@/routes/split-bills";

const app = new Hono();

const allowedOrigins = (process.env.WEB_ORIGIN ?? "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  "/*",
  cors({
    origin: (origin) => {
      if (!origin) return allowedOrigins[0] ?? "*";
      return allowedOrigins.includes(origin) ? origin : allowedOrigins[0];
    },
    credentials: true,
  })
);

app.get("/health", (c) => c.json({ ok: true, service: "nayaka-api" }));
app.route("/api/auth", authRoutes);
app.route("/api/v1/wallet", walletRoutes);
app.route("/api/v1/partner", partnerRoutes);
app.route("/api/v1/admin", adminRoutes);
app.route("/api/v1/superadmin", superadminRoutes);
app.route("/api/v1/split-bills", splitBillRoutes);

const port = Number(process.env.PORT ?? 4000);
console.log(`Nayaka API listening on http://localhost:${port}`);
serve({ fetch: app.fetch, port });
