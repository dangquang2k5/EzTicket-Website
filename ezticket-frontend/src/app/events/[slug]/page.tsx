import { Suspense } from "react";
import EventDetailClient from "./event-detail-client";

type Props = { params: Promise<{ slug: string }> };

async function Content({ params }: Props) {
  const { slug } = await params;
  return <EventDetailClient key={slug} slug={slug} />;
}

export default function Page(props: Props) {
  return <Suspense fallback={<p className="p-12 text-center">Đang tải sự kiện…</p>}><Content {...props} /></Suspense>;
}
