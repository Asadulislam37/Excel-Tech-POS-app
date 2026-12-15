import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { PLATFORM_COOKIE, PLATFORM_ROLE, signSession } from "@/lib/session";
import { audit, getDefaultShop, getPlatformAdmin, platformAdminCount, savePlatformAdmin } from "@/lib/platform/registry";
import { runWithShop } from "@/lib/platform/tenant";

export const dynamic = "force-dynamic";

const STAFF_SESSION_SECONDS = 12 * 3600;

// POST { email, password } — platform staff sign in.
// The very first time (no staff exist yet) the admin of the original shop can sign in with their
// own shop password and becomes the first platform owner.
export async function POST(req: NextRequest) {
  const { email, password } = await req.json();
  const cleanEmail = String(email ?? "").trim().toLowerCase();
  const pw = String(password ?? "");
  const bad = () => NextResponse.json({ error: "Wrong email or password." }, { status: 401 });

  let staff = await getPlatformAdmin(cleanEmail);
  if (staff) {
    if (!(await verifyPassword(pw, staff.passwordHash))) return bad();
  } else if ((await platformAdminCount()) === 0) {
    const shop = await getDefaultShop();
    const user = shop ? await runWithShop(shop, () => prisma.user.findUnique({ where: { email: cleanEmail } })) : null;
    if (!user || user.role !== "ADMIN" || !user.isActive || !(await verifyPassword(pw, user.passwordHash))) return bad();
    await savePlatformAdmin({ email: cleanEmail, name: user.name, passwordHash: user.passwordHash });
    await audit(cleanEmail, null, "platform_owner_created", "First platform owner, from the original shop's admin account.");
    staff = { email: cleanEmail, name: user.name, passwordHash: user.passwordHash };
  } else {
    return bad();
  }

  const token = await signSession({ uid: staff.email, name: staff.name, role: PLATFORM_ROLE, email: staff.email }, STAFF_SESSION_SECONDS);
  (await cookies()).set(PLATFORM_COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: STAFF_SESSION_SECONDS });
  return NextResponse.json({ ok: true, name: staff.name });
}
