"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Sparkles,
  ChevronDown,
  Bell,
  Search,
  Sun,
  Moon,
  Menu,
  X,
  Briefcase,
  User,
  FileText,
  Calendar,
  List,
  Users,
  BarChart3,
  Settings,
  Compass,
  CheckCircle2,
  Clock,
  ArrowRight,
  Wand2,
} from "lucide-react";
import {
  getExtensionSyncServerSnapshot,
  getLastExtensionSyncStatus,
  pingExtensionBridge,
  subscribeExtensionSyncStatus,
} from "@/lib/extension/syncClient";
import { applicationStorage } from "@/lib/storage/applicationStorage";
import { workspaceStorage, computePipelineMetrics, toIsoDate } from "@/lib/storage/workspaceStorage";
import { useClientNow } from "@/components/ui/useClientNow";
import {
  useProfile,
  getMissingRecommendedFields,
} from "@/lib/storage/profileStorage";
import type { TrackedJobApplication } from "@/types/application";
import type { ContactRecord, InterviewEvent } from "@/types/interview";

interface NavDropdownItem {
  label: string;
  description: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  id: string;
  label: string;
  matchPrefixes: string[];
  items: NavDropdownItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: "applications",
    label: "Applications",
    matchPrefixes: ["/applications", "/profile", "/resume", "/setup"],
    items: [
      {
        label: "All Applications",
        description: "Track pipeline & submissions",
        href: "/applications",
        icon: Briefcase,
      },
      {
        label: "My Profile",
        description: "Autofill identity & answers",
        href: "/profile",
        icon: User,
      },
      {
        label: "Resume Manager",
        description: "Local IndexedDB PDFs",
        href: "/resume",
        icon: FileText,
      },
      {
        label: "Initial Setup",
        description: "Manual or PDF onboarding",
        href: "/setup",
        icon: Wand2,
      },
    ],
  },
  {
    id: "interviews",
    label: "Interviews",
    matchPrefixes: ["/interviews"],
    items: [
      {
        label: "Calendar View",
        description: "Monthly schedule grid",
        href: "/interviews",
        icon: Calendar,
      },
      {
        label: "Upcoming List",
        description: "Chronological prep agenda",
        href: "/interviews?view=list",
        icon: List,
      },
    ],
  },
  {
    id: "contacts",
    label: "Contacts",
    matchPrefixes: ["/contacts"],
    items: [
      {
        label: "All Contacts",
        description: "Recruiters & referrals",
        href: "/contacts",
        icon: Users,
      },
    ],
  },
  {
    id: "insights",
    label: "Insights",
    matchPrefixes: ["/analytics", "/settings"],
    items: [
      {
        label: "Analytics",
        description: "Response rate & funnel",
        href: "/analytics",
        icon: BarChart3,
      },
      {
        label: "Settings & Sync",
        description: "Extension bridge & privacy",
        href: "/settings",
        icon: Settings,
      },
    ],
  },
];

const QUICK_PAGES = [
  { label: "Overview", href: "/", subtitle: "Dashboard home", icon: Compass },
  { label: "Applications", href: "/applications", subtitle: "Job tracker list", icon: Briefcase },
  { label: "Interviews", href: "/interviews", subtitle: "Calendar & rounds", icon: Calendar },
  { label: "Contacts", href: "/contacts", subtitle: "Recruiters & referrals", icon: Users },
  { label: "Analytics", href: "/analytics", subtitle: "Pipeline insights", icon: BarChart3 },
  { label: "My Profile", href: "/profile", subtitle: "Autofill profile", icon: User },
  { label: "Resume Manager", href: "/resume", subtitle: "Stored PDF resumes", icon: FileText },
  { label: "Settings", href: "/settings", subtitle: "Extension & preferences", icon: Settings },
];

