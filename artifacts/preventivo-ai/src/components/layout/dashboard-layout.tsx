import { statoOffertaLocale } from "@/lib/addons-api";
import "@/i18n/dashboard";
import { Link, useLocation } from "wouter";
import { LayoutDashboard, FileText, Landmark, BarChart3, Settings, ChevronLeft, ChevronRight, Plus, LogOut, User, CreditCard, Building2, ChevronDown, BookOpen, Users, Receipt, Briefcase, FolderOpen, FileSignature, HardHat, Sparkles, Check, Target, UploadCloud, Search, Archive, PiggyBank, UserRound, Bug, CalendarDays, Inbox } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { teamMembersApi } from "@/lib/team-members-api";
import { securityApi } from "@/lib/security-api";
import { TwoFactorGate } from "@/pages/dashboard/settings-security-tab";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandShortcut } from "@/components/ui/command";
import { useState, useEffect } from "react";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/logo";
import { useGetSubscription, useGetBusinessProfile } from "@workspace/api-client-react";
import { hasFeature, type ProductFeature } from "@/lib/plans";
import { useAuth } from "@/hooks/use-auth";
import { authClient } from "@/lib/auth-client";
import { leaveThisDevice } from "@/lib/push-api";
import { useLanguage } from "@/i18n/LanguageContext";
import { NotificationsBell } from "@/components/notifications-bell";
import { useMediaQuery } from "@/hooks/use-media-query";
import { MobileHeaderProvider, MobilePageHeader } from "@/components/mobile/mobile-page-header";
import { DashboardNavContext } from "@/lib/dashboard-nav-context";
import { PhoneNewButton, PhoneTabBar } from "@/components/layout/phone-nav";
import { FeedbackSheet } from "@/components/feedback-sheet";
import { trackAppOpenOncePerDay } from "@/lib/app-beta";
import { AccountDeletionBanner } from "@/pages/dashboard/settings/delete-account";
import { PwaBar } from "@/components/pwa/pwa-bar";
import { clearOfflineCaches } from "@/lib/pwa";
import { useToast } from "@/hooks/use-toast";
import { useCan } from "@/hooks/use-role";
import { queuedRows } from "@/lib/offline/outbox";
import { watchServerData } from "@/lib/sync/versions";
import { confirmOwner, pointCacheAtOrg, useCacheOwnerCheck, startPersisting } from "@/lib/offline/query-cache";
import { queryClient as appQueryClient } from "@/lib/query-client";

// SYNC-1: nell'app autenticata le risposte vengono salvate sul dispositivo man mano che arrivano
// (lib/offline/query-cache.ts) — le pagine pubbliche non caricano mai questo codice.
startPersisting(appQueryClient);
import { AssistantLauncher } from "@/components/assistant/assistant-launcher";
import { pianoPagante } from "@workspace/config";
import { RICHIESTE_CLIENTI_ATTIVE } from "@/data/richieste-attive";

/** Section groupings for the sidebar rail — purely presentational, doesn't affect routing or access. */
const NAV_GROUPS = ["overview", "sales", "delivery", "insights", "workspace"] as const;

