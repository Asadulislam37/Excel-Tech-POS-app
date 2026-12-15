"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { EMPTY_PROFILE, normalizeProfile, setCurrentShopProfile, shopName, type ShopProfile } from "@/lib/shop-profile";

const CACHE_KEY = "shop-profile";

type ShopContext = {
  profile: ShopProfile;
  /** Display name; empty until the profile has loaded, so no wrong name flashes. */
  name: string;
  loaded: boolean;
  apply: (profile: ShopProfile) => void;
};

const Context = createContext<ShopContext>({ profile: EMPTY_PROFILE, name: "", loaded: false, apply: () => {} });

export const useShopProfile = () => useContext(Context);

// Loaded in the browser so pages stay statically built: the last seen profile is
// shown from localStorage straight away, then refreshed from the server.
export default function ShopProfileProvider({ children }: { children: React.ReactNode }) {
  const [profile, setProfile] = useState<ShopProfile | null>(null);

  const apply = useCallback((next: ShopProfile) => {
    setCurrentShopProfile(next);
    setProfile(next);
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify(next));
    } catch {
      // Storage full or blocked: the profile is still fetched on the next load.
    }
  }, []);

  useEffect(() => {
    let fresh = false;
    fetch("/api/public/profile", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) return;
        const data = await r.json();
        fresh = true;
        apply(normalizeProfile(data.profile));
      })
      .catch(() => {});
    queueMicrotask(() => {
      try {
        const cached = localStorage.getItem(CACHE_KEY);
        if (cached && !fresh) apply(normalizeProfile(JSON.parse(cached)));
      } catch {
        // Ignore a broken cache entry.
      }
    });
  }, [apply]);

  const value: ShopContext = {
    profile: profile ?? EMPTY_PROFILE,
    name: profile ? shopName(profile) : "",
    loaded: profile !== null,
    apply,
  };

  return (
    <Context.Provider value={value}>
      <title>{`${value.name || "Shop"} POS`}</title>
      {children}
    </Context.Provider>
  );
}
