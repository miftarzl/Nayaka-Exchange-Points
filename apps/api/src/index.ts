import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { authRoutes } from "@/routes/auth";
import { walletRoutes } from "@/routes/wallet";

const app = new Hono();

app.use(
  "/*",
  cors({
    origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
    credentials: true,
  })
);

app.get("/health", (c) => c.json({ ok: true, service: "nayaka-api" }));
app.route("/api/auth", authRoutes);
app.route("/api/v1/wallet", walletRoutes);

const port = Number(process.env.PORT ?? 4000);
console.log(`Nayaka API listening on http://localhost:${port}`);
serve({ fetch: app.fetch, port });
