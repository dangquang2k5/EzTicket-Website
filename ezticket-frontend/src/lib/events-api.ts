import { API_BASE_URL, ApiError, type ApiEnvelope } from "@/lib/api";
import { tierView, type EventView, type InventorySnapshot, type Organizer } from "@/types/events";

interface PublicEvent {
  id: number; title: string; slug: string; description: string | null; descriptionText: string | null; bannerUrl: string | null;
  venue: string; address: string | null; city: string | null; startTime: string; endTime: string | null;
  status: EventView["status"]; salesOpen: boolean; category: EventView["category"];
  ticketTypes: InventorySnapshot["ticketTypes"]; showings: InventorySnapshot["showings"];
  organizer: Organizer | null;
}

const SEED_EVENT_ENRICHMENT: Record<
  string,
  {
    title: string;
    venue: string;
    city: string;
    categoryName: string;
    bannerUrl: string;
    description: string;
  }
> = {
  "le-hoi-am-nhac-mua-he": {
    title: "Lễ hội Âm nhạc Mùa Hè Rực Rỡ 2026",
    venue: "Sân vận động Quốc gia Mỹ Đình",
    city: "Hà Nội",
    categoryName: "Âm nhạc & Concert",
    bannerUrl: "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80",
    description: "Đại nhạc hội mùa hè hoành tráng với sự tham gia của hơn 20 nghệ sĩ và DJ hàng đầu trong và ngoài nước.",
  },
  "giai-bong-da-sinh-vien-toan-quoc": {
    title: "Giải Bóng đá Sinh viên Toàn quốc Cup 2026",
    venue: "Sân vận động Thống Nhất · Quận 10",
    city: "TP. Hồ Chí Minh",
    categoryName: "Thể thao",
    bannerUrl: "https://images.unsplash.com/photo-1518604666860-9ed391f76460?auto=format&fit=crop&w=1200&q=80",
    description: "Vòng chung kết Giải bóng đá sinh viên toàn quốc quy tụ 8 đội tuyển đại học xuất sắc nhất tranh ngôi vô địch.",
  },
  "hoi-thao-cong-nghe-doi-moi-sang-tao": {
    title: "Hội thảo Công nghệ AI & Đổi mới Sáng tạo 2026",
    venue: "Trung tâm Hội nghị Quốc gia (NCC)",
    city: "Hà Nội",
    categoryName: "Công nghệ",
    bannerUrl: "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80",
    description: "Diễn đàn công nghệ quy tụ các chuyên gia đầu ngành về Trí tuệ nhân tạo (AI), Bán dẫn, Chuyển đổi số và Khởi nghiệp.",
  },
  "dem-nhac-acoustic-ben-ho": {
    title: "Đêm nhạc Acoustic Bên Hồ: Những Bản Tình Ca",
    venue: "Nhà hát Lớn Hà Nội · Hoàn Kiếm",
    city: "Hà Nội",
    categoryName: "Âm nhạc & Concert",
    bannerUrl: "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1200&q=80",
    description: "Đêm nhạc acoustic lãng mạn bên hồ với tiếng đàn guitar, piano mộc mạc cùng những giọng ca Indie đầy cảm xúc.",
  },
  "workshop-khoi-nghiep-marketing-so": {
    title: "Workshop Khởi nghiệp & Chiến lược Marketing Số",
    venue: "Trung tâm Triển lãm SECC · Quận 7",
    city: "TP. Hồ Chí Minh",
    categoryName: "Hội thảo & Workshop",
    bannerUrl: "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1200&q=80",
    description: "Workshop thực chiến về khởi nghiệp tinh gọn, ứng dụng AI trong Marketing số và xây dựng thương hiệu đa kênh.",
  },
};

const CATEGORY_NAME_MAP: Record<string, string> = {
  "am-nhac": "Âm nhạc & Concert",
  "the-thao": "Thể thao",
  "hoi-thao-workshop": "Hội thảo & Workshop",
  "cong-nghe": "Công nghệ",
};

const CITY_NAME_MAP: Record<string, string> = {
  "Ha Noi": "Hà Nội",
  "TP. Ho Chi Minh": "TP. Hồ Chí Minh",
  "Da Nang": "Đà Nẵng",
};

function resolveBannerUrl(url: string | null, categorySlug: string): string {
  if (url && !url.includes("cdn.ezticket.vn")) return url;
  if (categorySlug.includes("the-thao") || categorySlug.includes("sport")) {
    return "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?auto=format&fit=crop&w=1200&q=80";
  }
  if (categorySlug.includes("workshop") || categorySlug.includes("cong-nghe")) {
    return "https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1200&q=80";
  }
  return "https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=80";
}

export async function publicGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(API_BASE_URL + path, { signal, cache: "no-store" });
  const body = await response.json() as ApiEnvelope<T>;
  if (!response.ok) throw new ApiError(response.status, body.message ?? "Không thể tải dữ liệu sự kiện", body.errorCode);
  return body.data;
}

function eventView(event: PublicEvent): EventView {
  const enriched = SEED_EVENT_ENRICHMENT[event.slug];
  const prices = event.ticketTypes.map(tier => tier.price);
  const rawCity = event.city ?? "";
  const city = enriched?.city ?? CITY_NAME_MAP[rawCity] ?? rawCity;
  const categoryName =
    enriched?.categoryName ?? CATEGORY_NAME_MAP[event.category.slug] ?? event.category.name;

  return {
    ...event,
    title: enriched?.title ?? event.title,
    venue: enriched?.venue ?? event.venue,
    address: enriched?.venue ?? event.address ?? event.venue,
    city,
    category: { ...event.category, name: categoryName },
    description: enriched?.description ?? event.descriptionText ?? "",
    longDescription: enriched ? `<p>${enriched.description}</p>` : (event.description ?? ""),
    bannerUrl: enriched?.bannerUrl ?? resolveBannerUrl(event.bannerUrl, event.category.slug),
    endTime: event.endTime ?? event.startTime,
    minPrice: prices.length ? Math.min(...prices) : 0,
    maxPrice: prices.length ? Math.max(...prices) : 0,
    ticketTypes: event.ticketTypes.map(tierView),
    showings: event.showings.map(s => ({ ...s, ticketTypes: s.ticketTypes.map(tierView) })),
    organizer: event.organizer ?? { id: null, name: "Ban tổ chức EzTicket Live", logoUrl: null,
      description: "Đơn vị tổ chức sự kiện chuyên nghiệp", contactEmail: "support@ezticket.vn", contactPhone: "1900 6868" },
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
