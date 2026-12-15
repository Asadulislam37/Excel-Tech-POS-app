"use client";

import { Store } from "lucide-react";
import { useShopProfile } from "@/components/ShopProfileProvider";

/** The shop's logo in the square badge, or a shop icon until one is uploaded. */
export default function ShopLogo({ large = false }: { large?: boolean }) {
  const { profile } = useShopProfile();
  if (profile.logo)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={profile.logo} alt="" className={`${large ? "h-12 w-12 rounded-xl" : "h-9 w-9 rounded-lg"} bg-white object-contain`} />;
  return (
    <div className={`flex items-center justify-center bg-teal ${large ? "h-12 w-12 rounded-xl" : "h-9 w-9 rounded-lg"}`}>
      <Store size={large ? 24 : 18} className="text-white" />
    </div>
  );
}