function useNavItems() {
  const { t } = useLanguage();
  return [
    { href: "/dashboard", labelKey: "dashboard.nav.dashboard", icon: LayoutDashboard, exact: true, proOnly: false, comingSoon: false, group: "overview" },
    { href: "/dashboard/quotes", labelKey: "dashboard.nav.quotes", icon: FileText, exact: false, proOnly: false, comingSoon: false, group: "sales" },
    { href: "/dashboard/clients", labelKey: "dashboard.nav.clients", icon: Users, exact: false, proOnly: false, comingSoon: false, group: "sales" },
    { href: "/dashboard/leads", labelKey: "dashboard.nav.leads", icon: Target, exact: false, proOnly: false, comingSoon: false, group: "sales" },
    // FUNNEL-7: in menu quando il servizio è aperto (D27), e in sviluppo per provarlo.
    ...(RICHIESTE_CLIENTI_ATTIVE || import.meta.env.DEV ? [{ href: "/dashboard/richieste", labelKey: "dashboard.nav.richieste", icon: Inbox, exact: false, proOnly: false, comingSoon: false, group: "sales" }] : []),
    { href: "/dashboard/contracts", labelKey: "dashboard.nav.contracts", icon: FileSignature, exact: false, proOnly: true, feature: "contracts" as ProductFeature, comingSoon: false, group: "sales" },
    { href: "/dashboard/jobs", labelKey: "dashboard.nav.jobs", icon: Briefcase, exact: false, proOnly: true, feature: "jobs" as ProductFeature, comingSoon: false, group: "delivery" },
    { href: "/dashboard/schedule", labelKey: "dashboard.nav.schedule", icon: CalendarDays, exact: false, proOnly: true, feature: "jobs" as ProductFeature, comingSoon: false, group: "delivery" },
    { href: "/dashboard/team", labelKey: "dashboard.nav.team", icon: HardHat, exact: false, proOnly: true, feature: "team_accounts" as ProductFeature, comingSoon: false, group: "delivery" },
    { href: "/dashboard/catalog", labelKey: "dashboard.nav.catalog", icon: BookOpen, exact: false, proOnly: true, feature: "catalog" as ProductFeature, comingSoon: false, group: "delivery" },
    { href: "/dashboard/invoices", labelKey: "dashboard.nav.invoices", icon: Receipt, exact: false, proOnly: true, feature: "invoicing" as ProductFeature, comingSoon: false, group: "delivery" },
    // A-1: visibile solo con l'add-on Amministrazione (fatture elettroniche, bollo, ciclo passivo).
    { href: "/dashboard/amministrazione", labelKey: "dashboard.nav.amministrazione", icon: Landmark, exact: false, proOnly: true, feature: "invoicing" as ProductFeature, addonSdi: true, comingSoon: false, group: "delivery" },
    // A-2: il calcolo fiscale è un add-on a sé, perché un'impresa in regime
    //      ordinario vuole le fatture elettroniche e non il forfettario.
    // A-5: non più riservato a Pro — dopo il lancio il calcolo è gratis in ogni piano, e l'add-on si compra con qualunque piano.
    { href: "/dashboard/fisco", labelKey: "dashboard.nav.fisco", icon: PiggyBank, exact: false, proOnly: false, addonFisco: true, comingSoon: false, group: "delivery" },
    // A-6: il commercialista convenzionato, solo per chi ha il servizio (oggi le imprese pilota).
    { href: "/dashboard/fisco/commercialista", labelKey: "dashboard.nav.commercialista", icon: UserRound, exact: false, proOnly: false, addonCommercialista: true, comingSoon: false, group: "delivery" },
    // A-5: chi non ha il modulo, a offerta pubblicata, trova qui la pagina dell'add-on (in bozza non compare).
    { href: "/dashboard/amministrazione/attiva", labelKey: "dashboard.nav.fisco", icon: Landmark, exact: false, proOnly: false, addonOffer: true, comingSoon: false, group: "delivery" },
    { href: "/dashboard/analytics", labelKey: "dashboard.nav.analytics", icon: BarChart3, exact: false, proOnly: false, comingSoon: false, group: "insights" },
    { href: "/dashboard/assistant", labelKey: "dashboard.nav.assistant", icon: Sparkles, exact: false, proOnly: true, feature: "assistant" as ProductFeature, comingSoon: false, group: "insights" },
    { href: "/dashboard/documents", labelKey: "dashboard.nav.documents", icon: FolderOpen, exact: false, proOnly: false, comingSoon: false, group: "workspace" },
    { href: "/dashboard/archive", labelKey: "dashboard.nav.archive", icon: Archive, exact: false, proOnly: false, comingSoon: false, group: "workspace" },
    { href: "/dashboard/imports", labelKey: "dashboard.nav.imports", icon: UploadCloud, exact: false, proOnly: false, comingSoon: false, group: "workspace" },
    { href: "/dashboard/settings", labelKey: "dashboard.nav.settings", icon: Settings, exact: false, proOnly: false, comingSoon: false, group: "workspace" },
  ].map(item => ({ ...item, label: t(item.labelKey), groupLabel: t(`dashboard.nav.group.${item.group}`) }));
}

/** Pages that are not in the sidebar but still need a name in the phone top bar. */
const EXTRA_TITLES: Record<string, string> = {
  "/dashboard/new": "dashboard.nav.newQuote",
  "/dashboard/billing": "dashboard.account.planBilling",
  "/dashboard/notifications": "notifications.title",
};

/**
 * APP-1 (da QuoteAI Phase 100): the phone top bar’s back target — the screen
 * one level up (/dashboard/quotes/:id → /dashboard/quotes). Section roots
 * have none; the bottom tabs are how you move between sections.
 */
