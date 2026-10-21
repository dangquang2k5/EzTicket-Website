import React, { Suspense } from "react";
import { MOCK_EVENTS } from "@/data/mock-events";
import EventDetailClient from "./event-detail-client";

export function generateStaticParams() {
  return MOCK_EVENTS.map((event) => ({
    slug: event.slug,
  }));
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;

  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-background text-muted-foreground text-sm">
          Đang tải thông tin sự kiện...
        </div>
      }
    >
      <EventDetailClient slug={slug} />
    </Suspense>
  );
}
