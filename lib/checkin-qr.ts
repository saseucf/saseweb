const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseMemberQrId(value: string) {
  const id = value.trim();
  return UUID_PATTERN.test(id) ? id : null;
}

export function getSaseEventCheckinUrl(value: string, origin: string) {
  try {
    const base = new URL(origin);
    const scanned = new URL(value, base);
    const match = scanned.pathname.match(/^\/checkin\/scan\/([^/]+)\/?$/);
    if (scanned.origin !== base.origin || !match || !UUID_PATTERN.test(match[1])) return null;
    return new URL(`/checkin/scan/${match[1]}`, base).toString();
  } catch {
    return null;
  }
}
