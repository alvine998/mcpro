import type { ProjectTimezone } from "./models";

export function fmtDate(value?: string | null, timezone: ProjectTimezone = "Asia/Jakarta", withTime = false) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const timeOptions: Intl.DateTimeFormatOptions = withTime && value.includes("T")
    ? { hour: "2-digit", minute: "2-digit" }
    : {};
  const label = new Intl.DateTimeFormat("id-ID", {
    day: "numeric", month: "short", year: "numeric", timeZone: timezone, ...timeOptions,
  }).format(date);
  return timeOptions.hour ? `${label} ${timezoneLabel(timezone)}` : label;
}

export function timezoneLabel(timezone: ProjectTimezone) {
  return { "Asia/Jakarta": "WIB", "Asia/Makassar": "WITA", "Asia/Jayapura": "WIT" }[timezone];
}

export const fmtMoney = (value: number) => new Intl.NumberFormat("id-ID", {
  style: "currency", currency: "IDR", maximumFractionDigits: 0,
}).format(value);

export const fmtNumber = (value: number, decimals = 0) => new Intl.NumberFormat("id-ID", {
  maximumFractionDigits: decimals,
}).format(value);
