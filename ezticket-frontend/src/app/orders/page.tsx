"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Navbar } from "@/components/navbar";
import { Footer } from "@/components/footer";
import { UserProfileSidebar } from "@/components/user-profile-sidebar";
import { Button } from "@/components/ui/button";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { useAuth } from "@/context/auth-context";
import { api } from "@/lib/api";
import { formatPaymentMethodLabel } from "@/lib/payment-labels";
import {
  ShoppingBag,
  Ticket,
  Clock,
  ChevronDown,
  ChevronUp,
  XCircle,
  Calendar,
  CreditCard,
} from "lucide-react";
import { toast } from "sonner";

interface OrderItem {
  id?: number;
  ticketTypeId: number;
  ticketTypeName?: string;
  quantity: number;
  unitPrice: number;
  subtotal: number;
}

interface OrderRecord {
  id: number;
  orderCode: string;
  eventTitle?: string;
  eventSlug?: string;
  venue?: string;
  eventName?: string;
  eventTime?: string;
  totalAmount: number;
  paymentMethod?: string;
  paymentStatus?: string;
  orderStatus?: string;
  status?: string;
  createdAt: string;
  holdExpiresAt?: string;
  paymentRef?: string;
  transactionRef?: string;
  paidAt?: string;
  items?: OrderItem[];
}

interface OrderPage {
  content: OrderRecord[];
  totalElements?: number;
  totalPages?: number;
}

