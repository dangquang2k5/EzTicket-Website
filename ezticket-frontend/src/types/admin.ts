export interface AdminTicketType {
  id: number; name: string; price: number; totalQuantity: number; soldQuantity: number;
  heldQuantity: number; availableQuantity: number; maxPerOrder: number; status: string;
}
export interface AdminShowing {
  id: number; startTime: string; endTime: string | null; status: string; ticketTypes: AdminTicketType[];
}
export interface AdminEventOption {
  id: number; title: string; slug: string; status: string; bannerUrl: string | null;
  venue: string; city: string; organizerName: string | null; showings: AdminShowing[];
}
export interface EventStatistics {
  eventId: number; title: string; slug: string; bannerUrl: string | null; venue: string; city: string;
  status: string; revenue: number; paidOrders: number; ticketsSold: number; totalCapacity: number;
  occupancyRate: number; issuedTickets: number; checkedInTickets: number; showingCount: number;
}
export interface AdminDashboard {
  generatedAt: string; from: string; to: string;
  summary: { totalRevenue: number; paidOrders: number; ticketsSold: number; totalCapacity: number;
    occupancyRate: number; issuedTickets: number; checkedInTickets: number; reviewRequiredOrders: number };
  dailyRevenue: { date: string; revenue: number; paidOrders: number; tickets: number }[];
  events: EventStatistics[]; eventOptions: AdminEventOption[];
}
export interface AdminPage<T> {
  content: T[]; totalElements: number; totalPages: number; number: number; size: number;
}
export interface AdminAttendee {
  ticketCode: string; holderName: string; buyerName: string; buyerEmail: string; buyerPhone: string | null;
  eventId: number; eventTitle: string; showingId: number; showingStartTime: string; ticketTypeName: string;
  orderCode: string; unitPrice: number | null; status: string; checkedInAt: string | null; paidAt: string | null;
}
export interface AdminOrder {
  id: number; orderCode: string; customerName: string; customerEmail: string; eventId: number | null;
  eventTitle: string | null; showingId: number | null; showingStartTime: string | null; status: string;
  paymentStatus: string | null; paymentMethod: string | null; totalAmount: number; quantity: number;
  createdAt: string; paidAt: string | null; holdExpiresAt: string | null; issuedTickets: number;
}
export type AdminFilters = { from?: string; to?: string; eventId?: number; showingId?: number };
