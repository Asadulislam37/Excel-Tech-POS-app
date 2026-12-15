// Steadfast Courier API client (https://portal.packzy.com/api/v1).
// Each shop saves its own keys (Configuration > Courier). The original shop may also use the
// server's STEADFAST_API_KEY / STEADFAST_SECRET_KEY. See src/lib/integrations.ts.
import { getCourierKeys, type CourierKeys } from "@/lib/integrations";

const BASE = process.env.STEADFAST_API_BASE || "https://portal.packzy.com/api/v1"; // override is for tests only

async function headers(creds?: CourierKeys) {
  const keys = creds ?? (await getCourierKeys())?.keys;
  if (!keys) throw new Error("Steadfast API keys are not configured.");
  return { "Api-Key": keys.apiKey, "Secret-Key": keys.secret, "Content-Type": "application/json" };
}

export type CreateOrderInput = {
  invoice: string;
  recipient_name: string;
  recipient_phone: string; // 11 digits
  recipient_address: string;
  cod_amount: number;
  note?: string;
  item_description?: string;
};

export type Consignment = {
  consignment_id: number;
  tracking_code: string;
  status: string;
};

export async function createOrder(input: CreateOrderInput): Promise<Consignment> {
  const res = await fetch(`${BASE}/create_order`, {
    method: "POST", headers: await headers(), body: JSON.stringify(input),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.status !== 200 || !data.consignment) {
    const msg = data?.message || (data?.errors ? JSON.stringify(data.errors) : `Steadfast error (HTTP ${res.status})`);
    throw new Error(typeof msg === "string" ? msg : "Steadfast rejected the order.");
  }
  return data.consignment as Consignment;
}

export async function statusByConsignment(id: string | number): Promise<string> {
  const res = await fetch(`${BASE}/status_by_cid/${id}`, { headers: await headers() });
  const data = await res.json().catch(() => ({}));
  return data?.delivery_status ?? "unknown";
}

export async function getBalance(): Promise<number> {
  const res = await fetch(`${BASE}/get_balance`, { headers: await headers() });
  const data = await res.json().catch(() => ({}));
  return Number(data?.current_balance ?? 0);
}

export async function isConfigured() {
  return Boolean(await getCourierKeys());
}

/** Ask Steadfast whether a pair of keys works (used before saving them). */
export async function checkKeys(creds: CourierKeys): Promise<{ ok: true; balance: number } | { ok: false }> {
  try {
    const res = await fetch(`${BASE}/get_balance`, { headers: await headers(creds) });
    const data = await res.json().catch(() => ({}));
    const balance = Number(data?.current_balance);
    return res.ok && Number.isFinite(balance) ? { ok: true, balance } : { ok: false };
  } catch {
    return { ok: false };
  }
}
