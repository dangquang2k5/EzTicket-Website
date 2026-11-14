"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { MOCK_EVENTS, MockEvent } from "@/data/mock-events";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Calendar,
  MapPin,
  Plus,
  Edit,
  Trash2,
  Search,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  ExternalLink,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { apiClient } from "@/lib/api";

export default function AdminEventsPage() {
  const [events, setEvents] = useState<MockEvent[]>(MOCK_EVENTS);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  useEffect(() => {
    let active = true;
    apiClient<Array<{
      id: number;
      title: string;
      slug: string;
      categoryId?: number;
      categoryName?: string;
      categorySlug?: string;
      description?: string;
      bannerUrl?: string;
      venue: string;
      city?: string;
      startTime?: string;
      endTime?: string;
      status: string;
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
        setEvents(
          res.data.map((e) => {
            const tiers = (e.ticketTypes || []).map((t, idx) => ({
              id: t.id,
              name: t.name,
              price: Number(t.price),
              totalQuantity: t.totalQuantity,
              soldQuantity: t.soldQuantity,
              maxPerOrder: t.maxPerOrder || 4,
              status: (["OPEN", "SOLD_OUT", "CLOSED"].includes(t.status) ? t.status : "OPEN") as "OPEN" | "SOLD_OUT" | "CLOSED",
              benefits: ["Vé điện tử QR", "Vào cổng sự kiện"],
              color: idx === 0 ? "amber" : idx === 1 ? "blue" : "emerald",
              zone: t.zone || "Khu vực chính",
            }));
            const prices = tiers.map((t) => t.price);
            return {
              id: e.id,
              title: e.title,
              slug: e.slug,
              category: {
                id: e.categoryId || 1,
                name: e.categoryName || "Sự kiện",
                slug: e.categorySlug || "music",
              },
              description: e.description || "",
              longDescription: e.description || "",
              bannerUrl: e.bannerUrl || "/event-placeholder.svg",
              venue: e.venue,
              city: (["Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Cần Thơ"].includes(e.city || "")
                ? e.city
                : "Hà Nội") as MockEvent["city"],
              startTime: e.startTime || "2026-11-25T19:30:00",
              endTime: e.endTime || "2026-11-25T23:00:00",
              status: (["OPEN", "SOLD_OUT", "CLOSED", "ENDED", "DRAFT"].includes(e.status)
                ? e.status
                : "OPEN") as MockEvent["status"],
              minPrice: prices.length > 0 ? Math.min(...prices) : 0,
              maxPrice: prices.length > 0 ? Math.max(...prices) : 0,
              organizer: {
                name: "Ban Tổ Chức EzTicket",
                avatar: "/event-placeholder.svg",
                contact: "admin@ezticket.vn",
              },
              ticketTypes: tiers,
            };
          })
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Modal State for Create / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<number | null>(null);

  // Event Form State
  const [formData, setFormData] = useState<{
    title: string;
    categorySlug: string;
    venue: string;
    city: "Hà Nội" | "TP. Hồ Chí Minh" | "Đà Nẵng" | "Cần Thơ";
    startTime: string;
    endTime: string;
    bannerUrl: string;
    description: string;
    status: "OPEN" | "SOLD_OUT" | "CLOSED" | "ENDED" | "DRAFT";
    ticketTypes: {
      name: string;
      price: number;
      totalQuantity: number;
      maxPerOrder: number;
      zone: string;
      color: string;
    }[];
  }>({
    title: "",
    categorySlug: "music",
    venue: "",
    city: "Hà Nội",
    startTime: "",
    endTime: "",
    bannerUrl: "",
    description: "",
    status: "OPEN",
    ticketTypes: [
      {
        name: "Hạng VIP",
        price: 2000000,
        totalQuantity: 150,
        maxPerOrder: 4,
        zone: "Khu VIP",
        color: "amber",
      },
      {
        name: "Hạng Standard",
        price: 800000,
        totalQuantity: 500,
        maxPerOrder: 6,
        zone: "Khán đài",
        color: "blue",
      },
    ],
  });

  const [formErrors, setFormErrors] = useState<Record<string, string | undefined>>({});

  // Filtered Events
  const filteredEvents = events.filter((e) => {
    const matchSearch =
      e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.venue.toLowerCase().includes(searchQuery.toLowerCase());
    const matchCategory = selectedCategory === "ALL" || e.category.slug === selectedCategory;
    return matchSearch && matchCategory;
  });

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingEventId(null);
    setFormData({
      title: "",
      categorySlug: "music",
      venue: "",
      city: "Hà Nội",
      startTime: "2026-11-25T19:30",
      endTime: "2026-11-25T23:00",
      bannerUrl: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1200&q=80",
      description: "",
      status: "OPEN",
      ticketTypes: [
        {
          name: "Hạng VIP",
          price: 2000000,
          totalQuantity: 150,
          maxPerOrder: 4,
          zone: "Khu VIP",
          color: "amber",
        },
        {
          name: "Hạng Standard",
          price: 800000,
          totalQuantity: 500,
          maxPerOrder: 6,
          zone: "Khán đài",
          color: "blue",
        },
      ],
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (event: MockEvent) => {
    setEditingEventId(event.id);
    setFormData({
      title: event.title,
      categorySlug: event.category.slug,
      venue: event.venue,
      city: event.city,
      startTime: event.startTime.substring(0, 16),
      endTime: event.endTime ? event.endTime.substring(0, 16) : "",
      bannerUrl: event.bannerUrl,
      description: event.description,
      status: event.status,
      ticketTypes: event.ticketTypes.map((t) => ({
        name: t.name,
        price: t.price,
        totalQuantity: t.totalQuantity,
        maxPerOrder: t.maxPerOrder,
        zone: t.zone,
        color: t.color,
      })),
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Add / Remove Ticket Tiers in Sub-form (Tiêu chuẩn 2)
  const handleAddTicketTier = () => {
    setFormData((prev) => ({
      ...prev,
      ticketTypes: [
        ...prev.ticketTypes,
        {
          name: `Hạng Vé Mới ${prev.ticketTypes.length + 1}`,
          price: 500000,
          totalQuantity: 200,
          maxPerOrder: 4,
          zone: "Khu vực chung",
          color: "blue",
        },
      ],
    }));
  };

  const handleRemoveTicketTier = (index: number) => {
    if (formData.ticketTypes.length <= 1) {
      toast.warning("Sự kiện phải có tối thiểu 1 hạng vé");
      return;
    }
    setFormData((prev) => ({
      ...prev,
      ticketTypes: prev.ticketTypes.filter((_, i) => i !== index),
    }));
  };

  const handleUpdateTicketTier = <K extends keyof typeof formData.ticketTypes[number],>(index: number, field: K, value: typeof formData.ticketTypes[number][K]) => {
    setFormData((prev) => {
      const updated = [...prev.ticketTypes];
      updated[index] = { ...updated[index], [field]: value };
      return { ...prev, ticketTypes: updated };
    });
  };

  // Handle Image File Upload Simulation
  const handleImageFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const localUrl = URL.createObjectURL(file);
      setFormData((prev) => ({ ...prev, bannerUrl: localUrl }));
      toast.success(`Đã tải ảnh "${file.name}" lên thành công!`);
    }
  };

  // Validation & Save Form
  const handleSaveEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const errors: Record<string, string | undefined> = {};

    if (!formData.title.trim()) errors.title = "Tên sự kiện không được để trống";
    if (!formData.venue.trim()) errors.venue = "Địa điểm tổ chức không được để trống";
    if (!formData.startTime) errors.startTime = "Vui lòng chọn ngày bắt đầu";
    if (!formData.endTime) errors.endTime = "Vui lòng chọn ngày kết thúc";
    if (formData.startTime && formData.endTime && new Date(formData.endTime) < new Date(formData.startTime)) {
      errors.endTime = "Ngày kết thúc phải diễn ra sau ngày bắt đầu";
    }
    if (!formData.bannerUrl) errors.bannerUrl = "Vui lòng tải ảnh bìa hoặc nhập link ảnh";

    // Validate ticket tiers
    formData.ticketTypes.forEach((tier, i) => {
      if (!tier.name.trim()) errors[`tier_${i}_name`] = "Tên vé không được để trống";
      if (tier.price < 0) errors[`tier_${i}_price`] = "Giá vé không hợp lệ";
      if (tier.totalQuantity <= 0) errors[`tier_${i}_qty`] = "Số lượng phải > 0";
    });

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      toast.error("Vui lòng kiểm tra lại thông tin biểu mẫu");
      return;
    }

    const categoryNames: Record<string, string> = {
      music: "Âm nhạc & Concert",
      workshop: "Hội thảo & Workshop",
      sports: "Sự kiện Thể thao",
      arts: "Nghệ thuật & Kịch",
    };

    if (editingEventId) {
      void apiClient(`/api/admin/events/${editingEventId}`, {
        method: "PUT",
        body: JSON.stringify({
          title: formData.title,
          categorySlug: formData.categorySlug,
          categoryName: categoryNames[formData.categorySlug] || "Sự kiện",
          venue: formData.venue,
          city: formData.city,
          startTime: formData.startTime,
          endTime: formData.endTime,
          bannerUrl: formData.bannerUrl,
          description: formData.description,
          status: formData.status === "SOLD_OUT" ? "OPEN" : formData.status,
          ticketTypes: formData.ticketTypes.map((t) => ({
            name: t.name,
            price: Number(t.price),
            totalQuantity: Number(t.totalQuantity),
            maxPerOrder: Number(t.maxPerOrder),
            zone: t.zone,
            status: "OPEN",
          })),
        }),
      });
      // Update existing
      setEvents((prev) =>
        prev.map((item) => {
          if (item.id === editingEventId) {
            const minP = Math.min(...formData.ticketTypes.map((t) => t.price));
            const maxP = Math.max(...formData.ticketTypes.map((t) => t.price));
            return {
              ...item,
              title: formData.title,
              category: {
                id: 1,
                name: categoryNames[formData.categorySlug] || "Sự kiện",
                slug: formData.categorySlug,
              },
              venue: formData.venue,
              city: formData.city,
              startTime: formData.startTime,
              endTime: formData.endTime,
              bannerUrl: formData.bannerUrl,
              description: formData.description,
              status: formData.status,
              minPrice: minP,
              maxPrice: maxP,
              ticketTypes: formData.ticketTypes.map((t, idx) => ({
                id: item.ticketTypes[idx]?.id || Math.floor(Math.random() * 10000),
                name: t.name,
                price: Number(t.price),
                totalQuantity: Number(t.totalQuantity),
                soldQuantity: item.ticketTypes[idx]?.soldQuantity || 0,
                maxPerOrder: Number(t.maxPerOrder),
                status: "OPEN",
                benefits: item.ticketTypes[idx]?.benefits || ["Quyền lợi vé tiêu chuẩn"],
                color: t.color,
                zone: t.zone,
              })),
            };
          }
          return item;
        })
      );
      toast.success("Cập nhật sự kiện và cấu hình hạng vé thành công!");
    } else {
      // Create new event
      const newId = Math.max(...events.map((e) => e.id), 0) + 1;
      const slugGenerated = formData.title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)+/g, "");

      const minP = Math.min(...formData.ticketTypes.map((t) => t.price));
      const maxP = Math.max(...formData.ticketTypes.map((t) => t.price));

      const newEvent: MockEvent = {
        id: newId,
        title: formData.title,
        slug: slugGenerated || `event-${newId}`,
        category: {
          id: 1,
          name: categoryNames[formData.categorySlug] || "Sự kiện",
          slug: formData.categorySlug,
        },
        description: formData.description || "Mô tả sự kiện...",
        longDescription: formData.description || "Mô tả sự kiện chi tiết...",
        bannerUrl: formData.bannerUrl,
        venue: formData.venue,
        city: formData.city,
        startTime: formData.startTime,
        endTime: formData.endTime,
        status: formData.status,
        minPrice: minP,
        maxPrice: maxP,
        organizer: {
          name: "Ban Tổ Chức EzTicket",
          avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=200&q=80",
          contact: "admin@ezticket.vn",
        },
        ticketTypes: formData.ticketTypes.map((t, idx) => ({
          id: newId * 100 + idx + 1,
          name: t.name,
          price: Number(t.price),
          totalQuantity: Number(t.totalQuantity),
          soldQuantity: 0,
          maxPerOrder: Number(t.maxPerOrder),
          status: "OPEN",
          benefits: ["Quyền lợi tham gia sự kiện", "Vé điện tử QR"],
          color: t.color,
          zone: t.zone,
        })),
      };

      void apiClient("/api/admin/events", {
        method: "POST",
        body: JSON.stringify({
          title: formData.title,
          slug: slugGenerated || `event-${newId}`,
          categorySlug: formData.categorySlug,
          categoryName: categoryNames[formData.categorySlug] || "Sự kiện",
          venue: formData.venue,
          city: formData.city,
          startTime: formData.startTime,
          endTime: formData.endTime,
          bannerUrl: formData.bannerUrl,
          description: formData.description,
          status: formData.status === "SOLD_OUT" ? "OPEN" : formData.status,
          ticketTypes: formData.ticketTypes.map((t) => ({
            name: t.name,
            price: Number(t.price),
            totalQuantity: Number(t.totalQuantity),
            maxPerOrder: Number(t.maxPerOrder),
            zone: t.zone,
            status: "OPEN",
          })),
        }),
      });
      setEvents([newEvent, ...events]);
      toast.success("Tạo mới sự kiện và thiết lập giá vé thành công!");
    }

    setIsModalOpen(false);
  };

  // Delete Event
  const handleDeleteEvent = async (id: number, title: string) => {
    if (confirm(`Bạn có chắc chắn muốn xóa sự kiện "${title}"?`)) {
      const res = await apiClient(`/api/admin/events/${id}`, { method: "DELETE" });
      if (!res.ok && res.status === 409) {
        toast.error(res.message || "Không thể xóa sự kiện đã có đơn hàng phát sinh");
        return;
      }
      setEvents((prev) => prev.filter((e) => e.id !== id));
      toast.info(`Đã xóa sự kiện "${title}" khỏi hệ thống.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD5] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E]">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Quản lý Sự kiện & Hạng vé</h2>
            <p className="text-sm text-slate-500">
              Tạo mới sự kiện, cấu hình suất diễn và phân bổ số lượng vé bán
            </p>
          </div>
        </div>

        <Button onClick={handleOpenCreateModal} className="bg-[#0F766E] hover:bg-[#115E59] text-white gap-2 font-semibold">
          <Plus className="h-4 w-4" /> Tạo sự kiện mới
        </Button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Tìm theo tên sự kiện, địa điểm tổ chức..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-xs border-[#E2DDD5] bg-white focus:border-[#0F766E] focus:ring-[#0F766E]/20"
          />
        </div>

        <select
          aria-label="Lọc theo danh mục"
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="h-9 rounded-lg border border-[#E2DDD5] bg-white px-3 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
        >
          <option value="ALL">Tất cả danh mục ({events.length})</option>
          <option value="music">Âm nhạc & Concert</option>
          <option value="workshop">Hội thảo & Workshop</option>
          <option value="sports">Sự kiện Thể thao</option>
          <option value="arts">Nghệ thuật & Kịch</option>
        </select>
      </div>

      {/* Events Table */}
      <div className="rounded-xl border border-[#E2DDD5] bg-white overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F5F0] border-b border-[#E2DDD5] text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="p-3.5">Ảnh bìa & Tên sự kiện</th>
                <th className="p-3.5">Danh mục</th>
                <th className="p-3.5">Thời gian & Địa điểm</th>
                <th className="p-3.5">Cấu hình Hạng vé</th>
                <th className="p-3.5">Trạng thái</th>
                <th className="p-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2DDD5]">
              {filteredEvents.map((event) => (
                <tr key={event.id} className="hover:bg-[#F7F5F0] transition-colors">
                  {/* Thumbnail & Title */}
                  <td className="p-3.5">
                    <div className="flex items-center gap-3">
                      <img
                        src={event.bannerUrl}
                        alt=""
                        className="h-12 w-16 rounded-lg object-cover border border-[#E2DDD5] shrink-0"
                      />
                      <div className="min-w-0 max-w-xs">
                        <p className="font-bold text-slate-900 text-xs truncate">{event.title}</p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          #EVT-{event.id}
                        </p>
                      </div>
                    </div>
                  </td>

                  {/* Category */}
                  <td className="p-3.5">
                    <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#0F766E]/10 text-[#0F766E] border border-[#0F766E]/20">
                      {event.category.name}
                    </span>
                  </td>

                  {/* Dates & Location */}
                  <td className="p-3.5 space-y-0.5">
                    <div className="flex items-center gap-1 font-medium text-slate-900">
                      <Calendar className="h-3.5 w-3.5 text-[#0F766E]" />
                      <span>{new Date(event.startTime).toLocaleDateString("vi-VN")}</span>
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-slate-500">
                      <MapPin className="h-3 w-3 text-slate-400" />
                      <span className="truncate max-w-[150px]">{event.venue}, {event.city}</span>
                    </div>
                  </td>

                  {/* Ticket Tiers */}
                  <td className="p-3.5">
                    <div className="flex flex-wrap gap-1">
                      {event.ticketTypes.map((t) => (
                        <span
                          key={t.id}
                          className="px-1.5 py-0.5 rounded bg-[#F7F5F0] border border-[#E2DDD5] text-[10px] font-mono text-slate-700"
                        >
                          {t.name}: {t.price.toLocaleString("vi-VN")}₫ ({t.totalQuantity} vé)
                        </span>
                      ))}
                    </div>
                  </td>

                  {/* Status */}
                  <td className="p-3.5">
                    {event.status === "OPEN" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0]">
                        Đang mở bán
                      </span>
                    ) : event.status === "DRAFT" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A]">
                        Bản nháp
                      </span>
                    ) : event.status === "SOLD_OUT" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5]">
                        Hết vé
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#F3F4F6] text-[#374151] border border-[#D1D5DB]">
                        Đã đóng
                      </span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="p-3.5 text-right space-x-1 whitespace-nowrap">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleOpenEditModal(event)}
                      className="h-8 w-8 p-0"
                      title="Chỉnh sửa sự kiện & hạng vé"
                    >
                      <Edit className="h-3.5 w-3.5 text-primary" />
                    </Button>
                    <Link
                      href={`/events/${event.slug}`}
                      target="_blank"
                      className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-8 w-8 p-0")}
                      title="Xem trang hiển thị Client"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" />
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteEvent(event.id, event.title)}
                      className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                      title="Xóa sự kiện"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* CREATE / EDIT EVENT MODAL (Tiêu chuẩn 1 & 2) */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              {editingEventId ? "Chỉnh sửa Sự kiện & Cấu hình Hạng vé" : "Tạo mới Sự kiện & Đăng bán vé"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              Thiết lập các thông tin chi tiết sự kiện, tải ảnh bìa, chọn ngày bắt đầu/kết thúc và quy định giá từng hạng vé.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveEvent} className="space-y-6 py-2">
            {/* 1. Basic Information */}
            <div className="space-y-4 border-b border-border pb-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                1. Thông tin chung sự kiện
              </h4>

              {/* Title */}
              <div className="space-y-1.5">
                <Label htmlFor="evt-title" className="text-xs font-semibold">
                  Tên sự kiện / Chương trình <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="evt-title"
                  placeholder="Ví dụ: Đại Nhạc Hội EDM Festival 2026..."
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  className={formErrors.title ? "border-destructive" : ""}
                />
                {formErrors.title && (
                  <p className="text-[11px] text-destructive">{formErrors.title}</p>
                )}
              </div>

              {/* Category & Status */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="evt-category" className="text-xs font-semibold">
                    Danh mục sự kiện
                  </Label>
                  <select
                    id="evt-category"
                    value={formData.categorySlug}
                    onChange={(e) => setFormData({ ...formData, categorySlug: e.target.value })}
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                  >
                    <option value="music">Âm nhạc & Concert</option>
                    <option value="workshop">Hội thảo & Workshop</option>
                    <option value="sports">Sự kiện Thể thao</option>
                    <option value="arts">Nghệ thuật & Kịch</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="evt-status" className="text-xs font-semibold">
                    Trạng thái phát hành
                  </Label>
                  <select
                    id="evt-status"
                    value={formData.status}
                    onChange={(e) => setFormData({ ...formData, status: e.target.value as typeof formData.status })}
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                  >
                    <option value="OPEN">Mở bán ngay (OPEN)</option>
                    <option value="DRAFT">Lưu bản nháp (DRAFT)</option>
                    <option value="CLOSED">Tạm đóng bán vé (CLOSED)</option>
                    <option value="SOLD_OUT">Đã hết vé (SOLD OUT)</option>
                  </select>
                </div>
              </div>

              {/* Venue & City */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="evt-venue" className="text-xs font-semibold">
                    Địa điểm cụ thể <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="evt-venue"
                    placeholder="Trung tâm Hội nghị Quốc gia..."
                    value={formData.venue}
                    onChange={(e) => setFormData({ ...formData, venue: e.target.value })}
                    className={formErrors.venue ? "border-destructive" : ""}
                  />
                  {formErrors.venue && (
                    <p className="text-[11px] text-destructive">{formErrors.venue}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="evt-city" className="text-xs font-semibold">
                    Tỉnh / Thành phố
                  </Label>
                  <select
                    id="evt-city"
                    value={formData.city}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value as typeof formData.city })}
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                  >
                    <option value="Hà Nội">Hà Nội</option>
                    <option value="TP. Hồ Chí Minh">TP. Hồ Chí Minh</option>
                    <option value="Đà Nẵng">Đà Nẵng</option>
                    <option value="Cần Thơ">Cần Thơ</option>
                  </select>
                </div>
              </div>
            </div>

            {/* 2. Banner Image Upload & Date Selection (Tiêu chuẩn 1) */}
            <div className="space-y-4 border-b border-border pb-4">
              <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                2. Tải ảnh bìa & Lịch tổ chức (Start / End Date)
              </h4>

              {/* Banner Upload Box */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold">
                  Ảnh bìa sự kiện (Cover Image) <span className="text-destructive">*</span>
                </Label>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                  <div className="sm:col-span-8 flex items-center gap-2">
                    <Input
                      placeholder="Dán đường dẫn ảnh URL (https://...)"
                      value={formData.bannerUrl}
                      onChange={(e) => setFormData({ ...formData, bannerUrl: e.target.value })}
                      className="text-xs"
                    />
                    <label className={cn(buttonVariants({ variant: "outline", size: "sm" }), "cursor-pointer shrink-0")}>
                      <Upload className="h-3.5 w-3.5 mr-1.5" /> Tải tệp lên
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImageFileUpload}
                      />
                    </label>
                  </div>
                  {/* Image Preview Box */}
                  <div className="sm:col-span-4 h-20 rounded-lg overflow-hidden border border-border bg-muted flex items-center justify-center relative">
                    {formData.bannerUrl ? (
                      <img
                        src={formData.bannerUrl}
                        alt="Preview"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                        <ImageIcon className="h-4 w-4" /> Chưa có ảnh
                      </span>
                    )}
                  </div>
                </div>
                {formErrors.bannerUrl && (
                  <p className="text-[11px] text-destructive">{formErrors.bannerUrl}</p>
                )}
              </div>

              {/* Start & End Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label htmlFor="evt-start" className="text-xs font-semibold">
                    Ngày & Giờ bắt đầu <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="evt-start"
                    type="datetime-local"
                    value={formData.startTime}
                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                    className={`text-xs ${formErrors.startTime ? "border-destructive" : ""}`}
                  />
                  {formErrors.startTime && (
                    <p className="text-[11px] text-destructive">{formErrors.startTime}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="evt-end" className="text-xs font-semibold">
                    Ngày & Giờ kết thúc <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="evt-end"
                    type="datetime-local"
                    value={formData.endTime}
                    onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                    className={`text-xs ${formErrors.endTime ? "border-destructive" : ""}`}
                  />
                  {formErrors.endTime && (
                    <p className="text-[11px] text-destructive">{formErrors.endTime}</p>
                  )}
                </div>
              </div>
            </div>

            {/* 3. Flexible Multi-Tier Ticket Configuration (Tiêu chuẩn 2) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                    3. Cấu hình các hạng vé phát hành (Ticket Tiers)
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Quy định tên vé, giá bán (VNĐ) và tổng số lượng phát hành tối đa
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddTicketTier}
                  className="gap-1.5 text-xs border-primary/40 text-primary"
                >
                  <Plus className="h-3.5 w-3.5" /> Thêm hạng vé
                </Button>
              </div>

              {/* Dynamic Ticket Tiers Inputs */}
              <div className="space-y-3">
                {formData.ticketTypes.map((tier, index) => (
                  <div
                    key={index}
                    className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-3 relative group"
                  >
                    <div className="flex items-center justify-between border-b border-border/50 pb-2">
                      <div className="flex items-center gap-2">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/20 text-primary font-bold text-[10px]">
                          {index + 1}
                        </span>
                        <span className="font-bold text-xs">Hạng vé #{index + 1}</span>
                      </div>
                      {formData.ticketTypes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveTicketTier(index)}
                          className="text-xs text-destructive hover:underline flex items-center gap-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Xóa
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
                      {/* Name */}
                      <div className="sm:col-span-2 space-y-1">
                        <label className="font-semibold text-muted-foreground">Tên hạng vé</label>
                        <Input
                          placeholder="VIP Hoàng Gia, Standard A..."
                          value={tier.name}
                          onChange={(e) => handleUpdateTicketTier(index, "name", e.target.value)}
                          className="h-8 text-xs"
                        />
                      </div>

                      {/* Price */}
                      <div className="space-y-1">
                        <label className="font-semibold text-muted-foreground">Giá bán (VNĐ)</label>
                        <Input
                          type="number"
                          min="0"
                          step="10000"
                          value={tier.price}
                          onChange={(e) =>
                            handleUpdateTicketTier(index, "price", Number(e.target.value))
                          }
                          className="h-8 text-xs font-mono"
                        />
                      </div>

                      {/* Total Quantity */}
                      <div className="space-y-1">
                        <label className="font-semibold text-muted-foreground">Số lượng tối đa</label>
                        <Input
                          type="number"
                          min="1"
                          value={tier.totalQuantity}
                          onChange={(e) =>
                            handleUpdateTicketTier(index, "totalQuantity", Number(e.target.value))
                          }
                          className="h-8 text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <DialogFooter className="border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(false)}
              >
                Hủy bỏ
              </Button>
              <Button type="submit" className="gap-1.5 shadow-sm shadow-primary/25">
                <CheckCircle2 className="h-4 w-4" />
                {editingEventId ? "Lưu thay đổi" : "Xuất bản sự kiện"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
