import { Suspense } from "react";
import BookingClient from "./booking-client";

type Props = { params: Promise<{ slug: string }> };

async function Content({ params }: Props) {
  const { slug } = await params;
  return <BookingClient key={slug} slug={slug} />;
}

export default function Page(props: Props) {
  return <Suspense fallback={<p className="p-12 text-center">Đang tải phiên đặt vé…</p>}><Content {...props} /></Suspense>;
}
