import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { PLATFORM_COOKIE } from "@/lib/session";

export const dynamic = "force-dynamic";

export async function POST() {
  (await cookies()).delete(PLATFORM_COOKIE);
  return NextResponse.json({ ok: true });
}
