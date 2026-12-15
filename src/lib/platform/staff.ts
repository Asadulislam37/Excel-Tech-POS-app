// Platform staff: the people who run the platform and give shops support.
import { cookies } from "next/headers";
import { PLATFORM_COOKIE, PLATFORM_ROLE, verifySession } from "@/lib/session";

export type Staff = { email: string; name: string };

/** The signed-in platform staff member for this request, or null. */
export async function currentStaff(): Promise<Staff | null> {
  const s = await verifySession((await cookies()).get(PLATFORM_COOKIE)?.value);
  return s && s.role === PLATFORM_ROLE ? { email: s.email, name: s.name } : null;
}