export default function MyOrdersPage() {
  const auth = useAuth();
  const [filter, setFilter] = useState("ALL");
  const [page, setPage] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    orders: OrderRecord[];
    totalPages: number;
    totalElements: number;
  }>({ key: "", orders: [], totalPages: 1, totalElements: 0 });
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>({});
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const filterTabs = [
    { label: "Tất cả", value: "ALL" },
    { label: "Đang giữ chỗ", value: "HOLDING" },
    { label: "Đã thanh toán", value: "PAID" },
    { label: "Đã hủy", value: "CANCELLED" },
    { label: "Hết hạn", value: "EXPIRED" },
  ];

  const queryKey = auth.isAuthenticated
    ? `${auth.user?.email ?? ""}:${filter}:${page}:${refreshTick}`
    : "anon";
  const loading = auth.isAuthenticated && result.key !== queryKey;
  const orders = auth.isAuthenticated ? result.orders : [];
  const totalPages = result.totalPages;
  const totalElements = result.totalElements;

  useEffect(() => {
    if (!auth.isAuthenticated) return;
    let active = true;
    const statusQuery = filter !== "ALL" ? `&status=${encodeURIComponent(filter)}` : "";
    api
      .get<OrderPage>(`/orders/my?page=${page}&size=10&sort=createdAt,desc${statusQuery}`)
      .then((res) => {
        if (!active) return;
        const content = res?.content ?? [];
        setResult({
          key: queryKey,
          orders: content,
          totalPages: Math.max(1, res?.totalPages ?? 1),
          totalElements: res?.totalElements ?? content.length,
        });
      })
      .catch(() => {
        if (!active) return;
        setResult({ key: queryKey, orders: [], totalPages: 1, totalElements: 0 });
      });
    return () => {
      active = false;
    };
  }, [auth.isAuthenticated, filter, page, queryKey]);

  const handleCancelOrder = async (order: OrderRecord) => {
    if (!confirm(`Hủy đơn giữ chỗ ${order.orderCode} và hoàn trả vé về kho?`)) return;
    setCancellingId(order.id);
    try {
      await api.post(`/orders/${order.id}/cancel`, { reason: "Khách hàng chủ động hủy đơn" });
      toast.success(`Đã hủy đơn giữ chỗ ${order.orderCode}`);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể hủy đơn hàng này");
    } finally {
      setCancellingId(null);
    }
  };

  const toggleExpand = (orderCode: string) => {
    setExpandedOrders((prev) => ({ ...prev, [orderCode]: !prev[orderCode] }));
  };

  const filteredOrders = orders.filter((order) => {
    if (filter === "ALL") return true;
    const st = order.orderStatus || order.status;
    return st === filter;
  });

  const getStatusBadge = (status: string, paymentStatus?: string) => {
    if (paymentStatus === "REVIEW_REQUIRED") {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-300/60">
          <Clock className="h-3 w-3" /> Chờ đối soát / Hoàn tiền
        </span>
      );
    }
    switch (status) {
      case "PAID":
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#D1FAE5] text-[#065F46]">
            Đã thanh toán
          </span>
        );
      case "HOLDING":
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#FEF3C7] text-[#92400E]">
            <Clock className="h-3 w-3" /> Đang giữ chỗ
          </span>
        );
      case "CANCELLED":
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-100 text-rose-800">
            Đã hủy
          </span>
        );
      case "EXPIRED":
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
            Hết hạn
          </span>
        );
      default:
        return (
          <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
            {status}
          </span>
        );
    }
  };

  const formatDateTime = (isoString?: string) => {
    if (!isoString) return "";
    try {
      const hasOffset = /[zZ]|[+-]\d{2}:\d{2}$/.test(isoString.trim());
      const normalized = hasOffset ? isoString.trim() : `${isoString.trim().replace(" ", "T")}+07:00`;
      const d = new Date(normalized);
      return d.toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    } catch {
      return isoString;
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F5F0] dark:bg-[#0B1615] flex flex-col font-sans transition-colors">
      <Navbar />

      <main className="container mx-auto max-w-6xl px-4 sm:px-6 py-8 flex-1">
        {auth.isLoading ? (
          <p role="status" className="text-center py-12 text-sm text-slate-500">
            Đang kiểm tra phiên đăng nhập…
          </p>
        ) : !auth.user ? (
          <div className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-8 text-center max-w-md mx-auto my-12 space-y-4 shadow-xs">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4F1] dark:bg-teal-950/60 text-[#0F766E] dark:text-teal-400">
              <ShoppingBag className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Đăng nhập để xem lịch sử đơn hàng
            </h2>
            <p className="text-xs text-slate-500">
              Vui lòng{" "}
              <Link
                className="text-[#0F766E] dark:text-teal-400 font-semibold underline"
                href="/login?next=%2Forders"
              >
                đăng nhập
              </Link>{" "}
              để tra cứu đơn đặt vé và biên lai thanh toán.
            </p>
          </div>
        ) : (
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <UserProfileSidebar />

            <div className="flex-1 w-full min-w-0 space-y-6">
              <div className="border-b border-border pb-4">
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
                  <ShoppingBag className="h-5 w-5 text-[#0F766E] dark:text-teal-400" />
                  <span>Đơn hàng của tôi</span>
                </h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Theo dõi các phiên giữ chỗ đang hoạt động và lịch sử thanh toán vé
                </p>
              </div>

              {/* Filter Pills */}
              <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
                {filterTabs.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => {
                      setFilter(tab.value);
                      setPage(0);
                    }}
                    className={`h-9 sm:h-8 shrink-0 px-3.5 text-xs font-semibold rounded-full transition-colors cursor-pointer ${
                      filter === tab.value
                        ? "bg-[#0F766E] text-white shadow-xs"
                        : "bg-white dark:bg-[#132220] text-slate-700 dark:text-slate-200 border border-border hover:border-[#0F766E]/50"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Orders List */}
              {loading ? (
                <p role="status" className="text-xs text-slate-500 py-6">
                  Đang tải danh sách đơn hàng…
                </p>
              ) : filteredOrders.length === 0 ? (
                <div className="bg-white dark:bg-[#132220] rounded-2xl border border-dashed border-border p-10 text-center space-y-3">
                  <ShoppingBag className="h-9 w-9 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    {filter === "ALL"
                      ? "Bạn chưa có đơn đặt vé nào"
                      : "Chưa có đơn hàng nào khớp với bộ lọc"}
                  </p>
                  {filter !== "ALL" ? (
                    <Button
                      variant="outline"
                      size="sm"
                      className="rounded-xl text-xs"
                      onClick={() => {
                        setFilter("ALL");
                        setPage(0);
                      }}
                    >
                      Xem tất cả đơn
                    </Button>
                  ) : (
                    <Link
                      href="/events"
                      className="inline-flex h-9 items-center justify-center px-5 text-xs font-bold bg-[#0F766E] text-white rounded-xl hover:bg-[#115E59]"
                    >
                      Đặt vé sự kiện ngay
                    </Link>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredOrders.map((order) => {
                    const isExpanded = !!expandedOrders[order.orderCode];
                    const st = order.orderStatus || order.status || "";
                    const isHolding = st === "HOLDING";
                    const isPaid = st === "PAID";

                    return (
                      <div
                        key={order.orderCode}
                        className="bg-white dark:bg-[#132220] rounded-2xl border border-border p-5 space-y-4 shadow-xs"
                      >
                        {/* Top row */}
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <span className="font-extrabold text-sm text-slate-900 dark:text-white font-mono">
                                {order.orderCode}
                              </span>
                              {getStatusBadge(st, order.paymentStatus)}
                            </div>
                            <p className="font-bold text-sm text-slate-800 dark:text-slate-200">
                              {order.eventTitle ||
                                order.eventName ||
                                order.items?.[0]?.ticketTypeName ||
                                "Đơn đặt vé EzTicket"}
                            </p>
                          </div>

                          <div className="text-right">
                            <span className="text-[11px] text-slate-400 block">Tổng tiền</span>
                            <span className="font-extrabold font-mono text-base text-[#0F766E] dark:text-teal-400">
                              {order.totalAmount.toLocaleString("vi-VN")} ₫
                            </span>
                          </div>
                        </div>

                        {/* Meta row */}
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-5 gap-y-1">
                          <span className="flex items-center gap-1.5">
                            <Calendar className="h-3.5 w-3.5 text-[#0F766E]" />
                            Ngày tạo: {formatDateTime(order.createdAt)}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <CreditCard className="h-3.5 w-3.5 text-slate-400" />
                            Phương thức:{" "}
                            <strong className="text-slate-700 dark:text-slate-300">
                              {formatPaymentMethodLabel(
                                order.paymentMethod,
                                isHolding ? "Chưa thanh toán" : "Trực tuyến"
                              )}
                            </strong>
                          </span>
                        </div>

                        {/* Holding alert */}
                        {isHolding && (
                          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-xl p-3 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                            <span>
                              Vé đang được khóa giữ chỗ tạm thời — vui lòng hoàn tất thanh toán trước khi hết hạn 10 phút.
                            </span>
                          </div>
                        )}

                        {/* Late payment reconciliation alert */}
                        {order.paymentStatus === "REVIEW_REQUIRED" && (
                          <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-700/60 rounded-xl p-3 text-xs text-amber-900 dark:text-amber-200">
                            Đơn hàng ghi nhận thanh toán sau khi hết thời gian giữ chỗ — bộ phận CSKH EzTicket đang đối soát giao dịch để hỗ trợ hoàn tiền cho bạn.
                          </div>
                        )}

                        {/* Action buttons */}
                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-dashed border-border">
                          {isHolding && (
                            <>
                              <Link
                                href={
                                  order.eventSlug
                                    ? `/booking/${order.eventSlug}?order=${order.id}`
                                    : `/payments/result?order=${order.id}`
                                }
                                className="h-8.5 px-4 inline-flex items-center gap-1.5 text-xs font-bold bg-[#0F766E] text-white rounded-xl hover:bg-[#115E59]"
                              >
                                Tiếp tục thanh toán
                              </Link>
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={cancellingId === order.id}
                                onClick={() => void handleCancelOrder(order)}
                                className="h-8.5 text-xs text-rose-600 border-rose-200 hover:bg-rose-50 rounded-xl gap-1 cursor-pointer"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                {cancellingId === order.id ? "Đang hủy…" : "Hủy giữ chỗ"}
                              </Button>
                            </>
                          )}

                          {isPaid && (
                            <Link
                              href="/my-tickets"
                              className="h-8.5 px-4 inline-flex items-center gap-1.5 text-xs font-bold bg-[#0F766E] text-white rounded-xl hover:bg-[#115E59]"
                            >
                              <Ticket className="h-3.5 w-3.5 text-amber-300" />
                              Xem vé QR
                            </Link>
                          )}

                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8.5 text-xs rounded-xl gap-1 cursor-pointer ml-auto"
                            onClick={() => toggleExpand(order.orderCode)}
                          >
                            {isExpanded ? (
                              <>
                                <span>Thu gọn</span>
                                <ChevronUp className="h-3.5 w-3.5" />
                              </>
                            ) : (
                              <>
                                <span>Chi tiết đơn</span>
                                <ChevronDown className="h-3.5 w-3.5" />
                              </>
                            )}
                          </Button>
                        </div>

                        {/* Collapsible Order Item Details */}
                        {isExpanded && (
                          <div className="border-t border-border pt-4 space-y-3">
                            <div className="overflow-x-auto rounded-xl border border-border">
                              <table className="w-full text-xs">
                                <thead>
                                  <tr className="bg-[#F7F5F0] dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                                    <th className="py-2.5 px-3 text-left font-bold">HẠNG VÉ</th>
                                    <th className="py-2.5 px-3 text-center font-bold">SL</th>
                                    <th className="py-2.5 px-3 text-right font-bold">ĐƠN GIÁ</th>
                                    <th className="py-2.5 px-3 text-right font-bold">THÀNH TIỀN</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-border">
                                  {order.items?.map((item, idx) => (
                                    <tr key={idx} className="text-slate-800 dark:text-slate-200">
                                      <td className="py-2.5 px-3 font-semibold">
                                        {item.ticketTypeName || `Hạng vé #${item.ticketTypeId}`}
                                      </td>
                                      <td className="py-2.5 px-3 text-center font-mono">
                                        {item.quantity}
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono">
                                        {item.unitPrice.toLocaleString("vi-VN")} ₫
                                      </td>
                                      <td className="py-2.5 px-3 text-right font-mono font-bold">
                                        {item.subtotal.toLocaleString("vi-VN")} ₫
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>

                            <div className="text-xs space-y-1 text-right text-slate-500">
                              {(order.paymentRef || order.transactionRef) && (
                                <p>
                                  Mã tham chiếu:{" "}
                                  <span className="font-mono font-semibold text-foreground">
                                    {order.paymentRef || order.transactionRef}
                                  </span>
                                </p>
                              )}
                              {order.paidAt && (
                                <p>
                                  Thanh toán lúc:{" "}
                                  <span className="text-foreground">
                                    {formatDateTime(order.paidAt)}
                                  </span>
                                </p>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Pagination */}
              {(totalPages > 1 || filteredOrders.length > 0) && (
                <PaginationBar
                  currentPage={page + 1}
                  totalPages={totalPages}
                  totalItems={totalElements}
                  pageSize={10}
                  displayedCount={filteredOrders.length}
                  itemLabel="đơn hàng"
                  ariaLabel="Phân trang đơn hàng"
                  disabled={loading}
                  showRangeSummary={filter === "ALL"}
                  onPageChange={(nextOneBased) => {
                    setPage(nextOneBased - 1);
                    if (typeof window !== "undefined") {
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }
                  }}
                  className="pt-3 mt-0"
                />
              )}
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
