"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { type MockEvent, type MockTicketType } from "@/data/mock-events";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EventImage } from "@/components/ui/event-image";
import { NativeSelect } from "@/components/ui/native-select";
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
  FileText,
  Ticket,
  ChevronRight,
  ChevronLeft,
  Building2,
  Coins,
  Clock,
  Layers,
  AlertCircle,
  Mail,
  Phone,
} from "lucide-react";
import { toast } from "sonner";
import { cn, normalizeVietnamIso } from "@/lib/utils";
import { apiClient, unwrapEnvelope } from "@/lib/api";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { CityCombobox } from "@/components/admin/city-combobox";
import { useClientPagination } from "@/hooks/use-client-pagination";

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
  organizerDescription?: string;
  organizerContactEmail?: string;
  organizerContactPhone?: string;
  description?: string;
  bannerUrl?: string;
  venue: string;
  address?: string;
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
    heldQuantity?: number;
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

interface CreateShowingDraft {
  tempId: number;
  startTime: string;
  endTime: string;
  status: "OPEN" | "CLOSED" | "CANCELLED";
}

interface EventTierFormItem {
  id?: number;
  showingId?: number;
  showingIndex?: number;
  name: string;
  price: number | "";
  totalQuantity: number | "";
  soldQuantity?: number;
  heldQuantity?: number;
  maxPerOrder: number | "";
  zone: string;
  description: string;
  color: string;
  status: "OPEN" | "SOLD_OUT" | "CLOSED";
}

type AdminEventRow = Omit<MockEvent, "city" | "ticketTypes" | "organizer"> & {
  city: string;
  address: string;
  showingCount?: number;
  showings?: Array<{ id: number; startTime?: string; endTime?: string; status?: string }>;
  organizer: {
    name: string;
    avatar: string;
    contact: string;
    description: string;
    contactEmail: string;
    contactPhone: string;
  };
  ticketTypes: Array<MockTicketType & { showingId?: number; description?: string; heldQuantity?: number }>;
};

const DEFAULT_CATEGORIES: CategoryOption[] = [
  { id: 1, name: "Âm nhạc & Concert", slug: "am-nhac" },
  { id: 2, name: "Hội thảo & Workshop", slug: "hoi-thao-workshop" },
  { id: 3, name: "Sự kiện Thể thao", slug: "the-thao" },
  { id: 4, name: "Sân khấu & Nghệ thuật", slug: "san-khau-nghe-thuat" },
  { id: 5, name: "Khác", slug: "khac" },
];

