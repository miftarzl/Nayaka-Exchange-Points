import { serve } from "@hono/node-server";
import { Hono } from "hono";
import { cors } from "hono/cors";

const app = new Hono();

app.use(
  "/*",
  cors({
    origin: process.env.WEB_ORIGIN ?? "http://localhost:3000",
    credentials: true,
  })
);

app.get("/health", (c) => c.json({ ok: true, service: "nayaka-api" }));

const port = Number(process.env.PORT ?? 4000);
console.log(`Nayaka API listening on http://localhost:${port}`);
serve({ fetch: app.fetch, port });
