import { ApiError, getApiBaseUrl, type ApiEnvelope } from "@/lib/api";
import { normalizeVietnamIso } from "@/lib/utils";
import { availablePriceRange, availableTickets, showingStock, tierView, type EventView, type InventorySnapshot, type Organizer } from "@/types/events";

interface PublicEvent {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  descriptionText: string | null;
  bannerUrl: string | null;
  venue: string;
  address: string | null;
  city: string | null;
  startTime: string;
  endTime: string | null;
  status: EventView["status"];
  salesOpen: boolean;
  category: EventView["category"];
  ticketTypes: InventorySnapshot["ticketTypes"];
  showings: InventorySnapshot["showings"];
  organizer: Organizer | null;
}

/**
 * Ảnh dự phòng cục bộ CHỈ dùng khi banner_url trong DB bị trống
 * hoặc trỏ tới tên miền mẫu cũ không tồn tại (cdn.ezticket.vn).
 */
const LOCAL_EVENT_PLACEHOLDER = "/event-placeholder.svg";

const CATEGORY_NAME_MAP: Record<string, string> = {
  "am-nhac": "Âm nhạc & Concert",
  "the-thao": "Thể thao",
  "hoi-thao-workshop": "Hội thảo & Workshop",
  "san-khau-nghe-thuat": "Sân khấu & Nghệ thuật",
  "theatersandart": "Sân khấu & Nghệ thuật",
  "cong-nghe": "Công nghệ",
  "khac": "Khác",
};

const CITY_NAME_MAP: Record<string, string> = {
  "Ha Noi": "Hà Nội",
  "TP. Ho Chi Minh": "TP. Hồ Chí Minh",
  "Ho Chi Minh": "TP. Hồ Chí Minh",
  "Da Nang": "Đà Nẵng",
  "Can Tho": "Cần Thơ",
};

function resolveBannerUrl(url: string | null): string {
  if (url && url.trim() && !url.includes("cdn.ezticket.vn")) {
    return url.trim();
  }
  return LOCAL_EVENT_PLACEHOLDER;
}

export async function publicGet<T>(path: string, signal?: AbortSignal, baseUrl = getApiBaseUrl()): Promise<T> {
  const response = await fetch(baseUrl + path, { signal, cache: "no-store" });
  const body = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!response.ok || !body) {
    throw new ApiError(
      response.status,
      body?.message ?? "Không thể tải dữ liệu sự kiện",
      body?.errorCode,
      body?.errors,
    );
  }
  return body.data;
}

function eventView(event: PublicEvent): EventView {
  const ticketTypes = event.ticketTypes.map(tierView);
  const rawCity = (event.city ?? "").trim();
  const city = CITY_NAME_MAP[rawCity] ?? (rawCity || "Hà Nội");
  const categoryName =
    event.category.name?.trim() || CATEGORY_NAME_MAP[event.category.slug] || "Sự kiện";
  const shortDesc = event.descriptionText?.trim() || event.description?.trim() || "";

  return {
    ...event,
    title: event.title,
    venue: event.venue,
    address: event.address?.trim() || event.venue,
    city,
    category: { ...event.category, name: categoryName },
    description: shortDesc,
    longDescription: event.description ?? shortDesc,
    bannerUrl: resolveBannerUrl(event.bannerUrl),
    endTime: event.endTime ?? event.startTime,
    ...availablePriceRange(ticketTypes),
    ticketTypes,
    showings: event.showings.map((s) => ({ ...s, ticketTypes: s.ticketTypes.map(tierView) })),
    organizer: event.organizer ?? {
      id: null,
      name: "Ban tổ chức EzTicket Live",
      logoUrl: null,
      description: "Đơn vị tổ chức sự kiện chuyên nghiệp",
      contactEmail: "support@ezticket.vn",
      contactPhone: "1900 6868",
    },
  };
}

type CardResponse = Pick<PublicEvent, "id" | "title" | "slug" | "descriptionText" | "category" |
  "bannerUrl" | "venue" | "city" | "startTime" | "endTime" | "status" | "salesOpen"> & {
  minPrice: number;
  tierCount: number;
  heldQuantity?: number;
  openTierCount?: number;
  totalQuantity: number;
  soldQuantity: number;
  availableQuantity: number;
  showings: Array<{ id?: number; startTime: string; salesOpen: boolean;
    status?: string; availableQuantity?: number; minPrice?: number }>;
};

const vietnamMonth = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit",
});

