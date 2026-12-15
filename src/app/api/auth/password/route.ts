import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { currentUser } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/password";

export const dynamic = "force-dynamic";

// POST { current, next } — a signed-in user changes their own password.
export async function POST(req: NextRequest) {
  const me = await currentUser();
  if (!me) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  if (me.sup) return NextResponse.json({ error: "Support visits can't change passwords." }, { status: 403 });
  const { current, next } = await req.json();
  if (String(next ?? "").length < 6) return NextResponse.json({ error: "The new password needs at least 6 characters." }, { status: 400 });
  const user = await prisma.user.findUnique({ where: { id: me.uid } });
  if (!user || !user.isActive) return NextResponse.json({ error: "Not authenticated." }, { status: 401 });
  if (!(await verifyPassword(String(current ?? ""), user.passwordHash)))
    return NextResponse.json({ error: "Your current password is not right." }, { status: 400 });
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(String(next)) } });
  return NextResponse.json({ ok: true });
}
