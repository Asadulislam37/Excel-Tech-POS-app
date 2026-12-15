import { NextRequest, NextResponse } from "next/server";
import {
  getDeliveryCharges,
  saveDeliveryCharges,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

// GET /api/settings → current shop-wide settings
export async function GET() {
  return NextResponse.json({ delivery: await getDeliveryCharges() });
}

// POST /api/settings — updates whichever keys are present:
//   { delivery: { insideDhaka, outsideDhaka } }
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));

  if (body?.delivery) {
    const insideDhaka = Number(body.delivery.insideDhaka);
    const outsideDhaka = Number(body.delivery.outsideDhaka);
    if (!Number.isFinite(insideDhaka) || !Number.isFinite(outsideDhaka) || insideDhaka < 0 || outsideDhaka < 0)
      return NextResponse.json({ error: "Enter valid delivery charges (0 or more)." }, { status: 400 });
    await saveDeliveryCharges({ insideDhaka, outsideDhaka });
  }

  return NextResponse.json({ delivery: await getDeliveryCharges() });
}
