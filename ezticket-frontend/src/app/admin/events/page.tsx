"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { type MockEvent, type MockTicketType } from "@/data/mock-events";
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
import { apiClient, unwrapEnvelope } from "@/lib/api";

interface AdminEventApiDto {
  id: number;
  title: string;
  slug: string;
  categoryId?: number;
  categoryName?: string;
  categorySlug?: string;
  organizerId?: number;
  organizerName?: string;
  organizerLogoUrl?: string;
  description?: string;
  bannerUrl?: string;
  venue: string;
  city?: string;
  startTime?: string;
  endTime?: string;
  status: string;
  showings?: Array<{ id: number; startTime?: string; endTime?: string; status?: string }>;
  ticketTypes?: Array<{
    id: number;
    showingId?: number;
    name: string;
    price: number;
    totalQuantity: number;
    soldQuantity: number;
    maxPerOrder: number;
    zone?: string;
    description?: string;
    status: string;
  }>;
}

interface CategoryOption {
  id?: number;
  name: string;
  slug: string;
}

type AdminEventRow = Omit<MockEvent, "city" | "ticketTypes"> & {
  city: string;
  showingCount?: number;
  showings?: Array<{ id: number; startTime?: string; endTime?: string; status?: string }>;
  ticketTypes: Array<MockTicketType & { showingId?: number; description?: string }>;
};

const DEFAULT_CATEGORIES: CategoryOption[] = [
  { id: 1, name: "Âm nhạc & Concert", slug: "am-nhac" },
  { id: 2, name: "Hội thảo & Workshop", slug: "hoi-thao-workshop" },
  { id: 3, name: "Sự kiện Thể thao", slug: "the-thao" },
  { id: 4, name: "Sân khấu & Nghệ thuật", slug: "san-khau-nghe-thuat" },
  { id: 5, name: "Khác", slug: "khac" },
];

const DEFAULT_CITIES = ["Hà Nội", "TP. Hồ Chí Minh", "Đà Nẵng", "Cần Thơ"];

function normalizeCityName(raw?: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "Hà Nội";
  const lower = trimmed.toLowerCase();
  if (lower === "ha noi" || lower === "hanoi" || lower === "hà nội") return "Hà Nội";
  if (
    lower === "tp. ho chi minh" ||
    lower === "ho chi minh" ||
    lower === "hcm" ||
    lower === "tp hcm" ||
    lower === "tp. hồ chí minh"
  ) {
    return "TP. Hồ Chí Minh";
  }
  if (lower === "da nang" || lower === "danang" || lower === "đà nẵng") return "Đà Nẵng";
  if (lower === "can tho" || lower === "cantho" || lower === "cần thơ") return "Cần Thơ";
  return trimmed;
}

function canonicalCategorySlug(slug?: string): string {
  const s = (slug || "").trim().toLowerCase();
  if (s === "music") return "am-nhac";
  if (s === "sports" || s === "sport") return "the-thao";
  if (s === "workshop" || s === "tech" || s === "cong-nghe") return "hoi-thao-workshop";
  if (s === "arts" || s === "theatersandart") return "san-khau-nghe-thuat";
  return s || "am-nhac";
}

