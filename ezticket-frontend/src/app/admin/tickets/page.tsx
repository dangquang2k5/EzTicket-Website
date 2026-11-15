"use client";

import React, { useState, useEffect } from "react";
import { MOCK_EVENTS } from "@/data/mock-events";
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
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api";

interface FlattenedTier {
  eventId: number;
  eventTitle: string;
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

export default function AdminTicketsPage() {
  // Extract all tiers from events
  const initialTiers: FlattenedTier[] = MOCK_EVENTS.flatMap((evt) =>
    evt.ticketTypes.map((t) => ({
      eventId: evt.id,
      eventTitle: evt.title,
      tierId: t.id,
      name: t.name,
      price: t.price,
      totalQuantity: t.totalQuantity,
      soldQuantity: t.soldQuantity,
      maxPerOrder: t.maxPerOrder,
      status: t.status,
      zone: t.zone,
      color: t.color,
    }))
  );

  const [tiers, setTiers] = useState<FlattenedTier[]>(initialTiers);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEventId, setSelectedEventId] = useState<string>("ALL");

  useEffect(() => {
    let active = true;
    apiClient<Array<{
      id: number;
      title: string;
      ticketTypes?: Array<{
        id: number;
        name: string;
        price: number;
        totalQuantity: number;
        soldQuantity: number;
        maxPerOrder: number;
        zone?: string;
        status: string;
      }>;
    }>>("/api/admin/events")
      .then((res) => {
        if (!active || !res.ok || !res.data || res.data.length === 0) return;
        const loaded: FlattenedTier[] = res.data.flatMap((evt) =>
          (evt.ticketTypes || []).map((t, idx) => ({
            eventId: evt.id,
            eventTitle: evt.title,
            tierId: t.id,
            name: t.name,
            price: Number(t.price),
            totalQuantity: t.totalQuantity,
            soldQuantity: t.soldQuantity,
            maxPerOrder: t.maxPerOrder || 4,
            status: (["OPEN", "SOLD_OUT", "CLOSED"].includes(t.status) ? t.status : "OPEN") as FlattenedTier["status"],
            zone: t.zone || "Khu vực chính",
            color: idx === 0 ? "amber" : idx === 1 ? "blue" : "emerald",
          }))
        );
        if (loaded.length > 0) setTiers(loaded);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingTier, setEditingTier] = useState<FlattenedTier | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    eventId: MOCK_EVENTS[0].id,
    name: "",
    price: 500000,
    totalQuantity: 200,
    maxPerOrder: 4,
    zone: "Khu vực khán đài",
    status: "OPEN" as "OPEN" | "SOLD_OUT" | "CLOSED",
    color: "blue",
  });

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
    setEditingTier(null);
    setFormData({
      eventId: MOCK_EVENTS[0].id,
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
    setEditingTier(tier);
    setFormData({
      eventId: tier.eventId,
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

  const handleSaveTier = (e: React.FormEvent) => {
    e.preventDefault();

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

    if (editingTier) {
      void apiClient(`/api/admin/ticket-types/${editingTier.tierId}`, {
        method: "PUT",
        body: JSON.stringify({
          name: formData.name,
          price: Number(formData.price),
          totalQuantity: Number(formData.totalQuantity),
          maxPerOrder: Number(formData.maxPerOrder),
          zone: formData.zone,
          status: formData.status,
        }),
      });
      // Edit
      setTiers((prev) =>
        prev.map((t) =>
          t.tierId === editingTier.tierId
            ? {
                ...t,
                name: formData.name,
                price: Number(formData.price),
                totalQuantity: Number(formData.totalQuantity),
                maxPerOrder: Number(formData.maxPerOrder),
                zone: formData.zone,
                status: formData.status,
                color: formData.color,
              }
            : t
        )
      );
      toast.success(`Đã cập nhật cấu hình hạng vé "${formData.name}" thành công!`);
    } else {
      void apiClient(`/api/admin/events/${Number(formData.eventId)}/ticket-types`, {
        method: "POST",
        body: JSON.stringify({
          name: formData.name,
          price: Number(formData.price),
          totalQuantity: Number(formData.totalQuantity),
          maxPerOrder: Number(formData.maxPerOrder),
          zone: formData.zone,
          status: formData.status,
        }),
      });
      // Create new
      const targetEvent = MOCK_EVENTS.find((e) => e.id === Number(formData.eventId));
      const newTier: FlattenedTier = {
        eventId: Number(formData.eventId),
        eventTitle: targetEvent?.title || "Sự kiện",
        tierId: Math.floor(Math.random() * 100000),
        name: formData.name,
        price: Number(formData.price),
        totalQuantity: Number(formData.totalQuantity),
        soldQuantity: 0,
        maxPerOrder: Number(formData.maxPerOrder),
        status: formData.status,
        zone: formData.zone,
        color: formData.color,
      };
      setTiers([newTier, ...tiers]);
      toast.success(`Đã thêm mới hạng vé "${formData.name}" thành công!`);
    }

    setIsModalOpen(false);
  };

  const handleDeleteTier = async (tierId: number, name: string) => {
    if (confirm(`Bạn có chắc chắn muốn xóa hạng vé "${name}"?`)) {
      const res = await apiClient(`/api/admin/ticket-types/${tierId}`, { method: "DELETE" });
      if (!res.ok && res.status === 409) {
        toast.error(res.message || "Không thể xóa hạng vé đã phát sinh giao dịch");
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
              Cấu hình Hạng vé & Hạn mức Phát hành
            </h2>
            <Badge variant="outline" className="border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs">
              SCRUM-26: Tiêu chuẩn 2
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Thiết lập tên hạng vé, đơn giá niêm yết (VNĐ), tổng quota vé phát hành tối đa và khu vực ghế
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
          <p className="text-[11px] text-muted-foreground mt-1">Phân bổ trên {MOCK_EVENTS.length} sự kiện</p>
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
          <option value="ALL">Tất cả sự kiện</option>
          {MOCK_EVENTS.map((evt) => (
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
                <th className="p-3.5">Hạng vé & Khu vực</th>
                <th className="p-3.5">Sự kiện áp dụng</th>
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

                      {/* Event Title */}
                      <td className="p-3.5">
                        <p className="font-medium text-foreground text-xs truncate max-w-xs">
                          {tier.eventTitle}
                        </p>
                        <p className="text-[10px] text-muted-foreground font-mono">
                          Mã: #EVT-{tier.eventId}
                        </p>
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
              Thiết lập tên hạng vé, đơn giá bán, số lượng phát hành tối đa và khu vực sắp xếp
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
                  onChange={(e) => setFormData({ ...formData, eventId: Number(e.target.value) })}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                >
                  {MOCK_EVENTS.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.title}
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

            {/* Status & Color */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="tier-status" className="text-xs font-semibold">
                  Trạng thái bán
                </Label>
                <select
                  id="tier-status"
                  value={formData.status}
                  onChange={(e) => setFormData({ ...formData, status: e.target.value as typeof formData.status })}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                >
                  <option value="OPEN">Đang mở bán (OPEN)</option>
                  <option value="SOLD_OUT">Hết vé (SOLD OUT)</option>
                  <option value="CLOSED">Đóng bán (CLOSED)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tier-color" className="text-xs font-semibold">
                  Màu sắc phân biệt
                </Label>
                <select
                  id="tier-color"
                  value={formData.color}
                  onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                  className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                >
                  <option value="amber">Vàng Amber (VIP)</option>
                  <option value="blue">Xanh Blue (Standard)</option>
                  <option value="emerald">Xanh Emerald (Economy)</option>
                  <option value="purple">Tím Purple (Special)</option>
                </select>
              </div>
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
              <Button type="submit" size="sm" className="gap-1.5 shadow-sm shadow-primary/25">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {editingTier ? "Lưu thay đổi" : "Tạo hạng vé"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
