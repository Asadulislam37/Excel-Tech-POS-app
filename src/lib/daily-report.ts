// Builds and emails one shop's daily report. Must run inside that shop's context
// (a signed-in request, or runWithShop). Mail is sent through the server's mail account;
// each shop only chooses where its report goes.
import { searchReport, searchReportEmailHtml } from "@/lib/search-log";
import { businessSummary } from "@/lib/business-summary";
import { sendMail, mailConfigured } from "@/lib/email";
import { getShopProfile } from "@/lib/settings";
import { shopName } from "@/lib/shop-profile";
import { getReportSettings, validEmail } from "@/lib/integrations";

export type ReportResult =
  | { status: "sent"; to: string }
  | { status: "skipped"; reason: string }
  | { status: "failed"; reason: string };

/** `manual` = the owner pressed "Send now": ignore the on/off switch. */
export async function sendShopReport(manual = false): Promise<ReportResult> {
  const settings = await getReportSettings();
  if (!manual && !settings.enabled) return { status: "skipped", reason: "Daily report is off." };
  if (!validEmail(settings.email)) return { status: "skipped", reason: "No email address set." };
  if (!mailConfigured()) return { status: "failed", reason: "This server has no email account set up yet. Ask the platform owner." };

  try {
    const [report, summary, profile] = await Promise.all([searchReport(1), businessSummary(), getShopProfile()]);
    const shop = shopName(profile);
    const html = searchReportEmailHtml(
      shop,
      report,
      { orders: summary.today.orders, revenue: summary.today.revenue, currency: summary.currency },
      { orders: summary.yesterday.orders, revenue: summary.yesterday.revenue }
    );
    const r = await sendMail({ shop, to: settings.email, subject: `${shop} — daily report`, html });
    return r.sent ? { status: "sent", to: settings.email } : { status: "failed", reason: "Email could not be sent." };
  } catch (e) {
    console.error("[daily report]", e);
    return { status: "failed", reason: "Could not build or send the report." };
  }
}
