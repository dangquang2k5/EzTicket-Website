import { MockEvent, MockTicketType, MOCK_EVENTS } from "./mock-events";

export interface AdminOrder {
  id: string;
  orderCode: string;
  eventTitle: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  ticketDetails: {
    tierName: string;
    quantity: number;
    price: number;
  }[];
  totalAmount: number;
  paymentMethod: "VNPAY" | "MOMO" | "VIETQR" | "CREDIT_CARD";
  status: "PAID" | "HOLDING" | "EXPIRED" | "CANCELLED";
  createdAt: string;
}

export const INITIAL_ADMIN_ORDERS: AdminOrder[] = [
  {
    id: "ord-1",
    orderCode: "EZ-ORD-982412",
    eventTitle: "Symphony of the Future: Hòa Nhạc Điện Tử 2026",
    customerName: "Nguyễn Văn An",
    customerEmail: "nguyenvanan@gmail.com",
    customerPhone: "0912345678",
    ticketDetails: [
      { tierName: "VIP Hoàng Gia", quantity: 2, price: 2500000 },
      { tierName: "Standard Tiêu Chuẩn", quantity: 1, price: 1200000 },
    ],
    totalAmount: 6200000,
    paymentMethod: "VNPAY",
    status: "PAID",
    createdAt: "2026-10-19 14:32:10",
  },
  {
    id: "ord-2",
    orderCode: "EZ-ORD-774195",
    eventTitle: "Vietnam Tech Innovators Summit 2026",
    customerName: "Trần Thị Mai",
    customerEmail: "tranmai@techcorp.vn",
    customerPhone: "0988776655",
    ticketDetails: [
      { tierName: "All-Access Pass VIP", quantity: 1, price: 3200000 },
    ],
    totalAmount: 3200000,
    paymentMethod: "VIETQR",
    status: "PAID",
    createdAt: "2026-10-19 15:10:45",
  },
  {
    id: "ord-3",
    orderCode: "EZ-ORD-653201",
    eventTitle: "Symphony of the Future: Hòa Nhạc Điện Tử 2026",
    customerName: "Lê Hoàng Long",
    customerEmail: "longle@gmail.com",
    customerPhone: "0933445566",
    ticketDetails: [
      { tierName: "Economy Tiết Kiệm", quantity: 2, price: 650000 },
    ],
    totalAmount: 1300000,
    paymentMethod: "MOMO",
    status: "HOLDING",
    createdAt: "2026-10-19 17:40:22",
  },
  {
    id: "ord-4",
    orderCode: "EZ-ORD-519823",
    eventTitle: "Danang International Marathon 2026",
    customerName: "Phạm Quốc Tuấn",
    customerEmail: "tuanpq@running.org",
    customerPhone: "0905123456",
    ticketDetails: [
      { tierName: "Bib 42KM Full Marathon", quantity: 1, price: 1600000 },
    ],
    totalAmount: 1600000,
    paymentMethod: "CREDIT_CARD",
    status: "PAID",
    createdAt: "2026-10-19 11:20:00",
  },
  {
    id: "ord-5",
    orderCode: "EZ-ORD-441209",
    eventTitle: "Indie Rock Night Live: Những Kẻ Mộng Mơ",
    customerName: "Vũ Hải Đăng",
    customerEmail: "haidang@yahoo.com",
    customerPhone: "0977112233",
    ticketDetails: [
      { tierName: "VIP Fanzone", quantity: 2, price: 950000 },
    ],
    totalAmount: 1900000,
    paymentMethod: "VNPAY",
    status: "EXPIRED",
    createdAt: "2026-10-19 09:15:30",
  },
  {
    id: "ord-6",
    orderCode: "EZ-ORD-332918",
    eventTitle: "Vở Kịch Kinh Điển: Vũ Điệu Hoàng Gia",
    customerName: "Đỗ Bích Ngọc",
    customerEmail: "ngocdo@gmail.com",
    customerPhone: "0966554433",
    ticketDetails: [
      { tierName: "Hạng Ghế VIP Tầng 1", quantity: 2, price: 1800000 },
    ],
    totalAmount: 3600000,
    paymentMethod: "VIETQR",
    status: "CANCELLED",
    createdAt: "2026-10-18 16:50:12",
  },
];
