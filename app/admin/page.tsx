import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowUpRight,
  CalendarDays,
  ClipboardList,
  FileText,
  History,
  QrCode,
  ShieldCheck,
  Users,
} from "lucide-react";

import { getAdminAuthorization } from "@/lib/admin-membership";
import { createServerSupabase } from "@/lib/supabase-server";

export const dynamic = "force-dynamic";

const adminLinks = [
  { href: "/admin/events", label: "Manage events", icon: CalendarDays },
  { href: "/forms/admin", label: "Manage forms", icon: FileText },
  { href: "/admin/membership", label: "Membership", icon: ClipboardList },
  { href: "/admin/demographics", label: "Attendance insights", icon: Users },
  { href: "/checkin/admin", label: "Event check-in", icon: QrCode },
  { href: "/admin/users", label: "Manage users", icon: ShieldCheck },
  { href: "/admin/logs", label: "Audit logs", icon: History },
] as const;

function formatEventDate(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function Metric({
  label,
  value,
  href,
}: {
  label: string;
  value: number | null;
  href: string;
}) {
  return (
    <Link
      href={href}
      className="group min-h-32 border border-border bg-card p-5 transition-colors hover:border-[#89abe3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4266a4]"
    >
      <p className="text-sm font-semibold text-muted-foreground">{label}</p>
      <p className="mt-3 text-3xl font-black text-foreground">
        {value === null ? "Unavailable" : new Intl.NumberFormat("en-US").format(value)}
      </p>
      <span className="mt-2 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-[#4266a4] dark:text-[#89abe3]">
        View <ArrowUpRight size={14} aria-hidden="true" />
      </span>
    </Link>
  );
}

export default async function AdminOverviewPage() {
  const authorization = await getAdminAuthorization();
  if (authorization.status === "unauthenticated") redirect("/login?redirect=/admin");
  if (authorization.status === "forbidden") redirect("/");

  if (authorization.status === "unavailable") {
    return (
      <main className="sase-page pt-[120px]">
        <div className="sase-page-header">
          <p className="sase-eyebrow">UCF SASE / Admin workspace</p>
          <h1>Admin overview</h1>
        </div>
        <section className="sase-content-section" role="alert">
          <h2 className="font-bold">Administrator access could not be verified.</h2>
          <p className="mt-2 text-muted-foreground">Refresh the page or try again later.</p>
        </section>
      </main>
    );
  }

  const supabase = createServerSupabase();
  const now = new Date().toISOString();
  const [
    membersResult,
    eventsResult,
    checkInsResult,
    formsResult,
    upcomingEventsResult,
    openFormsResult,
  ] = await Promise.all([
    supabase.from("profiles").select("id", { count: "exact", head: true }),
    supabase
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("status", "published")
      .gte("end_time", now),
    supabase.from("event_attendances").select("id", { count: "exact", head: true }),
    supabase.from("forms").select("id", { count: "exact", head: true }).eq("is_open", true),
    supabase
      .from("events")
      .select("id, title, event_type, start_time, location")
      .eq("status", "published")
      .gte("end_time", now)
      .order("start_time", { ascending: true })
      .limit(5),
    supabase
      .from("forms")
      .select("id, title, slug, created_at")
      .eq("is_open", true)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  const queryResults = [
    ["Member count", membersResult.error],
    ["Upcoming event count", eventsResult.error],
    ["Check-in count", checkInsResult.error],
    ["Open form count", formsResult.error],
    ["Upcoming events", upcomingEventsResult.error],
    ["Open forms", openFormsResult.error],
  ] as const;
  const failedQueries = queryResults.filter(([, error]) => error);
  for (const [label, error] of failedQueries) {
    console.error(`Admin overview could not load ${label.toLowerCase()}:`, error);
  }

  const metrics = [
    { label: "Registered members", value: membersResult.error ? null : membersResult.count, href: "/admin/users" },
    { label: "Upcoming events", value: eventsResult.error ? null : eventsResult.count, href: "/admin/events" },
    { label: "Recorded check-ins", value: checkInsResult.error ? null : checkInsResult.count, href: "/admin/demographics" },
    { label: "Open forms", value: formsResult.error ? null : formsResult.count, href: "/forms/admin" },
  ] as const;

  return (
    <main className="sase-page pt-[120px]">
      <div className="sase-page-header">
        <p className="sase-eyebrow">UCF SASE / Admin workspace</p>
        <h1>Admin overview</h1>
        <p className="mt-2 text-muted-foreground">
          A starting point for the club&apos;s events, membership, forms, and check-ins.
        </p>
      </div>

      <div className="mx-auto mt-8 flex max-w-6xl flex-col gap-10">
        {failedQueries.length > 0 ? (
          <p className="border border-destructive/35 bg-destructive/10 p-4 text-sm text-foreground" role="alert">
            Some dashboard data could not be loaded. Affected values are marked unavailable; retry or open the related admin page.
          </p>
        ) : null}

        <section aria-label="Club summary" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((metric) => (
            <Metric key={metric.label} {...metric} />
          ))}
        </section>

        <section className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="border border-border bg-card p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
              <div>
                <h2 className="text-xl font-black text-foreground">Upcoming events</h2>
                <p className="mt-1 text-sm text-muted-foreground">Published events that have not ended.</p>
              </div>
              <Link className="sase-secondary-button" href="/admin/events">Manage events</Link>
            </div>
            {upcomingEventsResult.error ? (
              <p className="mt-5 text-sm text-destructive">Upcoming events could not be loaded.</p>
            ) : upcomingEventsResult.data.length === 0 ? (
              <p className="mt-5 text-sm text-muted-foreground">There are no upcoming published events.</p>
            ) : (
              <ul className="divide-y divide-border">
                {upcomingEventsResult.data.map((event) => (
                  <li key={event.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
                    <div>
                      <p className="font-bold text-foreground">{event.title}</p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {event.event_type} · {event.location || "Location to be announced"}
                      </p>
                    </div>
                    <time className="text-sm font-semibold text-muted-foreground" dateTime={event.start_time}>
                      {formatEventDate(event.start_time)}
                    </time>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="border border-border bg-card p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
              <div>
                <h2 className="text-xl font-black text-foreground">Open forms</h2>
                <p className="mt-1 text-sm text-muted-foreground">Forms currently accepting responses.</p>
              </div>
              <Link className="sase-secondary-button" href="/forms/admin">Manage forms</Link>
            </div>
            {openFormsResult.error ? (
              <p className="mt-5 text-sm text-destructive">Open forms could not be loaded.</p>
            ) : openFormsResult.data.length === 0 ? (
              <p className="mt-5 text-sm text-muted-foreground">There are no open forms right now.</p>
            ) : (
              <ul className="divide-y divide-border">
                {openFormsResult.data.map((form) => (
                  <li key={form.id} className="py-4">
                    <Link href={`/forms/${form.slug}`} className="font-bold text-foreground hover:text-[#4266a4]">
                      {form.title}
                    </Link>
                    <p className="mt-1 text-sm text-muted-foreground">/forms/{form.slug}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <nav aria-label="Admin tools" className="border-t border-border pt-6">
          <h2 className="text-xl font-black text-foreground">Admin tools</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {adminLinks.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <Link
                  href={href}
                  className="flex min-h-12 items-center gap-3 border border-border bg-card px-4 py-3 font-semibold text-foreground transition-colors hover:border-[#89abe3] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4266a4]"
                >
                  <Icon size={18} aria-hidden="true" className="text-[#4266a4] dark:text-[#89abe3]" />
                  {label}
                  <ArrowUpRight size={15} aria-hidden="true" className="ml-auto" />
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </main>
  );
}
