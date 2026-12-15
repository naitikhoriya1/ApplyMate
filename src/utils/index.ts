// Core utility functions for ApplyMate

/**
 * Validates whether an email string has a valid structure.
 */
export function validateEmail(email: string): boolean {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email.trim());
}

/**
 * Parses and validates an HTTP/HTTPS URL, rejecting dangerous protocols
 * (e.g. javascript:, data:, vbscript:) and malformed URL strings.
 */
export function toSafeHttpUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /\s/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function isValidHttpUrl(raw?: string): boolean {
  return toSafeHttpUrl(raw) !== null;
}

/**
 * Truncates text to a specified maximum length and appends ellipsis.
 */
export function truncate(
  str: string,
  maxLength: number,
  ellipsis = "..."
): string {
  if (str.length <= maxLength) return str;
  const sliceLen = ellipsis === "…" ? Math.max(0, maxLength - 1) : maxLength;
  return str.slice(0, sliceLen) + ellipsis;
}

/**
 * Formats an ISO date string to a human-readable format (e.g., 'Jan 2024').
 * Parses YYYY-MM and YYYY-MM-DD deterministically in UTC so timezones west of
 * UTC do not shift dates back by a day/month.
 */
export function formatMonthYear(dateString?: string): string {
  if (!dateString) return "Present";
  const trimmed = dateString.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  if (isoMatch) {
    const year = parseInt(isoMatch[1], 10);
    const month = parseInt(isoMatch[2], 10) - 1;
    const day = isoMatch[3] ? parseInt(isoMatch[3], 10) : 1;
    const utcDate = new Date(Date.UTC(year, month, day));
    if (!isNaN(utcDate.getTime())) {
      return utcDate.toLocaleDateString("en-US", {
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      });
    }
  }
  const date = new Date(trimmed);
  if (isNaN(date.getTime())) return dateString;
  return date.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

/**
 * Safely joins class name strings together.
 */
export function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

