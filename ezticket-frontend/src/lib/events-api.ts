import { ApiError, getApiBaseUrl, type ApiEnvelope } from "@/lib/api";
import { tierView, type EventView, type InventorySnapshot, type Organizer } from "@/types/events";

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
 * Ảnh dự phòng CHỈ dùng khi banner_url trong PostgreSQL bị trống
 * hoặc trỏ tới tên miền mẫu cũ không tồn tại (cdn.ezticket.vn).
 */
const FALLBACK_SEED_BANNERS: Record<string, string> = {
  "le-hoi-am-nhac-mua-he":
    "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80",
  "giai-bong-da-sinh-vien-toan-quoc":
    "https://images.unsplash.com/photo-1518604666860-9ed391f76460?auto=format&fit=crop&w=1200&q=80",
  "hoi-thao-cong-nghe-doi-moi-sang-tao":
    "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80",
  "dem-nhac-acoustic-ben-ho":
    "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1200&q=80",
  "workshop-khoi-nghiep-marketing-so":
    "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1200&q=80",
};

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

function resolveBannerUrl(url: string | null, slug: string, categorySlug: string): string {
  if (url && url.trim() && !url.includes("cdn.ezticket.vn")) {
    return url.trim();
  }
  if (FALLBACK_SEED_BANNERS[slug]) {
    return FALLBACK_SEED_BANNERS[slug];
  }
  if (categorySlug.includes("the-thao") || categorySlug.includes("sport")) {
    return "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1200&q=80";
  }
  if (categorySlug.includes("workshop") || categorySlug.includes("cong-nghe")) {
    return "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80";
  }
  return "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80";
}

export async function publicGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(getApiBaseUrl() + path, { signal, cache: "no-store" });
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
  const prices = event.ticketTypes.map((tier) => tier.price);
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
    bannerUrl: resolveBannerUrl(event.bannerUrl, event.slug, event.category.slug),
    endTime: event.endTime ?? event.startTime,
    minPrice: prices.length ? Math.min(...prices) : 0,
    maxPrice: prices.length ? Math.max(...prices) : 0,
    ticketTypes: event.ticketTypes.map(tierView),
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

export async function listPublicEvents(signal?: AbortSignal): Promise<EventView[]> {
  const events = new Map<number, EventView>();
  const size = 100;
  for (let page = 0; ; page++) {
    const batch = await publicGet<PublicEvent[]>(`/api/events?page=${page}&size=${size}`, signal);
    const previousSize = events.size;
    batch.forEach((event) => events.set(event.id, eventView(event)));
    if (batch.length < size) break;
    if (events.size === previousSize) throw new Error("Không thể tải trang sự kiện tiếp theo.");
  }
  return [...events.values()];
}

export async function getPublicEvent(slug: string, signal?: AbortSignal): Promise<EventView> {
  return eventView(
    await publicGet<PublicEvent>("/api/events/by-slug/" + encodeURIComponent(slug), signal)
  );
}
