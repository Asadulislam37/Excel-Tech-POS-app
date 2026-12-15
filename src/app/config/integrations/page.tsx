"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Mail, Truck } from "lucide-react";

type Info = {
  courier: { configured: false } | { configured: true; source: "shop" | "server"; hint: string };
  report: { enabled: boolean; email: string; source: "shop" | "server" | "none" };
  mailReady: boolean;
  shopSlug: string;
  isDefault: boolean;
};

type Note = { ok: boolean; text: string } | null;

async function call(url: string, method: string, body?: unknown) {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || "Something went wrong.");
  return d;
}

function NoteBox({ n }: { n: Note }) {
  if (!n) return null;
  return n.ok
    ? <div className="flex items-center gap-1.5 rounded-md bg-tealsoft px-3 py-2 text-[12px] font-semibold text-tealdark"><Check size={14} /> {n.text}</div>
    : <div className="rounded-md bg-redsoft px-3 py-2 text-[12px] font-semibold text-red">{n.text}</div>;
}

export default function IntegrationsPage() {
  const [info, setInfo] = useState<Info | null>(null);
  const [denied, setDenied] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [secret, setSecret] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState("");
  const [cNote, setCNote] = useState<Note>(null);
  const [rNote, setRNote] = useState<Note>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/integrations", { cache: "no-store" });
    if (res.status === 403) return setDenied(true);
    if (!res.ok) return;
    const d: Info = await res.json();
    setInfo(d);
    setEnabled(d.report.enabled);
    setEmail(d.report.email);
  }, []);
  useEffect(() => {
    fetch("/api/integrations", { cache: "no-store" }).then(async (res) => {
      if (res.status === 403) return setDenied(true);
      if (!res.ok) return;
      const d: Info = await res.json();
      setInfo(d);
      setEnabled(d.report.enabled);
      setEmail(d.report.email);
    });
  }, []);

  const run = async (key: string, set: (n: Note) => void, fn: () => Promise<string>) => {
    setBusy(key); set(null);
    try { set({ ok: true, text: await fn() }); await load(); }
    catch (e) { set({ ok: false, text: e instanceof Error ? e.message : "Something went wrong." }); }
    finally { setBusy(""); }
  };

  if (denied) return <div className="mx-auto max-w-xl p-6 text-[13px] text-muted">Only the shop admin can change these settings.</div>;
  if (!info) return <div className="p-6 text-[13px] text-muted">Loading…</div>;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const webhook = `${origin}/api/webhook/steadfast${info.isDefault ? "" : `?shop=${info.shopSlug}`}`;
  const c = info.courier;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="text-lg font-bold">Courier &amp; Daily Report</h1>
        <p className="text-[13px] text-muted">Settings for this shop only. Other shops cannot see them.</p>
      </div>

      {/* Courier */}
      <div className="card space-y-3 p-5">
        <h2 className="flex items-center gap-2 text-[15px] font-bold"><Truck size={16} /> Courier (Steadfast)</h2>
        <p className="text-[13px] text-muted">
          Add your own Steadfast account keys to send parcels from <b>Sales &gt; Sales History</b> (Send to Courier). Find them in the Steadfast portal under your API settings.
        </p>
        <div className="rounded-lg bg-paper px-3 py-2 text-[13px]">
          {c.configured
            ? c.source === "shop"
              ? <>Connected with your keys (API key ends <b>{c.hint}</b>).</>
              : <>Using the server&apos;s shared keys (API key ends <b>{c.hint}</b>). Save your own keys below to replace them.</>
            : <>Not set up yet.</>}
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <input className="input" placeholder="Steadfast API key" autoComplete="off" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          <input className="input" type="password" placeholder="Steadfast secret key" autoComplete="new-password" value={secret} onChange={(e) => setSecret(e.target.value)} />
        </div>
        <NoteBox n={cNote} />
        <div className="flex gap-2">
          <button className="btn btn-primary" disabled={!!busy || !apiKey.trim() || !secret.trim()}
            onClick={() => run("ckeys", setCNote, async () => { await call("/api/integrations", "PUT", { courier: { apiKey, secret } }); setApiKey(""); setSecret(""); return "Keys checked with Steadfast and saved."; })}>
            {busy === "ckeys" ? "Checking…" : "Check and save keys"}
          </button>
          {c.configured && c.source === "shop" && (
            <button className="btn btn-ghost text-red" disabled={!!busy}
              onClick={() => { if (window.confirm("Remove your Steadfast keys? You will not be able to send parcels until you add them again.")) run("cdel", setCNote, async () => { await call("/api/integrations", "DELETE"); return "Keys removed."; }); }}>
              Remove keys
            </button>
          )}
        </div>
        <div className="border-t border-line pt-3 text-[12px] text-muted">
          <div className="font-semibold">Automatic delivery updates (optional)</div>
          In the Steadfast portal, set the webhook address to:
          <div className="mt-1 break-all rounded bg-paper px-2 py-1 font-mono text-[12px] text-body">{webhook}</div>
        </div>
      </div>

      {/* Daily report */}
      <div className="card space-y-3 p-5">
        <h2 className="flex items-center gap-2 text-[15px] font-bold"><Mail size={16} /> Daily report email</h2>
        <p className="text-[13px] text-muted">
          Every morning (about 9:00, Dhaka time) you get an email with yesterday&apos;s and today&apos;s sales, plus what customers searched for on your online store.
        </p>
        {!info.mailReady && (
          <div className="rounded-md bg-amber-100 px-3 py-2 text-[12px] font-semibold text-amber-900">
            This server does not have an email account set up yet, so reports cannot be sent. Ask the platform owner.
          </div>
        )}
        {info.report.source === "server" && (
          <div className="rounded-md bg-paper px-3 py-2 text-[12px] text-muted">Right now this uses the server&apos;s default address. Save below to choose your own.</div>
        )}
        <label className="flex items-center gap-2 text-[13px] font-semibold">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Send me the daily report
        </label>
        <input className="input" type="email" placeholder="Send the report to this email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <NoteBox n={rNote} />
        <div className="flex gap-2">
          <button className="btn btn-primary" disabled={!!busy}
            onClick={() => run("rsave", setRNote, async () => { await call("/api/integrations", "PUT", { report: { enabled, email } }); return "Saved."; })}>
            {busy === "rsave" ? "Saving…" : "Save"}
          </button>
          <button className="btn btn-ghost" disabled={!!busy || !email.trim()}
            onClick={() => run("rnow", setRNote, async () => { await call("/api/integrations", "PUT", { report: { enabled, email } }); const d = await call("/api/integrations/report-now", "POST"); return `Report sent to ${d.to}.`; })}>
            {busy === "rnow" ? "Sending…" : "Send one now"}
          </button>
        </div>
      </div>
    </div>
  );
}
