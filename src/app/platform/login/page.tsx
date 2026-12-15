"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, ShieldCheck } from "lucide-react";

export default function PlatformLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      const res = await fetch("/api/platform/login", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      router.replace("/platform");
      router.refresh();
    } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center gap-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-ink text-white"><ShieldCheck size={24} /></div>
          <div className="text-lg font-bold">Platform</div>
          <div className="text-[12px] text-muted">For the platform owner and support team</div>
        </div>
        <div className="card p-6">
          <h1 className="text-lg font-bold">Staff sign in</h1>
          <form className="mt-4 space-y-3" onSubmit={submit}>
            <label className="block text-[12px] font-semibold text-muted">Email
              <input type="email" className="input mt-1" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus autoComplete="email" />
            </label>
            <label className="block text-[12px] font-semibold text-muted">Password
              <input type="password" className="input mt-1" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </label>
            {err && <div className="rounded-md bg-redsoft px-3 py-2 text-[12px] font-semibold text-red">{err}</div>}
            <button className="btn btn-primary w-full py-3" disabled={busy}>
              {busy && <Loader2 size={16} className="animate-spin" />}{busy ? "Please wait…" : "Sign in"}
            </button>
          </form>
          <p className="mt-4 text-[12px] text-muted">
            The first time, sign in with the email and password of the admin of your original shop. That account becomes the platform owner.
          </p>
        </div>
      </div>
    </div>
  );
}
