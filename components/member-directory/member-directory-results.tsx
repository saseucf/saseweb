"use client";

import { useMemo, useState } from "react";
import { normalizeDirectoryUrl, type MemberDirectoryProfile } from "@/lib/member-directory";

function ProfileLink({ label, value }: { label: string; value: string | null }) {
  const href = value ? normalizeDirectoryUrl(value) : null;
  if (!href) return null;

  return (
    <a
      className="inline-flex min-h-11 items-center border border-border px-3 text-sm font-semibold text-[#4266a4] underline underline-offset-4 hover:border-[#89abe3] dark:text-[#89abe3]"
      href={href}
      target="_blank"
      rel="noopener noreferrer"
    >
      {label}
    </a>
  );
}

export default function MemberDirectoryResults({
  profiles,
}: {
  profiles: MemberDirectoryProfile[];
}) {
  const [search, setSearch] = useState("");
  const matchingProfiles = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return profiles;
    return profiles.filter((profile) =>
      [
        profile.display_name,
        profile.bio,
        profile.major,
        profile.school,
        profile.graduation_year,
      ].some((value) => value.toLowerCase().includes(query)),
    );
  }, [profiles, search]);

  return (
    <section className="mx-auto mt-8 max-w-6xl" aria-label="Member directory results">
      <label className="block max-w-xl space-y-2 text-sm font-semibold" htmlFor="directory-search">
        <span>Search members</span>
        <input
          id="directory-search"
          className="min-h-11 w-full border border-border bg-card px-3 py-2"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by name, major, school, or bio"
        />
      </label>

      <p className="mt-4 text-sm text-muted-foreground" role="status">
        {matchingProfiles.length} member{matchingProfiles.length === 1 ? "" : "s"}
        {search.trim() ? " match your search" : " opted in"}
      </p>

      {matchingProfiles.length === 0 ? (
        <p className="mt-6 border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
          {profiles.length === 0
            ? "No members have opted in yet. You can be the first to add your profile."
            : "No members match that search. Try another name, major, or school."}
        </p>
      ) : (
        <ul className="mt-5 grid gap-4 md:grid-cols-2">
          {matchingProfiles.map((profile, index) => (
            <li key={`${profile.display_name}:${profile.school}:${profile.graduation_year}:${index}`}>
              <article className="h-full border border-border bg-card p-5">
                <h2 className="text-xl font-black text-foreground">{profile.display_name}</h2>
                <p className="mt-2 text-sm font-semibold text-[#4266a4] dark:text-[#89abe3]">
                  {[profile.major, profile.school, profile.graduation_year]
                    .filter(Boolean)
                    .join(" · ") || "SASE member"}
                </p>
                {profile.bio ? (
                  <p className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">
                    {profile.bio}
                  </p>
                ) : null}
                <div className="mt-4 flex flex-wrap gap-2">
                  <ProfileLink label="GitHub" value={profile.github_url} />
                  <ProfileLink label="LinkedIn" value={profile.linkedin_url} />
                  <ProfileLink label="Portfolio" value={profile.portfolio_url} />
                </div>
              </article>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
