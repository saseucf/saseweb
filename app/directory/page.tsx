import type { Metadata } from "next";
import { redirect } from "next/navigation";

import MemberDirectoryResults from "@/components/member-directory/member-directory-results";
import { createServerSupabase } from "@/lib/supabase-server";
import type { MemberDirectoryProfile } from "@/lib/member-directory";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Member Directory | UCF SASE",
  description: "Find UCF SASE members who chose to share their professional profiles.",
};

export default async function MemberDirectoryPage() {
  const supabase = createServerSupabase();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login?redirect=/directory");

  const { data, error } = await supabase.rpc("list_member_directory_profiles");
  if (error) console.error("Could not load member directory:", error);

  return (
    <main className="sase-page pt-[120px]">
      <div className="sase-page-header">
        <p className="sase-eyebrow">UCF SASE / Community</p>
        <h1>Member directory</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Meet SASE members who have chosen to share their interests and professional links.
        </p>
      </div>

      {error ? (
        <section className="mx-auto mt-8 max-w-6xl border border-destructive/35 bg-destructive/10 p-5" role="alert">
          <h2 className="font-bold">The directory could not be loaded.</h2>
          <p className="mt-1 text-sm text-muted-foreground">Refresh the page or try again later.</p>
        </section>
      ) : (
        <MemberDirectoryResults profiles={(data ?? []) as MemberDirectoryProfile[]} />
      )}
    </main>
  );
}