function parentOf(location: string): string | null {
  const segs = location.split("/").filter(Boolean);
  if (segs[0] !== "dashboard" || segs.length < 3) return null;
  return "/" + segs.slice(0, -1).join("/");
}

async function signOut() {
  // APP-2: this browser stops getting this person's notifications and forgets the offline copies.
  await leaveThisDevice();
  await authClient.signOut();
  window.location.href = "/";
}

function isActive(navHref: string, location: string, exact: boolean) {
  if (exact) return location === navHref;
  return location === navHref || location.startsWith(navHref + "/") || location.startsWith(navHref + "?");
}

function OrgSwitcherItems() {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { data } = useQuery({ queryKey: ["team-orgs"], queryFn: teamMembersApi.orgs, staleTime: 60_000 });
  const switchOrg = useMutation({
    mutationFn: async (orgId: string) => {
      // SYNC-1: le modifiche in coda sono di questa impresa: partono prima del cambio, mai nell'altra.
      if ((await queuedRows()).some((r) => r.status !== "failed")) throw new Error("Hai modifiche ancora da inviare: aspetta che partano, poi cambia impresa.");
      return teamMembersApi.switchOrg(orgId);
    },
    onError: (e: Error) => toast({ title: e.message, variant: "destructive" }),
    // SYNC-1: al prossimo avvio si apre la copia salvata della nuova impresa; quella della vecchia cade.
    onSuccess: async (r) => { pointCacheAtOrg(r.orgId); await clearOfflineCaches(); queryClient.clear(); window.location.href = "/dashboard"; },
  });
  const orgs = data?.items ?? [];
  if (orgs.length < 2) return null;
  return (
    <>
      <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{t("team.switcher.switch")}</div>
      {orgs.map((o) => (
        <DropdownMenuItem key={o.orgId} className="cursor-pointer flex items-center gap-2" onClick={() => o.orgId !== data?.activeOrgId && switchOrg.mutate(o.orgId)}>
          {o.orgId === data?.activeOrgId ? <Check className="h-3.5 w-3.5 text-[var(--navy)] shrink-0" /> : <span className="w-3.5 shrink-0" />}
          <span className="truncate flex-1">{o.isOwn ? (o.companyName || t("team.switcher.myCompany")) : o.companyName}</span>
        </DropdownMenuItem>
      ))}
      <DropdownMenuSeparator />
    </>
  );
}

