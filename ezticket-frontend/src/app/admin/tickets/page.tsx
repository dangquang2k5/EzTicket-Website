"use client";

import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Ticket,
  Plus,
  Edit3,
  Trash2,
  Search,
  CheckCircle2,
  DollarSign,
  Layers,
  Calendar,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { apiClient, unwrapEnvelope } from "@/lib/api";

interface ShowingOption {
  id: number;
  startTime?: string;
  endTime?: string;
  status?: string;
}

interface FlattenedTier {
  eventId: number;
  eventTitle: string;
  showingId?: number;
  showingLabel?: string;
  tierId: number;
  name: string;
  price: number;
  totalQuantity: number;
  soldQuantity: number;
  maxPerOrder: number;
  status: "OPEN" | "SOLD_OUT" | "CLOSED";
  zone: string;
  color: string;
}

function formatShowingShort(startTime?: string): string {
  if (!startTime) return "Suất mặc định";
  try {
    return new Date(startTime).toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return startTime.replace("T", " ").slice(0, 16);
  }
}

export default function AdminTicketsPage() {
  const [tiers, setTiers] = useState<FlattenedTier[]>([]);
  const [eventOptions, setEventOptions] = useState<
    Array<{ id: number; title: string; showings: ShowingOption[] }>
  >([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEventId, setSelectedEventId] = useState<string>("ALL");

  useEffect(() => {
    let active = true;
    apiClient<unknown>("/api/admin/events")
      .then((res) => {
        const list = unwrapEnvelope<
          Array<{
            id: number;
            title: string;
            showings?: ShowingOption[];
            ticketTypes?: Array<{
              id: number;
              showingId?: number;
              name: string;
              price: number;
              totalQuantity: number;
              soldQuantity: number;
              maxPerOrder: number;
              zone?: string;
              status: string;
            }>;
          }>
        >(res.data);
        if (!active || !res.ok || !Array.isArray(list)) return;
        setEventOptions(
          list.map((evt) => ({
            id: evt.id,
            title: evt.title,
            showings: evt.showings || [],
          }))
        );
        const loaded: FlattenedTier[] = list.flatMap((evt) => {
          const showingsMap = new Map<number, ShowingOption>(
            (evt.showings || []).map((s) => [s.id, s])
          );
          return (evt.ticketTypes || []).map((t, idx) => {
            const matchedShowing = t.showingId ? showingsMap.get(t.showingId) : evt.showings?.[0];
            return {
              eventId: evt.id,
              eventTitle: evt.title,
              showingId: t.showingId ?? matchedShowing?.id,
              showingLabel: matchedShowing?.startTime
                ? formatShowingShort(matchedShowing.startTime)
                : undefined,
              tierId: t.id,
              name: t.name,
              price: Number(t.price),
              totalQuantity: t.totalQuantity,
              soldQuantity: t.soldQuantity,
              maxPerOrder: t.maxPerOrder || 4,
              status: (["OPEN", "SOLD_OUT", "CLOSED"].includes(t.status)
                ? t.status
                : "OPEN") as FlattenedTier["status"],
              zone: t.zone || "Khu vực chính",
              color: idx % 4 === 0 ? "amber" : idx % 4 === 1 ? "blue" : idx % 4 === 2 ? "emerald" : "purple",
            };
          });
        });
        setTiers(loaded);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTier, setEditingTier] = useState<FlattenedTier | null>(null);
  const [isSavingTier, setIsSavingTier] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    eventId: 0,
    showingId: 0,
    name: "",
    price: 500000,
    totalQuantity: 200,
    maxPerOrder: 4,
    zone: "Khu vực khán đài",
    status: "OPEN" as "OPEN" | "SOLD_OUT" | "CLOSED",
    color: "blue",
  });

  const activeEventShowings =
    eventOptions.find((e) => e.id === Number(formData.eventId))?.showings || [];

  // Filtered tiers
  const filteredTiers = tiers.filter((tier) => {
    const matchSearch =
      tier.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tier.eventTitle.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tier.zone.toLowerCase().includes(searchQuery.toLowerCase());
    const matchEvent =
      selectedEventId === "ALL" || tier.eventId.toString() === selectedEventId;
    return matchSearch && matchEvent;
  });

  // Calculate Metrics
  const totalTicketsIssued = tiers.reduce((sum, t) => sum + t.totalQuantity, 0);
  const totalTicketsSold = tiers.reduce((sum, t) => sum + t.soldQuantity, 0);
  const totalPotentialValue = tiers.reduce((sum, t) => sum + t.price * t.totalQuantity, 0);

  const handleOpenCreateModal = () => {
    if (eventOptions.length === 0) {
      toast.error("Chưa có sự kiện nào trên hệ thống. Vui lòng tạo sự kiện trước.");
      return;
    }
    const firstEvt = eventOptions[0];
    setEditingTier(null);
    setFormData({
      eventId: firstEvt.id,
      showingId: firstEvt.showings[0]?.id ?? 0,
      name: "",
      price: 500000,
      totalQuantity: 200,
      maxPerOrder: 4,
      zone: "Khán đài A",
      status: "OPEN",
      color: "blue",
    });
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (tier: FlattenedTier) => {
    const evt = eventOptions.find((e) => e.id === tier.eventId);
    setEditingTier(tier);
    setFormData({
      eventId: tier.eventId,
      showingId: tier.showingId ?? evt?.showings[0]?.id ?? 0,
      name: tier.name,
      price: tier.price,
      totalQuantity: tier.totalQuantity,
      maxPerOrder: tier.maxPerOrder,
      zone: tier.zone,
      status: tier.status,
      color: tier.color,
    });
    setIsModalOpen(true);
  };

  const handleSaveTier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingTier) return;

    if (!formData.name.trim()) {
      toast.error("Vui lòng nhập tên hạng vé");
      return;
    }
    if (formData.price < 0) {
      toast.error("Giá vé phải >= 0");
      return;
    }
    if (formData.totalQuantity <= 0) {
      toast.error("Tổng số lượng phát hành phải > 0");
      return;
    }

    const requestBody = {
      showingId: formData.showingId > 0 ? Number(formData.showingId) : undefined,
      name: formData.name.trim(),
      price: Number(formData.price),
      totalQuantity: Number(formData.totalQuantity),
      maxPerOrder: Number(formData.maxPerOrder),
      zone: formData.zone,
      status: formData.status,
    };

    setIsSavingTier(true);
    try {
      const targetEvent = eventOptions.find((evt) => evt.id === Number(formData.eventId));
      const pickedShowing = targetEvent?.showings.find(
        (s) => s.id === Number(formData.showingId)
      );

      if (editingTier) {
        const res = await apiClient<unknown>(`/api/admin/ticket-types/${editingTier.tierId}`, {
          method: "PUT",
          body: JSON.stringify(requestBody),
        });
        if (!res.ok) {
          toast.error(res.message || "Cập nhật hạng vé thất bại");
          return;
        }
        const saved = unwrapEnvelope<{
          id: number;
          showingId?: number;
          name: string;
          price: number;
          totalQuantity: number;
          soldQuantity: number;
          maxPerOrder: number;
          zone?: string;
          status: string;
        }>(res.data);

        setTiers((prev) =>
          prev.map((t) =>
            t.tierId === editingTier.tierId
              ? {
                  ...t,
                  showingId: saved?.showingId ?? requestBody.showingId ?? t.showingId,
                  showingLabel: pickedShowing?.startTime
                    ? formatShowingShort(pickedShowing.startTime)
                    : t.showingLabel,
                  name: saved?.name ?? requestBody.name,
                  price: saved ? Number(saved.price) : requestBody.price,
                  totalQuantity: saved?.totalQuantity ?? requestBody.totalQuantity,
                  soldQuantity: saved?.soldQuantity ?? t.soldQuantity,
                  maxPerOrder: saved?.maxPerOrder ?? requestBody.maxPerOrder,
                  zone: saved?.zone ?? requestBody.zone,
                  status: (saved?.status && ["OPEN", "SOLD_OUT", "CLOSED"].includes(saved.status)
                    ? saved.status
                    : requestBody.status) as FlattenedTier["status"],
                  color: formData.color,
                }
              : t
          )
        );
        toast.success(`Đã cập nhật cấu hình hạng vé "${requestBody.name}" thành công!`);
      } else {
        const createEndpoint =
          formData.showingId > 0
            ? `/api/admin/showings/${Number(formData.showingId)}/ticket-types`
            : `/api/admin/events/${Number(formData.eventId)}/ticket-types`;

        const res = await apiClient<unknown>(createEndpoint, {
          method: "POST",
          body: JSON.stringify(requestBody),
        });
        if (!res.ok) {
          toast.error(res.message || "Thêm mới hạng vé thất bại");
          return;
        }
        const saved = unwrapEnvelope<{
          id: number;
          showingId?: number;
          name: string;
          price: number;
          totalQuantity: number;
          soldQuantity: number;
          maxPerOrder: number;
          zone?: string;
          status: string;
        }>(res.data);

        const newTier: FlattenedTier = {
          eventId: Number(formData.eventId),
          eventTitle: targetEvent?.title || "Sự kiện",
          showingId: saved?.showingId ?? (formData.showingId > 0 ? Number(formData.showingId) : undefined),
          showingLabel: pickedShowing?.startTime
            ? formatShowingShort(pickedShowing.startTime)
            : undefined,
          tierId: saved?.id ?? Date.now(),
          name: saved?.name ?? requestBody.name,
          price: saved ? Number(saved.price) : requestBody.price,
          totalQuantity: saved?.totalQuantity ?? requestBody.totalQuantity,
          soldQuantity: saved?.soldQuantity ?? 0,
          maxPerOrder: saved?.maxPerOrder ?? requestBody.maxPerOrder,
          status: (saved?.status && ["OPEN", "SOLD_OUT", "CLOSED"].includes(saved.status)
            ? saved.status
            : requestBody.status) as FlattenedTier["status"],
          zone: saved?.zone ?? requestBody.zone,
          color: formData.color,
        };
        setTiers((prev) => [newTier, ...prev]);
        toast.success(`Đã thêm mới hạng vé "${newTier.name}" thành công!`);
      }

      setIsModalOpen(false);
    } finally {
      setIsSavingTier(false);
    }
  };

  const handleDeleteTier = async (tierId: number, name: string) => {
    if (confirm(`Bạn có chắc chắn muốn xóa hạng vé "${name}"?`)) {
      const res = await apiClient(`/api/admin/ticket-types/${tierId}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error(res.message || "Không thể xóa hạng vé");
        return;
      }
      setTiers((prev) => prev.filter((t) => t.tierId !== tierId));
      toast.info(`Đã xóa hạng vé "${name}"`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-foreground">
              Cấu hình Hạng vé &amp; Hạn mức Phát hành
            </h2>
            <Badge variant="outline" className="border-teal-500/30 text-[#0F766E] dark:text-teal-400 text-xs">
              Quản lý Kho vé
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Thiết lập tên hạng vé theo từng suất diễn, đơn giá niêm yết (VNĐ) và hạn mức phát hành
          </p>
        </div>

        <Button onClick={handleOpenCreateModal} className="gap-2 shadow-sm shadow-primary/25">
          <Plus className="h-4 w-4" /> Thêm hạng vé mới
        </Button>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">Tổng hạng vé đang quản lý</p>
            <div className="p-2 rounded-lg bg-primary/10 text-primary">
              <Layers className="h-4 w-4" />
            </div>
          </div>
          <p className="text-xl font-bold text-foreground mt-1">{tiers.length} Hạng vé</p>
          <p className="text-[11px] text-muted-foreground mt-1">
            Phân bổ trên {eventOptions.length} sự kiện
          </p>
        </Card>

        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">Tổng lượng vé phát hành</p>
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600">
              <Ticket className="h-4 w-4" />
            </div>
          </div>
          <p className="text-xl font-bold text-foreground mt-1">
            {totalTicketsSold.toLocaleString("vi-VN")} / {totalTicketsIssued.toLocaleString("vi-VN")}
          </p>
          <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
            Đã bán {Math.round((totalTicketsSold / (totalTicketsIssued || 1)) * 100)}% tổng số vé
          </p>
        </Card>

        <Card className="p-4 bg-card/60 backdrop-blur-sm border-border">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-muted-foreground">Tổng giá trị phát hành</p>
            <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <p className="text-xl font-bold text-foreground mt-1">
            {totalPotentialValue.toLocaleString("vi-VN")} ₫
          </p>
          <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
            Quy mô doanh thu niêm yết tối đa
          </p>
        </Card>
      </div>

      {/* Filter and Search */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Tìm theo tên hạng vé, tên sự kiện, khu vực khán đài..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-xs"
          />
        </div>

        <select
          aria-label="Lọc theo sự kiện"
          value={selectedEventId}
          onChange={(e) => setSelectedEventId(e.target.value)}
          className="h-9 w-full sm:w-64 rounded-lg border border-border bg-card px-3 text-xs font-medium text-foreground"
        >
          <option value="ALL">Tất cả sự kiện ({eventOptions.length})</option>
          {eventOptions.map((evt) => (
            <option key={evt.id} value={evt.id.toString()}>
              {evt.title}
            </option>
          ))}
        </select>
      </div>

      {/* Tiers Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
              <tr>
                <th className="p-3.5">Hạng vé &amp; Khu vực</th>
                <th className="p-3.5">Sự kiện &amp; Suất diễn</th>
                <th className="p-3.5">Giá bán (VNĐ)</th>
                <th className="p-3.5">Số lượng phát hành</th>
                <th className="p-3.5">Tỷ lệ bán</th>
                <th className="p-3.5">Trạng thái</th>
                <th className="p-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredTiers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-muted-foreground">
                    Không tìm thấy hạng vé nào phù hợp.
                  </td>
                </tr>
              ) : (
                filteredTiers.map((tier) => {
                  const percentSold = Math.round(
                    (tier.soldQuantity / (tier.totalQuantity || 1)) * 100
                  );
                  return (
                    <tr key={tier.tierId} className="hover:bg-muted/30 transition-colors">
                      {/* Tier Name & Zone */}
                      <td className="p-3.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={cn(
                              "h-3 w-3 rounded-full shrink-0",
                              tier.color === "amber" && "bg-amber-500",
                              tier.color === "blue" && "bg-blue-500",
                              tier.color === "emerald" && "bg-emerald-500",
                              tier.color === "purple" && "bg-purple-500"
                            )}
                          />
                          <div>
                            <p className="font-bold text-foreground text-xs">{tier.name}</p>
                            <p className="text-[11px] text-muted-foreground">Khu: {tier.zone}</p>
                          </div>
                        </div>
                      </td>

                      {/* Event Title & Showing */}
                      <td className="p-3.5 space-y-0.5">
                        <p className="font-medium text-foreground text-xs truncate max-w-xs">
                          {tier.eventTitle}
                        </p>
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                          <span className="font-mono">#EVT-{tier.eventId}</span>
                          {tier.showingLabel && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted text-foreground font-medium">
                              <Calendar className="h-2.5 w-2.5 text-[#0F766E]" />
                              {tier.showingLabel}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Price */}
                      <td className="p-3.5">
                        <span className="font-mono font-bold text-foreground text-xs">
                          {tier.price.toLocaleString("vi-VN")} ₫
                        </span>
                        <p className="text-[10px] text-muted-foreground">
                          Max: {tier.maxPerOrder} vé/đơn
                        </p>
                      </td>

                      {/* Quota */}
                      <td className="p-3.5">
                        <span className="font-mono font-semibold text-foreground text-xs">
                          {tier.totalQuantity.toLocaleString("vi-VN")} vé
                        </span>
                        <p className="text-[10px] text-muted-foreground">
                          Đã bán: {tier.soldQuantity} vé
                        </p>
                      </td>

                      {/* Sold Progress */}
                      <td className="p-3.5">
                        <div className="w-24 space-y-1">
                          <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full bg-primary rounded-full"
                              style={{ width: `${Math.min(percentSold, 100)}%` }}
                            />
                          </div>
                          <p className="text-[10px] text-muted-foreground font-mono">
                            {percentSold}% đã bán
                          </p>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="p-3.5">
                        {tier.status === "OPEN" ? (
                          <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[10px]">
                            ĐANG MỞ
                          </Badge>
                        ) : tier.status === "SOLD_OUT" ? (
                          <Badge className="bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 text-[10px]">
                            HẾT VÉ
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px]">
                            TẠM ĐÓNG
                          </Badge>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="p-3.5 text-right space-x-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenEditModal(tier)}
                          className="h-8 w-8 p-0"
                          title="Sửa cấu hình hạng vé"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-primary" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteTier(tier.tierId, tier.name)}
                          className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                          title="Xóa hạng vé"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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

      {/* CREATE / EDIT MODAL */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-bold flex items-center gap-2">
              <Ticket className="h-5 w-5 text-primary" />
              {editingTier ? "Chỉnh sửa Cấu hình Hạng vé" : "Thêm Hạng vé Mới"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Chọn đúng sự kiện và suất diễn để cấu hình đơn giá và hạn mức vé phát hành
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveTier} className="space-y-4 py-2 text-xs">
            {/* Event selection (only if creating new) */}
            {!editingTier && (
              <div className="space-y-1.5">
                <Label htmlFor="tier-event" className="text-xs font-semibold">
                  Sự kiện áp dụng <span className="text-destructive">*</span>
                </Label>
                <select
                  id="tier-event"
                  value={formData.eventId}
                  onChange={(e) => {
                    const nextEventId = Number(e.target.value);
                    const nextEvt = eventOptions.find((ev) => ev.id === nextEventId);
                    setFormData({
                      ...formData,
                      eventId: nextEventId,
                      showingId: nextEvt?.showings[0]?.id ?? 0,
                    });
                  }}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                >
                  {eventOptions.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Showing selection */}
            {activeEventShowings.length > 0 && (
              <div className="space-y-1.5">
                <Label htmlFor="tier-showing" className="text-xs font-semibold">
                  Suất diễn áp dụng <span className="text-destructive">*</span>
                </Label>
                <select
                  id="tier-showing"
                  value={formData.showingId}
                  disabled={Boolean(editingTier && editingTier.soldQuantity > 0)}
                  onChange={(e) =>
                    setFormData({ ...formData, showingId: Number(e.target.value) })
                  }
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs disabled:opacity-60"
                >
                  {activeEventShowings.map((s, idx) => (
                    <option key={s.id} value={s.id}>
                      Suất #{idx + 1}: {formatShowingShort(s.startTime)} ({s.status || "OPEN"})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Name */}
            <div className="space-y-1.5">
              <Label htmlFor="tier-name" className="text-xs font-semibold">
                Tên hạng vé <span className="text-destructive">*</span>
              </Label>
              <Input
                id="tier-name"
                placeholder="Ví dụ: Vé VIP Hoàng Gia, Early Bird..."
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="text-xs"
              />
            </div>

            {/* Price & Quota */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="tier-price" className="text-xs font-semibold">
                  Giá bán (VNĐ) <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="tier-price"
                  type="number"
                  min="0"
                  step="10000"
                  value={formData.price}
                  onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                  className="text-xs font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tier-qty" className="text-xs font-semibold">
                  Số lượng tối đa <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="tier-qty"
                  type="number"
                  min="1"
                  value={formData.totalQuantity}
                  onChange={(e) =>
                    setFormData({ ...formData, totalQuantity: Number(e.target.value) })
                  }
                  className="text-xs font-mono"
                />
              </div>
            </div>

            {/* Zone & Max Per Order */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="tier-zone" className="text-xs font-semibold">
                  Khu vực / Sơ đồ
                </Label>
                <Input
                  id="tier-zone"
                  placeholder="Khu A, VIP Fanzone..."
                  value={formData.zone}
                  onChange={(e) => setFormData({ ...formData, zone: e.target.value })}
                  className="text-xs"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tier-max-order" className="text-xs font-semibold">
                  Giới hạn / Đơn hàng
                </Label>
                <Input
                  id="tier-max-order"
                  type="number"
                  min="1"
                  max="20"
                  value={formData.maxPerOrder}
                  onChange={(e) =>
                    setFormData({ ...formData, maxPerOrder: Number(e.target.value) })
                  }
                  className="text-xs font-mono"
                />
              </div>
            </div>

            {/* Status */}
            <div className="space-y-1.5">
              <Label htmlFor="tier-status" className="text-xs font-semibold">
                Trạng thái bán
              </Label>
              <select
                id="tier-status"
                value={formData.status}
                onChange={(e) =>
                  setFormData({
                    ...formData,
                    status: e.target.value as typeof formData.status,
                  })
                }
                className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
              >
                <option value="OPEN">Đang mở bán (OPEN)</option>
                <option value="SOLD_OUT">Hết vé (SOLD OUT)</option>
                <option value="CLOSED">Đóng bán (CLOSED)</option>
              </select>
            </div>

            <DialogFooter className="border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsModalOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isSavingTier}
                className="gap-1.5 shadow-sm shadow-primary/25"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isSavingTier ? "Đang lưu…" : editingTier ? "Lưu thay đổi" : "Tạo hạng vé"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
