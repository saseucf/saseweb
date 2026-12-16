export type MemberDirectoryProfile = {
  is_listed: boolean;
  display_name: string;
  bio: string;
  major: string;
  school: string;
  graduation_year: string;
  github_url: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
};

export function normalizeDirectoryUrl(value: string): string | null {
  const candidate = value.trim();
  if (!candidate) return null;

  try {
    const url = new URL(candidate);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || !url.hostname) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}
