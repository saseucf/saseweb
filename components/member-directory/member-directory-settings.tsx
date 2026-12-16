"use client";

import { useEffect, useState, type FormEvent } from "react";
import supabase from "@/lib/auth";
import { normalizeDirectoryUrl, type MemberDirectoryProfile } from "@/lib/member-directory";

type MemberDirectorySettingsProps = {
  userId: string;
  initialProfile: {
    displayName: string;
    major: string;
    school: string;
    graduationYear: string;
  };
};

export default function MemberDirectorySettings({
  userId,
  initialProfile,
}: MemberDirectorySettingsProps) {
  const [isListed, setIsListed] = useState(false);
  const [displayName, setDisplayName] = useState(initialProfile.displayName);
  const [bio, setBio] = useState("");
  const [major, setMajor] = useState(initialProfile.major);
  const [school, setSchool] = useState(initialProfile.school);
  const [graduationYear, setGraduationYear] = useState(initialProfile.graduationYear);
  const [githubUrl, setGithubUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [hasDirectoryProfile, setHasDirectoryProfile] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadDirectoryProfile() {
      setLoading(true);
      setLoadError("");
      try {
        const { data, error: queryError } = await supabase.rpc("get_my_member_directory_profile");
        if (queryError) throw queryError;
        if (!active) return;

        const record = (data?.[0] ?? null) as MemberDirectoryProfile | null;
        if (record) {
          setHasDirectoryProfile(true);
          setIsListed(record.is_listed);
          setDisplayName(record.display_name);
          setBio(record.bio);
          setMajor(record.major);
          setSchool(record.school);
          setGraduationYear(record.graduation_year);
          setGithubUrl(record.github_url ?? "");
          setLinkedinUrl(record.linkedin_url ?? "");
          setPortfolioUrl(record.portfolio_url ?? "");
        }
      } catch (loadError) {
        console.error("Could not load member directory settings:", loadError);
        if (active) {
          setLoadError("Directory settings are unavailable. Please try again later.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDirectoryProfile();
    return () => {
      active = false;
    };
  }, []);

  async function saveDirectoryProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setSaved(false);

    const cleanDisplayName = displayName.trim();
    if (!cleanDisplayName || cleanDisplayName.length > 100) {
      setError("Enter a display name between 1 and 100 characters.");
      return;
    }
    if (bio.length > 1200) {
      setError("Keep your bio under 1,200 characters.");
      return;
    }

    const links = [
      { label: "GitHub", value: githubUrl },
      { label: "LinkedIn", value: linkedinUrl },
      { label: "Portfolio", value: portfolioUrl },
    ];
    const normalizedLinks = links.map(({ label, value }) => {
      const normalized = normalizeDirectoryUrl(value);
      return { label, value, normalized };
    });
    const invalidLink = normalizedLinks.find(({ value, normalized }) => value.trim() && !normalized);
    if (invalidLink) {
      setError(`${invalidLink.label} must be a valid HTTP or HTTPS link.`);
      return;
    }

    setSaving(true);
    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();
      if (userError || !user || user.id !== userId) {
        setError("Sign in again to update your directory profile.");
        return;
      }

      const { error: saveError } = await supabase.rpc("save_my_member_directory_profile", {
        p_is_listed: isListed,
        p_display_name: cleanDisplayName,
        p_bio: bio.trim(),
        p_major: major.trim(),
        p_school: school.trim(),
        p_graduation_year: graduationYear.trim(),
        p_github_url: normalizedLinks[0].normalized,
        p_linkedin_url: normalizedLinks[1].normalized,
        p_portfolio_url: normalizedLinks[2].normalized,
      });
      if (saveError) throw saveError;

      setHasDirectoryProfile(true);
      setSaved(true);
    } catch (saveError) {
      console.error("Could not save member directory settings:", saveError);
      setError("Your directory settings could not be saved. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  const inputClassName = "min-h-11 w-full rounded border border-border bg-background px-3 py-2 text-sm";

  return (
    <section className="mx-auto mt-8 max-w-2xl border border-border bg-card p-5 sm:p-8" aria-labelledby="directory-settings-heading">
      <h2 id="directory-settings-heading" className="text-xl font-black tracking-tight">
        Member directory
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        Choose whether other signed-in SASE members can find your professional profile.
        Your email, phone number, dues status, and resume are never listed.
      </p>

      {loading ? (
        <p className="mt-5 text-sm text-muted-foreground" role="status">Loading directory settings…</p>
      ) : loadError ? (
        <p className="mt-5 text-sm text-destructive" role="alert">{loadError}</p>
      ) : (
        <form className="mt-5 space-y-5" onSubmit={saveDirectoryProfile}>
          <label className="flex min-h-11 items-start gap-3 border border-border p-3">
            <input
              className="mt-1 size-4 accent-[#5579bd]"
              type="checkbox"
              checked={isListed}
              onChange={(event) => setIsListed(event.target.checked)}
            />
            <span>
              <span className="block text-sm font-bold text-foreground">Show my profile in the directory</span>
              <span className="mt-1 block text-xs leading-relaxed text-muted-foreground">
                You can turn this off at any time. Your saved details will remain private to you.
              </span>
            </span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-semibold" htmlFor="directory-display-name">
              <span>Display name</span>
              <input
                id="directory-display-name"
                className={inputClassName}
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                maxLength={100}
                required
              />
            </label>
            <label className="space-y-1 text-sm font-semibold" htmlFor="directory-major">
              <span>Major or field</span>
              <input
                id="directory-major"
                className={inputClassName}
                value={major}
                onChange={(event) => setMajor(event.target.value)}
                maxLength={120}
              />
            </label>
            <label className="space-y-1 text-sm font-semibold" htmlFor="directory-school">
              <span>School</span>
              <input
                id="directory-school"
                className={inputClassName}
                value={school}
                onChange={(event) => setSchool(event.target.value)}
                maxLength={160}
              />
            </label>
            <label className="space-y-1 text-sm font-semibold" htmlFor="directory-graduation-year">
              <span>Graduation year</span>
              <input
                id="directory-graduation-year"
                className={inputClassName}
                value={graduationYear}
                onChange={(event) => setGraduationYear(event.target.value)}
                maxLength={24}
              />
            </label>
          </div>

          <label className="block space-y-1 text-sm font-semibold" htmlFor="directory-bio">
            <span>Bio</span>
            <textarea
              id="directory-bio"
              className={`${inputClassName} min-h-28`}
              value={bio}
              onChange={(event) => setBio(event.target.value)}
              maxLength={1200}
              rows={4}
            />
            <span className="block text-xs font-normal text-muted-foreground">{bio.length}/1,200 characters</span>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-semibold" htmlFor="directory-github">
              <span>GitHub URL</span>
              <input
                id="directory-github"
                className={inputClassName}
                type="url"
                value={githubUrl}
                onChange={(event) => setGithubUrl(event.target.value)}
                maxLength={500}
                placeholder="https://github.com/username"
              />
            </label>
            <label className="space-y-1 text-sm font-semibold" htmlFor="directory-linkedin">
              <span>LinkedIn URL</span>
              <input
                id="directory-linkedin"
                className={inputClassName}
                type="url"
                value={linkedinUrl}
                onChange={(event) => setLinkedinUrl(event.target.value)}
                maxLength={500}
                placeholder="https://www.linkedin.com/in/username"
              />
            </label>
            <label className="space-y-1 text-sm font-semibold sm:col-span-2" htmlFor="directory-portfolio">
              <span>Portfolio URL</span>
              <input
                id="directory-portfolio"
                className={inputClassName}
                type="url"
                value={portfolioUrl}
                onChange={(event) => setPortfolioUrl(event.target.value)}
                maxLength={500}
                placeholder="https://example.com"
              />
            </label>
          </div>

          {error ? <p className="text-sm text-destructive" role="alert">{error}</p> : null}
          {saved ? <p className="text-sm font-semibold text-emerald-700" role="status">Directory settings saved.</p> : null}
          <button className="sase-primary-button min-h-11" type="submit" disabled={saving}>
            {saving ? "Saving…" : hasDirectoryProfile ? "Save directory settings" : "Save directory profile"}
          </button>
        </form>
      )}
    </section>
  );
}
