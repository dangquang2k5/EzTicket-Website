import { API_BASE_URL, ApiError, type ApiEnvelope } from "@/lib/api";
import { tierView, type EventView, type InventorySnapshot, type Organizer } from "@/types/events";

interface PublicEvent {
  id: number; title: string; slug: string; description: string | null; descriptionText: string | null; bannerUrl: string | null;
  venue: string; address: string | null; city: string | null; startTime: string; endTime: string | null;
  status: EventView["status"]; salesOpen: boolean; category: EventView["category"];
  ticketTypes: InventorySnapshot["ticketTypes"]; showings: InventorySnapshot["showings"];
  organizer: Organizer | null;
}

export async function publicGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(API_BASE_URL + path, { signal, cache: "no-store" });
  const body = await response.json() as ApiEnvelope<T>;
  if (!response.ok) throw new ApiError(response.status, body.message ?? "Không thể tải dữ liệu sự kiện", body.errorCode);
  return body.data;
}

function eventView(event: PublicEvent): EventView {
  const prices = event.ticketTypes.map(tier => tier.price);
  return {
    ...event, description: event.descriptionText ?? "", longDescription: event.description ?? "",
    address: event.address ?? "", city: event.city ?? "", bannerUrl: event.bannerUrl || "/event-placeholder.svg",
    endTime: event.endTime ?? event.startTime,
    minPrice: prices.length ? Math.min(...prices) : 0,
    maxPrice: prices.length ? Math.max(...prices) : 0,
    ticketTypes: event.ticketTypes.map(tierView),
    showings: event.showings.map(s => ({ ...s, ticketTypes: s.ticketTypes.map(tierView) })),
    organizer: event.organizer ?? { id: null, name: "Ban tổ chức sự kiện", logoUrl: null,
      description: "", contactEmail: null, contactPhone: null },
  };
}

export async function listPublicEvents(signal?: AbortSignal): Promise<EventView[]> {
  const events = new Map<number, EventView>();
  const size = 100;
  for (let page = 0; ; page++) {
    const batch = await publicGet<PublicEvent[]>(`/api/events?page=${page}&size=${size}`, signal);
    const previousSize = events.size;
    batch.forEach(event => events.set(event.id, eventView(event)));
    if (batch.length < size) break;
    if (events.size === previousSize) throw new Error("Không thể tải trang sự kiện tiếp theo.");
  }
  return [...events.values()];
}

export async function getPublicEvent(slug: string, signal?: AbortSignal): Promise<EventView> {
  return eventView(await publicGet<PublicEvent>("/api/events/by-slug/" + encodeURIComponent(slug), signal));
}
