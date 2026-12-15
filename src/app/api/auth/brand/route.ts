import { NextResponse } from "next/server";
import { getPlatformBrand } from "@/lib/platform/brand";
import { signupOpen } from "@/lib/platform/signup";

export const dynamic = "force-dynamic";

// Public: what the sign-in and sign-up pages show (the platform's name, and whether new shops may register).
export async function GET() {
  const [brand, open] = await Promise.all([getPlatformBrand(), signupOpen()]);
  return NextResponse.json({ ...brand, signupOpen: open });
}
