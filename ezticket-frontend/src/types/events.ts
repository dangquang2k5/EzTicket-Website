export interface Organizer {
  id: number | null;
  name: string;
  logoUrl: string | null;
  description: string;
  contactEmail: string | null;
  contactPhone: string | null;
}

export interface TicketTier {
  id: number;
  showingId: number;
  name: string;
  price: number;
  totalQuantity: number;
  soldQuantity: number;
  heldQuantity?: number;
  availableQuantity?: number;
  maxPerOrder: number;
  status: "OPEN" | "SOLD_OUT" | "CLOSED";
  benefits: string[];
  color: string;
  zone: string;
  description: string;
}

export interface Showing {
  id: number;
  startTime: string;
  endTime: string | null;
  status: "OPEN" | "SOLD_OUT" | "CLOSED" | "CANCELLED";
  salesOpen: boolean;
  ticketTypes: TicketTier[];
}

export interface EventView {
  id: number;
  title: string;
  slug: string;
  category: { id: number; name: string; slug: string };
  description: string;
  longDescription: string;
  bannerUrl: string;
  venue: string;
  address: string;
  city: string;
  startTime: string;
  endTime: string;
  status: "OPEN" | "SOLD_OUT" | "CLOSED" | "ENDED" | "DRAFT";
  salesOpen: boolean;
  minPrice: number;
  maxPrice: number;
  ticketTypes: TicketTier[];
  organizer: Organizer;
  showings: Showing[];
}

export type InventoryTier = Omit<TicketTier, "benefits" | "color" | "zone" | "description"> & {
  color: string | null; zone: string | null; description: string | null;
};
export interface InventorySnapshot {
  eventId: number;
  eventStatus: EventView["status"];
  salesOpen: boolean;
  streamId: string;
  revision: number;
  asOf: string;
  reason: string;
  ticketTypes: InventoryTier[];
  showings: Array<Omit<Showing, "ticketTypes"> & { ticketTypes: InventoryTier[] }>;
}

export function tierView(tier: InventoryTier): TicketTier {
  return { ...tier, benefits: [], color: tier.color || "#10b981", zone: tier.zone || tier.name, description: tier.description || "" };
}

type SaleStock = {
  status: string; salesOpen: boolean; tierCount: number; openTierCount?: number;
  availableQuantity: number; heldQuantity?: number;
};

export function isSellingStock(stock: SaleStock) {
  return stock.status === "OPEN" && stock.salesOpen && stock.tierCount > 0
    && stock.openTierCount !== 0 && stock.availableQuantity > 0;
}

export function saleLabel(stock: SaleStock, ended = false) {
  if (ended || stock.status === "ENDED") return "Đã kết thúc";
  if (stock.status === "CANCELLED") return "Đã hủy";
  if (stock.status === "SOLD_OUT") return emptyStockLabel(stock);
  if (stock.status !== "OPEN") return "Tạm đóng";
  if (!stock.tierCount) return "Chưa mở bán";
  if (!stock.salesOpen || stock.openTierCount === 0) return "Tạm đóng";
  return stock.availableQuantity > 0 ? "Đang mở bán" : emptyStockLabel(stock);
}

export function emptyStockLabel(stock: { heldQuantity?: number }) {
  return (stock.heldQuantity ?? 0) > 0 ? "Tạm hết vé" : "Hết vé";
}

export function showingStock(showing: Pick<Showing, "ticketTypes" | "salesOpen">) {
  const tiers = showing.salesOpen ? showing.ticketTypes.filter(t => t.status !== "CLOSED") : [];
  return {
    openTierCount: tiers.length,
    heldQuantity: tiers.reduce((sum, t) => sum + (t.heldQuantity ?? 0), 0),
    availableQuantity: tiers.reduce((sum, t) => sum + availableTickets(t), 0),
  };
}

export function showingLabel(showing: Showing) {
  const stock = showingStock(showing);
  if (showing.salesOpen && showing.ticketTypes.length && !stock.openTierCount) return "Tạm đóng";
  return saleLabel({ ...showing, ...stock, tierCount: showing.ticketTypes.length });
}

export function availableTickets(tier: TicketTier): number {
  return Math.max(0, tier.availableQuantity ?? tier.totalQuantity - tier.soldQuantity - (tier.heldQuantity ?? 0));
}

