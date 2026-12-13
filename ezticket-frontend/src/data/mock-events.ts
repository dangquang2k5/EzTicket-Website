export interface MockTicketType {
  id: number;
  name: string;
  price: number;
  totalQuantity: number;
  soldQuantity: number;
  maxPerOrder: number;
  status: "OPEN" | "SOLD_OUT" | "CLOSED";
  benefits: string[];
  color: string;
  zone: string;
}

export interface MockEvent {
  id: number;
  title: string;
  slug: string;
  category: {
    id: number;
    name: string;
    slug: string;
  };
  description: string;
  longDescription: string;
  bannerUrl: string;
  venue: string;
  city: "Hà Nội" | "TP. Hồ Chí Minh" | "Đà Nẵng" | "Cần Thơ";
  startTime: string;
  endTime: string;
  status: "OPEN" | "SOLD_OUT" | "CLOSED" | "ENDED" | "DRAFT";
  minPrice: number;
  maxPrice: number;
  ticketTypes: MockTicketType[];
  organizer: {
    name: string;
    avatar: string;
    contact: string;
  };
}
