import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { makeResetToken } from "@/lib/reset-token";
import { mailConfigured, resetEmailHtml, sendMail } from "@/lib/email";
import { getShopProfile } from "@/lib/settings";
import { shopName } from "@/lib/shop-profile";
import { findShopIdByEmail, getShopById } from "@/lib/platform/registry";
import { runWithShop } from "@/lib/platform/tenant";

export const dynamic = "force-dynamic";

// The reset link proves ownership of the account, so it must never be part of
// the response: it goes to the account's inbox, or (local development only) to
// the server terminal.
export async function POST(req: NextRequest) {
  const { email } = await req.json();
  const cleanEmail = String(email ?? "").trim().toLowerCase();

  const canMail = mailConfigured();
  // Checked before the account lookup, so every email gets the same answer.
  if (!canMail && process.env.NODE_ENV !== "development")
    return NextResponse.json(
      { error: "Password reset by email isn't available right now. Ask your admin to reset your password." },
      { status: 503 }
    );

  const shopId = await findShopIdByEmail(cleanEmail);
  const shopRow = shopId ? await getShopById(shopId) : null;
  const user = shopRow ? await runWithShop(shopRow, () => prisma.user.findUnique({ where: { email: cleanEmail } })) : null;

  // Only real accounts get a link, but the response never reveals which
  // emails exist — always the same success message.
  if (shopRow && shopRow.status === "ACTIVE" && user && user.isActive) {
    const token = makeResetToken(user.id, user.passwordHash);
    const base = req.nextUrl.origin;
    const link = `${base}/reset-password?token=${encodeURIComponent(token)}&s=${encodeURIComponent(shopRow.id)}`;

    if (canMail) {
      try {
        const shop = shopName(await runWithShop(shopRow, () => getShopProfile()));
        await sendMail({ shop, to: user.email, subject: `Reset your ${shop} POS password`, html: resetEmailHtml(shop, user.name, link) });
      } catch (e) {
        console.error("Password reset email failed:", e);
        return NextResponse.json({ error: "Could not send the email. Please try again later." }, { status: 500 });
      }
    } else {
      console.log(`Email is not configured. Password reset link for ${user.email}: ${link}`);
    }
  }

  return NextResponse.json({ ok: true });
}
