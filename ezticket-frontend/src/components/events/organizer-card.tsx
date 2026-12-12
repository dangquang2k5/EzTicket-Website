import type { Organizer } from "@/types/events";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EventImage } from "@/components/ui/event-image";
import { Building2, Mail, Phone, BadgeCheck } from "lucide-react";

export function OrganizerCard({ organizer }: { organizer: Organizer }) {
  return (
    <Card data-testid="organizer-card" className="rounded-2xl border-border shadow-xs">
      <CardHeader className="pb-3 border-b border-border/70">
        <CardTitle className="text-base font-bold flex items-center gap-2">
          <Building2 className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
          <span>Đơn vị tổ chức</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="pt-4 space-y-4">
        <div className="flex items-center gap-4">
          <EventImage
            src={organizer.logoUrl}
            alt={organizer.name}
            fill={false}
            width={64}
            height={64}
            className="h-16 w-16 shrink-0 rounded-2xl border border-border bg-white p-1 object-contain shadow-xs"
          />
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="font-bold text-base text-foreground">{organizer.name}</p>
              <BadgeCheck className="h-4 w-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
            </div>
            <span className="inline-block text-[11px] font-medium text-muted-foreground">
              Đối tác sự kiện xác thực trên EzTicket
            </span>
          </div>
        </div>

        {organizer.description && (
          <div
            className="event-html text-xs sm:text-sm text-muted-foreground leading-relaxed"
            dangerouslySetInnerHTML={{ __html: organizer.description }}
          />
        )}

        <div className="flex flex-wrap gap-4 pt-2 border-t border-border/60 text-xs sm:text-sm">
          {organizer.contactEmail && (
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <Mail className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <span>Email:</span>
              <a
                className="text-primary font-medium underline hover:opacity-80"
                href={"mailto:" + organizer.contactEmail}
              >
                {organizer.contactEmail}
              </a>
            </p>
          )}
          {organizer.contactPhone && (
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <Phone className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <span>Điện thoại:</span>
              <a
                className="text-primary font-medium underline hover:opacity-80"
                href={"tel:" + organizer.contactPhone}
              >
                {organizer.contactPhone}
              </a>
            </p>
          )}
          {!organizer.contactEmail && !organizer.contactPhone && (
            <p className="text-muted-foreground text-xs">
              Ban tổ chức chưa cung cấp thông tin liên hệ.
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
