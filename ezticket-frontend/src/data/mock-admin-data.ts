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
  paymentMethod: "DIRECT" | "MOMO" | "VIETQR" | "CREDIT_CARD" | "VNPAY" | "PAYOS";
  paymentStatus?: string;
  paymentRef?: string;
  status: "PAID" | "HOLDING" | "EXPIRED" | "CANCELLED";
  createdAt: string;
}
