"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import AuthBrand, { useAuthInfo } from "@/components/AuthBrand";

export default function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const info = useAuthInfo();
  const router = useRouter();
  const params = useSearchParams();
  const [shopName, setShopName] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const isLogin = mode === "login";

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(isLogin ? { email, password } : { shopName, name, email, password }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      router.replace(params.get("next") || "/");
      router.refresh();
    } catch (e) { setErr(e instanceof Error ? e.message : "Something went wrong."); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper p-4">
      <div className="w-full max-w-sm">
        <AuthBrand info={info} />

        {!isLogin && info.loaded && !info.signupOpen ? (
          <div className="card p-6 text-center">
            <h1 className="text-lg font-bold">Sign-up is closed</h1>
            <p className="mt-1 text-[13px] text-muted">New shops can&apos;t register right now. Ask the platform owner for an invitation.</p>
            <Link href="/login" className="btn btn-ghost mt-5 w-full">Back to sign in</Link>
          </div>
        ) : (
        <div className="card p-6">
          <h1 className="text-lg font-bold">{isLogin ? "Sign in" : "Create your shop"}</h1>
          <p className="mt-1 text-[13px] text-muted">
            {isLogin ? "Welcome back. Enter your details to continue." : "Free. You get your own private shop and become its owner."}
          </p>

          <form className="mt-4 space-y-3" onSubmit={submit}>
            {!isLogin && (
              <>
                <label className="block text-[12px] font-semibold text-muted">Shop Name
                  <input className="input mt-1" placeholder="Your shop's name" value={shopName} onChange={(e) => setShopName(e.target.value)} autoFocus />
                </label>
                <label className="block text-[12px] font-semibold text-muted">Your Name
                  <input className="input mt-1" placeholder="Owner's name" value={name} onChange={(e) => setName(e.target.value)} />
                </label>
              </>
            )}
            <label className="block text-[12px] font-semibold text-muted">Email
              <input type="email" className="input mt-1" placeholder="you@example.com" value={email}
                onChange={(e) => setEmail(e.target.value)} autoFocus={isLogin} autoComplete="email" />
            </label>
            <label className="block text-[12px] font-semibold text-muted">
              <span className="flex items-center justify-between">Password
                {isLogin && <Link href="/forgot-password" className="text-[11px] font-semibold text-tealdark">Forgot password?</Link>}
              </span>
              <div className="relative mt-1">
                <input type={show ? "text" : "password"} className="input pr-10" placeholder={isLogin ? "Your password" : "At least 6 characters"}
                  value={password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete={isLogin ? "current-password" : "new-password"} />
                <button type="button" className="absolute right-3 top-2.5 text-muted" onClick={() => setShow((s) => !s)}>
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            {err && <div className="rounded-md bg-redsoft px-3 py-2 text-[12px] font-semibold text-red">{err}</div>}

            <button className="btn btn-primary w-full py-3" disabled={busy}>
              {busy && <Loader2 size={16} className="animate-spin" />}
              {busy ? (isLogin ? "Please wait…" : "Creating your shop… this can take a few seconds") : isLogin ? "Sign in" : "Create my shop"}
            </button>
          </form>

          <div className="mt-4 text-center text-[13px] text-muted">
            {isLogin ? (
              <>{info.signupOpen ? <>New shop? <Link href="/signup" className="font-semibold text-tealdark">Create your shop</Link></> : <>Need an account? Ask your admin to create one.</>}</>
            ) : (
              <>Already have a shop? <Link href="/login" className="font-semibold text-tealdark">Sign in</Link></>
            )}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
