export type NormalizedPaymentMethod =
  | "PAYOS"
  | "VNPAY"
  | "VIETQR"
  | "DIRECT"
  | "MOMO"
  | "CREDIT_CARD";

export const SUPPORTED_PAYMENT_LABELS = [
  "PayOS VietQR",
  "Cổng VNPay",
  "VietQR Ngân hàng",
] as const;

export function normalizePaymentMethod(method?: string | null): NormalizedPaymentMethod {
  const upper = (method || "").toUpperCase();
  if (upper.includes("VNPAY")) return "VNPAY";
  if (upper.includes("PAYOS")) return "PAYOS";
  if (upper.includes("MOMO")) return "MOMO";
  if (upper.includes("CARD")) return "CREDIT_CARD";
  if (upper.includes("QR")) return "VIETQR";
  return "DIRECT";
}

export function formatPaymentMethodLabel(
  method?: string | null,
  fallback = "Trực tuyến"
): string {
  if (!method || !method.trim()) return fallback;
  switch (normalizePaymentMethod(method)) {
    case "PAYOS":
      return "PayOS VietQR";
    case "VNPAY":
      return "Cổng VNPay";
    case "VIETQR":
      return "VietQR Ngân hàng";
    case "MOMO":
      return "Ví MoMo";
    case "CREDIT_CARD":
      return "Thẻ quốc tế";
    case "DIRECT":
      return method.toUpperCase().includes("FREE") ? "Miễn phí (0₫)" : "Miễn phí / Đối soát";
  }
}