export function canSelectTickets(event: EventView, tier: TicketTier): boolean {
  const showing = event.showings.find(showing => showing.id === tier.showingId);
  return event.status === "OPEN" && event.salesOpen && showing?.salesOpen === true
    && tier.status === "OPEN" && availableTickets(tier) > 0;
}

export function availablePriceRange(tiers: TicketTier[]) {
  const prices = tiers.filter(t => t.status === "OPEN" && availableTickets(t) > 0).map(t => t.price);
  return {
    minPrice: prices.length ? Math.min(...prices) : 0,
    maxPrice: prices.length ? Math.max(...prices) : 0,
  };
}

export function startingPrice(price: number, canBuy: boolean, hasTiers: boolean) {
  if (!hasTiers) return "Đang cập nhật";
  if (!canBuy) return "—";
  return price === 0 ? "Miễn phí" : `${price.toLocaleString("vi-VN")} ₫`;
}

export function defaultShowing(event: EventView): Showing | undefined {
  return event.showings.find(s => s.salesOpen && s.ticketTypes.some(t => availableTickets(t) > 0)) ?? event.showings[0];
}

/** Keep the catalog's organizer/description while presenting only the selected performance. */
export function forShowing(event: EventView, id: number | undefined): EventView {
  const showing = event.showings.find(s => s.id === id) ?? defaultShowing(event);
  const tiers = showing?.ticketTypes ?? [];
  return { ...event, ticketTypes: tiers, startTime: showing?.startTime ?? event.startTime,
    endTime: showing?.endTime ?? showing?.startTime ?? event.endTime, salesOpen: showing?.salesOpen ?? false,
    ...availablePriceRange(showing?.salesOpen ? tiers : []) };
}

export function applyInventory(event: EventView, snapshot: InventorySnapshot | null): EventView {
  if (!snapshot || snapshot.eventId !== event.id) return event;
  const ticketTypes = snapshot.ticketTypes.map(tierView);
  return { ...event, status: snapshot.eventStatus, salesOpen: snapshot.salesOpen,
    ticketTypes, ...availablePriceRange(ticketTypes),
    showings: snapshot.showings.map(s => ({ ...s, ticketTypes: s.ticketTypes.map(tierView) })) };
}

export function nextInventorySnapshot(current: InventorySnapshot | null, payload: unknown, eventId: number) {
  if (!isInventorySnapshot(payload, eventId)) return current;
  if (current?.eventId === eventId && current.streamId === payload.streamId && current.revision >= payload.revision) {
    return current;
  }
  return payload;
}

export function isInventorySnapshot(value: unknown, eventId: number): value is InventorySnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<InventorySnapshot>;
  const validTier = (tier: InventoryTier) => tier && Number.isSafeInteger(tier.id)
    && Number.isSafeInteger(tier.showingId) && ["OPEN", "SOLD_OUT", "CLOSED"].includes(tier.status)
    && [tier.price, tier.totalQuantity, tier.soldQuantity, tier.heldQuantity, tier.availableQuantity, tier.maxPerOrder]
      .every(quantity => typeof quantity === "number" && Number.isFinite(quantity) && quantity >= 0);
  return snapshot.eventId === eventId && typeof snapshot.streamId === "string"
    && Number.isSafeInteger(snapshot.revision) && typeof snapshot.salesOpen === "boolean"
    && typeof snapshot.asOf === "string" && Number.isFinite(Date.parse(snapshot.asOf))
    && ["DRAFT", "OPEN", "SOLD_OUT", "CLOSED", "ENDED"].includes(snapshot.eventStatus ?? "")
    && Array.isArray(snapshot.ticketTypes) && snapshot.ticketTypes.every(validTier)
    && Array.isArray(snapshot.showings) && snapshot.showings.every(s => s && Number.isSafeInteger(s.id)
      && ["OPEN", "SOLD_OUT", "CLOSED", "CANCELLED"].includes(s.status) && typeof s.salesOpen === "boolean"
      && Number.isFinite(Date.parse(s.startTime)) && (s.endTime === null || Number.isFinite(Date.parse(s.endTime)))
      && Array.isArray(s.ticketTypes) && s.ticketTypes.every(t => validTier(t) && t.showingId === s.id));
}

export function ticketColor(value: string): string {
  return /^#[0-9a-f]{3,8}$/i.test(value) ? value : ({ amber: "#f59e0b", blue: "#3b82f6", emerald: "#10b981" }[value] ?? "#10b981");
}