/** Renders the sb-user block; the dropdown itself carries account/org actions. */
function AccountMenu({ trigger }: { trigger: React.ReactNode }) {
  const { t } = useLanguage();
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  return (
    <>
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" side="top" className="w-48 mb-1">
        <OrgSwitcherItems />
        <DropdownMenuItem asChild>
          <Link href="/dashboard/settings/company" className="cursor-pointer flex items-center gap-2">
            <Building2 className="h-3.5 w-3.5 text-muted-foreground" /> {t("dashboard.account.companyProfile")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/settings/plan" className="cursor-pointer flex items-center gap-2">
            <CreditCard className="h-3.5 w-3.5 text-muted-foreground" /> {t("dashboard.account.planBilling")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/dashboard/settings" className="cursor-pointer flex items-center gap-2">
            <Settings className="h-3.5 w-3.5 text-muted-foreground" /> {t("dashboard.account.settings")}
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setFeedbackOpen(true)} className="cursor-pointer flex items-center gap-2">
          <Bug className="h-3.5 w-3.5 text-muted-foreground" /> {t("feedback.open")}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={signOut} className="cursor-pointer text-red-600 focus:text-red-600 gap-2">
          <LogOut className="h-3.5 w-3.5" /> {t("dashboard.account.signOut")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <FeedbackSheet open={feedbackOpen} onOpenChange={setFeedbackOpen} />
    </>
  );
}

type NavItem = ReturnType<typeof useNavItems>[number];

/** Cmd/Ctrl+K palette for jumping to a nav page or firing a quick action; styled as the mockup's `.search` pill. */
function QuickSearch({ navItems }: { navItems: NavItem[] }) {
  const { t } = useLanguage();
  const [, navigate] = useLocation();
  const [open, setOpen] = useState(false);
  const isMac = typeof navigator !== "undefined" && /mac/i.test(navigator.platform);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((v) => !v);
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  function go(href: string) {
    setOpen(false);
    navigate(href);
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="search">
        <Search className="ic" style={{ width: 17, height: 17 }} />
        <span className="flex-1 text-left truncate">{t("dashboard.search.placeholder")}</span>
        <kbd className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--soft-2)] text-[var(--muted-mk)] shrink-0">
          {isMac ? "⌘K" : "Ctrl K"}
        </kbd>
      </button>
      <CommandDialog open={open} onOpenChange={setOpen} title={t("dashboard.search.placeholder")}>
        <CommandInput placeholder={t("dashboard.search.placeholder")} />
        <CommandList>
          <CommandEmpty>{t("dashboard.search.empty")}</CommandEmpty>
          <CommandGroup heading={t("dashboard.search.groupActions")}>
            <CommandItem value={t("dashboard.nav.newQuote")} onSelect={() => go("/dashboard/new")}>
              <Plus className="text-[var(--navy)]" />
              {t("dashboard.nav.newQuote")}
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading={t("dashboard.search.groupPages")}>
            {navItems.map((item) => (
              <CommandItem key={item.href} value={`${item.label} ${item.groupLabel}`} onSelect={() => go(item.href)}>
                <item.icon className="text-muted-foreground" />
                {item.label}
                <CommandShortcut>{item.groupLabel}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}

export function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage();
  const { isLoaded, isSignedIn, isError, user } = useAuth();
  const [location] = useLocation();
  const can = useCan();
  const queryClient = useQueryClient();
  // SYNC-1: i dati salvati su questo dispositivo da qualcun altro cadono prima che la cornice ne disegni anche solo uno.
  const cacheOwnerOk = useCacheOwnerCheck(queryClient, isLoaded && isSignedIn ? user?.id ?? null : null);
  const { data: orgsData } = useQuery({ queryKey: ["team-orgs"], queryFn: teamMembersApi.orgs, staleTime: 60_000, enabled: isSignedIn === true });
  // APP-1 (da QuoteAI Phase 101): at 980 px and below the sidebar is gone (CSS)
  // and the phone tabs + the Altro sheet take over — the hamburger drawer they
  // replace hid twenty links two taps away.
  const phoneNav = useMediaQuery("(max-width: 980px)");
  const [isCollapsed, setIsCollapsed] = useState(() => {
    try { return localStorage.getItem("sidebar-collapsed") === "true"; } catch { return false; }
  });

  const { data: subscription } = useGetSubscription();
  // A-0: an org can require 2FA of everyone acting in it; until this user
  // enrols, the API refuses everything but the gate's own needs — render the
  // gate instead of a page full of failed requests. `twoFactorEnabled` comes
  // from the session so the block lifts as soon as enrolment succeeds.
  const { data: securityPolicy } = useQuery({ queryKey: ["security-policy"], queryFn: securityApi.policy, enabled: isSignedIn === true, staleTime: 60_000 });
  const twoFactorGated = Boolean(securityPolicy?.twoFactorRequired) && !user?.twoFactorEnabled;
  const isPro = subscription?.isActive && pianoPagante(subscription?.plan);
  const { data: navProfile } = useGetBusinessProfile();
  const hasSdi = navProfile ? hasFeature(navProfile as never, "sdi_invoicing") : false;
  const hasFisco = navProfile ? hasFeature(navProfile as never, "fiscal_engine") : false;
  const hasCommercialista = navProfile ? hasFeature(navProfile as never, "accountant_service") : false;
  // APP-8a: the assistant opens from the top bar on every screen of a plan that has it.
  const hasAssistant = navProfile ? hasFeature(navProfile as never, "assistant") : false;
  const showAddonOffer = Boolean(navProfile) && !hasSdi && !hasFisco && statoOffertaLocale() !== "bozza";
  // Hooks must run on every render — keep this above the early returns below.
  const allNavItems = useNavItems();

  // SYNC-1: quando persona e impresa attiva sono note, la copia si salva a loro nome
  // (lib/offline/query-cache.ts) e, a telefono inattivo, si scarica ciò che serve senza rete (lib/offline/warm.ts).
  const activeOrgId = orgsData?.activeOrgId ?? null;
  const ownerUser = isSignedIn && cacheOwnerOk ? user : null;
  useEffect(() => {
    if (!ownerUser || !activeOrgId) return;
    confirmOwner(queryClient, { userId: ownerUser.id, orgId: activeOrgId }, { id: ownerUser.id, name: ownerUser.name, email: ownerUser.email, image: ownerUser.image ?? null });
    // Un chunk a parte: i client API che chiama non servono a disegnare la prima schermata.
    void import("@/lib/offline/warm").then((m) => m.warmOfflineSet(queryClient, can)).catch(() => undefined);
  }, [ownerUser, activeOrgId, queryClient, can]);
  // Le risposte del server si ricordano dall'inizio (la base di una modifica deve essere quella del server, mai quella
  // della schermata ottimistica) e ciò che cambia chiunque altro nell'impresa compare qui entro un secondo o due.
  useEffect(() => watchServerData(queryClient), [queryClient]);
  useEffect(() => {
    if (!ownerUser || !activeOrgId) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    void import("@/lib/sync/live").then((m) => { if (!cancelled) stop = m.startLiveUpdates(queryClient); }).catch(() => undefined);
    return () => { cancelled = true; stop?.(); };
  }, [ownerUser, activeOrgId, queryClient]);

  // Every dashboard route used to keep the marketing homepage <title> (Phase 66):
  // name the tab after the section the user is in.
  const sectionOf = (path: string) => {
    // The home is "Oggi" on the phone tab bar; the top bar and the browser tab say the same.
    if (path === "/dashboard") return t("mobile.nav.today");
    const extra = Object.keys(EXTRA_TITLES).find((p) => path === p || path.startsWith(p + "/"));
    if (extra) return t(EXTRA_TITLES[extra]!);
    return allNavItems
      .filter((item) => (item.exact ? path === item.href : path === item.href || path.startsWith(item.href + "/") || path.startsWith(item.href + "?")))
      .sort((a, b) => b.href.length - a.href.length)[0]?.label;
  };
  const sectionLabel = sectionOf(location);
  const backHref = parentOf(location);
  useEffect(() => {
    const previous = document.title;
    document.title = sectionLabel ? `${sectionLabel} · PrevAI` : "PrevAI";
    return () => {
      document.title = previous;
    };
  }, [sectionLabel]);

  useEffect(() => {
    try { localStorage.setItem("sidebar-collapsed", String(isCollapsed)); } catch {}
  }, [isCollapsed]);

  // APP-5: "app aperta", once a day per device, with the surface (web / PWA / native shell).
  useEffect(() => {
    if (isSignedIn) trackAppOpenOncePerDay();
  }, [isSignedIn]);

  if (!isLoaded || !cacheOwnerOk) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-background">
        <div className="w-7 h-7 rounded-full border-[3px] border-navy-400 border-t-transparent animate-spin" />
      </div>
    );
  }

  // A failed session check (API down, cold 502) is not a sign-out: bouncing the
  // user to /sign-in loses their place and their unsaved work (Phase 66).
  if (!isSignedIn && isError) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6" style={{ background: "var(--bg)" }}>
        <div className="card" style={{ maxWidth: 420, padding: 28, textAlign: "center" }}>
          <h1 style={{ fontSize: 18, fontWeight: 800, color: "var(--navy)" }}>{t("dashboard.offline.title")}</h1>
          <p className="sub" style={{ marginTop: 8 }}>{t("dashboard.offline.body")}</p>
          <button type="button" className="btn btn-navy" style={{ marginTop: 18 }} onClick={() => window.location.reload()}>{t("dashboard.offline.retry")}</button>
        </div>
      </div>
    );
  }

  if (!isSignedIn) {
    window.location.href = "/sign-in";
    return null;
  }

  // No dashboard without a verified email (the API refuses too: 403 email_not_verified).
  // The offline profile carries no flag, so only a live session saying `false` counts.
  if ((user as { emailVerified?: boolean } | null)?.emailVerified === false) {
    void authClient.signOut().finally(() => { window.location.href = "/sign-in?verifica=1"; });
    return null;
  }

  // PREZZI-2: con quattro piani "Pro o superiore" non basta più: ogni voce chiede la sua funzione
  // (Clienti ha listino e contratti ma non i cantieri). Prima che il profilo arrivi vale il piano.
  const navAllowed = (item: { proOnly?: boolean; feature?: ProductFeature }) =>
    !item.proOnly || (navProfile && item.feature ? hasFeature(navProfile as never, item.feature) : isPro);
  const NAV_ITEMS = allNavItems.filter(item => navAllowed(item) && (!("addonSdi" in item && item.addonSdi) || hasSdi) && (!("addonFisco" in item && item.addonFisco) || hasFisco) && (!("addonCommercialista" in item && item.addonCommercialista) || hasCommercialista) && (!("addonOffer" in item && item.addonOffer) || showAddonOffer));
  const name = user?.name || user?.email?.split("@")[0] || "Account";
  const email = user?.email ?? "";
  const initials = name.slice(0, 2).toUpperCase();

  const NavLinks = () => (
    <>
      {NAV_GROUPS.flatMap((group) => {
        const items = NAV_ITEMS.filter((item) => item.group === group);
        if (items.length === 0) return [];

        const header = <p key={`${group}-heading`} className="sb-group">{items[0]!.groupLabel}</p>;

        const links = items.map((item) => {
          const active = isActive(item.href, location, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn("sb-link", active && "active")}
              title={item.label}
            >
              <item.icon className="ic" />
              <span className="sb-txt">{item.label}</span>
              {item.comingSoon && <span className="badge-pro">{t("dashboard.nav.comingSoon")}</span>}
            </Link>
          );
        });

        return [header, ...links];
      })}
    </>
  );

  return (
    <MobileHeaderProvider>
    <div className={cn("app", isCollapsed && "rail")}>
      {/* Sidebar (desktop, rail-collapsible; display: none at 980 px and below — PhoneTabBar instead) */}
      <aside className="sidebar" aria-label={t("dashboard.nav.navMenu")}>
        <div className="sb-top">
          <span className="sb-mark">q</span>
          <Link href="/dashboard" className="sb-logo">
            <Logo style={{ height: 28 }} />
          </Link>
          <button
            onClick={() => setIsCollapsed(v => !v)}
            className="sb-collapse"
            aria-label={isCollapsed ? t("dashboard.nav.expandSidebar") : t("dashboard.nav.collapseSidebar")}
            aria-expanded={!isCollapsed}
          >
            {isCollapsed ? <ChevronRight className="chev" /> : <ChevronLeft className="chev" />}
          </button>
        </div>

        <Link href="/dashboard/new" className="btn btn-white sb-new">
          <Plus className="ic" style={{ width: 16, height: 16 }} />
          <span className="btn-txt">{t("dashboard.nav.newQuote")}</span>
        </Link>

        <NavLinks />

        <div className="sb-bottom">
          <NotificationsBell variant="sidebar" side="right" />
          <AccountMenu
            trigger={
              <button className="sb-user" type="button">
                <span className="sb-avatar">{initials || <User className="h-3.5 w-3.5" />}</span>
                <span className="sb-userinfo">
                  <b>{name}</b>
                  <span>{email}</span>
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-[#8f91a6] shrink-0" />
              </button>
            }
          />
        </div>
      </aside>

      {/* Main column */}
      <div className="main">
        <header className="topbar">
          <MobilePageHeader title={sectionLabel ?? "PrevAI"} backHref={backHref} backLabel={backHref ? sectionOf(backHref.split("?")[0]!) : undefined} />
          <QuickSearch navItems={NAV_ITEMS} />
          <div className="tb-right">
            {hasAssistant && <AssistantLauncher />}
            {phoneNav && <PhoneNewButton hasJobs={NAV_ITEMS.some((i) => i.href === "/dashboard/jobs")} hasInvoices={NAV_ITEMS.some((i) => i.href === "/dashboard/invoices")} />}
            {/* On a phone both live in Altro (its tab carries the unread count). */}
            <NotificationsBell variant="topbar" side="bottom" align="end" />
            <AccountMenu trigger={<button className="tb-avatar" type="button" aria-label={name}>{initials || <User className="h-3.5 w-3.5" />}</button>} />
          </div>
        </header>

        <main className="content">{twoFactorGated ? <TwoFactorGate /> : <><PwaBar />{isSignedIn && <AccountDeletionBanner />}<DashboardNavContext.Provider value={NAV_ITEMS}>{children}</DashboardNavContext.Provider></>}</main>
      </div>
      {phoneNav && (
        <PhoneTabBar
          navItems={NAV_ITEMS}
          moreProps={{ navItems: NAV_ITEMS, name, email, avatar: initials || <User className="h-3.5 w-3.5" />, canBilling: true, onSignOut: signOut }}
        />
      )}
    </div>
    </MobileHeaderProvider>
  );
}
