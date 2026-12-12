export { cn } from "cn";

export function formatVND(amount: number): string {
  return amount.toLocaleString("vi-VN") + " ₫";
}

export function formatDate(dateString: string): string {
  try {
    const normalized = normalizeVietnamIso(dateString);
    const d = new Date(normalized || dateString);
    if (Number.isNaN(d.getTime())) return dateString;
    return d.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "Asia/Ho_Chi_Minh",
    });
  } catch {
    return dateString;
  }
}

export function normalizeVietnamIso(raw?: string | null): string {
  if (!raw || !raw.trim()) return "";
  const trimmed = raw.trim();
  const hasOffset = /[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed);
  if (hasOffset) return trimmed;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return `${trimmed}T00:00:00+07:00`;
  return `${trimmed.replace(" ", "T")}+07:00`;
}

export function normalizeVi(input: string): string {
  return input
    .replace(/[đĐ]/g, "d")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function isEventPast(
  status: string,
  salesOpen: boolean,
  endTime?: string | null,
  startTime?: string | null,
): boolean {
  if (status === "ENDED") return true;
  if (salesOpen) return false;
  const ref = endTime || startTime;
  if (!ref) return false;
  const ts = Date.parse(normalizeVietnamIso(ref));
  return Number.isFinite(ts) && ts < Date.now();
}
