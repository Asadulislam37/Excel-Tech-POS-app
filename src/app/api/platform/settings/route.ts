import { NextRequest, NextResponse } from "next/server";
import { currentStaff } from "@/lib/platform/staff";
import { audit, setPlatformSetting } from "@/lib/platform/registry";

export const dynamic = "force-dynamic";

// PUT { signupOpen?, name?, tagline? } — platform-wide settings.
export async function PUT(req: NextRequest) {
  const me = await currentStaff();
  if (!me) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  const body = await req.json();
  if (typeof body.signupOpen === "boolean") {
    await setPlatformSetting("signup_open", body.signupOpen ? "1" : "0");
    await audit(me.email, null, body.signupOpen ? "signup_opened" : "signup_closed");
  }
  if (typeof body.name === "string") await setPlatformSetting("platform_name", body.name.trim().slice(0, 60));
  if (typeof body.tagline === "string") await setPlatformSetting("platform_tagline", body.tagline.trim().slice(0, 100));
  return NextResponse.json({ ok: true });
}
