"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import ShopLogo from "@/components/ShopLogo";
import { useShopProfile } from "@/components/ShopProfileProvider";
import { cartCount } from "@/lib/cart";
import ShopChatWidget from "@/components/ShopChatWidget";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  const [count, setCount] = useState(0);
  const shop = useShopProfile();
  useEffect(() => {
    const update = () => setCount(cartCount());
    update();
    window.addEventListener("cart-changed", update);
    return () => window.removeEventListener("cart-changed", update);
  }, []);

  return (
    <div className="min-h-screen bg-paper">
      <header className="sticky top-0 z-40 border-b border-line bg-card">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <Link href="/shop" className="flex items-center gap-2.5">
            <ShopLogo />
            <div>
              <div className="text-[15px] font-bold leading-tight">{shop.name}</div>
              <div className="text-[11px] text-muted">{shop.profile.tagline}</div>
            </div>
          </Link>
          <Link href="/shop/checkout" className="relative ml-auto flex items-center gap-2 rounded-lg border border-line px-3.5 py-2 text-[13px] font-semibold hover:bg-paper">
            <ShoppingBag size={16} />
            Cart
            {count > 0 && (
              <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-teal px-1 text-[11px] font-bold text-white">{count}</span>
            )}
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      <footer className="mt-10 border-t border-line bg-card py-8 text-center text-[12px] text-muted">
        {[shop.name, shop.profile.address, shop.profile.footerNote].filter(Boolean).join(" · ")}
      </footer>
      <ShopChatWidget />
    </div>
  );
}
