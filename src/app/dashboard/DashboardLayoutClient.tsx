"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/i18n";
import { useState, useEffect, Suspense } from "react";
import api from "@/lib/api";
import {
  LayoutDashboard,
  Building2,
  MessageSquare,
  Settings,
  LogOut,
  Sparkles,
  ChevronDown,
  ChevronRight,
  Lock,
  Camera,
  Clock,
  MapPin,
  Calendar,
  HeadphonesIcon,
  Utensils,
  ArrowRightLeft,
  QrCode,
  CreditCard,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  Receipt,
  Wallet,
  Megaphone,
} from "lucide-react";
import UnverifiedBanner from "@/components/dashboard/UnverifiedBanner";
import styles from "@/components/dashboard/Dashboard.module.scss";

function DashboardLayoutInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { currentUser, isLoading, logout } = useAuth();
  const { t, locale } = useI18n();

  const [profileExpanded, setProfileExpanded] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isHeaderStuck, setIsHeaderStuck] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsHeaderStuck(window.scrollY > 8);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // 1. Auth & Unverified route guard effect
  useEffect(() => {
    if (!isLoading) {
      if (!currentUser) {
        router.push("/signin");
      } else if (currentUser.verified === false) {
        router.push("/verify-pending");
      }
    }
  }, [currentUser, isLoading, router]);

  // 2. Profile and Billing tab expansion effect
  useEffect(() => {
    if (pathname.startsWith("/dashboard/profile")) {
      setProfileExpanded(true);
    }
  }, [pathname]);

  // 3. Unread notification & booking count effect
  useEffect(() => {
    async function fetchUnread() {
      if (!currentUser || currentUser.verified === false) return;
      try {
        let count = 0;

        // Fetch notifications
        try {
          const res = await api.get("/notifications");
          if (res.data?.success) {
            count += (res.data.data || []).filter((n: any) => !n.readBy?.includes(currentUser.id)).length;
          }
        } catch { }

        // Fetch pending bookings
        try {
          const bizRes = await api.get("/businesses/me/all");
          if (bizRes.data?.success && bizRes.data.data?.length > 0) {
            const bizId = bizRes.data.data[0]._id;
            const bookRes = await api.get(`/bookings/business/${bizId}`);
            if (bookRes.data?.success) {
              count += (bookRes.data.data || []).filter((b: any) => b.status === "pending" || b.status === "new").length;
            }
          }
        } catch { }

        setUnreadCount(count);
      } catch { }
    }
    fetchUnread();
  }, [pathname, currentUser]);



  // ── CONDITIONAL EARLY RETURNS (ALL HOOKS HAVE BEEN CALLED ABOVE) ──────────

  if (isLoading) {
    return <div className="pt-24 p-8 text-center text-sm text-[hsl(var(--muted-foreground))]">Loading...</div>;
  }

  if (currentUser?.verified === false) {
    return null;
  }

  // ── DERIVED VALUES & EVENT HANDLERS ───────────────────────────────────────

  const currentTab = searchParams.get("tab") || "branding";

  const handleSignOut = () => {
    logout();
    router.push("/");
  };



  const navT = (t as any).dashboard?.nav || {};

  const links = [
    { href: "/dashboard", label: navT.overview || "Overview", icon: LayoutDashboard },
    { href: "/dashboard/revenue", label: navT.revenue || (locale === "hy" ? "Եկամուտների շարժ" : locale === "ru" ? "Движение доходов" : "Revenue & Cashflow"), icon: Wallet },
    { href: "/dashboard/profile", label: navT.businessProfile || "Business Profile", icon: Building2 },
    { href: "/dashboard/offers", label: navT.menusOffers || "Menus & Offers", icon: Utensils },
    { href: "/dashboard/ads", label: navT.adsBoost || (locale === "hy" ? "Գովազդներ և Բուսթ" : locale === "ru" ? "Реклама и Буст" : "Ads & Boost"), icon: Megaphone },
    { href: "/dashboard/locations", label: navT.myLocations || "My Locations", icon: MapPin },
    { href: "/dashboard/stories", label: navT.stories || "Stories", icon: Sparkles },
    { href: "/dashboard/inquiries", label: navT.inquiries || "Inquiries", icon: MessageSquare },
    { href: "/dashboard/exchange", label: navT.exchange || "Exchange", icon: ArrowRightLeft },
    { href: "/dashboard/qr-scanner", label: navT.qrScanner || "QR Scanner", icon: QrCode },
    { href: "/dashboard/support", label: navT.supportChat || "Support Chat", icon: HeadphonesIcon },
    { href: "/dashboard/settings", label: navT.settings || "Settings", icon: Settings },
  ];

  const profileSubLinks = [
    { href: "/dashboard/profile?tab=branding", label: navT.branding || "Branding", icon: Sparkles },
    { href: "/dashboard/profile?tab=credentials", label: navT.credentials || "Credentials", icon: Lock },
    { href: "/dashboard/profile?tab=stories", label: navT.storiesHighlights || "Stories & Highlights", icon: Camera },
    { href: "/dashboard/profile?tab=hours", label: navT.operatingHours || "Operating Hours", icon: Clock },
  ];

  const isSubActive = (href: string) => {
    const url = new URL(href, "http://localhost");
    const tabParam = url.searchParams.get("tab");
    return pathname === url.pathname && currentTab === tabParam;
  };

  if (currentUser && (currentUser.accountType === "personal" || currentUser.role === "user")) {
    return (
      <div className="pt-16 min-h-screen flex flex-col">
        <UnverifiedBanner />
        <div className="flex-1">{children}</div>
      </div>
    );
  }

  return (
    <div className="pt-16 min-h-screen flex flex-col">
      <UnverifiedBanner />
      <div className="flex flex-1">

        {/* Mobile Overlay */}
        {isMobileOpen && (
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px] z-50 lg:hidden"
            onClick={() => setIsMobileOpen(false)}
          />
        )}

        {/* Floating Liquid-Glass Sidebar */}
        <aside className={`${styles.glassSidebar} fixed top-[74px] left-3 bottom-3 lg:top-[90px] lg:left-4 lg:bottom-4 flex-col z-[60] transition-all duration-300 flex ${isMobileOpen ? "translate-x-0" : "-translate-x-[calc(100%+24px)]"} lg:translate-x-0 ${isSidebarCollapsed ? "w-64 lg:w-[68px]" : "w-64"}`}>
          {/* Fixed Header */}
          <div className="px-4 pt-5 pb-2.5 shrink-0">
            <div className={`flex items-center transition-all duration-300 ${isSidebarCollapsed ? "justify-between lg:justify-center" : "justify-between px-2"}`}>
              <div className={`overflow-hidden transition-all duration-300 ${isSidebarCollapsed ? "max-w-[120px] opacity-100 lg:max-w-0 lg:opacity-0" : "max-w-[140px] flex-1 opacity-100"}`}>
                <p className="text-[11px] font-bold text-[hsl(var(--muted-foreground))] uppercase tracking-wider whitespace-nowrap">
                  Dashboard
                </p>
              </div>
              <button
                onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
                className={`hidden lg:inline-flex ${styles.sidebarIconBtn}`}
                title={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
              >
                {isSidebarCollapsed ? <PanelLeftOpen className="h-3.5 w-3.5 text-emerald-500" /> : <PanelLeftClose className="h-3.5 w-3.5 text-emerald-500" />}
              </button>
            </div>
          </div>
          
          {/* Scrollable Content */}
          <div className={`flex flex-col flex-1 px-3 pb-3 gap-1 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:bg-black/15 dark:[&::-webkit-scrollbar-thumb]:bg-white/15 [&::-webkit-scrollbar-thumb]:rounded-full ${isSidebarCollapsed ? "overflow-visible" : "overflow-y-auto"}`}>
            {links.map((link) => {

              if (link.href === "/dashboard/profile") {
                const isProfileActive = pathname.startsWith("/dashboard/profile");
                return (
                  <div key={link.href} className="flex flex-col gap-1">
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => !isSidebarCollapsed && setProfileExpanded(!profileExpanded)}
                      className={`group relative flex items-center cursor-pointer text-left py-2 ${isSidebarCollapsed ? "px-3 lg:px-0 lg:w-10 lg:h-10 lg:mx-auto lg:justify-center" : "w-full px-3.5"} ${styles.sidebarNavLink} ${isProfileActive ? styles.sidebarNavLinkActive : ""}`}
                    >
                      <link.icon className="h-4 w-4 shrink-0" />
                      <div className={`flex items-center justify-between overflow-hidden transition-all duration-300 ${isSidebarCollapsed ? "max-w-[200px] opacity-100 lg:max-w-0 lg:opacity-0 lg:ml-0 ml-3" : "max-w-[200px] opacity-100 ml-2.5 flex-1"}`}>
                        <span className="truncate">{link.label}</span>
                        {profileExpanded ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
                      </div>
                      {isSidebarCollapsed && (
                        <div className="hidden lg:block absolute left-full top-0 pl-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50">
                          <div className={`${styles.sidebarGlassPopover} flex flex-col overflow-hidden w-52 text-[hsl(var(--foreground))]`}>
                            <div className="px-3.5 py-2 font-bold text-xs border-b border-black/[0.06] dark:border-white/[0.08]">
                              {link.label}
                            </div>
                            <div className="flex flex-col p-1.5 gap-1">
                              {profileSubLinks.map((sub) => {
                                const active = isSubActive(sub.href);
                                return (
                                  <Link
                                    key={sub.href}
                                    href={sub.href}
                                    onClick={() => setIsMobileOpen(false)}
                                    className={`flex items-center gap-2 px-3 py-2 ${styles.sidebarSubLink} ${active ? styles.sidebarSubLinkActive : ""}`}
                                  >
                                    <sub.icon className="h-3.5 w-3.5 shrink-0" />
                                    <span className="truncate">{sub.label}</span>
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>

                    {!isSidebarCollapsed && profileExpanded && (
                      <div className="pl-3 flex flex-col gap-0.5 border-l border-black/10 dark:border-white/10 ml-5 mt-0.5 mb-1">
                        {profileSubLinks.map((sub) => {
                          const active = isSubActive(sub.href);

                          return (
                            <Link
                              key={sub.href}
                              href={sub.href}
                              onClick={() => setIsMobileOpen(false)}
                              className={`flex items-center justify-between gap-2 px-3 py-1.5 ${styles.sidebarSubLink} ${active ? styles.sidebarSubLinkActive : ""}`}
                            >
                              <div className="flex items-center gap-2 truncate">
                                <sub.icon className="h-3 w-3 shrink-0" />
                                <span className="truncate">{sub.label}</span>
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              }



              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setIsMobileOpen(false)}
                  className={`group relative flex items-center py-2 ${isSidebarCollapsed ? "px-3 lg:px-0 lg:w-10 lg:h-10 lg:mx-auto lg:justify-center" : "px-3.5"} ${styles.sidebarNavLink} ${isActive ? styles.sidebarNavLinkActive : ""}`}
                >
                  <link.icon className="h-4 w-4 shrink-0" />
                  <div className={`flex items-center justify-between overflow-hidden transition-all duration-300 ${isSidebarCollapsed ? "max-w-[200px] opacity-100 lg:max-w-0 lg:opacity-0 lg:ml-0 ml-3" : "max-w-[200px] opacity-100 ml-2.5 flex-1"}`}>
                    <span className="truncate">{link.label}</span>
                    {link.href === "/dashboard/inquiries" && unreadCount > 0 && (
                      <div className="flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold shadow-sm">
                        {unreadCount}
                      </div>
                    )}
                  </div>
                  {isSidebarCollapsed && (
                    <div className={`hidden lg:block absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 ${styles.sidebarGlassPopover} text-[hsl(var(--foreground))] text-xs font-semibold opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50`}>
                      {link.label}
                    </div>
                  )}
                </Link>
              );
            })}
          </div>
          <div className="p-3 border-t border-black/[0.06] dark:border-white/[0.08]">
            <button
              onClick={handleSignOut}
              className={`group relative flex items-center py-2 cursor-pointer ${styles.sidebarNavLink} hover:!text-red-600 dark:hover:!text-red-400 hover:!bg-red-500/10 ${isSidebarCollapsed ? "w-full px-3 lg:px-0 lg:w-10 lg:h-10 lg:mx-auto lg:justify-center" : "w-full px-3.5"}`}
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <div className={`overflow-hidden transition-all duration-300 whitespace-nowrap ${isSidebarCollapsed ? "max-w-[200px] opacity-100 lg:max-w-0 lg:opacity-0 lg:ml-0 ml-3 text-left" : "max-w-[200px] opacity-100 ml-2.5 text-left"}`}>
                {t.dashboard?.signOut || "Sign Out"}
              </div>
              {isSidebarCollapsed && (
                <div className={`hidden lg:block absolute left-full top-1/2 -translate-y-1/2 ml-3 px-3 py-1.5 ${styles.sidebarGlassPopover} text-[hsl(var(--foreground))] text-xs font-semibold opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all whitespace-nowrap z-50`}>
                  {t.dashboard?.signOut || "Sign Out"}
                </div>
              )}
            </button>
          </div>
        </aside>

        {/* Content */}
        <div className={`flex-1 min-w-0 flex flex-col transition-all duration-300 ${isSidebarCollapsed ? "lg:ml-[84px]" : "lg:ml-[272px]"}`}>
          {/* Mobile Header */}
          <div className={`lg:hidden ${styles.mobileHeaderWrap}`}>
            <div className={`${styles.mobileHeaderPill} ${isHeaderStuck ? styles.stuck : ""}`}>
              <div className={styles.mobileHeaderTitleGroup}>
                <span className={styles.mobileHeaderBadge}>
                  <LayoutDashboard className="w-4 h-4" />
                </span>
                <div className={styles.mobileHeaderLabelWrap}>
                  <span className={styles.mobileHeaderLabel}>Dashboard</span>
                  {(() => {
                    const activeSection = links.find((l) => l.href !== "/dashboard" && pathname.startsWith(l.href));
                    return activeSection ? (
                      <span className={styles.mobileHeaderSub}>· {activeSection.label}</span>
                    ) : null;
                  })()}
                </div>
              </div>
              <button
                type="button"
                aria-label="Open dashboard menu"
                onClick={() => setIsMobileOpen(true)}
                className={styles.mobileMenuBtn}
              >
                <Menu className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="flex-1 p-4 lg:p-8">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="p-8 text-center">Loading dashboard...</div>}>
      <DashboardLayoutInner>{children}</DashboardLayoutInner>
    </Suspense>
  );
}