function mapAdminEventDtoToView(e: AdminEventApiDto): AdminEventRow {
  const tiers = (e.ticketTypes || []).map((t, idx) => ({
    id: t.id,
    showingId: t.showingId,
    name: t.name,
    price: Number(t.price),
    totalQuantity: t.totalQuantity,
    soldQuantity: t.soldQuantity ?? 0,
    maxPerOrder: t.maxPerOrder || 4,
    status: (["OPEN", "SOLD_OUT", "CLOSED"].includes(t.status) ? t.status : "OPEN") as "OPEN" | "SOLD_OUT" | "CLOSED",
    benefits: ["Vé điện tử QR", "Vào cổng sự kiện"],
    color: idx === 0 ? "amber" : idx === 1 ? "blue" : "emerald",
    zone: t.zone || "Khu vực chính",
    description: t.description || "",
  }));
  const prices = tiers.map((t) => t.price);
  return {
    id: e.id,
    title: e.title,
    slug: e.slug,
    category: {
      id: e.categoryId || 1,
      name: e.categoryName || "Sự kiện",
      slug: e.categorySlug || "am-nhac",
    },
    description: e.description || "",
    longDescription: e.description || "",
    bannerUrl: e.bannerUrl || "/event-placeholder.svg",
    venue: e.venue,
    city: normalizeCityName(e.city),
    startTime: e.startTime || "2026-11-25T19:30:00",
    endTime: e.endTime || "2026-11-25T23:00:00",
    status: (["OPEN", "SOLD_OUT", "CLOSED", "ENDED", "DRAFT"].includes(e.status)
      ? e.status
      : "OPEN") as MockEvent["status"],
    minPrice: prices.length > 0 ? Math.min(...prices) : 0,
    maxPrice: prices.length > 0 ? Math.max(...prices) : 0,
    showingCount: e.showings?.length ?? 1,
    showings: e.showings,
    organizer: {
      name: e.organizerName || "Ban Tổ Chức EzTicket",
      avatar: e.organizerLogoUrl || "/event-placeholder.svg",
      contact: "admin@ezticket.vn",
    },
    ticketTypes: tiers,
  };
}