function cardView(event: CardResponse) {
  const city = event.city?.trim() ?? "";
  const now = Date.now();
  const slots = event.showings
    .filter(s => s.status !== "CANCELLED")
    .map(s => ({ ...s, time: Date.parse(normalizeVietnamIso(s.startTime)) }))
    .filter(s => Number.isFinite(s.time))
    .sort((a, b) => a.time - b.time);
  const upcoming = slots.filter(s => s.time > now);
  // Older card responses only include salesOpen, without stock per showing.
  const bookable = upcoming.filter(s => s.salesOpen && (s.availableQuantity ?? event.availableQuantity) > 0);
  const dates = bookable.length ? bookable : upcoming.length ? upcoming : slots.slice(-1);
  const schedule = dates.map(s => ({ ...s, month: vietnamMonth.format(s.time) }));
  return {
    ...event,
    schedule,
    startTime: schedule[0]?.startTime ?? event.startTime,
    bannerUrl: resolveBannerUrl(event.bannerUrl),
    description: event.descriptionText?.trim() ?? "",
    category: { ...event.category, name: event.category.name?.trim() || CATEGORY_NAME_MAP[event.category.slug] || "Sự kiện" },
    city: CITY_NAME_MAP[city] ?? (city || "Hà Nội"),
    endTime: event.endTime ?? slots.at(-1)?.startTime ?? event.startTime,
  };
}

export function cardForMonth(card: ReturnType<typeof cardView>, month: string) {
  if (month === "ALL") return card;
  const dates = card.schedule.filter(s => s.month === month);
  if (!dates.length) return null;
  return { ...card, startTime: dates[0].startTime, schedule: dates,
    minPrice: Math.min(...dates.map(s => s.minPrice ?? card.minPrice)) };
}

export function cardHref(card: ReturnType<typeof cardView>) {
  const id = card.schedule[0]?.id;
  return `/events/${card.slug}` + (id && card.showings.length > 1 ? `?showing=${id}` : "");
}

const PAGE_SIZE = 100;
const CARDS_PATH = "/api/events/cards";
function pagePath(path: string, page: number) {
  return `${path}?page=${page}&size=${PAGE_SIZE}`;
}

// Static HTML can use the same-origin proxy when no public API host is configured.
const cardsBase = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/+$/, "");
export const firstCardsUrl = cardsBase + pagePath(CARDS_PATH, 0);

async function allPages<T, V extends { id: number }>(path: string, map: (row: T) => V, signal?: AbortSignal) {
  const events = new Map<number, V>();
  for (let page = 0; ; page++) {
    const batch = await publicGet<T[]>(pagePath(path, page), signal, path === CARDS_PATH ? cardsBase : undefined);
    const previousSize = events.size;
    for (const row of batch) {
      const event = map(row);
      events.set(event.id, event);
    }
    if (batch.length < PAGE_SIZE) break;
    if (events.size === previousSize) throw new Error("Không thể tải trang sự kiện tiếp theo.");
  }
  return [...events.values()];
}

export function listPublicEvents(signal?: AbortSignal) {
  return allPages("/api/events", eventView, signal);
}

export async function listEventCards(signal?: AbortSignal) {
  try {
    return await allPages(CARDS_PATH, cardView, signal);
  } catch (error) {
    // Vercel may publish the frontend before Render has switched backend versions.
    if (!(error instanceof ApiError) || error.status !== 404) throw error;
    const events = await listPublicEvents(signal);
    return events.map(event => cardView({
      ...event, descriptionText: event.description, tierCount: event.ticketTypes.length,
      showings: event.showings.map(s => ({ id: s.id, status: s.status, startTime: s.startTime,
        salesOpen: s.salesOpen, availableQuantity: showingStock(s).availableQuantity,
        minPrice: availablePriceRange(s.ticketTypes).minPrice })),
      heldQuantity: event.showings.reduce((n, s) => n + showingStock(s).heldQuantity, 0),
      openTierCount: event.showings.reduce((n, s) => n + showingStock(s).openTierCount, 0),
      totalQuantity: event.ticketTypes.reduce((sum, t) => sum + t.totalQuantity, 0),
      soldQuantity: event.ticketTypes.reduce((sum, t) => sum + t.soldQuantity, 0),
      availableQuantity: event.ticketTypes.reduce((sum, t) => sum + availableTickets(t), 0),
    }));
  }
}

export async function getPublicEvent(slug: string, signal?: AbortSignal): Promise<EventView> {
  return eventView(
    await publicGet<PublicEvent>("/api/events/by-slug/" + encodeURIComponent(slug), signal)
  );
}
