import type { Organizer } from "@/types/events";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function OrganizerCard({ organizer }: { organizer: Organizer }) {
  return <Card data-testid="organizer-card">
    <CardHeader><CardTitle className="text-base">Ban tổ chức</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      <div className="flex items-center gap-4">
        <img src={organizer.logoUrl || "/event-placeholder.svg"} alt={organizer.name}
          onError={e => { e.currentTarget.src = "/event-placeholder.svg"; }}
          className="h-16 w-16 shrink-0 rounded-xl border bg-white object-contain" />
        <p className="font-semibold">{organizer.name}</p>
      </div>
      {organizer.description && <div className="event-html text-sm text-muted-foreground"
        dangerouslySetInnerHTML={{ __html: organizer.description }} />}
      <div className="space-y-1 text-sm">
        {organizer.contactEmail && <p>Email: <a className="text-primary underline" href={"mailto:" + organizer.contactEmail}>{organizer.contactEmail}</a></p>}
        {organizer.contactPhone && <p>Điện thoại: <a className="text-primary underline" href={"tel:" + organizer.contactPhone}>{organizer.contactPhone}</a></p>}
        {!organizer.contactEmail && !organizer.contactPhone && <p className="text-muted-foreground">Ban tổ chức chưa cung cấp thông tin liên hệ.</p>}
      </div>
    </CardContent>
  </Card>;
}