export function TopNav() {
  const pathname = usePathname();
  const router = useRouter();
  const navRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isDarkMode, setIsDarkMode] = useState(false);

  const [apps, setApps] = useState<TrackedJobApplication[]>([]);
  const [interviews, setInterviews] = useState<InterviewEvent[]>([]);
  const [contacts, setContacts] = useState<ContactRecord[]>([]);
  const [profile] = useProfile();
  const clientNow = useClientNow();

  const extSyncStatus = useSyncExternalStore(
    subscribeExtensionSyncStatus,
    getLastExtensionSyncStatus,
    getExtensionSyncServerSnapshot
  );

  // Sync theme state & ping extension bridge
  useEffect(() => {
    const stored =
      typeof window !== "undefined" ? localStorage.getItem("applymate_theme") : null;
    const prefersDark =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-color-scheme: dark)").matches;
    const shouldBeDark = stored ? stored === "dark" : prefersDark;
    document.documentElement.classList.toggle("dark", shouldBeDark);
    queueMicrotask(() => setIsDarkMode(shouldBeDark));
    void pingExtensionBridge();
  }, []);

  // Load lightweight workspace summaries for search & notifications
  useEffect(() => {
    let active = true;
    if (!searchOpen && !notifOpen) {
      // Initial badge load
      Promise.all([
        applicationStorage.listApplications().catch(() => []),
        workspaceStorage.listInterviews().catch(() => []),
        workspaceStorage.listContacts().catch(() => []),
      ]).then(([a, i, c]) => {
        if (!active) return;
        setApps(a);
        setInterviews(i);
        setContacts(c);
      });
    } else {
      Promise.all([
        applicationStorage.listApplications().catch(() => []),
        workspaceStorage.listInterviews().catch(() => []),
        workspaceStorage.listContacts().catch(() => []),
      ]).then(([a, i, c]) => {
        if (!active) return;
        setApps(a);
        setInterviews(i);
        setContacts(c);
      });
    }
    return () => {
      active = false;
    };
  }, [pathname, searchOpen, notifOpen]);

  // Outside click & Escape handling
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
        setNotifOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpenDropdown(null);
        setNotifOpen(false);
        setSearchOpen((prev) => !prev);
      } else if (e.key === "Escape") {
        setOpenDropdown(null);
        setNotifOpen(false);
        setSearchOpen(false);
        setSearchQuery("");
        setMobileOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (searchOpen) {
      const id = setTimeout(() => searchInputRef.current?.focus(), 40);
      return () => clearTimeout(id);
    }
    return undefined;
  }, [searchOpen]);

  const closeSearch = () => {
    setSearchOpen(false);
    setSearchQuery("");
  };

  const toggleTheme = () => {
    const nextIsDark = document.documentElement.classList.toggle("dark");
    try {
      localStorage.setItem("applymate_theme", nextIsDark ? "dark" : "light");
    } catch {}
    setIsDarkMode(nextIsDark);
  };

  const notifications = useMemo(() => {
    if (!clientNow) return [];
    const items: Array<{
      id: string;
      title: string;
      detail: string;
      href: string;
      tone: "amber" | "pink" | "teal";
    }> = [];
    const metrics = computePipelineMetrics(apps, clientNow);
    const todayIso = toIsoDate(clientNow);

    const upcoming = interviews.filter(
      (i) => i.status === "Scheduled" && i.date >= todayIso
    );
    if (upcoming.length > 0) {
      items.push({
        id: "notif-interviews",
        title: `${upcoming.length} upcoming interview${upcoming.length === 1 ? "" : "s"}`,
        detail: `Next: ${upcoming[0].companyName} on ${upcoming[0].date}`,
        href: "/interviews",
        tone: "teal",
      });
    }

    if (metrics.followUpsDue.length > 0) {
      items.push({
        id: "notif-followups",
        title: `${metrics.followUpsDue.length} application${metrics.followUpsDue.length === 1 ? "" : "s"} ready for follow-up`,
        detail: `Applied 7+ days ago with no response logged yet.`,
        href: "/applications",
        tone: "amber",
      });
    }

    const unconfirmed = apps.filter((a) => !a.submittedConfirmed && a.status === "Preparing");
    if (unconfirmed.length > 0) {
      items.push({
        id: "notif-unconfirmed",
        title: `${unconfirmed.length} role${unconfirmed.length === 1 ? "" : "s"} in progress`,
        detail: "Confirm submission once you finish applying.",
        href: "/applications",
        tone: "pink",
      });
    }

    const missing = getMissingRecommendedFields(profile);
    if (missing.length > 0) {
      items.push({
        id: "notif-profile",
        title: `${missing.length} profile field${missing.length === 1 ? "" : "s"} left to fill`,
        detail: "Improve autofill accuracy across ATS portals.",
        href: "/profile",
        tone: "pink",
      });
    }

    if (!extSyncStatus.connected) {
      items.push({
        id: "notif-bridge",
        title: "Extension bridge offline",
        detail: "Open Safari/Chrome with ApplyMate enabled or check Settings.",
        href: "/settings",
        tone: "amber",
      });
    }

    return items;
  }, [apps, interviews, profile, extSyncStatus.connected, clientNow]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pages = QUICK_PAGES.filter(
      (p) =>
        !q ||
        p.label.toLowerCase().includes(q) ||
        p.subtitle.toLowerCase().includes(q)
    );
    const matchingApps = q
      ? apps
          .filter(
            (a) =>
              a.companyName.toLowerCase().includes(q) ||
              a.jobTitle.toLowerCase().includes(q) ||
              a.status.toLowerCase().includes(q)
          )
          .slice(0, 5)
      : apps.slice(0, 3);
    const matchingInterviews = q
      ? interviews
          .filter(
            (i) =>
              i.companyName.toLowerCase().includes(q) ||
              i.jobTitle.toLowerCase().includes(q) ||
              i.type.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    const matchingContacts = q
      ? contacts
          .filter(
            (c) =>
              c.name.toLowerCase().includes(q) ||
              c.company.toLowerCase().includes(q) ||
              c.role.toLowerCase().includes(q)
          )
          .slice(0, 4)
      : [];
    return { pages, matchingApps, matchingInterviews, matchingContacts };
  }, [searchQuery, apps, interviews, contacts]);

  const closeAllMenus = () => {
    setOpenDropdown(null);
    setNotifOpen(false);
    setMobileOpen(false);
  };

  return (
    <>
      <div ref={navRef} className="sticky top-3 sm:top-4 z-40 px-3 sm:px-6 lg:px-8">
        <header className="glass-nav mx-auto max-w-7xl rounded-[26px] sm:rounded-[28px] px-3 sm:px-4 h-16 flex items-center justify-between gap-3">
          {/* Left: Logo + Wordmark */}
          <Link
            href="/"
            onClick={closeAllMenus}
            className="flex items-center gap-2.5 pl-1 shrink-0 group"
          >
            <div className="h-9 w-9 rounded-[14px] hero-card-pink flex items-center justify-center shadow-sm transition-transform group-hover:scale-105">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-extrabold text-[15px] sm:text-base tracking-[-0.025em] text-[#1A1A1A] dark:text-[#F6F4F8]">
                ApplyMate
              </span>
              <span
                className={`h-2 w-2 rounded-full ${
                  extSyncStatus.connected ? "bg-emerald-500" : "bg-amber-400"
                }`}
                title={
                  extSyncStatus.connected
                    ? "Extension connected"
                    : "Extension bridge offline"
                }
              />
            </div>
          </Link>

          {/* Center: Dropdown Pill Menus (Desktop) */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1.5"
          >
            <Link
              href="/"
              onClick={closeAllMenus}
              className={`px-4 py-2 rounded-full text-[13px] font-semibold transition-all backdrop-blur-md ${
                pathname === "/"
                  ? "bg-[#2E2A38]/88 text-white dark:bg-white/90 dark:text-[#211C29] shadow-[0_8px_18px_-8px_rgba(46,42,56,0.3)]"
                  : "bg-white/42 hover:bg-white/75 border border-white/65 text-[#595566] hover:text-[#2A2730] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] dark:border-white/10 dark:text-[#CFC9DE] dark:hover:text-white"
              }`}
            >
              Overview
            </Link>

            {NAV_GROUPS.map((group) => {
              const isActive = group.matchPrefixes.some((p) =>
                pathname?.startsWith(p)
              );
              const isOpen = openDropdown === group.id;

              return (
                <div key={group.id} className="relative">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-haspopup="menu"
                    onClick={() => {
                      setNotifOpen(false);
                      setOpenDropdown(isOpen ? null : group.id);
                    }}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[13px] font-semibold transition-all cursor-pointer backdrop-blur-md ${
                      isActive || isOpen
                        ? "bg-[#2E2A38]/88 text-white dark:bg-white/90 dark:text-[#211C29] shadow-[0_8px_18px_-8px_rgba(46,42,56,0.3)]"
                        : "bg-white/42 hover:bg-white/75 border border-white/65 text-[#595566] hover:text-[#2A2730] dark:bg-white/[0.07] dark:hover:bg-white/[0.12] dark:border-white/10 dark:text-[#CFC9DE] dark:hover:text-white"
                    }`}
                  >
                    <span>{group.label}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div
                      role="menu"
                      className="glass-card-strong absolute left-0 top-[calc(100%+10px)] w-64 rounded-[24px] p-2 soft-fade-in z-50"
                    >
                      {group.items.map((item) => {
                        const ItemIcon = item.icon;
                        const itemActive =
                          item.href === pathname ||
                          (item.href.includes("?") &&
                            pathname === item.href.split("?")[0]);
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            role="menuitem"
                            onClick={closeAllMenus}
                            className={`flex items-start gap-3 rounded-[18px] p-3 transition-colors ${
                              itemActive
                                ? "bg-black/[0.05] dark:bg-white/[0.09]"
                                : "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                            }`}
                          >
                            <div className="h-9 w-9 rounded-2xl bg-gradient-to-br from-[#FFE5EC] to-[#EFE2FF] dark:from-[#FF6FA3]/25 dark:to-[#A855F7]/25 flex items-center justify-center text-[#A33672] dark:text-[#F9A8D4] shrink-0">
                              <ItemIcon className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[13px] font-bold text-[#1A1A1A] dark:text-[#F6F4F8]">
                                {item.label}
                              </div>
                              <div className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2] leading-tight mt-0.5">
                                {item.description}
                              </div>
                            </div>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </nav>

          {/* Right: Circular Glass Icon Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpenDropdown(null);
                setNotifOpen(false);
                setSearchOpen(true);
              }}
              aria-label="Search ApplyMate"
              title="Search (⌘K)"
              className="glass-icon-btn h-10 w-10 rounded-full flex items-center justify-center text-[#1A1A1A] dark:text-[#F6F4F8] cursor-pointer"
            >
              <Search className="w-[17px] h-[17px]" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setOpenDropdown(null);
                  setNotifOpen((prev) => !prev);
                }}
                aria-label="Notifications"
                aria-expanded={notifOpen}
                className="glass-icon-btn h-10 w-10 rounded-full flex items-center justify-center text-[#1A1A1A] dark:text-[#F6F4F8] cursor-pointer relative"
              >
                <Bell className="w-[17px] h-[17px]" />
                {notifications.length > 0 && (
                  <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-gradient-to-r from-[#FF6FA3] to-[#FF8C42] ring-2 ring-white dark:ring-[#1E1926]" />
                )}
              </button>

              {notifOpen && (
                <div className="glass-card-strong absolute right-0 top-[calc(100%+10px)] w-80 max-w-[calc(100vw-2rem)] rounded-[24px] p-4 soft-fade-in z-50">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-sm font-bold text-[#1A1A1A] dark:text-[#F6F4F8]">
                      Notifications
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-black/[0.06] dark:bg-white/10 text-[#6B7280] dark:text-[#A4A0B2]">
                      {notifications.length} active
                    </span>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="py-6 text-center space-y-1">
                      <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                      <p className="text-xs font-semibold text-[#1A1A1A] dark:text-white">
                        You&apos;re all caught up
                      </p>
                      <p className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2]">
                        No pending follow-ups or warnings right now.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto">
                      {notifications.map((n) => (
                        <Link
                          key={n.id}
                          href={n.href}
                          onClick={closeAllMenus}
                          className="flex items-start gap-3 p-3 rounded-[18px] bg-white/55 hover:bg-white dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-black/[0.04] dark:border-white/[0.06] transition-colors"
                        >
                          <div
                            className={`mt-0.5 h-2.5 w-2.5 rounded-full shrink-0 ${
                              n.tone === "teal"
                                ? "bg-emerald-500"
                                : n.tone === "pink"
                                  ? "bg-pink-500"
                                  : "bg-amber-500"
                            }`}
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#1A1A1A] dark:text-[#F6F4F8]">
                              {n.title}
                            </p>
                            <p className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2] mt-0.5 leading-snug">
                              {n.detail}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle dark mode"
              title={isDarkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="glass-icon-btn h-10 w-10 rounded-full flex items-center justify-center text-[#1A1A1A] dark:text-[#F6F4F8] cursor-pointer"
            >
              {isDarkMode ? (
                <Sun className="w-[17px] h-[17px]" />
              ) : (
                <Moon className="w-[17px] h-[17px]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="lg:hidden glass-icon-btn h-10 w-10 rounded-full flex items-center justify-center text-[#1A1A1A] dark:text-[#F6F4F8] cursor-pointer"
            >
              {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Glass Drawer */}
        {mobileOpen && (
          <div className="lg:hidden glass-card-strong mx-auto max-w-7xl mt-2.5 rounded-[24px] p-4 space-y-3 soft-fade-in">
            <Link
              href="/"
              onClick={closeAllMenus}
              className={`flex items-center gap-2.5 px-4 py-2.5 rounded-2xl text-sm font-semibold ${
                pathname === "/"
                  ? "bg-[#1A1A1A] text-white dark:bg-white dark:text-[#1A1A1A]"
                  : "hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
              }`}
            >
              <Compass className="w-4 h-4" />
              Overview
            </Link>
            <div className="grid grid-cols-2 gap-2">
              {QUICK_PAGES.filter((p) => p.href !== "/").map((page) => {
                const Icon = page.icon;
                const active = pathname?.startsWith(page.href);
                return (
                  <Link
                    key={page.href}
                    href={page.href}
                    onClick={closeAllMenus}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-2xl text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#1A1A1A] text-white dark:bg-white dark:text-[#1A1A1A]"
                        : "bg-black/[0.035] dark:bg-white/[0.06] text-[#4B5563] dark:text-[#C5C0D4]"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{page.label}</span>
                  </Link>
                );
              })}
            </div>
            <div className="pt-2 border-t border-black/[0.05] dark:border-white/[0.08] flex items-center justify-between text-xs text-[#6B7280] dark:text-[#A4A0B2]">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span
                  className={`h-2 w-2 rounded-full ${
                    extSyncStatus.connected ? "bg-emerald-500" : "bg-amber-400"
                  }`}
                />
                {extSyncStatus.connected ? "Extension Connected" : "Bridge Offline"}
              </span>
              <Link
                href="/settings"
                onClick={closeAllMenus}
                className="font-semibold text-[#1A1A1A] dark:text-white underline-offset-2 hover:underline"
              >
                Manage
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Global Search Command Palette Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-black/25 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Global search"
          onClick={closeSearch}
        >
          <div
            className="glass-card-strong w-full max-w-xl rounded-[28px] overflow-hidden soft-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-5 py-4 border-b border-black/[0.06] dark:border-white/[0.08]">
              <Search className="w-4 h-4 text-[#6B7280] dark:text-[#A4A0B2] shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search pages, applications, interviews, or contacts..."
                className="flex-1 bg-transparent text-sm text-[#1A1A1A] dark:text-[#F6F4F8] placeholder:text-[#9CA3AF] focus:outline-none"
              />
              <button
                type="button"
                onClick={closeSearch}
                className="text-[11px] font-semibold px-2 py-1 rounded-full bg-black/[0.06] dark:bg-white/10 text-[#6B7280] dark:text-[#A4A0B2] cursor-pointer"
              >
                ESC
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
              {searchResults.pages.length > 0 && (
                <div>
                  <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#A4A0B2]">
                    Pages
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {searchResults.pages.map((p) => {
                      const Icon = p.icon;
                      return (
                        <button
                          key={p.href}
                          type="button"
                          onClick={() => {
                            closeSearch();
                            router.push(p.href);
                          }}
                          className="flex items-center gap-3 px-3 py-2.5 rounded-2xl hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
                        >
                          <div className="h-8 w-8 rounded-xl bg-black/[0.05] dark:bg-white/10 flex items-center justify-center text-[#1A1A1A] dark:text-white shrink-0">
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#1A1A1A] dark:text-white truncate">
                              {p.label}
                            </div>
                            <div className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2] truncate">
                              {p.subtitle}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {searchResults.matchingApps.length > 0 && (
                <div>
                  <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#A4A0B2]">
                    Applications
                  </div>
                  <div className="space-y-1">
                    {searchResults.matchingApps.map((app) => (
                      <button
                        key={app.id}
                        type="button"
                        onClick={() => {
                          closeSearch();
                          router.push(`/applications/detail?id=${encodeURIComponent(app.id)}`);
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1A1A1A] dark:text-white truncate">
                            {app.jobTitle}
                          </div>
                          <div className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2] truncate">
                            {app.companyName} · {app.status}
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.matchingInterviews.length > 0 && (
                <div>
                  <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#A4A0B2]">
                    Interviews
                  </div>
                  <div className="space-y-1">
                    {searchResults.matchingInterviews.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => {
                          closeSearch();
                          router.push("/interviews");
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Clock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-[#1A1A1A] dark:text-white truncate">
                              {ev.companyName} — {ev.type}
                            </div>
                            <div className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2]">
                              {ev.date} at {ev.time}
                            </div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {searchResults.matchingContacts.length > 0 && (
                <div>
                  <div className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-[#6B7280] dark:text-[#A4A0B2]">
                    Contacts
                  </div>
                  <div className="space-y-1">
                    {searchResults.matchingContacts.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          closeSearch();
                          router.push("/contacts");
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-2xl hover:bg-black/[0.05] dark:hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#1A1A1A] dark:text-white truncate">
                            {c.name}
                          </div>
                          <div className="text-[11px] text-[#6B7280] dark:text-[#A4A0B2] truncate">
                            {c.role ? `${c.role} · ` : ""}
                            {c.company}
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-[#6B7280] shrink-0" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
