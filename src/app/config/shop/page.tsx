"use client";

import { useState } from "react";
import { Store, Check } from "lucide-react";
import { useShopProfile } from "@/components/ShopProfileProvider";
import { normalizeProfile, type ShopProfile } from "@/lib/shop-profile";

/** Shrinks a chosen picture to a small PNG that is cheap to store and print. */
function shrinkImage(file: File, size = 256): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, size / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file is not a picture."));
    };
    img.src = url;
  });
}

export default function ShopProfilePage() {
  const { profile, loaded, apply } = useShopProfile();
  // Unsaved edits sit on top of the loaded profile.
  const [edits, setEdits] = useState<Partial<ShopProfile>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const form: ShopProfile = { ...profile, ...edits };
  const set = <K extends keyof ShopProfile>(key: K, value: ShopProfile[K]) => {
    setMsg("");
    setEdits((e) => ({ ...e, [key]: value }));
  };

  const chooseLogo = async (file?: File) => {
    if (!file) return;
    setErr("");
    try {
      const logo = await shrinkImage(file);
      if (!normalizeProfile({ logo }).logo) throw new Error("That picture is too detailed. Try a simpler logo.");
      set("logo", logo);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not read the picture.");
    }
  };

  const save = async () => {
    setBusy(true); setMsg(""); setErr("");
    try {
      if (form.website && !normalizeProfile({ website: form.website }).website)
        throw new Error("The web address must start with https://");
      const res = await fetch("/api/settings/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      apply(normalizeProfile(data.profile));
      setEdits({});
      setMsg("Shop profile saved.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  };

  const field = (key: "name" | "tagline" | "address" | "phone" | "website" | "footerNote", label: string, placeholder: string) => (
    <label className="block text-[12px] font-semibold text-muted">{label}
      <input className="input mt-1" value={form[key]} placeholder={placeholder} onChange={(e) => set(key, e.target.value)} />
    </label>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="flex items-center gap-2 text-lg font-bold"><Store size={18} /> Shop Profile</h1>
        <p className="text-[13px] text-muted">
          Your shop&apos;s name and details. They appear in the app, on invoices, in the online store, in emails and in the AI chat.
        </p>
      </div>

      <div className="card space-y-4 p-5">
        {!loaded ? (
          <div className="py-8 text-center text-sm text-muted">Loading…</div>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              {field("name", "Shop name *", "e.g. Rahim Mobile")}
              {field("tagline", "Short location (under the name)", "e.g. Mirpur 10, Dhaka")}
              {field("phone", "Phone", "01XXXXXXXXX")}
              {field("website", "Online store web address", "https://your-shop.netlify.app")}
            </div>
            {field("address", "Full address", "Shop number, market, area, city")}
            {field("footerNote", "Online store footer note", "e.g. All phones come with official warranty")}

            <label className="block text-[12px] font-semibold text-muted">Invoice terms (one per line)
              <textarea className="input mt-1 min-h-28 py-2" value={form.invoiceTerms}
                placeholder="e.g. 7 days replacement for defective accessories."
                onChange={(e) => set("invoiceTerms", e.target.value)} />
            </label>

            <div className="text-[12px] font-semibold text-muted">Logo
              <div className="mt-1 flex flex-wrap items-center gap-3">
                {form.logo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.logo} alt="Shop logo" className="h-14 w-14 rounded-lg border border-line bg-white object-contain" />
                )}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => chooseLogo(e.target.files?.[0])} />
                {form.logo && <button className="text-red" onClick={() => set("logo", "")}>Remove logo</button>}
              </div>
            </div>

            <label className="flex items-start gap-2 text-[13px]">
              <input type="checkbox" className="mt-1" checked={form.printHeader} onChange={(e) => set("printHeader", e.target.checked)} />
              <span>Print the shop name and logo at the top of A4 invoices
                <span className="block text-[12px] text-muted">Turn off if you print on your own letterhead paper.</span>
              </span>
            </label>

            {err && <div className="rounded-md bg-redsoft px-3 py-2 text-[12px] font-semibold text-red">{err}</div>}
            {msg && <div className="flex items-center gap-1.5 rounded-md bg-tealsoft px-3 py-2 text-[12px] font-semibold text-tealdark"><Check size={14} /> {msg}</div>}
            <button className="btn btn-primary" disabled={busy || !form.name.trim()} onClick={save}>{busy ? "Saving…" : "Save changes"}</button>
          </>
        )}
      </div>
    </div>
  );
}
