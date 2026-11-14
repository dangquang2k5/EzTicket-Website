export { cn } from "cn";

export function formatVND(amount: number): string {
  return amount.toLocaleString("vi-VN") + " ₫";
}

export function formatDate(dateString: string): string {
  try {
    const d = new Date(dateString);
    return d.toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return dateString;
  }
}
