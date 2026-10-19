export type UserRole = "CUSTOMER" | "ADMIN" | "ORGANIZER";

export type EventStatus = "DRAFT" | "PUBLISHED" | "SOLD_OUT" | "COMPLETED" | "CANCELLED";

export type TicketTierType = "VIP" | "STANDARD" | "ECONOMY";

export interface TicketTier {
  id: string;
  name: string;
  type: TicketTierType;
  price: number;
  totalQuantity: number;
  availableQuantity: number;
  description?: string;
  colorClass: string;
}

export interface EventCategory {
  id: string;
  name: string;
  slug: string;
  icon?: string;
}

export interface EventItem {
  id: string;
  title: string;
  slug: string;
  description: string;
  category: EventCategory;
  venue: string;
  location: string;
  startDate: string;
  endDate: string;
  bannerUrl: string;
  status: EventStatus;
  minPrice: number;
  maxPrice: number;
  ticketTiers: TicketTier[];
}
