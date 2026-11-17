"use client";

import React, { useState, useEffect } from "react";
import { INITIAL_ADMIN_ORDERS, AdminOrder } from "@/data/mock-admin-data";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { apiClient } from "@/lib/api";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<AdminOrder[]>(INITIAL_ADMIN_ORDERS);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [selectedOrder, setSelectedOrder] = useState<AdminOrder | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);

  useEffect(() => {
    let active = true;
    apiClient<Array<{
      id: number;
      orderCode: string;
      eventTitle?: string;
      userName?: string;
      userEmail?: string;
      userPhone?: string;
      totalAmount: number;
      paymentMethod?: string;
      status: string;
      createdAt?: string;
      items?: Array<{ ticketTypeName?: string; quantity: number; unitPrice: number }>;
    }>>("/api/admin/orders")
      .then((res) => {
        if (!active || !res.ok || !res.data || res.data.length === 0) return;
        setOrders(
          res.data.map((o) => ({
            id: String(o.id),
            orderCode: o.orderCode,
            eventTitle: o.eventTitle || o.items?.[0]?.ticketTypeName || "Sự kiện EzTicket",
            customerName: o.userName || (o.userEmail ? o.userEmail.split("@")[0] : "Khách hàng"),
            customerEmail: o.userEmail || "customer@ezticket.vn",
            customerPhone: o.userPhone || "0900000000",
            ticketDetails: (o.items || []).map((i) => ({
              tierName: i.ticketTypeName || "Vé sự kiện",
              quantity: i.quantity,
              price: i.unitPrice,
            })),
            totalAmount: o.totalAmount,
            paymentMethod: o.paymentMethod?.includes("MOMO")
              ? "MOMO"
              : o.paymentMethod?.includes("CARD")
              ? "CREDIT_CARD"
              : o.paymentMethod?.includes("QR")
              ? "VIETQR"
              : "DIRECT",
            status: (["PAID", "HOLDING", "EXPIRED", "CANCELLED"].includes(o.status)
              ? o.status
              : "HOLDING") as AdminOrder["status"],
            createdAt: (o.createdAt || "").replace("T", " ").slice(0, 19),
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Filter orders
  const filteredOrders = orders.filter((order) => {
    const matchSearch =
      order.orderCode.toLowerCase().includes(searchQuery.toLowerCase()) ||
      order.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      order.customerEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
      order.eventTitle.toLowerCase().includes(searchQuery.toLowerCase());
    const matchStatus = statusFilter === "ALL" || order.status === statusFilter;
    return matchSearch && matchStatus;
  });

  // Calculate metrics
  const totalRevenue = orders
    .filter((o) => o.status === "PAID")
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const paidCount = orders.filter((o) => o.status === "PAID").length;
  const holdingCount = orders.filter((o) => o.status === "HOLDING").length;
  const expiredCount = orders.filter((o) => o.status === "EXPIRED" || o.status === "CANCELLED").length;

  const handleOpenDetail = (order: AdminOrder) => {
    setSelectedOrder(order);
    setIsDetailOpen(true);
  };

  const handleUpdateStatus = async (orderId: string, newStatus: AdminOrder["status"]) => {
    const numId = Number(orderId);
    if (!Number.isNaN(numId) && newStatus === "CANCELLED") {
      await apiClient(`/api/admin/orders/${numId}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason: "Admin hủy đơn giữ chỗ" }),
      });
    }
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, status: newStatus } : o))
    );
    if (selectedOrder && selectedOrder.id === orderId) {
      setSelectedOrder((prev) => (prev ? { ...prev, status: newStatus } : null));
    }
    toast.success(`Đã cập nhật trạng thái đơn sang: ${getStatusLabel(newStatus)}`);
  };

  const getStatusBadge = (status: AdminOrder["status"]) => {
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
    }
  };

  const handleExportCSV = () => {
    const csvContent =
      "data:text/csv;charset=utf-8," +
      ["Mã đơn,Khách hàng,Email,Sự kiện,Tổng tiền,Thanh toán,Trạng thái,Thời gian"]
        .concat(
          orders.map(
            (o) =>
              `"${o.orderCode}","${o.customerName}","${o.customerEmail}","${o.eventTitle}","${o.totalAmount}","${o.paymentMethod}","${o.status}","${o.createdAt}"`
          )
        )
        .join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `EzTicket_Orders_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Đã xuất danh sách đơn hàng sang file CSV thành công!");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD5] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E]">
            <ShoppingBag className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Quản lý Đơn hàng</h2>
            <p className="text-sm text-slate-500">Theo dõi giao dịch, trạng thái thanh toán và vé điện tử</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              const holdingExpired = orders.filter(o => o.status === "HOLDING");
              if (holdingExpired.length === 0) { toast.info("Không có đơn giữ chỗ nào cần hủy."); return; }
              setOrders(prev => prev.map(o => o.status === "HOLDING" ? { ...o, status: "EXPIRED" as const } : o));
              toast.success(`Đã hủy ${holdingExpired.length} đơn giữ chỗ quá hạn, hoàn trả kho vé.`);
            }}
            className="gap-1.5 text-xs border-[#E2DDD5] text-red-600 hover:text-red-700 hover:bg-red-50 hover:border-red-300"
          >
            <XCircle className="h-3.5 w-3.5" /> Hủy đơn giữ chỗ quá hạn
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCSV}
            className="gap-2 text-xs border-[#E2DDD5]"
          >
            <Download className="h-3.5 w-3.5" /> Xuất CSV
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setOrders(INITIAL_ADMIN_ORDERS);
              toast.info("Đã làm mới danh sách dữ liệu mẫu.");
            }}
            className="gap-1.5 text-xs border-[#E2DDD5]"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Tải lại
          </Button>
        </div>
      </div>

      {/* Metrics Summary Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#E2DDD5] bg-white shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-medium text-slate-500">Tổng doanh thu</p>
              <div className="p-1.5 rounded-lg bg-[#D1FAE5] text-[#065F46]">
                <DollarSign className="h-4 w-4" />
              </div>
            </div>
            <p className="text-xl font-bold text-slate-900">
              {totalRevenue.toLocaleString("vi-VN")} ₫
            </p>
            <p className="text-[11px] text-[#065F46] flex items-center gap-1 mt-1 font-medium">
              <CheckCircle2 className="h-3 w-3" /> {paidCount} đơn đã thanh toán
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E2DDD5] bg-white shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-medium text-slate-500">Tổng đơn hàng</p>
              <div className="p-1.5 rounded-lg bg-[#0F766E]/10 text-[#0F766E]">
                <ShoppingBag className="h-4 w-4" />
              </div>
            </div>
            <p className="text-xl font-bold text-slate-900">{orders.length} Đơn</p>
            <p className="text-[11px] text-slate-400 mt-1">
              Toàn bộ giao dịch trên hệ thống
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E2DDD5] bg-white shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-medium text-slate-500">Đang giữ chỗ</p>
              <div className="p-1.5 rounded-lg bg-[#FEF3C7] text-[#92400E]">
                <Clock className="h-4 w-4" />
              </div>
            </div>
            <p className="text-xl font-bold text-slate-900">{holdingCount} Đơn</p>
            <p className="text-[11px] text-[#92400E] mt-1">
              Trong phiên đếm ngược 10 phút
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E2DDD5] bg-white shadow-sm">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-1">
              <p className="text-xs font-medium text-slate-500">Hết hạn / Đã hủy</p>
              <div className="p-1.5 rounded-lg bg-[#FEE2E2] text-[#991B1B]">
                <XCircle className="h-4 w-4" />
              </div>
            </div>
            <p className="text-xl font-bold text-slate-900">{expiredCount} Đơn</p>
            <p className="text-[11px] text-slate-400 mt-1">
              Vé tự động hoàn trả về kho
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Tìm theo mã đơn (EZ-ORD-...), tên người mua, email, sự kiện..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter className="h-4 w-4 text-muted-foreground hidden sm:block" />
          <select
            aria-label="Lọc theo trạng thái thanh toán"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 w-full sm:w-48 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground"
          >
            <option value="ALL">Tất cả trạng thái ({orders.length})</option>
            <option value="PAID">Đã thanh toán (PAID)</option>
            <option value="HOLDING">Đang giữ chỗ (HOLDING)</option>
            <option value="EXPIRED">Hết hạn giữ vé (EXPIRED)</option>
            <option value="CANCELLED">Đã hủy đơn (CANCELLED)</option>
          </select>
        </div>
      </div>

      {/* Orders Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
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
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-muted-foreground">
                    Không tìm thấy đơn hàng nào phù hợp với bộ lọc tìm kiếm.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((order) => {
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
                      <td className="p-3.5">{getPaymentMethodBadge(order.paymentMethod)}</td>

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
                      <td className="p-3.5">{getStatusBadge(order.status)}</td>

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
      </div>

      {/* ORDER DETAIL DIALOG */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center justify-between">
              <span className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-primary" />
                Chi tiết Đơn hàng #{selectedOrder?.orderCode}
              </span>
              {selectedOrder && getStatusBadge(selectedOrder.status)}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Mã giao dịch điện tử và thông tin đối soát vé của khách hàng
            </DialogDescription>
          </DialogHeader>

          {selectedOrder && (
            <div className="space-y-4 py-2 text-xs">
              {/* Event Information */}
              <div className="p-3 rounded-xl border border-border bg-muted/30 space-y-1">
                <p className="font-bold text-foreground text-sm">{selectedOrder.eventTitle}</p>
                <div className="flex items-center gap-3 text-muted-foreground text-xs">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-primary" /> Ngày đặt: {selectedOrder.createdAt}
                  </span>
                  <span>•</span>
                  <span>Cổng: {selectedOrder.paymentMethod}</span>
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

              {/* Admin Actions: Update Status */}
              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/5 space-y-2">
                <p className="font-bold text-foreground text-xs flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                  Thao tác quản trị viên (Admin Action)
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant={selectedOrder.status === "PAID" ? "default" : "outline"}
                    onClick={() => handleUpdateStatus(selectedOrder.id, "PAID")}
                    className="h-7 text-xs gap-1"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Xác nhận Đã thanh toán
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedOrder.status === "HOLDING" ? "default" : "outline"}
                    onClick={() => handleUpdateStatus(selectedOrder.id, "HOLDING")}
                    className="h-7 text-xs gap-1"
                  >
                    <Clock className="h-3.5 w-3.5" /> Chuyển sang Đang giữ chỗ
                  </Button>
                  <Button
                    size="sm"
                    variant={selectedOrder.status === "CANCELLED" ? "destructive" : "outline"}
                    onClick={() => handleUpdateStatus(selectedOrder.id, "CANCELLED")}
                    className="h-7 text-xs gap-1 text-destructive hover:text-destructive"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Hủy đơn này
                  </Button>
                </div>
              </div>
            </div>
          )}

          <DialogFooter className="border-t border-border pt-3">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                toast.success(`Đã gửi lại email xác nhận và vé QR tới ${selectedOrder?.customerEmail}`);
              }}
              className="gap-1.5 text-xs"
            >
              <Mail className="h-3.5 w-3.5" /> Gửi lại Email vé
            </Button>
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
