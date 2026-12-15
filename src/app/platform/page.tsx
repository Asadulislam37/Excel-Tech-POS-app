"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Loader2, LogOut, PauseCircle, PlayCircle, Plus, ShieldCheck, Trash2, UserCog } from "lucide-react";

type ShopRow = {
  id: string; slug: string; name: string; status: "ACTIVE" | "SUSPENDED"; isDefault: boolean; ownerEmail: string; createdAt: string;
  users: number | null; sales: number | null; lastSaleAt: string | null;
};
type Overview = {
  me: { email: string; name: string };
  shops: ShopRow[];
  settings: { name: string; tagline: string; signupOpen: boolean };
  staff: { email: string; name: string; createdAt: string }[];
  audit: { id: number; at: string; actor: string; shopName: string | null; action: string; detail: string }[];
};

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—");
const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const ACTION_LABEL: Record<string, string> = {
  shop_created: "Shop created", shop_paused: "Shop paused", shop_resumed: "Shop resumed", shop_deleted: "Shop deleted",
  support_opened: "Support visit", signup_opened: "Sign-up opened", signup_closed: "Sign-up closed",
  owner_password_set: "Owner password set", staff_added: "Staff added", staff_removed: "Staff removed", platform_owner_created: "Platform owner created",
};

// A readable random password (no look-alike letters).
function makePassword() {
  const chars = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || "Something went wrong.");
  return d;
}