export default function AdminEventsPage() {
  const [events, setEvents] = useState<AdminEventRow[]>([]);
  const [categoriesList, setCategoriesList] = useState<CategoryOption[]>(DEFAULT_CATEGORIES);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");

  useEffect(() => {
    let active = true;
    apiClient<unknown>("/api/categories")
      .then((res) => {
        const cats = unwrapEnvelope<Array<{ id: number; name: string; slug: string }>>(res.data);
        if (active && res.ok && Array.isArray(cats) && cats.length > 0) {
          setCategoriesList(cats.map((c) => ({ id: c.id, name: c.name, slug: c.slug })));
        }
      })
      .catch(() => {});

    apiClient<unknown>("/api/admin/events")
      .then((res) => {
        const list = unwrapEnvelope<AdminEventApiDto[]>(res.data);
        if (!active || !res.ok || !Array.isArray(list)) return;
        setEvents(list.map(mapAdminEventDtoToView));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Modal State for Create / Edit
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [editingShowingCount, setEditingShowingCount] = useState<number>(1);
  const [editingShowings, setEditingShowings] = useState<
    Array<{ id: number; startTime?: string; endTime?: string; status?: string }>
  >([]);
  const [newShowingStart, setNewShowingStart] = useState("");
  const [newShowingEnd, setNewShowingEnd] = useState("");
  const [isMutatingShowing, setIsMutatingShowing] = useState(false);
  const [isUploadingBanner, setIsUploadingBanner] = useState(false);
  const [isUploadingOrganizerLogo, setIsUploadingOrganizerLogo] = useState(false);
  const [isSavingEvent, setIsSavingEvent] = useState(false);

  // Event Form State
  const [formData, setFormData] = useState<{
    title: string;
    categorySlug: string;
    venue: string;
    city: string;
    startTime: string;
    endTime: string;
    bannerUrl: string;
    organizerName: string;
    organizerLogoUrl: string;
    description: string;
    status: "OPEN" | "SOLD_OUT" | "CLOSED" | "ENDED" | "DRAFT";
    ticketTypes: {
      id?: number;
      showingId?: number;
      name: string;
      price: number;
      totalQuantity: number;
      maxPerOrder: number;
      zone: string;
      description?: string;
      color: string;
      status?: "OPEN" | "SOLD_OUT" | "CLOSED";
    }[];
  }>({
    title: "",
    categorySlug: "am-nhac",
    venue: "",
    city: "Hà Nội",
    startTime: "",
    endTime: "",
    bannerUrl: "",
    organizerName: "Ban Tổ Chức EzTicket",
    organizerLogoUrl: "",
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

  // Filtered Events (khớp chính xác cả slug thực tế trong DB lẫn slug bí danh)
  const filteredEvents = events.filter((e) => {
    const matchSearch =
      e.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.venue.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.city.toLowerCase().includes(searchQuery.toLowerCase());
    const matchCategory =
      selectedCategory === "ALL" ||
      e.category.slug === selectedCategory ||
      canonicalCategorySlug(e.category.slug) === canonicalCategorySlug(selectedCategory);
    return matchSearch && matchCategory;
  });

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setEditingEventId(null);
    setEditingShowingCount(1);
    setEditingShowings([]);
    const defaultSlug = categoriesList[0]?.slug || "am-nhac";
    setFormData({
      title: "",
      categorySlug: defaultSlug,
      venue: "",
      city: "Hà Nội",
      startTime: "2026-11-25T19:30",
      endTime: "2026-11-25T23:00",
      bannerUrl: "https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1200&q=80",
      organizerName: "Ban Tổ Chức EzTicket",
      organizerLogoUrl: "",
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
  const handleOpenEditModal = (event: AdminEventRow) => {
    setEditingEventId(event.id);
    setEditingShowingCount(event.showingCount ?? 1);
    setEditingShowings(event.showings ?? []);
    setNewShowingStart("");
    setNewShowingEnd("");
    const matchedCat =
      categoriesList.find(
        (c) =>
          c.slug === event.category.slug ||
          canonicalCategorySlug(c.slug) === canonicalCategorySlug(event.category.slug)
      )?.slug || event.category.slug;
    setFormData({
      title: event.title,
      categorySlug: matchedCat,
      venue: event.venue,
      city: normalizeCityName(event.city),
      startTime: event.startTime.substring(0, 16),
      endTime: event.endTime ? event.endTime.substring(0, 16) : "",
      bannerUrl: event.bannerUrl,
      organizerName: event.organizer?.name || "Ban Tổ Chức EzTicket",
      organizerLogoUrl:
        event.organizer?.avatar && event.organizer.avatar !== "/event-placeholder.svg"
          ? event.organizer.avatar
          : "",
      description: event.description,
      status: event.status,
      ticketTypes: event.ticketTypes.map((t) => ({
        id: t.id,
        showingId: t.showingId,
        name: t.name,
        price: t.price,
        totalQuantity: t.totalQuantity,
        maxPerOrder: t.maxPerOrder,
        zone: t.zone,
        description: t.description,
        color: t.color,
        status: t.status,
      })),
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const syncEventShowingsFromBackend = async (targetEventId: number) => {
    const res = await apiClient<unknown>(`/api/admin/events/${targetEventId}/showings`);
    const list = unwrapEnvelope<
      Array<{ id: number; startTime?: string; endTime?: string; status?: string }>
    >(res.data);
    if (res.ok && Array.isArray(list)) {
      setEditingShowings(list);
      setEditingShowingCount(list.length);
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === targetEventId
            ? {
                ...ev,
                showingCount: list.length,
                showings: list,
                startTime: list[0]?.startTime || ev.startTime,
                endTime: list[list.length - 1]?.endTime || ev.endTime,
              }
            : ev
        )
      );
      if (list.length === 1 && list[0].startTime) {
        setFormData((prev) => ({
          ...prev,
          startTime: list[0].startTime!.substring(0, 16),
          endTime: list[0].endTime ? list[0].endTime.substring(0, 16) : prev.endTime,
        }));
      }
    }
  };

  const handleCreateShowingInModal = async () => {
    if (!editingEventId || isMutatingShowing) return;
    if (!newShowingStart) {
      toast.error("Vui lòng chọn thời gian bắt đầu cho suất diễn mới");
      return;
    }
    setIsMutatingShowing(true);
    try {
      const res = await apiClient<unknown>(`/api/admin/events/${editingEventId}/showings`, {
        method: "POST",
        body: JSON.stringify({
          startTime: newShowingStart,
          endTime: newShowingEnd || undefined,
          status: "OPEN",
        }),
      });
      if (!res.ok) {
        toast.error(res.message || "Không thể thêm suất diễn mới");
        return;
      }
      setNewShowingStart("");
      setNewShowingEnd("");
      await syncEventShowingsFromBackend(editingEventId);
      toast.success("Đã thêm suất diễn mới thành công!");
    } finally {
      setIsMutatingShowing(false);
    }
  };

  const handleUpdateShowingInModal = async (showingItem: {
    id: number;
    startTime?: string;
    endTime?: string;
    status?: string;
  }) => {
    if (!editingEventId || isMutatingShowing) return;
    setIsMutatingShowing(true);
    try {
      const res = await apiClient<unknown>(`/api/admin/showings/${showingItem.id}`, {
        method: "PUT",
        body: JSON.stringify({
          startTime: showingItem.startTime,
          endTime: showingItem.endTime || undefined,
          status: showingItem.status || "OPEN",
        }),
      });
      if (!res.ok) {
        toast.error(res.message || "Cập nhật suất diễn thất bại");
        return;
      }
      await syncEventShowingsFromBackend(editingEventId);
      toast.success(`Đã cập nhật lịch suất diễn #${showingItem.id}`);
    } finally {
      setIsMutatingShowing(false);
    }
  };

  const handleDeleteShowingInModal = async (showingIdToRemove: number) => {
    if (!editingEventId || isMutatingShowing) return;
    if (!confirm(`Xác nhận xóa suất diễn #${showingIdToRemove}?`)) return;
    setIsMutatingShowing(true);
    try {
      const res = await apiClient<unknown>(`/api/admin/showings/${showingIdToRemove}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error(res.message || "Không thể xóa suất diễn này");
        return;
      }
      setFormData((prev) => ({
        ...prev,
        ticketTypes: prev.ticketTypes.filter((t) => t.showingId !== showingIdToRemove),
      }));
      await syncEventShowingsFromBackend(editingEventId);
      toast.info(`Đã xóa suất diễn #${showingIdToRemove}`);
    } finally {
      setIsMutatingShowing(false);
    }
  };

  // Add / Remove Ticket Tiers in Sub-form (Tiêu chuẩn 2)
  const handleAddTicketTier = () => {
    const defaultShowingId = editingShowings[0]?.id;
    setFormData((prev) => ({
      ...prev,
      ticketTypes: [
        ...prev.ticketTypes,
        {
          showingId: defaultShowingId,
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

  // Upload ảnh bìa trực tiếp lên Cloudinary (thư mục ticketbox_banners, tự động chống trùng lặp SHA-256)
  const handleImageFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setIsUploadingBanner(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "ticketbox_banners");

      const res = await apiClient<unknown>("/api/admin/events/banner?folder=ticketbox_banners", {
        method: "POST",
        body: fd,
      });

      const uploaded = unwrapEnvelope<{ url?: string; publicId?: string; reused?: boolean }>(res.data);
      if (res.ok && uploaded?.url) {
        setFormData((prev) => ({ ...prev, bannerUrl: uploaded.url! }));
        setFormErrors((prev) => ({ ...prev, bannerUrl: undefined }));
        toast.success(
          uploaded.reused
            ? "Ảnh đã có sẵn trên Cloudinary — tái sử dụng link hiện có!"
            : "Đã tải ảnh lên Cloudinary (ticketbox_banners) thành công!"
        );
      } else {
        toast.error(res.message || "Không thể tải ảnh lên Cloudinary. Vui lòng thử lại.");
      }
    } catch {
      toast.error("Lỗi kết nối máy chủ khi tải ảnh lên Cloudinary.");
    } finally {
      setIsUploadingBanner(false);
    }
  };

  // Upload logo Ban tổ chức trực tiếp lên Cloudinary (thư mục ticketbox_organizers, tự động chống trùng lặp)
  const handleOrganizerLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setIsUploadingOrganizerLogo(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("folder", "ticketbox_organizers");

      const res = await apiClient<unknown>("/api/admin/events/banner?folder=ticketbox_organizers", {
        method: "POST",
        body: fd,
      });

      const uploaded = unwrapEnvelope<{ url?: string; publicId?: string; reused?: boolean }>(res.data);
      if (res.ok && uploaded?.url) {
        setFormData((prev) => ({ ...prev, organizerLogoUrl: uploaded.url! }));
        toast.success(
          uploaded.reused
            ? "Logo đã có sẵn trên Cloudinary — tái sử dụng link hiện có!"
            : "Đã tải logo Ban tổ chức lên Cloudinary (ticketbox_organizers) thành công!"
        );
      } else {
        toast.error(res.message || "Không thể tải logo lên Cloudinary. Vui lòng thử lại.");
      }
    } catch {
      toast.error("Lỗi kết nối máy chủ khi tải logo lên Cloudinary.");
    } finally {
      setIsUploadingOrganizerLogo(false);
    }
  };

  // Validation & Save Form (đợi kết quả thực tế từ Backend, sử dụng ID thật trong PostgreSQL)
  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingEvent || isUploadingBanner || isUploadingOrganizerLogo) return;

    const errors: Record<string, string | undefined> = {};

    if (!formData.title.trim()) errors.title = "Tên sự kiện không được để trống";
    if (!formData.venue.trim()) errors.venue = "Địa điểm tổ chức không được để trống";
    if (editingShowingCount <= 1) {
      if (!formData.startTime) errors.startTime = "Vui lòng chọn ngày bắt đầu";
      if (!formData.endTime) errors.endTime = "Vui lòng chọn ngày kết thúc";
      if (
        formData.startTime &&
        formData.endTime &&
        new Date(formData.endTime) <= new Date(formData.startTime)
      ) {
        errors.endTime = "Ngày kết thúc phải diễn ra sau ngày bắt đầu";
      }
    }
    if (!formData.bannerUrl.trim()) {
      errors.bannerUrl = "Vui lòng tải ảnh bìa lên Cloudinary hoặc nhập link ảnh";
    } else if (formData.bannerUrl.trim().startsWith("blob:")) {
      errors.bannerUrl = "Đường dẫn ảnh tạm thời không hợp lệ, vui lòng tải lại ảnh lên Cloudinary";
    }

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

    const selectedCatObj = categoriesList.find(
      (c) =>
        c.slug === formData.categorySlug ||
        canonicalCategorySlug(c.slug) === canonicalCategorySlug(formData.categorySlug)
    );

    const slugGenerated = formData.title
      .toLowerCase()
      .replace(/đ/g, "d")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");

    const payload = {
      title: formData.title.trim(),
      slug: editingEventId ? undefined : slugGenerated || undefined,
      categoryId: selectedCatObj?.id,
      categorySlug: selectedCatObj?.slug || formData.categorySlug,
      categoryName: selectedCatObj?.name || "Sự kiện",
      venue: formData.venue.trim(),
      city: normalizeCityName(formData.city),
      startTime: editingShowingCount > 1 ? undefined : formData.startTime,
      endTime: editingShowingCount > 1 ? undefined : formData.endTime,
      bannerUrl: formData.bannerUrl.trim(),
      organizerName: formData.organizerName.trim() || undefined,
      organizerLogoUrl: formData.organizerLogoUrl.trim() || undefined,
      description: formData.description,
      status: formData.status === "SOLD_OUT" ? "OPEN" : formData.status,
      reconcileAllShowings: Boolean(editingEventId),
      ticketTypes: formData.ticketTypes.map((t) => ({
        id: t.id,
        showingId: t.showingId,
        name: t.name.trim(),
        price: Number(t.price),
        totalQuantity: Number(t.totalQuantity),
        maxPerOrder: Number(t.maxPerOrder),
        zone: t.zone,
        description: t.description,
        status: t.status || "OPEN",
      })),
    };

    setIsSavingEvent(true);
    try {
      if (editingEventId) {
        const res = await apiClient<unknown>(`/api/admin/events/${editingEventId}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          toast.error(res.message || "Cập nhật sự kiện thất bại. Vui lòng kiểm tra lại dữ liệu.");
          return;
        }
        const saved = unwrapEnvelope<AdminEventApiDto>(res.data);
        if (saved?.id) {
          const mapped = mapAdminEventDtoToView(saved);
          setEvents((prev) => prev.map((item) => (item.id === editingEventId ? mapped : item)));
        }
        toast.success("Cập nhật sự kiện và cấu hình hạng vé thành công!");
      } else {
        const res = await apiClient<unknown>("/api/admin/events", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          toast.error(res.message || "Tạo sự kiện mới thất bại. Vui lòng thử lại.");
          return;
        }
        const saved = unwrapEnvelope<AdminEventApiDto>(res.data);
        if (saved?.id) {
          setEvents((prev) => [mapAdminEventDtoToView(saved), ...prev]);
        }
        toast.success("Tạo mới sự kiện và lưu ảnh Cloudinary thành công!");
      }
      setIsModalOpen(false);
    } finally {
      setIsSavingEvent(false);
    }
  };

  // Delete Event
  const handleDeleteEvent = async (id: number, title: string) => {
    if (confirm(`Bạn có chắc chắn muốn xóa sự kiện "${title}"?`)) {
      const res = await apiClient(`/api/admin/events/${id}`, { method: "DELETE" });
      if (!res.ok) {
        toast.error(res.message || "Không thể xóa sự kiện khỏi hệ thống");
        return;
      }
      setEvents((prev) => prev.filter((e) => e.id !== id));
      toast.info(`Đã xóa sự kiện "${title}" khỏi hệ thống.`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Quick Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400">
            <Calendar className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">Quản lý Sự kiện &amp; Hạng vé</h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Tạo mới sự kiện, cấu hình suất diễn và phân bổ số lượng vé bán ({events.length} sự kiện)
            </p>
          </div>
        </div>

        <Button
          onClick={handleOpenCreateModal}
          className="bg-[#0F766E] hover:bg-[#115E59] text-white gap-2 font-semibold rounded-xl cursor-pointer"
        >
          <Plus className="h-4 w-4" /> Tạo sự kiện mới
        </Button>
      </div>

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Tìm theo tên sự kiện, địa điểm tổ chức..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-xs bg-card border-border rounded-xl"
          />
        </div>

        <select
          aria-label="Lọc theo danh mục"
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
          className="h-9 w-full sm:w-auto rounded-xl border border-border bg-card px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
        >
          <option value="ALL">Tất cả danh mục ({events.length})</option>
          {categoriesList.map((cat) => (
            <option key={cat.slug} value={cat.slug}>
              {cat.name}
            </option>
          ))}
        </select>
      </div>

      {/* Events Table */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="p-3.5">Ảnh bìa &amp; Tên sự kiện</th>
                <th className="p-3.5">Danh mục</th>
                <th className="p-3.5">Thời gian &amp; Địa điểm</th>
                <th className="p-3.5">Cấu hình Hạng vé</th>
                <th className="p-3.5">Trạng thái</th>
                <th className="p-3.5 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredEvents.map((event) => (
                <tr key={event.id} className="hover:bg-muted/30 transition-colors">
                  <td className="p-3.5">
                    <div className="flex items-center gap-3">
                      <img
                        src={event.bannerUrl}
                        alt=""
                        onError={(e) => {
                          e.currentTarget.src = "/event-placeholder.svg";
                        }}
                        className="h-12 w-16 rounded-lg object-cover border border-border shrink-0"
                      />
                      <div className="min-w-0 max-w-xs">
                        <p className="font-bold text-foreground text-xs truncate">{event.title}</p>
                        <p className="text-[11px] text-muted-foreground font-mono">
                          #EVT-{event.id}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="p-3.5">
                    <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400 border border-[#0F766E]/20">
                      {event.category.name}
                    </span>
                  </td>

                  <td className="p-3.5 space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium text-foreground">
                      <Calendar className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
                      <span>{new Date(event.startTime).toLocaleDateString("vi-VN")}</span>
                      {(event.showingCount ?? 1) > 1 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400 text-[10px] font-bold">
                          {event.showingCount} suất
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate max-w-[160px]">
                        {event.venue}, {event.city}
                      </span>
                    </div>
                  </td>

                  <td className="p-3.5">
                    <div className="flex flex-wrap gap-1">
                      {event.ticketTypes.map((t) => (
                        <span
                          key={t.id}
                          className="px-1.5 py-0.5 rounded bg-background border border-border text-[10px] font-mono text-foreground"
                        >
                          {t.name}: {t.price.toLocaleString("vi-VN")}₫ ({t.soldQuantity}/{t.totalQuantity})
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
                    ) : event.status === "ENDED" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-200 text-slate-700 border border-slate-300">
                        Đã kết thúc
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
                    {categoriesList.map((cat) => (
                      <option key={cat.slug} value={cat.slug}>
                        {cat.name}
                      </option>
                    ))}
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
                    <option value="ENDED">Đã kết thúc (ENDED)</option>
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
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                    className="w-full h-9 rounded-lg border border-border bg-background px-3 text-xs"
                  >
                    {Array.from(new Set([...DEFAULT_CITIES, formData.city].filter(Boolean))).map(
                      (cityOpt) => (
                        <option key={cityOpt} value={cityOpt}>
                          {cityOpt}
                        </option>
                      )
                    )}
                  </select>
                </div>
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <Label htmlFor="evt-desc" className="text-xs font-semibold">
                  Mô tả chi tiết sự kiện
                </Label>
                <textarea
                  id="evt-desc"
                  rows={3}
                  placeholder="Giới thiệu nội dung chương trình, nghệ sĩ khách mời, quy định check-in..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary/20 resize-none"
                />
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
                    <label
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "cursor-pointer shrink-0",
                        isUploadingBanner && "opacity-60 pointer-events-none"
                      )}
                    >
                      <Upload className="h-3.5 w-3.5 mr-1.5" />
                      {isUploadingBanner ? "Đang tải lên…" : "Tải lên Cloudinary"}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingBanner}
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

              {/* Organizer Name & Logo Upload Box (ticketbox_organizers) */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-5 space-y-1.5">
                  <Label htmlFor="evt-org-name" className="text-xs font-semibold">
                    Đơn vị Tổ chức (Organizer)
                  </Label>
                  <Input
                    id="evt-org-name"
                    placeholder="Tên Ban tổ chức..."
                    value={formData.organizerName}
                    onChange={(e) => setFormData({ ...formData, organizerName: e.target.value })}
                    className="text-xs"
                  />
                </div>
                <div className="sm:col-span-7 space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Logo Ban tổ chức (Cloudinary — ticketbox_organizers)
                  </Label>
                  <div className="flex items-center gap-2">
                    <Input
                      placeholder="Link logo (https://res.cloudinary.com/...)"
                      value={formData.organizerLogoUrl}
                      onChange={(e) => setFormData({ ...formData, organizerLogoUrl: e.target.value })}
                      className="text-xs"
                    />
                    <label
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "cursor-pointer shrink-0",
                        isUploadingOrganizerLogo && "opacity-60 pointer-events-none"
                      )}
                    >
                      <Upload className="h-3.5 w-3.5 mr-1.5" />
                      {isUploadingOrganizerLogo ? "Đang tải…" : "Tải Logo"}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isUploadingOrganizerLogo}
                        className="hidden"
                        onChange={handleOrganizerLogoUpload}
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Start & End Dates (Single-Showing or New Event) */}
              {editingShowingCount <= 1 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="evt-start" className="text-xs font-semibold">
                      Ngày &amp; Giờ bắt đầu <span className="text-destructive">*</span>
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
                      Ngày &amp; Giờ kết thúc <span className="text-destructive">*</span>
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
              )}

              {/* Multi-Showing Manager (when editing an existing event) */}
              {editingEventId !== null && (
                <div className="p-3.5 rounded-xl border border-border bg-muted/20 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-foreground">
                        Quản lý Suất diễn của Sự kiện ({editingShowings.length} suất)
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        Thêm ca biểu diễn mới, cập nhật giờ diễn hoặc đóng/xóa suất chưa phát sinh đơn hàng
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {editingShowings.map((sh, sIdx) => (
                      <div
                        key={sh.id}
                        className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center p-2.5 rounded-lg bg-background border border-border text-xs"
                      >
                        <div className="sm:col-span-2 font-mono font-bold text-[#0F766E] dark:text-teal-400">
                          Suất #{sIdx + 1} (ID:{sh.id})
                        </div>
                        <div className="sm:col-span-3">
                          <Input
                            type="datetime-local"
                            aria-label={`Giờ bắt đầu suất ${sh.id}`}
                            value={(sh.startTime || "").substring(0, 16)}
                            onChange={(e) =>
                              setEditingShowings((prev) =>
                                prev.map((item) =>
                                  item.id === sh.id ? { ...item, startTime: e.target.value } : item
                                )
                              )
                            }
                            className="h-8 text-[11px]"
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <Input
                            type="datetime-local"
                            aria-label={`Giờ kết thúc suất ${sh.id}`}
                            value={(sh.endTime || "").substring(0, 16)}
                            onChange={(e) =>
                              setEditingShowings((prev) =>
                                prev.map((item) =>
                                  item.id === sh.id ? { ...item, endTime: e.target.value } : item
                                )
                              )
                            }
                            className="h-8 text-[11px]"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <select
                            aria-label={`Trạng thái suất ${sh.id}`}
                            value={sh.status || "OPEN"}
                            onChange={(e) =>
                              setEditingShowings((prev) =>
                                prev.map((item) =>
                                  item.id === sh.id ? { ...item, status: e.target.value } : item
                                )
                              )
                            }
                            className="h-8 w-full rounded-md border border-border bg-background px-2 text-[11px]"
                          >
                            <option value="OPEN">OPEN</option>
                            <option value="CLOSED">CLOSED</option>
                            <option value="CANCELLED">CANCELLED</option>
                          </select>
                        </div>
                        <div className="sm:col-span-2 flex items-center justify-end gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isMutatingShowing}
                            onClick={() => void handleUpdateShowingInModal(sh)}
                            className="h-7 px-2 text-[11px]"
                          >
                            Lưu
                          </Button>
                          {editingShowings.length > 1 && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={isMutatingShowing}
                              onClick={() => void handleDeleteShowingInModal(sh.id)}
                              className="h-7 px-2 text-[11px] text-destructive hover:text-destructive"
                            >
                              Xóa
                            </Button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Add New Showing Row */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end pt-2 border-t border-border/60">
                    <div className="sm:col-span-4 space-y-1">
                      <label className="text-[11px] font-semibold text-muted-foreground">
                        Bắt đầu suất diễn mới
                      </label>
                      <Input
                        type="datetime-local"
                        value={newShowingStart}
                        onChange={(e) => setNewShowingStart(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-4 space-y-1">
                      <label className="text-[11px] font-semibold text-muted-foreground">
                        Kết thúc (tùy chọn)
                      </label>
                      <Input
                        type="datetime-local"
                        value={newShowingEnd}
                        onChange={(e) => setNewShowingEnd(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isMutatingShowing}
                        onClick={() => void handleCreateShowingInModal()}
                        className="w-full h-8 text-xs gap-1.5 border-[#0F766E]/40 text-[#0F766E] dark:text-teal-300"
                      >
                        <Plus className="h-3.5 w-3.5" /> Thêm suất diễn mới
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Flexible Multi-Tier Ticket Configuration (Tiêu chuẩn 2) */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-primary">
                    3. Cấu hình các hạng vé phát hành (Ticket Tiers)
                  </h4>
                  <p className="text-[11px] text-muted-foreground">
                    Quy định tên vé, suất diễn áp dụng, giá bán (VNĐ) và tổng số lượng phát hành tối đa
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
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/20 text-primary font-bold text-[10px]">
                          {index + 1}
                        </span>
                        <span className="font-bold text-xs">Hạng vé #{index + 1}</span>
                        {editingShowings.length > 0 && (
                          <select
                            aria-label={`Chọn suất diễn cho hạng vé ${index + 1}`}
                            value={tier.showingId ?? editingShowings[0]?.id ?? ""}
                            onChange={(e) =>
                              handleUpdateTicketTier(
                                index,
                                "showingId",
                                Number(e.target.value) || undefined
                              )
                            }
                            className="h-7 rounded-md border border-border bg-background px-2 text-[11px] font-medium text-foreground"
                          >
                            {editingShowings.map((s, sIdx) => (
                              <option key={s.id} value={s.id}>
                                Suất #{sIdx + 1}
                                {s.startTime
                                  ? ` · ${new Date(s.startTime).toLocaleString("vi-VN", {
                                      day: "2-digit",
                                      month: "2-digit",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}`
                                  : ""}
                              </option>
                            ))}
                          </select>
                        )}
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
              <Button
                type="submit"
                disabled={isSavingEvent || isUploadingBanner || isUploadingOrganizerLogo}
                className="gap-1.5 shadow-sm shadow-primary/25"
              >
                <CheckCircle2 className="h-4 w-4" />
                {isSavingEvent
                  ? "Đang lưu…"
                  : editingEventId
                    ? "Lưu thay đổi"
                    : "Xuất bản sự kiện"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