function normalizeCityName(raw?: string): string {
  const trimmed = (raw || "").trim();
  if (!trimmed) return "";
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
    heldQuantity: t.heldQuantity ?? 0,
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
    address: e.address || "",
    city: normalizeCityName(e.city),
    startTime: e.startTime || "",
    endTime: e.endTime || "",
    status: (["OPEN", "SOLD_OUT", "CLOSED", "ENDED", "DRAFT"].includes(e.status)
      ? e.status
      : "OPEN") as MockEvent["status"],
    minPrice: prices.length > 0 ? Math.min(...prices) : 0,
    maxPrice: prices.length > 0 ? Math.max(...prices) : 0,
    showingCount: e.showings?.length ?? (e.startTime ? 1 : 0),
    showings: e.showings,
    organizer: {
      name: e.organizerName || "",
      avatar: e.organizerLogoUrl || "/event-placeholder.svg",
      contact: e.organizerContactEmail || e.organizerContactPhone || "",
      description: e.organizerDescription || "",
      contactEmail: e.organizerContactEmail || "",
      contactPhone: e.organizerContactPhone || "",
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
    apiClient<unknown>("/api/admin/categories")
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
  const [activeModalTab, setActiveModalTab] = useState<"basic" | "media" | "tickets">("basic");
  const [editingEventId, setEditingEventId] = useState<number | null>(null);
  const [editingShowings, setEditingShowings] = useState<
    Array<{ id: number; startTime?: string; endTime?: string; status?: string }>
  >([]);
  const [createShowings, setCreateShowings] = useState<CreateShowingDraft[]>([
    { tempId: 1, startTime: "", endTime: "", status: "OPEN" },
  ]);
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
    address: string;
    city: string;
    startTime: string;
    endTime: string;
    bannerUrl: string;
    organizerName: string;
    organizerLogoUrl: string;
    organizerDescription: string;
    organizerContactEmail: string;
    organizerContactPhone: string;
    description: string;
    status: "OPEN" | "SOLD_OUT" | "CLOSED" | "ENDED" | "DRAFT";
    ticketTypes: EventTierFormItem[];
  }>({
    title: "",
    categorySlug: "am-nhac",
    venue: "",
    address: "",
    city: "",
    startTime: "",
    endTime: "",
    bannerUrl: "",
    organizerName: "",
    organizerLogoUrl: "",
    organizerDescription: "",
    organizerContactEmail: "",
    organizerContactPhone: "",
    description: "",
    status: "OPEN",
    ticketTypes: [],
  });

  const [formErrors, setFormErrors] = useState<Record<string, string | undefined>>({});

  const modalTicketStats = useMemo(() => {
    const totalQty = formData.ticketTypes.reduce((s, t) => s + (Number(t.totalQuantity) || 0), 0);
    const estRevenue = formData.ticketTypes.reduce(
      (s, t) => s + (Number(t.price) || 0) * (Number(t.totalQuantity) || 0),
      0
    );
    return { totalQty, estRevenue };
  }, [formData.ticketTypes]);

  const eventDuration = useMemo(() => {
    const startRaw =
      editingEventId === null
        ? (createShowings.length === 1 ? createShowings[0].startTime : "")
        : editingShowings.length === 1
          ? (editingShowings[0].startTime || formData.startTime)
          : formData.startTime;
    const endRaw =
      editingEventId === null
        ? (createShowings.length === 1 ? createShowings[0].endTime : "")
        : editingShowings.length === 1
          ? (editingShowings[0].endTime || formData.endTime)
          : formData.endTime;
    if (!startRaw || !endRaw) return null;
    const start = new Date(startRaw).getTime();
    const end = new Date(endRaw).getTime();
    if (isNaN(start) || isNaN(end) || end <= start) return null;
    const diffMs = end - start;
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    const days = Math.floor(hours / 24);
    if (days > 0) {
      return `${days} ngày ${hours % 24 > 0 ? `${hours % 24} giờ` : ""}`.trim();
    }
    return `${hours > 0 ? `${hours} giờ ` : ""}${mins > 0 ? `${mins} phút` : ""}`.trim() || "Dưới 1 phút";
  }, [editingEventId, editingShowings, createShowings, formData.startTime, formData.endTime]);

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

  const {
    currentPage,
    pageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedEvents,
    setPage,
    setPageSize,
    resetPage,
  } = useClientPagination(filteredEvents);

  // Open Create Modal
  const handleOpenCreateModal = () => {
    setActiveModalTab("basic");
    setEditingEventId(null);
    setEditingShowings([]);
    setCreateShowings([{ tempId: Date.now(), startTime: "", endTime: "", status: "OPEN" }]);
    const defaultSlug = categoriesList[0]?.slug || "am-nhac";
    setFormData({
      title: "",
      categorySlug: defaultSlug,
      venue: "",
      address: "",
      city: "",
      startTime: "",
      endTime: "",
      bannerUrl: "",
      organizerName: "",
      organizerLogoUrl: "",
      organizerDescription: "",
      organizerContactEmail: "",
      organizerContactPhone: "",
      description: "",
      status: "OPEN",
      ticketTypes: [],
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const handleOpenEditModal = (event: AdminEventRow) => {
    setActiveModalTab("basic");
    setEditingEventId(event.id);
    setEditingShowings(event.showings ?? []);
    setCreateShowings([]);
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
      address: event.address,
      city: normalizeCityName(event.city),
      startTime: event.startTime ? event.startTime.substring(0, 16) : "",
      endTime: event.endTime ? event.endTime.substring(0, 16) : "",
      bannerUrl: event.bannerUrl === "/event-placeholder.svg" ? "" : event.bannerUrl,
      organizerName: event.organizer.name,
      organizerLogoUrl:
        event.organizer.avatar && event.organizer.avatar !== "/event-placeholder.svg"
          ? event.organizer.avatar
          : "",
      organizerDescription: event.organizer.description,
      organizerContactEmail: event.organizer.contactEmail,
      organizerContactPhone: event.organizer.contactPhone,
      description: event.description,
      status: event.status,
      ticketTypes: event.ticketTypes.map((t) => ({
        id: t.id,
        showingId: t.showingId,
        name: t.name,
        price: t.price,
        totalQuantity: t.totalQuantity,
        soldQuantity: t.soldQuantity ?? 0,
        heldQuantity: t.heldQuantity ?? 0,
        maxPerOrder: t.maxPerOrder || 4,
        zone: t.zone,
        description: t.description || "",
        color: t.color,
        status: t.status || "OPEN",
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
      setEvents((prev) =>
        prev.map((ev) =>
          ev.id === targetEventId
            ? {
                ...ev,
                showingCount: list.length,
                showings: list,
                startTime: list[0]?.startTime || "",
                endTime: (list[list.length - 1]?.endTime || list[list.length - 1]?.startTime) || "",
              }
            : ev
        )
      );
      if (list.length >= 1) {
        const firstStart = list[0]?.startTime;
        const lastEnd = list[list.length - 1]?.endTime || list[list.length - 1]?.startTime;
        setFormData((prev) => ({
          ...prev,
          startTime: firstStart ? firstStart.substring(0, 16) : "",
          endTime: lastEnd ? lastEnd.substring(0, 16) : "",
        }));
      } else {
        setFormData((prev) => ({
          ...prev,
          startTime: "",
          endTime: "",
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

  // Create-mode showings builder helpers
  const handleAddCreateShowing = () => {
    setCreateShowings((prev) => [
      ...prev,
      { tempId: Date.now() + prev.length, startTime: "", endTime: "", status: "OPEN" },
    ]);
  };

  const handleUpdateCreateShowing = (index: number, patch: Partial<CreateShowingDraft>) => {
    setCreateShowings((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveCreateShowing = (index: number) => {
    setCreateShowings((prev) => {
      const next = prev.filter((_, idx) => idx !== index);
      setFormData((fPrev) => ({
        ...fPrev,
        ticketTypes: fPrev.ticketTypes.map((t) => {
          if (t.showingIndex === undefined) return t;
          if (t.showingIndex === index) {
            return { ...t, showingIndex: next.length > 0 ? 0 : undefined };
          }
          if (t.showingIndex > index) {
            return { ...t, showingIndex: t.showingIndex - 1 };
          }
          return t;
        }),
      }));
      return next;
    });
  };

  // Add / Remove Ticket Tiers in Sub-form (Tiêu chuẩn 2)
  const handleAddTicketTier = () => {
    setFormData((prev) => ({
      ...prev,
      ticketTypes: [
        ...prev.ticketTypes,
        {
          showingIndex: editingEventId === null && createShowings.length > 0 ? 0 : undefined,
          showingId: editingEventId !== null ? editingShowings[0]?.id : undefined,
          name: "",
          price: "",
          totalQuantity: "",
          maxPerOrder: 4,
          zone: "",
          description: "",
          color: "blue",
          status: "OPEN",
        },
      ],
    }));
  };

  const handleRemoveTicketTier = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      ticketTypes: prev.ticketTypes.filter((_, i) => i !== index),
    }));
  };

  const handleUpdateTicketTier = <K extends keyof typeof formData.ticketTypes[number],>(index: number, field: K, value: typeof formData.ticketTypes[number][K]) => {
    setFormData((prev) => {
      const updated = [...prev.ticketTypes];
      const next = { ...updated[index], [field]: value };
      if (field === "totalQuantity" && next.status === "SOLD_OUT") {
        const soldAndHeld = (next.soldQuantity ?? 0) + (next.heldQuantity ?? 0);
        if (typeof next.totalQuantity === "number" && next.totalQuantity > soldAndHeld) {
          next.status = "OPEN";
        }
      }
      updated[index] = next;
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
    const isDraft = formData.status === "DRAFT";

    if (!formData.title.trim()) errors.title = "Tên sự kiện không được để trống";
    if (!formData.venue.trim()) errors.venue = "Địa điểm tổ chức không được để trống";
    if (!formData.organizerName.trim()) {
      errors.organizerName = "Tên Ban tổ chức không được để trống";
    }
    if (
      formData.organizerContactEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.organizerContactEmail.trim())
    ) {
      errors.organizerContactEmail = "Email liên hệ Ban tổ chức không hợp lệ";
    }

    const singleEditShowing = editingEventId !== null && editingShowings.length === 1
      ? editingShowings[0]
      : null;
    const effectiveStartTime = editingEventId !== null && singleEditShowing
      ? (singleEditShowing.startTime || "").substring(0, 16)
      : undefined;
    const effectiveEndTime = editingEventId !== null && singleEditShowing
      ? (singleEditShowing.endTime || "").substring(0, 16)
      : undefined;

    const filledCreateShowings: Array<CreateShowingDraft & { originalIndex: number }> = [];
    const originalToPackedIndex = new Map<number, number>();

    if (editingEventId === null) {
      createShowings.forEach((sh, idx) => {
        if (!sh.startTime && !sh.endTime) {
          return;
        }
        if (!sh.startTime) {
          errors.startTime = `Suất #${idx + 1}: Vui lòng chọn ngày & giờ bắt đầu`;
          return;
        }
        if (sh.endTime && new Date(sh.endTime) <= new Date(sh.startTime)) {
          errors.endTime = `Suất #${idx + 1}: Giờ kết thúc phải diễn ra sau giờ bắt đầu`;
          return;
        }
        originalToPackedIndex.set(idx, filledCreateShowings.length);
        filledCreateShowings.push({ ...sh, originalIndex: idx });
      });

      if (!isDraft && filledCreateShowings.length === 0 && !errors.startTime) {
        errors.startTime = "Sự kiện Mở bán phải có ít nhất 1 suất diễn (chọn ngày & giờ bắt đầu)";
      }
      if (isDraft && formData.ticketTypes.length > 0 && filledCreateShowings.length === 0 && !errors.startTime) {
        errors.startTime = "Cần nhập ít nhất 1 suất diễn trước khi cấu hình hạng vé";
      }
    } else if (singleEditShowing) {
      if (!effectiveStartTime) errors.startTime = "Vui lòng chọn giờ bắt đầu cho suất diễn";
      if (
        effectiveStartTime &&
        effectiveEndTime &&
        new Date(effectiveEndTime) <= new Date(effectiveStartTime)
      ) {
        errors.endTime = "Giờ kết thúc suất diễn phải sau giờ bắt đầu";
      }
    } else if (editingShowings.length === 0 && !isDraft) {
      errors.startTime = "Sự kiện không ở trạng thái Nháp phải có ít nhất 1 suất diễn";
    } else if (editingShowings.length === 0 && isDraft && formData.ticketTypes.length > 0) {
      errors.startTime = "Cần tạo ít nhất 1 suất diễn trước khi cấu hình hạng vé";
    }

    if (formData.bannerUrl.trim().startsWith("blob:")) {
      errors.bannerUrl = "Đường dẫn ảnh tạm thời không hợp lệ, vui lòng tải lại ảnh lên Cloudinary";
    } else if (!isDraft && !formData.bannerUrl.trim()) {
      errors.bannerUrl = "Vui lòng tải ảnh bìa lên Cloudinary hoặc nhập link ảnh";
    }

    if (!isDraft && formData.ticketTypes.length === 0) {
      errors.tiersRequired = "Sự kiện Mở bán phải có ít nhất 1 hạng vé";
    }

    // Validate ticket tiers
    formData.ticketTypes.forEach((tier, i) => {
      if (!tier.name.trim()) errors[`tier_${i}_name`] = "Tên vé không được để trống";
      if (tier.price === "" || Number(tier.price) < 0 || !Number.isFinite(Number(tier.price))) {
        errors[`tier_${i}_price`] = "Vui lòng nhập giá vé hợp lệ (>= 0)";
      }
      if (
        tier.totalQuantity === "" ||
        Number(tier.totalQuantity) <= 0 ||
        !Number.isInteger(Number(tier.totalQuantity))
      ) {
        errors[`tier_${i}_qty`] = "Số lượng phát hành phải là số nguyên > 0";
      }
      if (
        tier.maxPerOrder === "" ||
        Number(tier.maxPerOrder) < 1 ||
        !Number.isInteger(Number(tier.maxPerOrder))
      ) {
        errors[`tier_${i}_max`] = "Giới hạn vé mỗi đơn phải là số nguyên >= 1";
      }
      if (
        tier.status === "SOLD_OUT" &&
        tier.totalQuantity !== "" &&
        Number(tier.totalQuantity) > (tier.soldQuantity ?? 0) + (tier.heldQuantity ?? 0)
      ) {
        errors[`tier_${i}_qty`] =
          "Không thể đặt Hết vé (SOLD_OUT) khi vẫn còn vé khả dụng — hãy chọn Tạm đóng (CLOSED)";
      }
      if (
        editingEventId === null &&
        filledCreateShowings.length > 0 &&
        tier.showingIndex !== undefined &&
        !originalToPackedIndex.has(tier.showingIndex)
      ) {
        errors[`tier_${i}_showing`] = "Suất diễn được chọn chưa có thời gian bắt đầu";
      }
    });

    if (Object.keys(errors).length > 0) {
      setFormErrors(errors);
      toast.error("Vui lòng kiểm tra lại thông tin biểu mẫu");
      if (errors.title || errors.venue || errors.organizerName || errors.organizerContactEmail) {
        setActiveModalTab("basic");
      } else if (errors.startTime || errors.endTime || errors.bannerUrl) {
        setActiveModalTab("media");
      } else {
        setActiveModalTab("tickets");
      }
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

    const isEditing = editingEventId !== null;
    const normalizedCity = formData.city.trim() ? normalizeCityName(formData.city) : "";

    const payload = {
      title: formData.title.trim(),
      slug: isEditing ? undefined : slugGenerated || undefined,
      categoryId: selectedCatObj?.id,
      categorySlug: selectedCatObj?.slug || formData.categorySlug,
      categoryName: selectedCatObj?.name || "Sự kiện",
      venue: formData.venue.trim(),
      address: isEditing ? formData.address.trim() : formData.address.trim() || undefined,
      city: isEditing ? normalizedCity : normalizedCity || undefined,
      startTime: isEditing ? effectiveStartTime || undefined : undefined,
      endTime: isEditing ? effectiveEndTime || undefined : undefined,
      showings: !isEditing && filledCreateShowings.length > 0
        ? filledCreateShowings.map((s) => ({
            startTime: s.startTime,
            endTime: s.endTime || undefined,
            status: s.status || "OPEN",
          }))
        : undefined,
      bannerUrl: isEditing ? formData.bannerUrl.trim() : formData.bannerUrl.trim() || undefined,
      organizerName: isEditing
        ? formData.organizerName.trim()
        : formData.organizerName.trim() || undefined,
      organizerLogoUrl: isEditing
        ? formData.organizerLogoUrl.trim()
        : formData.organizerLogoUrl.trim() || undefined,
      organizerDescription: isEditing
        ? formData.organizerDescription.trim()
        : formData.organizerDescription.trim() || undefined,
      organizerContactEmail: isEditing
        ? formData.organizerContactEmail.trim()
        : formData.organizerContactEmail.trim() || undefined,
      organizerContactPhone: isEditing
        ? formData.organizerContactPhone.trim()
        : formData.organizerContactPhone.trim() || undefined,
      description: formData.description,
      status: formData.status === "SOLD_OUT" ? "OPEN" : formData.status,
      reconcileAllShowings: Boolean(editingEventId),
      ticketTypes: formData.ticketTypes.map((t) => ({
        id: t.id,
        showingId: isEditing ? t.showingId : undefined,
        showingIndex:
          !isEditing && filledCreateShowings.length > 0
            ? (t.showingIndex !== undefined
                ? (originalToPackedIndex.get(t.showingIndex) ?? 0)
                : 0)
            : undefined,
        name: t.name.trim(),
        price: Number(t.price || 0),
        totalQuantity: Number(t.totalQuantity || 1),
        maxPerOrder: Number(t.maxPerOrder || 4),
        zone: t.zone.trim() || undefined,
        description: t.description.trim() || undefined,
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
          resetPage();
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
            onChange={(e) => {
              setSearchQuery(e.target.value);
              resetPage();
            }}
            className="pl-9 h-9 text-xs bg-card border-border rounded-xl"
          />
        </div>

        <NativeSelect
          aria-label="Lọc theo danh mục"
          value={selectedCategory}
          onChange={(e) => {
            setSelectedCategory(e.target.value);
            resetPage();
          }}
          wrapperClassName="w-full sm:w-auto"
          className="h-9"
        >
          <option value="ALL">Tất cả danh mục ({events.length})</option>
          {categoriesList.map((cat) => (
            <option key={cat.slug} value={cat.slug}>
              {cat.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      {/* Events List (Mobile cards) + Table (Desktop) */}
      <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-xs">
        <div className="md:hidden divide-y divide-border">
          {paginatedEvents.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              Không tìm thấy sự kiện nào phù hợp.
            </div>
          ) : (
            paginatedEvents.map((event) => (
              <div key={`m-${event.id}`} className="p-4 space-y-3">
                <div className="flex items-start gap-3">
                  <EventImage
                    src={event.bannerUrl}
                    alt={event.title}
                    fill={false}
                    width={72}
                    height={54}
                    className="h-14 w-18 rounded-xl object-cover border border-border shrink-0 bg-muted"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="font-bold text-foreground text-xs line-clamp-2">
                      {event.title}
                    </p>
                    <p className="text-[11px] text-muted-foreground font-mono">
                      #EVT-{event.id}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <span className="inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400 border border-[#0F766E]/20">
                        {event.category.name}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center whitespace-nowrap px-2 py-0.5 rounded-full text-[10px] font-semibold border",
                          event.status === "OPEN"
                            ? "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]"
                            : event.status === "DRAFT"
                              ? "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]"
                              : event.status === "ENDED"
                                ? "bg-slate-200 text-slate-700 border-slate-300"
                                : "bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]"
                        )}
                      >
                        {event.status === "OPEN"
                          ? "Đang mở bán"
                          : event.status === "DRAFT"
                            ? "Bản nháp"
                            : event.status === "ENDED"
                              ? "Đã kết thúc"
                              : "Đã đóng"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-[11px] text-muted-foreground space-y-1">
                  <div className="flex items-center gap-1.5 text-foreground font-medium">
                    <Calendar className="h-3.5 w-3.5 text-[#0F766E] shrink-0" />
                    <span>
                      {event.startTime
                        ? new Date(normalizeVietnamIso(event.startTime)).toLocaleDateString("vi-VN", {
                            timeZone: "Asia/Ho_Chi_Minh",
                          })
                        : "Chưa có lịch"}
                    </span>
                    {(event.showingCount ?? 1) > 1 && (
                      <span className="px-1.5 py-0.5 rounded bg-[#0F766E]/10 text-[#0F766E] text-[10px] font-bold">
                        {event.showingCount} suất
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <MapPin className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">
                      {event.venue}
                      {event.city ? `, ${event.city}` : ""}
                    </span>
                  </div>
                </div>

                {event.ticketTypes.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {event.ticketTypes.map((t) => (
                      <span
                        key={t.id}
                        className="px-1.5 py-0.5 rounded bg-background border border-border text-[10px] font-mono text-foreground"
                      >
                        {t.name}: {t.soldQuantity}/{t.totalQuantity}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-border/60">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleOpenEditModal(event)}
                    className="h-8 gap-1 text-xs rounded-lg"
                  >
                    <Edit className="h-3.5 w-3.5 text-primary" /> Sửa
                  </Button>
                  <Link
                    href={`/events/${event.slug}`}
                    target="_blank"
                    className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "h-8 px-2.5 text-xs gap-1 rounded-lg")}
                  >
                    <ExternalLink className="h-3.5 w-3.5 text-muted-foreground" /> Xem
                  </Link>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDeleteEvent(event.id, event.title)}
                    className="h-8 px-2.5 text-xs text-destructive hover:text-destructive rounded-lg"
                    title="Xóa sự kiện"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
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
              {paginatedEvents.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-muted-foreground">
                    Không tìm thấy sự kiện nào phù hợp.
                  </td>
                </tr>
              ) : (
                paginatedEvents.map((event) => (
                <tr key={event.id} className="hover:bg-muted/30 transition-colors">
                  <td className="p-3.5">
                    <div className="flex items-center gap-3">
                      <EventImage
                        src={event.bannerUrl}
                        alt={event.title}
                        fill={false}
                        width={64}
                        height={48}
                        className="h-12 w-16 rounded-lg object-cover border border-border shrink-0 bg-muted"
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
                    <span className="inline-flex items-center whitespace-nowrap px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400 border border-[#0F766E]/20">
                      {event.category.name}
                    </span>
                  </td>

                  <td className="p-3.5 space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium text-foreground">
                      <Calendar className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
                      <span>
                        {event.startTime
                          ? new Date(normalizeVietnamIso(event.startTime)).toLocaleDateString("vi-VN", {
                              timeZone: "Asia/Ho_Chi_Minh",
                            })
                          : "Chưa có lịch"}
                      </span>
                      {(event.showingCount ?? 1) > 1 && (
                        <span className="px-1.5 py-0.5 rounded bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400 text-[10px] font-bold">
                          {event.showingCount} suất
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate max-w-[200px]">
                        {event.venue}
                        {event.address && event.address !== event.venue ? ` · ${event.address}` : ""}
                        {event.city ? `, ${event.city}` : ""}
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
                ))
              )}
            </tbody>
          </table>
        </div>
        <AdminPagination
          currentPage={currentPage}
          pageSize={pageSize}
          totalItems={totalItems}
          totalPages={totalPages}
          itemLabel="sự kiện"
          onPageChange={setPage}
          onPageSizeChange={setPageSize}
        />
      </div>

      {/* CREATE / EDIT EVENT MODAL */}
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent
          className="max-w-5xl sm:max-w-5xl w-[95vw] max-h-[92vh] h-[92vh] flex flex-col p-0 gap-0 overflow-hidden rounded-2xl border-border shadow-2xl bg-card"
          style={{ maxWidth: "min(1024px, 95vw)", width: "95vw" }}
        >
          <DialogHeader className="p-5 sm:px-7 sm:pt-6 sm:pb-4 border-b border-border/70 bg-muted/20 shrink-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <DialogTitle className="text-xl sm:text-2xl font-bold flex items-center gap-2.5 text-foreground flex-wrap">
                  <span className="p-2 rounded-xl bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400 shrink-0">
                    <Sparkles className="h-5 w-5" />
                  </span>
                  <span>{editingEventId ? "Chỉnh sửa Sự kiện & Cấu hình Hạng vé" : "Tạo mới Sự kiện & Đăng bán vé"}</span>
                  {editingEventId && (
                    <span className="text-xs px-2.5 py-1 rounded-full bg-primary/10 text-primary font-mono font-bold">
                      #{editingEventId}
                    </span>
                  )}
                </DialogTitle>
                <DialogDescription className="text-xs sm:text-sm text-muted-foreground mt-1">
                  Thiết lập thông tin chương trình, tải ảnh bìa chất lượng cao, cấu hình suất diễn và phân bổ từng hạng vé.
                </DialogDescription>
              </div>

              {/* Quick Tab Indicators */}
              <div className="flex items-center gap-1.5 p-1 rounded-xl bg-background/80 border border-border/70 text-xs self-start sm:self-auto shrink-0">
                {[
                  {
                    id: "basic" as const,
                    label: "1. Thông tin chung",
                    icon: FileText,
                    hasError: !!(
                      formErrors.title ||
                      formErrors.venue ||
                      formErrors.organizerName ||
                      formErrors.organizerContactEmail
                    ),
                  },
                  {
                    id: "media" as const,
                    label: "2. Ảnh & Suất diễn",
                    icon: Calendar,
                    hasError: !!(formErrors.bannerUrl || formErrors.startTime || formErrors.endTime),
                  },
                  {
                    id: "tickets" as const,
                    label: "3. Hạng vé",
                    icon: Ticket,
                    badge: `${formData.ticketTypes.length}`,
                    hasError: Boolean(
                      formErrors.tiersRequired ||
                        Object.keys(formErrors).some((k) => k.startsWith("tier_") && formErrors[k])
                    ),
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeModalTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveModalTab(tab.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium transition-all cursor-pointer ${
                        isActive
                          ? "bg-[#0F766E] text-white shadow-xs font-bold"
                          : tab.hasError
                            ? "text-destructive hover:bg-destructive/10"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{tab.label}</span>
                      {tab.badge && (
                        <span
                          className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                            isActive ? "bg-white/20 text-white" : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {tab.badge}
                        </span>
                      )}
                      {tab.hasError && (
                        <span className="h-2 w-2 rounded-full bg-destructive" title="Có trường chưa hợp lệ" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSaveEvent} className="flex-1 flex flex-col min-h-0">
            {/* Scrollable Form Body */}
            <div className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">
              {/* TAB 1: BASIC INFORMATION */}
              {activeModalTab === "basic" && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Card 1: Main Event Info */}
                  <div className="p-5 rounded-2xl border border-border/80 bg-background/60 space-y-4">
                    <div className="flex items-center gap-2 border-b border-border/60 pb-3">
                      <FileText className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                      <h4 className="text-sm font-bold text-foreground uppercase tracking-wider">
                        Thông tin chương trình sự kiện
                      </h4>
                    </div>

                    {/* Title */}
                    <div className="space-y-2">
                      <Label htmlFor="evt-title" className="text-sm font-semibold flex items-center justify-between">
                        <span>Tên sự kiện / Chương trình <span className="text-destructive">*</span></span>
                        <span className="text-xs text-muted-foreground font-normal">Tối đa 120 ký tự</span>
                      </Label>
                      <Input
                        id="evt-title"
                        placeholder="Ví dụ: Đại Nhạc Hội EDM SoundWave Festival 2026..."
                        value={formData.title}
                        onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                        className={`h-11 text-sm rounded-xl font-medium ${formErrors.title ? "border-destructive focus-visible:ring-destructive" : ""}`}
                      />
                      {formErrors.title && (
                        <p className="text-xs text-destructive flex items-center gap-1">
                          <AlertCircle className="h-3.5 w-3.5" /> {formErrors.title}
                        </p>
                      )}
                    </div>

                    {/* Category & Status */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="evt-category" className="text-sm font-semibold">
                          Danh mục sự kiện <span className="text-destructive">*</span>
                        </Label>
                        <select
                          id="evt-category"
                          value={formData.categorySlug}
                          onChange={(e) => setFormData({ ...formData, categorySlug: e.target.value })}
                          className="w-full h-11 rounded-xl border border-border bg-background px-3.5 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
                        >
                          {categoriesList.map((cat) => (
                            <option key={cat.slug} value={cat.slug}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="evt-status" className="text-sm font-semibold">
                          Trạng thái phát hành <span className="text-destructive">*</span>
                        </Label>
                        <select
                          id="evt-status"
                          value={formData.status}
                          onChange={(e) => setFormData({ ...formData, status: e.target.value as typeof formData.status })}
                          className="w-full h-11 rounded-xl border border-border bg-background px-3.5 text-sm font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20"
                        >
                          <option value="OPEN">🟢 Mở bán ngay (OPEN)</option>
                          <option value="DRAFT">🟡 Lưu bản nháp (DRAFT)</option>
                          <option value="CLOSED">🔴 Tạm đóng bán vé (CLOSED)</option>
                          <option value="ENDED">⚪ Đã kết thúc (ENDED)</option>
                        </select>
                      </div>
                    </div>

                    {/* Venue, Address & City */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="evt-venue" className="text-sm font-semibold">
                          Địa điểm cụ thể <span className="text-destructive">*</span>
                        </Label>
                        <div className="relative">
                          <MapPin className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="evt-venue"
                            placeholder="Ví dụ: Trung tâm Hội nghị Quốc gia..."
                            value={formData.venue}
                            onChange={(e) => setFormData({ ...formData, venue: e.target.value })}
                            className={`h-11 pl-9 text-sm rounded-xl ${formErrors.venue ? "border-destructive" : ""}`}
                          />
                        </div>
                        {formErrors.venue && (
                          <p className="text-xs text-destructive flex items-center gap-1">
                            <AlertCircle className="h-3.5 w-3.5" /> {formErrors.venue}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="evt-city" className="text-sm font-semibold">
                          Tỉnh / Thành phố
                        </Label>
                        <CityCombobox
                          id="evt-city"
                          value={formData.city}
                          onChange={(cityVal) => setFormData({ ...formData, city: cityVal })}
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="evt-address" className="text-sm font-semibold">
                        Địa chỉ chi tiết (số nhà, đường, quận/huyện)
                      </Label>
                      <Input
                        id="evt-address"
                        placeholder="Ví dụ: Số 57 Phạm Hùng, Nam Từ Liêm..."
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        className="h-11 text-sm rounded-xl"
                      />
                    </div>
                  </div>

                  {/* Card 2: Organizer Info */}
                  <div className="p-5 rounded-2xl border border-border/80 bg-background/60 space-y-4">
                    <div className="flex items-center gap-2 border-b border-border/60 pb-3">
                      <Building2 className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                      <h4 className="text-sm font-bold text-foreground uppercase tracking-wider">
                        Đơn vị Tổ chức (Organizer)
                      </h4>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-start">
                      <div className="sm:col-span-5 space-y-2">
                        <Label htmlFor="evt-org-name" className="text-sm font-semibold">
                          Tên Ban tổ chức <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="evt-org-name"
                          placeholder="Nhập tên đơn vị / ban tổ chức..."
                          value={formData.organizerName}
                          onChange={(e) => setFormData({ ...formData, organizerName: e.target.value })}
                          className={`h-11 text-sm rounded-xl font-medium ${formErrors.organizerName ? "border-destructive" : ""}`}
                        />
                        {formErrors.organizerName && (
                          <p className="text-xs text-destructive flex items-center gap-1">
                            <AlertCircle className="h-3.5 w-3.5" /> {formErrors.organizerName}
                          </p>
                        )}
                      </div>

                      <div className="sm:col-span-7 space-y-2">
                        <Label className="text-sm font-semibold">
                          Logo Ban tổ chức (Cloudinary)
                        </Label>
                        <div className="flex items-center gap-3">
                          <div className="h-11 w-11 rounded-xl border border-border overflow-hidden bg-muted flex items-center justify-center shrink-0">
                            {formData.organizerLogoUrl ? (
                              <EventImage
                                src={formData.organizerLogoUrl}
                                alt="Organizer Logo"
                                fill={false}
                                width={44}
                                height={44}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <Building2 className="h-5 w-5 text-muted-foreground/60" />
                            )}
                          </div>
                          <Input
                            placeholder="Dán đường dẫn logo hoặc tải ảnh lên"
                            value={formData.organizerLogoUrl}
                            onChange={(e) => setFormData({ ...formData, organizerLogoUrl: e.target.value })}
                            className="h-11 text-xs rounded-xl flex-1 font-mono"
                          />
                          <label
                            className={cn(
                              buttonVariants({ variant: "outline" }),
                              "h-11 px-3.5 rounded-xl cursor-pointer shrink-0 gap-1.5 text-xs font-semibold",
                              isUploadingOrganizerLogo && "opacity-60 pointer-events-none"
                            )}
                          >
                            <Upload className="h-3.5 w-3.5" />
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="evt-org-email" className="text-sm font-semibold">
                          Email liên hệ Ban tổ chức
                        </Label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="evt-org-email"
                            type="email"
                            placeholder="contact@organizer.vn"
                            value={formData.organizerContactEmail}
                            onChange={(e) =>
                              setFormData({ ...formData, organizerContactEmail: e.target.value })
                            }
                            className={`h-11 pl-9 text-sm rounded-xl ${formErrors.organizerContactEmail ? "border-destructive" : ""}`}
                          />
                        </div>
                        {formErrors.organizerContactEmail && (
                          <p className="text-xs text-destructive flex items-center gap-1">
                            <AlertCircle className="h-3.5 w-3.5" /> {formErrors.organizerContactEmail}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="evt-org-phone" className="text-sm font-semibold">
                          Số điện thoại liên hệ
                        </Label>
                        <div className="relative">
                          <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                          <Input
                            id="evt-org-phone"
                            type="tel"
                            maxLength={20}
                            placeholder="09xx xxx xxx hoặc 1900 xxxx"
                            value={formData.organizerContactPhone}
                            onChange={(e) =>
                              setFormData({ ...formData, organizerContactPhone: e.target.value })
                            }
                            className="h-11 pl-9 text-sm rounded-xl"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="evt-org-desc" className="text-sm font-semibold">
                        Mô tả / Giới thiệu Ban tổ chức
                      </Label>
                      <textarea
                        id="evt-org-desc"
                        rows={3}
                        placeholder="Giới thiệu ngắn về đơn vị tổ chức sự kiện..."
                        value={formData.organizerDescription}
                        onChange={(e) =>
                          setFormData({ ...formData, organizerDescription: e.target.value })
                        }
                        className="w-full rounded-xl border border-border bg-background p-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 resize-y leading-relaxed"
                      />
                    </div>
                  </div>

                  {/* Card 3: Description */}
                  <div className="p-5 rounded-2xl border border-border/80 bg-background/60 space-y-3">
                    <Label htmlFor="evt-desc" className="text-sm font-semibold flex items-center justify-between">
                      <span>Mô tả chi tiết sự kiện & Điều khoản</span>
                      <span className="text-xs text-muted-foreground font-normal">Hỗ trợ hiển thị trên trang bán vé</span>
                    </Label>
                    <textarea
                      id="evt-desc"
                      rows={5}
                      placeholder="Giới thiệu nội dung chương trình, dàn nghệ sĩ tham dự, lịch trình check-in, quy định độ tuổi và các lưu ý quan trọng đối với khán giả..."
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                      className="w-full rounded-xl border border-border bg-background p-3.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 resize-y leading-relaxed"
                    />
                  </div>
                </div>
              )}

              {/* TAB 2: MEDIA & SHOWINGS */}
              {activeModalTab === "media" && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* Banner Upload Card */}
                  <div className="p-5 sm:p-6 rounded-2xl border border-border/80 bg-background/60 space-y-4">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                      <div className="flex items-center gap-2">
                        <ImageIcon className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                        <h4 className="text-sm font-bold text-foreground uppercase tracking-wider">
                          Ảnh bìa sự kiện (Cover Banner)
                        </h4>
                      </div>
                      <span className="text-xs text-muted-foreground">Khuyến nghị tỉ lệ 16:9 (1200 x 675 px)</span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                      <div className="lg:col-span-7 space-y-3">
                        <div className="space-y-1.5">
                          <Label className="text-sm font-semibold">
                            Đường dẫn URL ảnh bìa{" "}
                            {formData.status !== "DRAFT" && <span className="text-destructive">*</span>}
                          </Label>
                          <div className="flex items-center gap-2">
                            <Input
                              placeholder="Dán đường dẫn ảnh bìa hoặc tải ảnh lên"
                              value={formData.bannerUrl}
                              onChange={(e) => setFormData({ ...formData, bannerUrl: e.target.value })}
                              className={`h-11 text-xs font-mono rounded-xl ${formErrors.bannerUrl ? "border-destructive" : ""}`}
                            />
                            <label
                              className={cn(
                                buttonVariants({ variant: "outline" }),
                                "h-11 px-4 rounded-xl cursor-pointer shrink-0 gap-2 text-xs font-semibold border-[#0F766E]/30 text-[#0F766E] dark:text-teal-300 hover:bg-[#0F766E]/10",
                                isUploadingBanner && "opacity-60 pointer-events-none"
                              )}
                            >
                              <Upload className="h-4 w-4" />
                              {isUploadingBanner ? "Đang tải ảnh…" : "Tải lên Cloudinary"}
                              <input
                                type="file"
                                accept="image/*"
                                disabled={isUploadingBanner}
                                className="hidden"
                                onChange={handleImageFileUpload}
                              />
                            </label>
                          </div>
                          {formErrors.bannerUrl && (
                            <p className="text-xs text-destructive flex items-center gap-1 pt-1">
                              <AlertCircle className="h-3.5 w-3.5" /> {formErrors.bannerUrl}
                            </p>
                          )}
                        </div>

                        <div className="p-3 rounded-xl bg-muted/40 border border-border/60 text-xs text-muted-foreground space-y-1">
                          <p className="font-semibold text-foreground">💡 Lưu ý khi tải ảnh bìa:</p>
                          <p>• Định dạng hỗ trợ: JPG, PNG, WebP (dung lượng dưới 5MB).</p>
                          <p>• Ảnh sẽ được tự động tối ưu qua CDN Cloudinary để người dùng tải trang nhanh nhất.</p>
                        </div>
                      </div>

                      {/* Large Preview Box */}
                      <div className="lg:col-span-5">
                        <div className="aspect-video w-full rounded-2xl overflow-hidden border border-border bg-muted flex items-center justify-center relative shadow-sm group">
                          {formData.bannerUrl ? (
                            <>
                              <EventImage
                                src={formData.bannerUrl}
                                alt="Event Banner Preview"
                                className="object-cover group-hover:scale-105 transition-transform duration-300"
                              />
                              <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded-md bg-black/60 backdrop-blur-md text-white text-[10px] font-bold">
                                16:9 Preview
                              </span>
                            </>
                          ) : (
                            <div className="text-center p-4 text-muted-foreground space-y-1">
                              <ImageIcon className="h-8 w-8 mx-auto opacity-40" />
                              <p className="text-xs font-medium">Chưa có ảnh bìa</p>
                              <p className="text-[11px] text-muted-foreground/70">Tải ảnh hoặc dán link bên cạnh</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Showtimes & Dates Card */}
                  <div className="p-5 sm:p-6 rounded-2xl border border-border/80 bg-background/60 space-y-5">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                      <div className="flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                        <h4 className="text-sm font-bold text-foreground uppercase tracking-wider">
                          Thời gian & Lịch tổ chức
                        </h4>
                      </div>
                      {eventDuration && (
                        <span className="text-xs px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-semibold flex items-center gap-1 border border-emerald-200 dark:border-emerald-800">
                          <Clock className="h-3 w-3" /> {eventDuration}
                        </span>
                      )}
                    </div>

                    {/* New Event Multi-Showing Schedule */}
                    {editingEventId === null && (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs text-muted-foreground">
                            {formData.status === "DRAFT"
                              ? "Lưu bản nháp (DRAFT) có thể để trống thời gian; hoặc thêm một hay nhiều suất diễn."
                              : "Sự kiện Mở bán cần có ít nhất 1 suất diễn. Có thể thêm nhiều suất diễn ngay tại đây."}
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={handleAddCreateShowing}
                            className="h-8 text-xs gap-1.5 border-[#0F766E]/40 text-[#0F766E] dark:text-teal-300 font-semibold rounded-lg cursor-pointer"
                          >
                            <Plus className="h-3.5 w-3.5" /> Thêm suất diễn
                          </Button>
                        </div>

                        {(formErrors.startTime || formErrors.endTime) && (
                          <p className="text-xs text-destructive flex items-center gap-1">
                            <AlertCircle className="h-3.5 w-3.5" /> {formErrors.startTime || formErrors.endTime}
                          </p>
                        )}

                        {createShowings.length === 0 ? (
                          <div className="p-5 rounded-xl border border-dashed border-border text-center text-xs text-muted-foreground space-y-2">
                            <p>Chưa có suất diễn nào được cấu hình.</p>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={handleAddCreateShowing}
                              className="gap-1.5 text-xs rounded-lg cursor-pointer"
                            >
                              <Plus className="h-3.5 w-3.5" /> Thêm suất diễn đầu tiên
                            </Button>
                          </div>
                        ) : (
                          <div className="space-y-2.5">
                            {createShowings.map((sh, sIdx) => (
                              <div
                                key={sh.tempId}
                                className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end p-3.5 rounded-xl bg-muted/20 border border-border text-xs"
                              >
                                <div className="sm:col-span-2 self-center font-mono font-bold text-sm text-[#0F766E] dark:text-teal-400">
                                  Suất #{sIdx + 1}
                                </div>
                                <div className="sm:col-span-4 space-y-1">
                                  <Label
                                    htmlFor={`create-sh-start-${sh.tempId}`}
                                    className="text-[11px] text-muted-foreground font-medium block"
                                  >
                                    Ngày &amp; Giờ bắt đầu{" "}
                                    {(formData.status !== "DRAFT" ||
                                      Boolean(sh.endTime) ||
                                      formData.ticketTypes.length > 0) && (
                                      <span className="text-destructive">*</span>
                                    )}
                                  </Label>
                                  <Input
                                    id={`create-sh-start-${sh.tempId}`}
                                    type="datetime-local"
                                    value={sh.startTime}
                                    onChange={(e) =>
                                      handleUpdateCreateShowing(sIdx, { startTime: e.target.value })
                                    }
                                    className={`h-10 text-xs rounded-lg ${formErrors.startTime && !sh.startTime ? "border-destructive" : ""}`}
                                  />
                                </div>
                                <div className="sm:col-span-3 space-y-1">
                                  <Label
                                    htmlFor={`create-sh-end-${sh.tempId}`}
                                    className="text-[11px] text-muted-foreground font-medium block"
                                  >
                                    Ngày &amp; Giờ kết thúc
                                  </Label>
                                  <Input
                                    id={`create-sh-end-${sh.tempId}`}
                                    type="datetime-local"
                                    value={sh.endTime}
                                    onChange={(e) =>
                                      handleUpdateCreateShowing(sIdx, { endTime: e.target.value })
                                    }
                                    className={`h-10 text-xs rounded-lg ${formErrors.endTime ? "border-destructive" : ""}`}
                                  />
                                </div>
                                <div className="sm:col-span-2 space-y-1">
                                  <Label
                                    htmlFor={`create-sh-status-${sh.tempId}`}
                                    className="text-[11px] text-muted-foreground font-medium block"
                                  >
                                    Trạng thái <span className="text-destructive">*</span>
                                  </Label>
                                  <select
                                    id={`create-sh-status-${sh.tempId}`}
                                    aria-label={`Trạng thái suất ${sIdx + 1}`}
                                    value={sh.status}
                                    onChange={(e) =>
                                      handleUpdateCreateShowing(sIdx, {
                                        status: e.target.value as CreateShowingDraft["status"],
                                      })
                                    }
                                    className="h-10 w-full rounded-lg border border-border bg-background px-2 text-xs font-semibold"
                                  >
                                    <option value="OPEN">OPEN</option>
                                    <option value="CLOSED">CLOSED</option>
                                    <option value="CANCELLED">CANCELLED</option>
                                  </select>
                                </div>
                                <div className="sm:col-span-1 flex justify-end">
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    aria-label={`Xóa suất ${sIdx + 1}`}
                                    onClick={() => handleRemoveCreateShowing(sIdx)}
                                    className="h-10 w-10 p-0 text-destructive hover:text-destructive hover:bg-destructive/10 rounded-lg cursor-pointer"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Multi-Showing Manager (when editing an existing event) */}
                    {editingEventId !== null && (
                      <div className="p-4 rounded-xl border border-border bg-muted/20 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                          <div>
                            <p className="text-sm font-bold text-foreground">
                              Danh sách Suất diễn của Sự kiện ({editingShowings.length} suất)
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Cập nhật giờ diễn từng suất hoặc đóng/xóa suất chưa phát sinh đơn hàng
                            </p>
                            {(formErrors.startTime || formErrors.endTime) && (
                              <p className="text-xs text-destructive flex items-center gap-1 pt-1">
                                <AlertCircle className="h-3.5 w-3.5" /> {formErrors.startTime || formErrors.endTime}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="space-y-2.5">
                          {editingShowings.map((sh, sIdx) => (
                            <div
                              key={sh.id}
                              className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center p-3 rounded-xl bg-background border border-border text-xs shadow-xs"
                            >
                              <div className="sm:col-span-2 font-mono font-bold text-sm text-[#0F766E] dark:text-teal-400">
                                Suất #{sIdx + 1}
                                <span className="block text-[11px] text-muted-foreground font-normal">ID: {sh.id}</span>
                              </div>
                              <div className="sm:col-span-4">
                                <label className="text-[11px] text-muted-foreground font-medium block mb-1">
                                  Bắt đầu <span className="text-destructive">*</span>
                                </label>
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
                                  className="h-9 text-xs rounded-lg"
                                />
                              </div>
                              <div className="sm:col-span-3">
                                <label className="text-[11px] text-muted-foreground font-medium block mb-1">Kết thúc</label>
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
                                  className="h-9 text-xs rounded-lg"
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className="text-[11px] text-muted-foreground font-medium block mb-1">
                                  Trạng thái <span className="text-destructive">*</span>
                                </label>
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
                                  className="h-9 w-full rounded-lg border border-border bg-background px-2 text-xs font-semibold"
                                >
                                  <option value="OPEN">OPEN</option>
                                  <option value="CLOSED">CLOSED</option>
                                  <option value="CANCELLED">CANCELLED</option>
                                </select>
                              </div>
                              <div className="sm:col-span-1 flex items-center justify-end gap-1 pt-4 sm:pt-0">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={isMutatingShowing}
                                  onClick={() => void handleUpdateShowingInModal(sh)}
                                  className="h-8 px-2.5 text-xs rounded-lg font-semibold"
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
                                    className="h-8 w-8 p-0 text-destructive hover:text-destructive rounded-lg"
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>

                        {/* Add New Showing Row */}
                        <div className="p-3.5 rounded-xl border border-dashed border-[#0F766E]/40 bg-[#0F766E]/5 space-y-2">
                          <p className="text-xs font-bold text-[#0F766E] dark:text-teal-300">Thêm suất diễn mới:</p>
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                            <div className="sm:col-span-4 space-y-1">
                              <label className="text-xs font-semibold text-muted-foreground">
                                Bắt đầu suất diễn mới <span className="text-destructive">*</span>
                              </label>
                              <Input
                                type="datetime-local"
                                value={newShowingStart}
                                onChange={(e) => setNewShowingStart(e.target.value)}
                                className="h-9 text-xs rounded-lg"
                              />
                            </div>
                            <div className="sm:col-span-4 space-y-1">
                              <label className="text-xs font-semibold text-muted-foreground">
                                Kết thúc (tùy chọn)
                              </label>
                              <Input
                                type="datetime-local"
                                value={newShowingEnd}
                                onChange={(e) => setNewShowingEnd(e.target.value)}
                                className="h-9 text-xs rounded-lg"
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isMutatingShowing}
                                onClick={() => void handleCreateShowingInModal()}
                                className="w-full h-9 text-xs gap-1.5 border-[#0F766E]/40 bg-white dark:bg-card text-[#0F766E] dark:text-teal-300 font-semibold rounded-lg"
                              >
                                <Plus className="h-4 w-4" /> Thêm suất diễn
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: TICKETS CONFIGURATION */}
              {activeModalTab === "tickets" && (
                <div className="space-y-6 animate-in fade-in duration-200">
                  {/* KPI Summary Banner */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="p-4 rounded-2xl border border-teal-200/70 dark:border-teal-800/60 bg-teal-50/50 dark:bg-teal-950/20 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold text-muted-foreground">Tổng phát hành</p>
                        <p className="text-xl font-extrabold text-[#0F766E] dark:text-teal-400 font-mono">
                          {modalTicketStats.totalQty.toLocaleString("vi-VN")} <span className="text-xs font-sans font-normal">vé</span>
                        </p>
                      </div>
                      <span className="p-2.5 rounded-xl bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400">
                        <Ticket className="h-5 w-5" />
                      </span>
                    </div>

                    <div className="p-4 rounded-2xl border border-emerald-200/70 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold text-muted-foreground">Doanh thu dự kiến tối đa</p>
                        <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400 font-mono">
                          {modalTicketStats.estRevenue.toLocaleString("vi-VN")} <span className="text-xs font-sans font-normal">₫</span>
                        </p>
                      </div>
                      <span className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                        <Coins className="h-5 w-5" />
                      </span>
                    </div>

                    <div className="p-4 rounded-2xl border border-border bg-card/60 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-semibold text-muted-foreground">Hạng vé đang cấu hình</p>
                        <p className="text-xl font-extrabold text-foreground font-mono">
                          {formData.ticketTypes.length} <span className="text-xs font-sans font-normal">hạng vé</span>
                        </p>
                      </div>
                      <span className="p-2.5 rounded-xl bg-muted text-foreground">
                        <Layers className="h-5 w-5" />
                      </span>
                    </div>
                  </div>

                  {/* Header & Add Button */}
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-bold uppercase tracking-wider text-primary">
                        Cấu hình chi tiết các hạng vé phát hành
                      </h4>
                      <p className="text-xs text-muted-foreground">
                        Quy định tên vé, suất diễn áp dụng, giá bán (VNĐ) và tổng số lượng phát hành tối đa
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={handleAddTicketTier}
                      className="gap-1.5 text-xs bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl shadow-xs font-semibold"
                    >
                      <Plus className="h-4 w-4" /> Thêm hạng vé mới
                    </Button>
                  </div>

                  {/* Dynamic Ticket Tiers Inputs */}
                  {formErrors.tiersRequired && (
                    <p className="text-xs text-destructive flex items-center gap-1">
                      <AlertCircle className="h-3.5 w-3.5" /> {formErrors.tiersRequired}
                    </p>
                  )}

                  {formData.ticketTypes.length === 0 ? (
                    <div className="p-8 rounded-2xl border border-dashed border-border bg-background/50 text-center space-y-3">
                      <Ticket className="h-9 w-9 mx-auto text-muted-foreground/40" />
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-foreground">
                          Chưa có hạng vé nào
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {formData.status === "DRAFT"
                            ? "Bạn có thể lưu bản nháp ngay hoặc nhấn \"Thêm hạng vé mới\" để cấu hình vé."
                            : "Nhấn \"Thêm hạng vé mới\" để thiết lập ít nhất 1 hạng vé trước khi xuất bản."}
                        </p>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        onClick={handleAddTicketTier}
                        className="gap-1.5 text-xs bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl font-semibold"
                      >
                        <Plus className="h-4 w-4" /> Thêm hạng vé mới
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-3.5">
                      {formData.ticketTypes.map((tier, index) => (
                        <div
                          key={index}
                          className="p-4 sm:p-5 rounded-2xl border border-border/80 bg-background/80 space-y-4 shadow-xs relative group"
                        >
                          <div className="flex items-center justify-between border-b border-border/60 pb-3">
                            <div className="flex items-center gap-2.5 flex-wrap">
                              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#0F766E] text-white font-bold text-xs font-mono">
                                #{index + 1}
                              </span>
                              <span className="font-bold text-sm text-foreground">
                                {tier.name.trim() || `Hạng vé #${index + 1}`}
                              </span>

                              {editingEventId === null && createShowings.length > 0 && (
                                <div className="flex items-center gap-1.5 ml-2">
                                  <span className="text-xs text-muted-foreground">
                                    Áp dụng cho <span className="text-destructive">*</span>:
                                  </span>
                                  <select
                                    aria-label={`Chọn suất diễn cho hạng vé ${index + 1}`}
                                    value={tier.showingIndex ?? 0}
                                    onChange={(e) =>
                                      handleUpdateTicketTier(
                                        index,
                                        "showingIndex",
                                        Number(e.target.value)
                                      )
                                    }
                                    className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground focus:outline-none"
                                  >
                                    {createShowings.map((s, sIdx) => (
                                      <option key={s.tempId} value={sIdx}>
                                        Suất #{sIdx + 1}
                                        {s.startTime
                                          ? ` (${new Date(s.startTime).toLocaleString("vi-VN", {
                                              day: "2-digit",
                                              month: "2-digit",
                                              hour: "2-digit",
                                              minute: "2-digit",
                                            })})`
                                          : " (chưa chọn giờ)"}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}

                              {editingEventId !== null && editingShowings.length > 0 && (
                                <div className="flex items-center gap-1.5 ml-2">
                                  <span className="text-xs text-muted-foreground">
                                    Áp dụng cho <span className="text-destructive">*</span>:
                                  </span>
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
                                    className="h-8 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground focus:outline-none"
                                  >
                                    {editingShowings.map((s, sIdx) => (
                                      <option key={s.id} value={s.id}>
                                        Suất #{sIdx + 1}
                                        {s.startTime
                                          ? ` (${new Date(normalizeVietnamIso(s.startTime)).toLocaleString("vi-VN", {
                                              timeZone: "Asia/Ho_Chi_Minh",
                                              day: "2-digit",
                                              month: "2-digit",
                                              hour: "2-digit",
                                              minute: "2-digit",
                                            })})`
                                          : ""}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            </div>

                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveTicketTier(index)}
                              className="text-xs text-destructive hover:text-destructive hover:bg-destructive/10 rounded-lg gap-1 font-semibold"
                            >
                              <Trash2 className="h-3.5 w-3.5" /> Xóa hạng vé
                            </Button>
                          </div>

                          {formErrors[`tier_${index}_showing`] && (
                            <p className="text-[11px] text-destructive">
                              {formErrors[`tier_${index}_showing`]}
                            </p>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 text-xs">
                            {/* Name */}
                            <div className="sm:col-span-5 space-y-1.5">
                              <label className="font-semibold text-foreground text-xs">
                                Tên hạng vé <span className="text-destructive">*</span>
                              </label>
                              <Input
                                placeholder="Ví dụ: VIP Hoàng Gia, Standard A, Early Bird..."
                                value={tier.name}
                                onChange={(e) => handleUpdateTicketTier(index, "name", e.target.value)}
                                className={`h-10 text-sm font-medium rounded-xl ${
                                  formErrors[`tier_${index}_name`] ? "border-destructive" : ""
                                }`}
                              />
                              {formErrors[`tier_${index}_name`] && (
                                <p className="text-[11px] text-destructive">
                                  {formErrors[`tier_${index}_name`]}
                                </p>
                              )}
                            </div>

                            {/* Price */}
                            <div className="sm:col-span-4 space-y-1.5">
                              <label className="font-semibold text-foreground text-xs flex items-center justify-between">
                                <span>Giá bán (VNĐ) <span className="text-destructive">*</span></span>
                                <span className="font-mono text-[#0F766E] dark:text-teal-400 font-bold">
                                  {tier.price === "" ? "—" : `${Number(tier.price).toLocaleString("vi-VN")} ₫`}
                                </span>
                              </label>
                              <Input
                                type="number"
                                min="0"
                                step="1000"
                                placeholder="Nhập giá bán (VD: 500000)"
                                value={tier.price}
                                onChange={(e) =>
                                  handleUpdateTicketTier(
                                    index,
                                    "price",
                                    e.target.value === "" ? "" : Number(e.target.value)
                                  )
                                }
                                className={`h-10 text-sm font-mono rounded-xl ${
                                  formErrors[`tier_${index}_price`] ? "border-destructive" : ""
                                }`}
                              />
                              {formErrors[`tier_${index}_price`] && (
                                <p className="text-[11px] text-destructive">
                                  {formErrors[`tier_${index}_price`]}
                                </p>
                              )}
                            </div>

                            {/* Total Quantity */}
                            <div className="sm:col-span-3 space-y-1.5">
                              <label className="font-semibold text-foreground text-xs">
                                Số lượng phát hành <span className="text-destructive">*</span>
                              </label>
                              <Input
                                type="number"
                                min="1"
                                step="1"
                                placeholder="VD: 100"
                                value={tier.totalQuantity}
                                onChange={(e) =>
                                  handleUpdateTicketTier(
                                    index,
                                    "totalQuantity",
                                    e.target.value === "" ? "" : Number(e.target.value)
                                  )
                                }
                                className={`h-10 text-sm font-mono rounded-xl ${
                                  formErrors[`tier_${index}_qty`] ? "border-destructive" : ""
                                }`}
                              />
                              {formErrors[`tier_${index}_qty`] && (
                                <p className="text-[11px] text-destructive">
                                  {formErrors[`tier_${index}_qty`]}
                                </p>
                              )}
                            </div>

                            {/* Zone */}
                            <div className="sm:col-span-5 space-y-1.5">
                              <label className="font-semibold text-foreground text-xs">
                                Khu vực / Khán đài
                              </label>
                              <Input
                                placeholder="Ví dụ: Khu VIP, Khán đài A, Standing..."
                                value={tier.zone}
                                onChange={(e) => handleUpdateTicketTier(index, "zone", e.target.value)}
                                className="h-10 text-sm rounded-xl"
                              />
                            </div>

                            {/* Max Per Order */}
                            <div className="sm:col-span-3 space-y-1.5">
                              <label className="font-semibold text-foreground text-xs">
                                Giới hạn / đơn <span className="text-destructive">*</span>
                              </label>
                              <Input
                                type="number"
                                min="1"
                                step="1"
                                value={tier.maxPerOrder}
                                onChange={(e) =>
                                  handleUpdateTicketTier(
                                    index,
                                    "maxPerOrder",
                                    e.target.value === "" ? "" : Number(e.target.value)
                                  )
                                }
                                className={`h-10 text-sm font-mono rounded-xl ${
                                  formErrors[`tier_${index}_max`] ? "border-destructive" : ""
                                }`}
                              />
                              {formErrors[`tier_${index}_max`] && (
                                <p className="text-[11px] text-destructive">
                                  {formErrors[`tier_${index}_max`]}
                                </p>
                              )}
                            </div>

                            {/* Status */}
                            <div className="sm:col-span-4 space-y-1.5">
                              <label className="font-semibold text-foreground text-xs">
                                Trạng thái vé <span className="text-destructive">*</span>
                              </label>
                              <select
                                aria-label={`Trạng thái hạng vé ${index + 1}`}
                                value={tier.status}
                                onChange={(e) =>
                                  handleUpdateTicketTier(
                                    index,
                                    "status",
                                    e.target.value as EventTierFormItem["status"]
                                  )
                                }
                                className="w-full h-10 rounded-xl border border-border bg-background px-3 text-xs font-semibold text-foreground"
                              >
                                <option value="OPEN">Đang mở bán (OPEN)</option>
                                <option value="CLOSED">Tạm đóng (CLOSED)</option>
                                {(tier.status === "SOLD_OUT" ||
                                  (tier.id !== undefined &&
                                    tier.totalQuantity !== "" &&
                                    Number(tier.totalQuantity) <=
                                      (tier.soldQuantity ?? 0) + (tier.heldQuantity ?? 0))) && (
                                  <option
                                    value="SOLD_OUT"
                                    disabled={
                                      tier.id === undefined ||
                                      tier.totalQuantity === "" ||
                                      Number(tier.totalQuantity) >
                                        (tier.soldQuantity ?? 0) + (tier.heldQuantity ?? 0)
                                    }
                                  >
                                    Hết vé (SOLD_OUT — tự động khi bán hết)
                                  </option>
                                )}
                              </select>
                            </div>

                            {/* Description */}
                            <div className="sm:col-span-12 space-y-1.5">
                              <label className="font-semibold text-foreground text-xs">
                                Mô tả chi tiết / Quyền lợi hạng vé
                              </label>
                              <textarea
                                rows={2}
                                placeholder="Mô tả quyền lợi đi kèm, vị trí ghế, quà tặng hoặc lưu ý riêng cho hạng vé này..."
                                value={tier.description}
                                onChange={(e) =>
                                  handleUpdateTicketTier(index, "description", e.target.value)
                                }
                                className="w-full rounded-xl border border-border bg-background p-2.5 text-xs focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 resize-y"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sticky Modern Footer */}
            <DialogFooter className="px-5 sm:px-7 py-3.5 border-t border-border/80 bg-muted/20 flex flex-row items-center justify-between shrink-0">
              {/* Back / Cancel */}
              <div>
                {activeModalTab === "basic" ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setIsModalOpen(false)}
                    className="rounded-xl text-xs sm:text-sm font-medium"
                  >
                    Hủy bỏ
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setActiveModalTab(activeModalTab === "tickets" ? "media" : "basic")
                    }
                    className="rounded-xl text-xs sm:text-sm font-medium gap-1"
                  >
                    <ChevronLeft className="h-4 w-4" /> Quay lại
                  </Button>
                )}
              </div>

              {/* Next / Submit Actions */}
              <div className="flex items-center gap-2">
                {activeModalTab !== "tickets" && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() =>
                      setActiveModalTab(activeModalTab === "basic" ? "media" : "tickets")
                    }
                    className="rounded-xl text-xs sm:text-sm font-semibold gap-1 border-[#0F766E]/40 text-[#0F766E] dark:text-teal-300 hover:bg-[#0F766E]/10"
                  >
                    {activeModalTab === "basic" ? "Tiếp: Ảnh & Suất diễn" : "Tiếp: Cấu hình vé"}
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                )}

                <Button
                  type="submit"
                  disabled={isSavingEvent || isUploadingBanner || isUploadingOrganizerLogo}
                  className="bg-[#0F766E] hover:bg-[#115E59] text-white rounded-xl text-xs sm:text-sm font-bold gap-2 px-5 shadow-sm shadow-[#0F766E]/30"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {isSavingEvent
                    ? "Đang lưu…"
                    : editingEventId
                      ? "Lưu thay đổi"
                      : "Xuất bản sự kiện"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