export default function PlatformPage() {
  const router = useRouter();
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/platform/overview", { cache: "no-store" });
    if (res.status === 401) return router.replace("/platform/login");
    const d = await res.json();
    if (!res.ok) return setErr(d.error || "Could not load.");
    setData(d);
  }, [router]);
  useEffect(() => {
    // first load
    fetch("/api/platform/overview", { cache: "no-store" }).then(async (res) => {
      if (res.status === 401) return router.replace("/platform/login");
      const d = await res.json();
      if (res.ok) setData(d);
      else setErr(d.error || "Could not load.");
    });
  }, [router]);

  const run = async (key: string, fn: () => Promise<unknown>, ok?: string) => {
    setBusy(key); setErr(""); setMsg("");
    try { await fn(); if (ok) setMsg(ok); await load(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(""); }
  };

  // add-shop form
  const [form, setForm] = useState({ shopName: "", ownerName: "", ownerEmail: "", password: "" });
  const [staffForm, setStaffForm] = useState({ name: "", email: "", password: "" });
  const [created, setCreated] = useState<{ name: string; slug: string; email: string; password: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [brand, setBrand] = useState<{ name: string; tagline: string } | null>(null);

  if (!data) return <div className="p-8 text-[13px] text-muted">{err || "Loading…"}</div>;
  const b = brand ?? { name: data.settings.name, tagline: data.settings.tagline };

  const openSupport = (s: ShopRow) =>
    run("support" + s.id, async () => { await call("/api/platform/support", "POST", { shopId: s.id }); router.push("/"); router.refresh(); });

  const del = (s: ShopRow) => {
    const typed = window.prompt(`This permanently deletes ${s.name} and ALL of its data. It cannot be undone.\n\nType the shop's short name (${s.slug}) to confirm:`);
    if (typed === null) return;
    run("del" + s.id, () => call(`/api/platform/shops?id=${encodeURIComponent(s.id)}&confirm=${encodeURIComponent(typed.trim())}`, "DELETE"), "Shop deleted.");
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 lg:p-8">
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink text-white"><ShieldCheck size={20} /></div>
        <div>
          <h1 className="text-lg font-bold">Platform</h1>
          <div className="text-[12px] text-muted">Signed in as {data.me.name} ({data.me.email})</div>
        </div>
        <button className="btn btn-ghost ml-auto" onClick={async () => { await call("/api/platform/logout", "POST"); router.replace("/platform/login"); router.refresh(); }}>
          <LogOut size={15} /> Sign out
        </button>
      </div>

      {err && <div className="rounded-md bg-redsoft px-3 py-2 text-[13px] font-semibold text-red">{err}</div>}
      {msg && <div className="rounded-md bg-tealsoft px-3 py-2 text-[13px] font-semibold text-tealdark">{msg}</div>}

      {/* New shop: fill in, create, then copy the message and send it to the owner */}
      <div className="card p-4">
        <div className="text-[14px] font-bold">New shop</div>
        <p className="mt-1 text-[12px] text-muted">Fill in the shop and its owner, press Create, then copy the message and send it. The owner can change the password after signing in.</p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          <input className="input" placeholder="Shop name" value={form.shopName} onChange={(e) => setForm({ ...form, shopName: e.target.value })} />
          <input className="input" placeholder="Owner's name" value={form.ownerName} onChange={(e) => setForm({ ...form, ownerName: e.target.value })} />
          <input className="input" placeholder="Owner's email (used to sign in)" value={form.ownerEmail} onChange={(e) => setForm({ ...form, ownerEmail: e.target.value })} />
          <div className="flex gap-2">
            <input className="input flex-1" placeholder="First password (6+ characters)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            <button type="button" className="btn btn-ghost" onClick={() => setForm({ ...form, password: makePassword() })}>Make one</button>
          </div>
        </div>
        <button className="btn btn-primary mt-3" disabled={!!busy}
          onClick={() => run("add", async () => {
            const d = await call("/api/platform/shops", "POST", form);
            setCreated({ name: d.shop.name, slug: d.shop.slug, email: form.ownerEmail.trim().toLowerCase(), password: form.password });
            setCopied(false);
            setForm({ shopName: "", ownerName: "", ownerEmail: "", password: "" });
          }, "Shop created.")}>
          {busy === "add" ? <><Loader2 size={15} className="animate-spin" /> Creating (about 20 seconds)…</> : <><Plus size={15} /> Create shop</>}
        </button>
        {created && (() => {
          const origin = typeof window !== "undefined" ? window.location.origin : "";
          const text = `Your shop "${created.name}" is ready.\n\nSign in: ${origin}/login\nEmail: ${created.email}\nPassword: ${created.password}\n\nAfter you sign in, please change your password: click your name (top right) > Change password.\nYour online store: ${origin}/store/${created.slug}`;
          return (
            <div className="mt-4 rounded-lg border border-line bg-paper p-3">
              <div className="text-[12px] font-semibold text-muted">Send this to the owner</div>
              <pre className="mt-2 whitespace-pre-wrap text-[13px]">{text}</pre>
              <button className="btn btn-ghost mt-2" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); }}>{copied ? "Copied" : "Copy message"}</button>
            </div>
          );
        })()}
      </div>

      {/* Shops */}
      <div className="card overflow-x-auto p-0">
        <div className="border-b border-line px-4 py-3 text-[14px] font-bold">Shops ({data.shops.length})</div>
        <table className="w-full text-left text-[13px]">
          <thead className="text-[11px] uppercase text-muted">
            <tr><th className="px-4 py-2">Shop</th><th className="px-2 py-2">Owner</th><th className="px-2 py-2">People</th><th className="px-2 py-2">Sales</th><th className="px-2 py-2">Last sale</th><th className="px-2 py-2">Status</th><th className="px-4 py-2 text-right">Actions</th></tr>
          </thead>
          <tbody>
            {data.shops.map((s) => (
              <tr key={s.id} className="border-t border-line align-top">
                <td className="px-4 py-3">
                  <div className="font-semibold">{s.name}{s.isDefault && <span className="ml-2 rounded bg-tealsoft px-1.5 py-0.5 text-[10px] font-bold text-tealdark">ORIGINAL</span>}</div>
                  <a className="inline-flex items-center gap-1 text-[12px] text-tealdark" href={s.isDefault ? "/shop" : `/store/${s.slug}`} target="_blank" rel="noreferrer">
                    {s.isDefault ? "/shop" : `/store/${s.slug}`} <ExternalLink size={11} />
                  </a>
                </td>
                <td className="px-2 py-3">{s.ownerEmail || "—"}</td>
                <td className="px-2 py-3">{s.users ?? "?"}</td>
                <td className="px-2 py-3">{s.sales ?? "?"}</td>
                <td className="px-2 py-3">{day(s.lastSaleAt)}</td>
                <td className="px-2 py-3">
                  <span className={`rounded px-2 py-0.5 text-[11px] font-bold ${s.status === "ACTIVE" ? "bg-tealsoft text-tealdark" : "bg-redsoft text-red"}`}>{s.status === "ACTIVE" ? "Active" : "Paused"}</span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap justify-end gap-2">
                    {s.status === "ACTIVE" && (
                      <button className="btn btn-primary h-8" disabled={!!busy} onClick={() => openSupport(s)} title="Open this shop to help it (recorded)">
                        {busy === "support" + s.id ? <Loader2 size={14} className="animate-spin" /> : <UserCog size={14} />} Help
                      </button>
                    )}
                    {!s.isDefault && (
                      <button className="btn btn-ghost h-8" disabled={!!busy} title="Set a new password for the owner"
                        onClick={() => { const p = window.prompt(`New password for the owner of ${s.name} (6+ characters):`); if (p) run("pw" + s.id, () => call("/api/platform/shops", "PATCH", { id: s.id, action: "password", password: p }), `New password set for ${s.ownerEmail}. Tell them.`); }}>
                        Password
                      </button>
                    )}
                    {!s.isDefault && s.status === "ACTIVE" && (
                      <button className="btn btn-ghost h-8" disabled={!!busy} onClick={() => run("p" + s.id, () => call("/api/platform/shops", "PATCH", { id: s.id, action: "suspend" }), `${s.name} is paused.`)}>
                        <PauseCircle size={14} /> Pause
                      </button>
                    )}
                    {s.status === "SUSPENDED" && (
                      <>
                        <button className="btn btn-ghost h-8" disabled={!!busy} onClick={() => run("r" + s.id, () => call("/api/platform/shops", "PATCH", { id: s.id, action: "resume" }), `${s.name} is open again.`)}>
                          <PlayCircle size={14} /> Resume
                        </button>
                        {!s.isDefault && (
                          <button className="btn btn-ghost h-8 text-red" disabled={!!busy} onClick={() => del(s)}><Trash2 size={14} /> Delete</button>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        {/* Settings */}
        <div className="card p-4">
          <div className="text-[14px] font-bold">Sign-up and name</div>
          <label className="mt-3 flex items-start gap-3 text-[13px]">
            <input type="checkbox" className="mt-1" checked={data.settings.signupOpen} disabled={!!busy}
              onChange={(e) => run("signup", () => call("/api/platform/settings", "PUT", { signupOpen: e.target.checked }), e.target.checked ? "Anyone can now create a shop at /signup." : "New shops can no longer sign up.")} />
            <span><b>Let anyone create their own shop</b> at <code>/signup</code>. When off, only you can add shops.</span>
          </label>
          <div className="mt-4 space-y-2">
            <input className="input" placeholder="Name on the sign-in pages" value={b.name} onChange={(e) => setBrand({ ...b, name: e.target.value })} />
            <input className="input" placeholder="Short line under the name" value={b.tagline} onChange={(e) => setBrand({ ...b, tagline: e.target.value })} />
            <button className="btn btn-ghost w-full" disabled={!!busy} onClick={() => run("brand", () => call("/api/platform/settings", "PUT", b), "Saved.")}>Save name</button>
          </div>
        </div>
      </div>

      {/* Staff */}
      <div className="card p-4">
        <div className="text-[14px] font-bold">Support team</div>
        <p className="mt-1 text-[12px] text-muted">These people can open this panel and visit any shop to help it. Every visit is recorded below.</p>
        <ul className="mt-3 divide-y divide-line text-[13px]">
          {data.staff.map((p) => (
            <li key={p.email} className="flex items-center gap-3 py-2">
              <div><b>{p.name}</b> <span className="text-muted">{p.email}</span></div>
              {p.email !== data.me.email && (
                <button className="btn btn-ghost ml-auto h-8 text-red" disabled={!!busy} onClick={() => run("s" + p.email, () => call(`/api/platform/staff?email=${encodeURIComponent(p.email)}`, "DELETE"), "Removed.")}>Remove</button>
              )}
            </li>
          ))}
        </ul>
        <div className="mt-3 grid gap-2 sm:grid-cols-4">
          <input className="input" placeholder="Name" value={staffForm.name} onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })} />
          <input className="input" placeholder="Email" value={staffForm.email} onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })} />
          <input className="input" placeholder="Password (8+ characters)" value={staffForm.password} onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })} />
          <button className="btn btn-primary" disabled={!!busy} onClick={() => run("staff", async () => { await call("/api/platform/staff", "POST", staffForm); setStaffForm({ name: "", email: "", password: "" }); }, "Staff added.")}>Add staff</button>
        </div>
      </div>

      {/* Activity */}
      <div className="card p-4">
        <div className="text-[14px] font-bold">Recent activity</div>
        <ul className="mt-3 divide-y divide-line text-[13px]">
          {data.audit.length === 0 && <li className="py-2 text-muted">Nothing yet.</li>}
          {data.audit.map((a) => (
            <li key={a.id} className="flex flex-wrap gap-x-3 py-2">
              <span className="w-32 shrink-0 text-muted">{when(a.at)}</span>
              <b>{ACTION_LABEL[a.action] ?? a.action}</b>
              <span>{a.shopName ?? ""}</span>
              <span className="text-muted">by {a.actor}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
