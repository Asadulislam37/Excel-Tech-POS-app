"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { NAV, NavGroup, NavLeaf, NavNode, isGroup } from "@/lib/nav";
import ThemeToggle from "@/components/ThemeToggle";
import ShopLogo from "@/components/ShopLogo";
import { useShopProfile } from "@/components/ShopProfileProvider";
import {
  LayoutDashboard, ScanBarcode, Boxes, ShoppingCart, ClipboardList, FileText,
  RefreshCcw, PackagePlus, Users, MessageSquare, Calculator, ShieldCheck,
  CalendarClock, Gift, Settings, BarChart3, ChevronDown, Menu, X, Globe, LogOut,
  LayoutGrid, FilePlus2, RotateCcw, DollarSign, HandCoins, ArrowUpRight, Bot,
} from "lucide-react";

// Header "Quick Access" shortcuts.
const QUICK = [
  { label: "Create Invoice", href: "/sales/pos", icon: FilePlus2 },
  { label: "Create Return", href: "/returns/sale", icon: RotateCcw },
  { label: "Create Expense", href: "/accounting/expense", icon: DollarSign },
  { label: "Collect Due", href: "/accounting/due-collection", icon: HandCoins },
  { label: "Create Purchase", href: "/purchase", icon: ShoppingCart },
  { label: "Supplier Payment", href: "/accounting/supplier-payment", icon: ArrowUpRight },
];

const ICONS: Record<string, React.ComponentType<{ size?: number; className?: string }>> = {
  LayoutDashboard, ScanBarcode, Boxes, ShoppingCart, ClipboardList, FileText,
  RefreshCcw, PackagePlus, Users, MessageSquare, Calculator, ShieldCheck,
  CalendarClock, Gift, Settings, BarChart3, Globe, Bot,
};

