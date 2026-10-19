import React, { Suspense } from "react";
import { MOCK_EVENTS } from "@/data/mock-events";
import BookingClient from "./booking-client";

export function generateStaticParams() {
  return MOCK_EVENTS.map((event) => ({
    slug: event.slug,
  }));
}

export default async function BookingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground text-sm">
          Đang khởi tạo phiên đặt vé...
        </div>
      }
    >
      <BookingClient slug={slug} />
    </Suspense>
  );
}
