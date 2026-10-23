import { Suspense } from "react";
import PaymentResultClient from "./payment-result-client";

export default function PaymentResultPage() {
  return <Suspense fallback={<p>Đang tải kết quả thanh toán…</p>}><PaymentResultClient /></Suspense>;
}