/** Does this branch contain the page we're on? Used to auto-expand on load. */
function containsPath(node: NavNode, pathname: string): boolean {
  if (isGroup(node)) return node.children.some((c) => containsPath(c, pathname));
  return node.href !== "/" && pathname.startsWith(node.href);
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const shop = useShopProfile();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<{ name: string; role: string; support?: string | null } | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState({ current: "", next: "" });
  const [pwMsg, setPwMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pwBusy, setPwBusy] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  // Today's date is time/timezone dependent — rendering it during SSR (UTC on the
  // server) vs the browser (local time) can differ near midnight and cause a
  // hydration mismatch that kills every <Link>'s client navigation. Fill it in
  // only after mount so the server and first client render always agree.
  const [todayStr, setTodayStr] = useState("");
  useEffect(() => {
    setTodayStr(new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" }));
  }, []);

  const bare = pathname.startsWith("/shop") || pathname.startsWith("/store") || pathname.startsWith("/platform") || ["/login", "/signup", "/forgot-password", "/reset-password"].includes(pathname);

  useEffect(() => {
    if (bare) return;
    fetch("/api/auth/me").then(async (r) => {
      if (r.ok) setUser((await r.json()).user);
      else if (r.status === 401) router.replace("/login"); // signed out, or the shop was paused
    });
  }, [bare, pathname]);

  const logout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  };
  const changePassword = async () => {
    setPwBusy(true); setPwMsg(null);
    try {
      const res = await fetch("/api/auth/password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pw) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Could not change the password.");
      setPw({ current: "", next: "" });
      setPwMsg({ ok: true, text: "Password changed." });
    } catch (e) { setPwMsg({ ok: false, text: e instanceof Error ? e.message : "Something went wrong." }); }
    finally { setPwBusy(false); }
  };
  // Platform staff visiting a shop to help it: leave and go back to the platform panel.
  const exitSupport = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/platform");
    router.refresh();
  };

  if (bare) return <>{children}</>;

  const initials = (user?.name ?? "").split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase() || "··";

  const leaf = (l: NavLeaf, depth: number) => {
    const active = pathname === l.href;
    return (
      <Link
        key={l.href + l.label}
        href={l.href}
        onClick={() => setMobileOpen(false)}
        style={{ paddingLeft: 12 + depth * 14 }}
        className={`flex items-center justify-between rounded-md py-1.5 pr-3 text-[13px] transition-colors ${
          active ? "bg-teal text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
        }`}
      >
        <span>{l.label}</span>
        {!l.built && l.phase && (
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-400">P{l.phase}</span>
        )}
      </Link>
    );
  };

  /** Sub-groups nest to any depth; the top level is rendered separately for its icon. */
  const node = (n: NavNode, depth: number): React.ReactNode => {
    if (!isGroup(n)) return leaf(n, depth);
    const key = `${depth}:${n.label}`;
    const expanded = open[key] ?? containsPath(n, pathname);
    const Icon = n.icon ? ICONS[n.icon] : undefined;
    return (
      <div key={key}>
        <button
          onClick={() => setOpen((o) => ({ ...o, [key]: !expanded }))}
          style={{ paddingLeft: 12 + depth * 14 }}
          className="flex w-full items-center gap-2 rounded-md py-1.5 pr-3 text-[13px] font-semibold text-slate-200 hover:bg-white/5 hover:text-white"
        >
          {Icon && <Icon size={14} />}
          {n.label}
          <ChevronDown size={13} className={`ml-auto transition-transform ${expanded ? "rotate-180" : ""}`} />
        </button>
        {expanded && <div className="space-y-0.5">{n.children.map((c) => node(c, depth + 1))}</div>}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 shrink-0 overflow-y-auto bg-ink px-3 py-4 transition-transform lg:static lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="mb-5 flex items-center gap-2.5 px-2">
          <Link href="/" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5">
            <ShopLogo />
            <div>
              <div className="text-[15px] font-bold leading-tight text-white">{shop.name} POS</div>
              <div className="text-[11px] text-slate-400">{shop.profile.tagline}</div>
            </div>
          </Link>
          <button className="ml-auto text-slate-400 lg:hidden" onClick={() => setMobileOpen(false)}>
            <X size={18} />
          </button>
        </div>

        <nav className="space-y-0.5">
          {NAV.map((item) => {
            if (!isGroup(item)) {
              const Icon = ICONS[item.icon];
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium ${
                    active ? "bg-teal text-white" : "text-slate-300 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  {Icon && <Icon size={16} />}
                  {item.label}
                </Link>
              );
            }
            const Icon = ICONS[item.icon];
            const expanded = open[item.label] ?? containsPath(item, pathname);
            return (
              <div key={item.label}>
                <button
                  onClick={() => setOpen((o) => ({ ...o, [item.label]: !expanded }))}
                  className="flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-[13px] font-medium text-slate-300 hover:bg-white/5 hover:text-white"
                >
                  {Icon && <Icon size={16} />}
                  {item.label}
                  <ChevronDown size={14} className={`ml-auto transition-transform ${expanded ? "rotate-180" : ""}`} />
                </button>
                {expanded && <div className="mb-1 space-y-0.5">{item.children.map((c) => node(c, 1))}</div>}
              </div>
            );
          })}
        </nav>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-card px-4">
          <button className="lg:hidden" onClick={() => setMobileOpen(true)}>
            <Menu size={20} />
          </button>
          <div className="text-[13px] text-muted" suppressHydrationWarning>{todayStr}</div>
          <div className="ml-auto flex items-center gap-3">
            <Link href="/sales/pos" className="btn btn-primary h-9">
              <ShoppingCart size={15} /> New Invoice
            </Link>

            <ThemeToggle />

            {/* Quick Access */}
            <div className="relative">
              <button className="flex h-9 w-9 items-center justify-center rounded-lg border border-line text-body hover:bg-paper"
                title="Quick Access" onClick={() => setQuickOpen((o) => !o)}>
                <LayoutGrid size={17} />
              </button>
              {quickOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setQuickOpen(false)} />
                  <div className="card absolute right-0 top-11 z-40 w-56 p-1 shadow-lg">
                    <div className="px-3 py-2 text-[13px] font-bold">Quick Access</div>
                    <div className="border-t border-line pt-1">
                      {QUICK.map((qa) => (
                        <Link key={qa.href} href={qa.href} onClick={() => setQuickOpen(false)}
                          className="flex items-center gap-3 rounded-md px-3 py-2 text-[13px] font-medium text-body hover:bg-paper">
                          <qa.icon size={15} className="text-tealdark" /> {qa.label}
                        </Link>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="relative">
              <button className="flex items-center gap-2" onClick={() => setMenuOpen((m) => !m)}>
                {user && <div className="hidden text-right sm:block"><div className="text-[13px] font-semibold leading-tight">{user.name}</div><div className="text-[11px] capitalize text-muted">{user.role.toLowerCase()}</div></div>}
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-tealsoft text-[12px] font-bold text-tealdark">{initials}</div>
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setMenuOpen(false)} />
                  <div className="card absolute right-0 top-11 z-40 w-48 p-1 shadow-lg">
                    <div className="border-b border-line px-3 py-2">
                      <div className="text-[13px] font-semibold">{user?.name ?? "—"}</div>
                      <div className="text-[11px] text-muted">{user?.role ?? ""}</div>
                    </div>
                    {!user?.support && (
                      <button className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[13px] font-semibold text-body hover:bg-paper" onClick={() => { setMenuOpen(false); setPwMsg(null); setPwOpen(true); }}>
                        Change password
                      </button>
                    )}
                    <button className="mt-1 flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-[13px] font-semibold text-red hover:bg-redsoft" onClick={logout}>
                      <LogOut size={14} /> Log out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>
        {user?.support && (
          <div className="flex flex-wrap items-center gap-3 bg-amber-100 px-4 py-2 text-[13px] font-semibold text-amber-900">
            Support mode: you are helping {shop.name} as {user.support}. This visit is recorded.
            <button className="ml-auto rounded-md border border-amber-700 px-3 py-1 text-[12px] font-bold hover:bg-amber-200" onClick={exitSupport}>Exit support</button>
          </div>
        )}
        <main className="flex-1 p-4 lg:p-6">{children}</main>
        {pwOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setPwOpen(false)}>
            <div className="card w-full max-w-sm p-5" onClick={(e) => e.stopPropagation()}>
              <div className="text-[15px] font-bold">Change your password</div>
              <div className="mt-3 space-y-2">
                <input className="input" type="password" placeholder="Current password" autoComplete="current-password" value={pw.current} onChange={(e) => setPw({ ...pw, current: e.target.value })} />
                <input className="input" type="password" placeholder="New password (6+ characters)" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} />
                {pwMsg && <div className={`rounded-md px-3 py-2 text-[12px] font-semibold ${pwMsg.ok ? "bg-tealsoft text-tealdark" : "bg-redsoft text-red"}`}>{pwMsg.text}</div>}
                <div className="flex gap-2">
                  <button className="btn btn-primary flex-1" disabled={pwBusy} onClick={changePassword}>{pwBusy ? "Saving…" : "Save"}</button>
                  <button className="btn btn-ghost" onClick={() => setPwOpen(false)}>Close</button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
