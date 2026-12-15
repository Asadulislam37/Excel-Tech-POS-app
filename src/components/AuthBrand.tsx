"use client";

import { useEffect, useState } from "react";
import { Store } from "lucide-react";

export type AuthInfo = { name: string; tagline: string; signupOpen: boolean; loaded: boolean };

/** What the platform's sign-in pages show (not tied to any one shop). */
export function useAuthInfo(): AuthInfo {
  const [info, setInfo] = useState<AuthInfo>({ name: "Shop POS", tagline: "", signupOpen: false, loaded: false });
  useEffect(() => {
    fetch("/api/auth/brand", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setInfo({ name: String(d.name || "Shop POS"), tagline: String(d.tagline || ""), signupOpen: !!d.signupOpen, loaded: true }))
      .catch(() => {});
  }, []);
  return info;
}

export default function AuthBrand({ info }: { info: AuthInfo }) {
  return (
    <div className="mb-6 flex flex-col items-center gap-2">
      <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal text-white"><Store size={24} /></div>
      <div className="text-center">
        <div className="text-lg font-bold">{info.name}</div>
        {info.tagline && <div className="text-[12px] text-muted">{info.tagline}</div>}
      </div>
    </div>
  );
}
