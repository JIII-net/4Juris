// Store UTC, render Asia/Manila (CEO plan resolved decision).
const TZ = "Asia/Manila";

export function fmtDate(d: string | Date): string {
  // "Aug 12 (Wed), 9:00 AM" — design spec content standard
  const date = typeof d === "string" ? new Date(d) : d;
  const day = date.toLocaleDateString("en-PH", { timeZone: TZ, month: "short", day: "numeric" });
  const wk = date.toLocaleDateString("en-PH", { timeZone: TZ, weekday: "short" });
  const time = date.toLocaleTimeString("en-PH", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
  return `${day} (${wk}), ${time}`;
}

export function fmtDay(d: string | Date): string {
  const date = typeof d === "string" ? new Date(d) : d;
  const day = date.toLocaleDateString("en-PH", { timeZone: TZ, month: "short", day: "numeric" });
  const wk = date.toLocaleDateString("en-PH", { timeZone: TZ, weekday: "short" });
  return `${day} (${wk})`;
}

export function manilaMidnightUTC(base: Date): Date {
  // The UTC instant of 00:00 Asia/Manila (UTC+8, no DST) on base's Manila date.
  const manila = new Date(base.getTime() + 8 * 3600_000);
  const y = manila.getUTCFullYear(), m = manila.getUTCMonth(), d = manila.getUTCDate();
  return new Date(Date.UTC(y, m, d) - 8 * 3600_000);
}
