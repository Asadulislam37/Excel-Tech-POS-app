// Per-shop courier keys and daily-report settings, kept in each shop's own Setting table.
// Courier keys are encrypted before they are stored (a database copy alone can't read them).
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { prisma } from "@/lib/prisma";
import { resolveShop } from "@/lib/platform/tenant";

const COURIER_KEY = "courier_steadfast";
const REPORT_KEY = "daily_report";

function secretKey() {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET is not set.");
  return createHash("sha256").update("shop-integrations:" + s).digest();
}

function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", secretKey(), iv);
  const data = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64"), c.getAuthTag().toString("base64"), data.toString("base64")].join(":");
}

function decrypt(stored: string): string | null {
  try {
    const [v, iv, tag, data] = stored.split(":");
    if (v !== "v1") return null;
    const d = createDecipheriv("aes-256-gcm", secretKey(), Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(data, "base64")), d.final()]).toString("utf8");
  } catch {
    return null; // wrong secret or damaged value: treat as "not set"
  }
}

// ── Courier (Steadfast) ───────────────────────────────────────────────────────
export type CourierKeys = { apiKey: string; secret: string };

/** This shop's own keys. The original shop may also use the server's keys (env vars). */
export async function getCourierKeys(): Promise<{ keys: CourierKeys; source: "shop" | "server" } | null> {
  const row = await prisma.setting.findUnique({ where: { key: COURIER_KEY } });
  if (row) {
    const plain = decrypt(row.value);
    if (plain) {
      try {
        const k = JSON.parse(plain) as CourierKeys;
        if (k.apiKey && k.secret) return { keys: k, source: "shop" };
      } catch { /* fall through */ }
    }
  }
  const shop = await resolveShop();
  if (shop.isDefault && process.env.STEADFAST_API_KEY && process.env.STEADFAST_SECRET_KEY)
    return { keys: { apiKey: process.env.STEADFAST_API_KEY, secret: process.env.STEADFAST_SECRET_KEY }, source: "server" };
  return null;
}

export async function saveCourierKeys(keys: CourierKeys) {
  const value = encrypt(JSON.stringify({ apiKey: keys.apiKey.trim(), secret: keys.secret.trim() }));
  await prisma.setting.upsert({ where: { key: COURIER_KEY }, create: { key: COURIER_KEY, value }, update: { value } });
}

export async function clearCourierKeys() {
  await prisma.setting.deleteMany({ where: { key: COURIER_KEY } });
}

/** Safe-to-show courier state (never the secret itself). */
export async function courierState() {
  const found = await getCourierKeys();
  if (!found) return { configured: false as const };
  return { configured: true as const, source: found.source, hint: "…" + found.keys.apiKey.slice(-4) };
}

// ── Daily report ──────────────────────────────────────────────────────────────
export type ReportSettings = { enabled: boolean; email: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const validEmail = (e: string) => EMAIL_RE.test(e);

/** Where this shop's daily report goes. The original shop falls back to the server's REPORT_EMAIL. */
export async function getReportSettings(): Promise<ReportSettings & { source: "shop" | "server" | "none" }> {
  const row = await prisma.setting.findUnique({ where: { key: REPORT_KEY } });
  if (row) {
    try {
      const v = JSON.parse(row.value) as Partial<ReportSettings>;
      return { enabled: v.enabled === true, email: String(v.email ?? ""), source: "shop" };
    } catch { /* fall through */ }
  }
  const shop = await resolveShop();
  const envTo = process.env.REPORT_EMAIL || process.env.SMTP_USER || "";
  if (shop.isDefault && envTo) return { enabled: true, email: envTo, source: "server" };
  return { enabled: false, email: "", source: "none" };
}

export async function saveReportSettings(input: ReportSettings): Promise<ReportSettings> {
  const value = JSON.stringify({ enabled: input.enabled === true, email: input.email.trim() });
  await prisma.setting.upsert({ where: { key: REPORT_KEY }, create: { key: REPORT_KEY, value }, update: { value } });
  return { enabled: input.enabled === true, email: input.email.trim() };
}
