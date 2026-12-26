"use client";

import React, { useState, useEffect, useCallback } from "react";
import { type AdminOrder } from "@/data/mock-admin-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Search,
  Filter,
  CheckCircle2,
  Clock,
  XCircle,
  AlertTriangle,
  Download,
  Eye,
  Mail,
  Calendar,
  DollarSign,
  ShoppingBag,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, unwrapEnvelope } from "@/lib/api";
import { normalizePaymentMethod } from "@/lib/payment-labels";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { useClientPagination } from "@/hooks/use-client-pagination";

interface AdminOrderApiDto {
  id: number;
  orderCode: string;
  eventTitle?: string;
  userName?: string;
  userEmail?: string;
  userPhone?: string;
  totalAmount: number;
  paymentMethod?: string;
  paymentStatus?: string;
  paymentRef?: string;
  status: string;
  createdAt?: string;
  items?: Array<{ ticketTypeName?: string; quantity: number; unitPrice: number }>;
}

function mapAdminOrderDto(o: AdminOrderApiDto): AdminOrder {
  return {
    id: String(o.id),
    orderCode: o.orderCode,
    eventTitle: o.eventTitle || o.items?.[0]?.ticketTypeName || "Sự kiện EzTicket",
    customerName: o.userName || (o.userEmail ? o.userEmail.split("@")[0] : "Khách hàng"),
    customerEmail: o.userEmail || "customer@ezticket.vn",
    customerPhone: o.userPhone || "—",
    ticketDetails: (o.items || []).map((i) => ({
      tierName: i.ticketTypeName || "Vé sự kiện",
      quantity: i.quantity,
      price: i.unitPrice,
    })),
    totalAmount: Number(o.totalAmount || 0),
    paymentMethod: normalizePaymentMethod(o.paymentMethod),
    paymentStatus: o.paymentStatus,
    paymentRef: o.paymentRef,
    status: (["PAID", "HOLDING", "EXPIRED", "CANCELLED"].includes(o.status)
      ? o.status
      : "HOLDING") as AdminOrder["status"],
    createdAt: (o.createdAt || "").replace("T", " ").slice(0, 19),
  };
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isResendingEmail, setIsResendingEmail] = useState(false);
  const [isMutatingOrder, setIsMutatingOrder] = useState(false);

  const loadAdminOrders = useCallback(async (notify = false) => {
    try {
      const res = await apiClient<unknown>("/api/admin/orders");
      const list = unwrapEnvelope<AdminOrderApiDto[]>(res.data);
      if (res.ok && Array.isArray(list)) {
        setOrders(list.map(mapAdminOrderDto));
        if (notify) toast.success("Đã đồng bộ danh sách đơn hàng mới nhất");
        return;
      }
      if (notify) toast.error(res.message || "Không thể tải danh sách đơn hàng từ máy chủ");
    } catch {
      if (notify) toast.error("Không thể kết nối máy chủ Backend");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadAdminOrders(false);
  }, [loadAdminOrders]);

  // Filter orders
  const filteredOrders = orders.filter((order) => {
    const q = searchQuery.toLowerCase();
    const matchSearch =
      order.orderCode.toLowerCase().includes(q) ||
      order.customerName.toLowerCase().includes(q) ||
      order.customerEmail.toLowerCase().includes(q) ||
      order.eventTitle.toLowerCase().includes(q) ||
      (order.paymentRef || "").toLowerCase().includes(q);
    const matchStatus =
      statusFilter === "ALL"
        ? true
        : statusFilter === "REVIEW_REQUIRED"
          ? order.paymentStatus === "REVIEW_REQUIRED"
          : order.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const {
    currentPage,
    pageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedOrders,
    setPage,
    setPageSize,
    resetPage,
  } = useClientPagination(filteredOrders);

  // Calculate metrics
  const totalRevenue = orders
    .filter((o) => o.status === "PAID")
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const paidCount = orders.filter((o) => o.status === "PAID").length;
  const holdingCount = orders.filter((o) => o.status === "HOLDING").length;
  const reviewRequiredCount = orders.filter((o) => o.paymentStatus === "REVIEW_REQUIRED").length;
  const expiredCount = orders.filter((o) => o.status === "EXPIRED" || o.status === "CANCELLED").length;

  const handleOpenDetail = (order: AdminOrder) => {
    setSelectedOrder(order);
    setIsDetailOpen(true);
  };

  const applyOrderPatch = (orderId: string, updated: AdminOrder) => {
    setOrders((prev) => prev.map((o) => (o.id === orderId ? updated : o)));
    setSelectedOrder((prev) => (prev && prev.id === orderId ? updated : prev));
  };

  const syncSingleOrderFromServer = async (numId: number, fallbackPatch: Partial<AdminOrder>) => {
    const detailRes = await apiClient<unknown>(`/api/orders/${numId}`);
    const detailDto = unwrapEnvelope<AdminOrderApiDto>(detailRes.data);
    if (detailRes.ok && detailDto?.id) {
      applyOrderPatch(String(numId), mapAdminOrderDto(detailDto));
      return;
    }
    const orderId = String(numId);
    setOrders((prev) => prev.map((o) => (o.id === orderId ? { ...o, ...fallbackPatch } : o)));
    setSelectedOrder((prev) =>
      prev && prev.id === orderId ? { ...prev, ...fallbackPatch } : prev
    );
  };

  const handleCancelOrder = async (orderId: string) => {
    if (isMutatingOrder) return;
    const numId = Number(orderId);
    if (!Number.isSafeInteger(numId) || numId <= 0) {
      toast.error("Mã đơn hàng không hợp lệ.");
      return;
    }
    setIsMutatingOrder(true);
    try {
      const res = await apiClient<unknown>(`/api/admin/orders/${numId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Admin hủy đơn giữ chỗ" }),
      });
      if (!res.ok) {
        toast.error(res.message || "Không thể hủy đơn giữ chỗ này.");
        return;
      }
      const canceledDto = unwrapEnvelope<AdminOrderApiDto>(res.data);
      if (canceledDto?.id) {
        applyOrderPatch(orderId, mapAdminOrderDto(canceledDto));
      } else {
        await syncSingleOrderFromServer(numId, {
          status: "CANCELLED",
          paymentStatus: "FAILED",
        });
      }
      toast.success(`Đã cập nhật trạng thái đơn sang: ${getStatusLabel("CANCELLED")}`);
    } finally {
      setIsMutatingOrder(false);
    }
  };

  const getStatusBadge = (status: AdminOrder["status"], paymentStatus?: string) => {
    if (paymentStatus === "REVIEW_REQUIRED") {
      return (
        <Badge className="bg-orange-500/15 text-orange-700 dark:text-orange-300 border border-orange-500/30 gap-1 font-semibold text-xs">
          <AlertTriangle className="h-3 w-3" /> Chờ đối soát / Hoàn tiền
        </Badge>
      );
    }
    switch (status) {
      case "PAID":
        return (
          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 gap-1 font-semibold text-xs">
            <CheckCircle2 className="h-3 w-3" /> Đã thanh toán
          </Badge>
        );
      case "HOLDING":
        return (
          <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30 gap-1 font-semibold text-xs">
            <Clock className="h-3 w-3 animate-spin" /> Đang giữ chỗ
          </Badge>
        );
      case "EXPIRED":
        return (
          <Badge className="bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-500/30 gap-1 font-semibold text-xs">
            <AlertTriangle className="h-3 w-3" /> Hết hạn giữ vé
          </Badge>
        );
      case "CANCELLED":
        return (
          <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 gap-1 font-semibold text-xs">
            <XCircle className="h-3 w-3" /> Đã hủy đơn
          </Badge>
        );
      default:
        return null;
    }
  };

  const getStatusLabel = (status: AdminOrder["status"]) => {
    switch (status) {
      case "PAID":
        return "Đã thanh toán (PAID)";
      case "HOLDING":
        return "Đang giữ chỗ (HOLDING)";
      case "EXPIRED":
        return "Hết hạn (EXPIRED)";
      case "CANCELLED":
        return "Đã hủy (CANCELLED)";
      default:
        return status;
    }
  };

  const getPaymentMethodBadge = (method: AdminOrder["paymentMethod"]) => {
    switch (method) {
      case "DIRECT":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-blue-500/10 text-blue-600 border border-blue-500/20">
            DIRECT PAY
          </span>
        );
      case "MOMO":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-pink-500/10 text-pink-600 border border-pink-500/20">
            MoMo
          </span>
        );
      case "VIETQR":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
            VietQR Pro
          </span>
        );
      case "CREDIT_CARD":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-500/10 text-indigo-600 border border-indigo-500/20">
            Thẻ Visa/Master
          </span>
        );
      case "VNPAY":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-sky-500/10 text-sky-600 border border-sky-500/20">
            VNPay
          </span>
        );
      case "PAYOS":
        return (
          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-500/10 text-emerald-700 border border-emerald-500/20">
            PayOS VietQR
          </span>
        );
    }
  };

  const handleExportCSV = () => {
    const esc = (val: unknown) => `"${String(val ?? "").replace(/"/g, '""')}"`;
    const rows = [
      [
        "Mã đơn",
        "Khách hàng",
        "Email",
        "Số điện thoại",
        "Sự kiện",
        "Tổng tiền",
        "Cổng thanh toán",
        "Mã giao dịch",
        "Trạng thái đơn",
        "Trạng thái thanh toán",
        "Thời gian",
      ]
        .map(esc)
        .join(","),
      ...filteredOrders.map((o) =>
        [
          o.orderCode,
          o.customerName,
          o.customerEmail,
          o.customerPhone,
          o.eventTitle,
          o.totalAmount,
          o.paymentMethod,
          o.paymentRef || "",
          o.status,
          o.paymentStatus || "",
          o.createdAt,
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + rows.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `EzTicket_Orders_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success(`Đã xuất ${filteredOrders.length} đơn hàng đang hiển thị sang file CSV!`);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">Quản lý Đơn hàng &amp; Giao dịch</h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Theo dõi phiên giữ chỗ, đối soát thanh toán và phát hành vé điện tử
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              const res = await apiClient<unknown>("/api/admin/orders/expire-holding", {
                method: "POST",
              });
              if (res.ok) {
                const payload = unwrapEnvelope<{ expiredCount?: number }>(res.data);
                toast.success(
                  `Đã quét và giải phóng ${payload?.expiredCount ?? 0} đơn giữ chỗ quá hạn`
                );
                await loadAdminOrders(false);
                return;
              }
              toast.error(res.message || "Không thể quét giải phóng đơn giữ chỗ quá hạn");
            }}
            className="gap-1.5 text-xs border-border text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl cursor-pointer"
          >
            <XCircle className="h-3.5 w-3.5" /> Giải phóng giữ chỗ quá hạn
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="gap-2 text-xs border-border rounded-xl cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Xuất CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void loadAdminOrders(true)}
            className="gap-1.5 text-xs border-border rounded-xl cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Làm mới
          </Button>
        </div>
      </div>

      {/* Metrics Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-border bg-card shadow-xs rounded-2xl">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-medium text-muted-foreground">Tổng doanh thu thực thu</p>
              <div className="p-1.5 rounded-lg bg-[#D1FAE5] text-[#065F46]">
                <DollarSign className="h-4 w-4" />
              </div>
            </div>
            <p className="text-xl font-extrabold font-mono text-foreground">
              {totalRevenue.toLocaleString("vi-VN")} ₫
            </p>
            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 mt-1 font-medium">
              <CheckCircle2 className="h-3 w-3" /> {paidCount} đơn đã thanh toán
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-xs rounded-2xl">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-medium text-muted-foreground">Tổng đơn hàng</p>
              <div className="p-1.5 rounded-lg bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400">
                <ShoppingBag className="h-4 w-4" />
              </div>
            </div>
            <p className="text-xl font-extrabold font-mono text-foreground">{orders.length} Đơn</p>
            <p className="text-[11px] text-muted-foreground mt-1">Toàn bộ giao dịch trên hệ thống</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-xs rounded-2xl">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-medium text-muted-foreground">Đang giữ chỗ</p>
              <div className="p-1.5 rounded-lg bg-[#FEF3C7] text-[#92400E]">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <p className="text-xl font-extrabold font-mono text-foreground">{holdingCount} Đơn</p>
            <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
              Trong phiên đếm ngược 10 phút
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-xs rounded-2xl">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-medium text-muted-foreground">Hết hạn / Đã hủy</p>
              <div className="p-1.5 rounded-lg bg-[#FEE2E2] text-[#991B1B]">
                <XCircle className="h-4 w-4" />
              </div>
            </div>
            <p className="text-xl font-extrabold font-mono text-foreground">{expiredCount} Đơn</p>
            <p className="text-[11px] text-muted-foreground mt-1">Vé tự động hoàn trả về kho</p>
          </CardContent>
        </Card>
      </div>

      <p role="status" className="text-xs text-muted-foreground">{totalItems} đơn hàng phù hợp</p>
      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Tìm theo mã đơn (EZ-ORD-...), tên người mua, email, sự kiện..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              resetPage();
            }}
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="h-4 w-4 text-muted-foreground hidden sm:block" />
          <NativeSelect
            aria-label="Lọc theo trạng thái thanh toán"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              resetPage();
            }}
            wrapperClassName="w-full sm:w-56"
            className="rounded-lg"
          >
            <option value="ALL">Tất cả trạng thái ({orders.length})</option>
            <option value="PAID">Đã thanh toán (PAID)</option>
            <option value="HOLDING">Đang giữ chỗ (HOLDING)</option>
            <option value="REVIEW_REQUIRED">
              Chờ đối soát / Hoàn tiền ({reviewRequiredCount})
            </option>
            <option value="EXPIRED">Hết hạn giữ vé (EXPIRED)</option>
            <option value="CANCELLED">Đã hủy đơn (CANCELLED)</option>
          </NativeSelect>
        </div>
      </div>

      {/* Orders List (Mobile cards) + Table (Desktop) */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm">
        <div className="md:hidden divide-y divide-border">
          {paginatedOrders.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              Không tìm thấy đơn hàng nào phù hợp với bộ lọc tìm kiếm.
            </div>
          ) : (
            paginatedOrders.map((order) => {
              const totalTickets = order.ticketDetails.reduce((s, t) => s + t.quantity, 0);
              return (
                <div key={`m-${order.id}`} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-foreground text-xs">{order.orderCode}</p>
                      <p className="text-[11px] text-muted-foreground mt-0.5">{order.createdAt}</p>
                    </div>
                    {getStatusBadge(order.status, order.paymentStatus)}
                  </div>

                  <div>
                    <p className="font-semibold text-foreground text-xs line-clamp-2">{order.eventTitle}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                      {order.customerName} · {order.customerEmail}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {getPaymentMethodBadge(order.paymentMethod)}
                    {order.ticketDetails.map((t, idx) => (
                      <span
                        key={idx}
                        className="px-1.5 py-0.5 rounded bg-muted text-[10px] text-muted-foreground font-medium"
                      >
                        {t.tierName} x{t.quantity}
                      </span>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-border/60">
                    <div>
                      <span className="font-mono font-bold text-foreground text-sm">
                        {order.totalAmount.toLocaleString("vi-VN")} ₫
                      </span>
                      <span className="text-[11px] text-muted-foreground ml-1.5">
                        ({totalTickets} vé)
                      </span>
                    </div>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenDetail(order)}
                      className="h-8 gap-1.5 text-xs text-primary border-primary/25 rounded-lg"
                    >
                      <Eye className="h-3.5 w-3.5" /> Chi tiết
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
              <tr>
                <th className="p-3.5">Mã đơn & Thời gian</th>
                <th className="p-3.5">Thông tin người mua</th>
                <th className="p-3.5">Sự kiện & Hạng vé</th>
                <th className="p-3.5">Cổng thanh toán</th>
                <th className="p-3.5">Tổng tiền</th>
                <th className="p-3.5">Trạng thái</th>
                <th className="p-3.5 text-right">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginatedOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-muted-foreground">
                    Không tìm thấy đơn hàng nào phù hợp với bộ lọc tìm kiếm.
                  </td>
                </tr>
              ) : (
                paginatedOrders.map((order) => {
                  const totalTickets = order.ticketDetails.reduce(
                    (s, t) => s + t.quantity,
                    0
                  );
                  return (
                    <tr key={order.id} className="hover:bg-muted/30 transition-colors">
                      {/* Order Code & Time */}
                      <td className="p-3.5">
                        <p className="font-mono font-bold text-foreground text-xs">
                          {order.orderCode}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          {order.createdAt}
                        </p>
                      </td>

                      {/* Buyer Details */}
                      <td className="p-3.5">
                        <p className="font-bold text-foreground text-xs">{order.customerName}</p>
                        <p className="text-[11px] text-muted-foreground">{order.customerEmail}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          {order.customerPhone}
                        </p>
                      </td>

                      {/* Event & Ticket Details */}
                      <td className="p-3.5">
                        <p className="font-semibold text-foreground text-xs truncate max-w-xs">
                          {order.eventTitle}
                        </p>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {order.ticketDetails.map((t, idx) => (
                            <span
                              key={idx}
                              className="px-1.5 py-0.5 rounded bg-muted text-[10px] text-muted-foreground font-medium"
                            >
                              {t.tierName} x{t.quantity}
                            </span>
                          ))}
                        </div>
                      </td>

                      {/* Payment Method */}
                      <td className="p-3.5 space-y-1">
                        <div>{getPaymentMethodBadge(order.paymentMethod)}</div>
                        {order.paymentRef && (
                          <p className="text-[10px] font-mono text-muted-foreground truncate max-w-[140px]">
                            {order.paymentRef}
                          </p>
                        )}
                      </td>

                      {/* Total Amount */}
                      <td className="p-3.5">
                        <span className="font-mono font-bold text-foreground text-xs">
                          {order.totalAmount.toLocaleString("vi-VN")} ₫
                        </span>
                        <p className="text-[10px] text-muted-foreground">
                          ({totalTickets} vé)
                        </p>
                      </td>

                      {/* Status Badge */}
                      <td className="p-3.5">
                        {getStatusBadge(order.status, order.paymentStatus)}
                      </td>

                      {/* Action */}
                      <td className="p-3.5 text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenDetail(order)}
                          className="h-8 gap-1.5 text-xs text-primary hover:text-primary"
                        >
                          <Eye className="h-3.5 w-3.5" /> Xem
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <AdminPagination
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={totalItems}
          totalPages={totalPages}
          itemLabel="đơn hàng"
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* ORDER DETAIL DIALOG */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-primary" />
                Chi tiết Đơn hàng #{selectedOrder?.orderCode}
              </span>
              {selectedOrder &&
                getStatusBadge(selectedOrder.status, selectedOrder.paymentStatus)}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Mã giao dịch điện tử và thông tin đối soát vé của khách hàng
            </DialogDescription>
          </DialogHeader>

          {selectedOrder && (
            <div className="space-y-4 py-2 text-xs">
              {selectedOrder.paymentStatus === "REVIEW_REQUIRED" && (
                <div className="p-3 rounded-xl border border-orange-500/40 bg-orange-500/10 text-orange-800 dark:text-orange-200 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Cần đối soát &amp; hoàn tiền cho khách hàng (REVIEW_REQUIRED)
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    Giao dịch phát sinh sau khi phiên giữ chỗ hết hạn nên hệ thống không phát hành vé để tránh bán vượt. Vui lòng đối chiếu mã tham chiếu{" "}
                    <span className="font-mono font-bold">
                      {selectedOrder.paymentRef || selectedOrder.orderCode}
                    </span>{" "}
                    để hoàn tiền cho khách.
                  </p>
                </div>
              )}

              {/* Event Information */}
              <div className="p-3 rounded-xl border border-border bg-muted/30 space-y-1">
                <p className="font-bold text-foreground text-sm">{selectedOrder.eventTitle}</p>
                <div className="flex flex-wrap items-center gap-3 text-muted-foreground text-xs">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-primary" /> Ngày đặt: {selectedOrder.createdAt}
                  </span>
                  <span>•</span>
                  <span>Cổng: {selectedOrder.paymentMethod}</span>
                  {selectedOrder.paymentRef && (
                    <>
                      <span>•</span>
                      <span className="font-mono">Mã GD: {selectedOrder.paymentRef}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Customer Info */}
              <div className="grid grid-cols-2 gap-3 p-3 rounded-xl border border-border bg-card">
                <div>
                  <p className="text-muted-foreground text-[11px]">Họ tên khách hàng</p>
                  <p className="font-bold text-foreground mt-0.5">{selectedOrder.customerName}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-[11px]">Số điện thoại</p>
                  <p className="font-mono font-medium text-foreground mt-0.5">
                    {selectedOrder.customerPhone}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-muted-foreground text-[11px]">Địa chỉ email nhận vé</p>
                  <p className="font-medium text-foreground mt-0.5">{selectedOrder.customerEmail}</p>
                </div>
              </div>

              {/* Ticket Breakdown */}
              <div className="space-y-2">
                <p className="font-bold text-foreground text-xs uppercase tracking-wider text-muted-foreground">
                  Chi tiết hạng vé đã mua
                </p>
                <div className="border border-border rounded-xl divide-y divide-border overflow-hidden">
                  {selectedOrder.ticketDetails.map((tier, idx) => (
                    <div key={idx} className="p-3 flex items-center justify-between bg-card">
                      <div>
                        <p className="font-bold text-foreground">{tier.tierName}</p>
                        <p className="text-muted-foreground text-[11px]">
                          Đơn giá: {tier.price.toLocaleString("vi-VN")} ₫
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono font-semibold text-foreground">
                          x{tier.quantity} vé
                        </p>
                        <p className="font-mono font-bold text-primary">
                          {(tier.price * tier.quantity).toLocaleString("vi-VN")} ₫
                        </p>
                      </div>
                    </div>
                  ))}
                  <div className="p-3 bg-muted/40 flex items-center justify-between font-bold">
                    <span>Tổng tiền thanh toán</span>
                    <span className="text-base text-primary font-mono">
                      {selectedOrder.totalAmount.toLocaleString("vi-VN")} ₫
                    </span>
                  </div>
                </div>
              </div>

              {/* Admin Actions: Logical Order Operations */}
              {selectedOrder.status === "HOLDING" && (
                <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-2.5">
                  <p className="font-bold text-foreground text-xs flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                    Nghiệp vụ xử lý đơn giữ chỗ
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="sm"
                      variant="default"
                      disabled={isMutatingOrder}
                      onClick={async () => {
                        if (isMutatingOrder) return;
                        const numId = Number(selectedOrder.id);
                        if (!Number.isSafeInteger(numId) || numId <= 0) {
                          toast.error("Mã đơn hàng không hợp lệ.");
                          return;
                        }
                        setIsMutatingOrder(true);
                        try {
                          const res = await apiClient<unknown>(
                            `/api/payments/orders/${numId}/checkout?method=ADMIN_CONFIRM`,
                            { method: "POST" }
                          );
                          if (!res.ok) {
                            toast.error(res.message || "Đối soát thanh toán thất bại.");
                            return;
                          }
                          const statusDto = unwrapEnvelope<{
                            orderStatus?: string;
                            paymentStatus?: string;
                            message?: string;
                          }>(res.data);
                          if (
                            statusDto?.orderStatus === "EXPIRED" ||
                            statusDto?.paymentStatus === "REVIEW_REQUIRED"
                          ) {
                            await syncSingleOrderFromServer(numId, {
                              status: "EXPIRED",
                              paymentStatus: statusDto?.paymentStatus || "REVIEW_REQUIRED",
                              paymentMethod: "DIRECT",
                            });
                            toast.warning(
                              statusDto?.message ||
                                "Đơn đã hết hạn giữ chỗ, chuyển sang chờ đối soát hoàn tiền (không phát hành vé)."
                            );
                            return;
                          }
                          await syncSingleOrderFromServer(numId, {
                            status: "PAID",
                            paymentStatus: statusDto?.paymentStatus || "SUCCEEDED",
                            paymentMethod: "DIRECT",
                          });
                          toast.success(
                            statusDto?.message ||
                              `Đã đối soát thanh toán đơn sang: ${getStatusLabel("PAID")}`
                          );
                        } finally {
                          setIsMutatingOrder(false);
                        }
                      }}
                      className="h-8 text-xs gap-1 bg-[#0F766E] hover:bg-[#115E59] text-white cursor-pointer"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Đối soát Đã thanh toán
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isMutatingOrder}
                      onClick={() => void handleCancelOrder(selectedOrder.id)}
                      className="h-8 text-xs gap-1 text-destructive hover:text-destructive cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Hủy giữ chỗ &amp; hoàn kho
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="border-t border-border pt-3">
            {selectedOrder?.status === "PAID" && (
              <Button
                variant="outline"
                size="sm"
                disabled={isResendingEmail}
                onClick={async () => {
                  if (!selectedOrder) return;
                  const numId = Number(selectedOrder.id);
                  if (Number.isNaN(numId)) {
                    toast.error("Mã đơn hàng không hợp lệ để gửi lại email.");
                    return;
                  }
                  setIsResendingEmail(true);
                  try {
                    const res = await apiClient<unknown>(
                      `/api/admin/orders/${numId}/resend-email`,
                      {
                        method: "POST",
                        body: JSON.stringify({ email: selectedOrder.customerEmail }),
                      }
                    );
                    if (!res.ok) {
                      toast.error(res.message || "Không thể gửi lại email vé điện tử.");
                      return;
                    }
                    toast.success(
                      res.message ||
                        `Đã gửi lại email xác nhận và vé QR tới ${selectedOrder.customerEmail}`
                    );
                  } finally {
                    setIsResendingEmail(false);
                  }
                }}
                className="gap-1.5 text-xs cursor-pointer"
              >
                <Mail className="h-3.5 w-3.5" />
                {isResendingEmail ? "Đang gửi lại…" : "Gửi lại Email vé"}
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => setIsDetailOpen(false)}
              className="text-xs"
            >
              Đóng cửa sổ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
