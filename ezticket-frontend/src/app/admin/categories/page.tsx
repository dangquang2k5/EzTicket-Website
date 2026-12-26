"use client";

import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Layers,
  Plus,
  Edit,
  Trash2,
  Search,
  Save,
  X,
  Tag,
  Music,
  Cpu,
  Dumbbell,
  Palette,
  BookOpen,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { apiClient, unwrapEnvelope } from "@/lib/api";
import { AdminPagination } from "@/components/admin/admin-pagination";
import { useClientPagination } from "@/hooks/use-client-pagination";

interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon: string;
  eventCount?: number; active?: boolean;
  createdAt: string;
  updatedAt: string;
}

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  music: Music,
  tech: Cpu,
  sports: Dumbbell,
  workshop: BookOpen,
  arts: Palette,
};

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ name: "", slug: "", description: "", icon: "music" });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const isEditing = editingId !== null;

  useEffect(() => {
    let active = true;
    apiClient<unknown>("/api/admin/categories")
      .then((res) => {
        const list = unwrapEnvelope<
          Array<{
            id: number;
            name: string;
            slug: string;
            description?: string;
            eventCount?: number; active?: boolean;
            createdAt?: string;
            updatedAt?: string;
          }>
        >(res.data);
        if (!active || !res.ok || !Array.isArray(list)) return;
        setCategories(
          list.map((c) => ({
            id: c.id,
            name: c.name,
            slug: c.slug,
            description: c.description || "",
            eventCount: c.eventCount, active: c.active ?? true,
            icon:
              c.slug.includes("nhac") || c.slug.includes("music")
                ? "music"
                : c.slug.includes("the-thao") || c.slug.includes("sport")
                  ? "sports"
                  : c.slug.includes("workshop")
                    ? "workshop"
                    : c.slug.includes("art") || c.slug.includes("nghe-thuat")
                      ? "arts"
                      : "tech",
            createdAt: (c.createdAt || "").replace("T", " ").slice(0, 16),
            updatedAt: (c.updatedAt || c.createdAt || "").replace("T", " ").slice(0, 16),
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filtered = categories.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.slug.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.description.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const {
    currentPage,
    pageSize,
    totalItems,
    totalPages,
    paginatedItems: paginatedCategories,
    setPage,
    setPageSize,
    resetPage,
  } = useClientPagination(filtered);

  const handleNew = () => {
    setEditingId(-1); // -1 means "create new"
    setForm({ name: "", slug: "", description: "", icon: "music" });
    setFormErrors({});
  };

  const handleEdit = (cat: Category) => {
    setEditingId(cat.id);
    setForm({ name: cat.name, slug: cat.slug, description: cat.description, icon: cat.icon });
    setFormErrors({});
  };

  const handleCancel = () => {
    setEditingId(null);
    setForm({ name: "", slug: "", description: "", icon: "music" });
    setFormErrors({});
  };

  const generateSlug = (name: string) =>
    name
      .replace(/[đĐ]/g, "d")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");

  const handleNameChange = (name: string) => {
    setForm((prev) => ({
      ...prev,
      name,
      slug: editingId === -1 ? generateSlug(name) : prev.slug,
    }));
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = "Tên danh mục không được trống";
    if (!form.slug.trim()) errs.slug = "Slug không được trống";
    if (!/^[a-z0-9-]+$/.test(form.slug))
      errs.slug = "Slug chỉ được chứa chữ thường, số và dấu gạch ngang";
    const slugConflict = categories.find(
      (c) => c.slug === form.slug && c.id !== editingId
    );
    if (slugConflict) errs.slug = `Slug "${form.slug}" đã tồn tại`;
    return errs;
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs = validate();
    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }
    const now = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date());
    if (editingId === -1) {
      const res = await apiClient<unknown>("/api/admin/categories", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          slug: form.slug.trim(),
          description: form.description.trim(),
        }),
      });
      const created = unwrapEnvelope<{
        id: number;
        name: string;
        slug: string;
        description?: string;
        createdAt?: string;
        updatedAt?: string;
      }>(res.data);
      if (!res.ok || !created?.id) {
        toast.error(res.message || "Không thể tạo danh mục mới. Vui lòng kiểm tra lại tên/slug.");
        return;
      }
      const newCat: Category = {
        id: created.id,
        name: created.name || form.name.trim(),
        slug: created.slug || form.slug.trim(),
        description: created.description ?? form.description.trim(),
        icon: form.icon,
        createdAt: created.createdAt ? created.createdAt.replace("T", " ").slice(0, 16) : now,
        updatedAt: created.updatedAt ? created.updatedAt.replace("T", " ").slice(0, 16) : now,
      };
      setCategories([newCat, ...categories]);
      resetPage();
      toast.success(`Đã tạo danh mục "${newCat.name}" thành công!`);
    } else {
      const res = await apiClient<unknown>(`/api/admin/categories/${editingId}`, {
        method: "PUT",
        body: JSON.stringify({
          name: form.name.trim(),
          slug: form.slug.trim(),
          description: form.description.trim(),
        }),
      });
      if (!res.ok) {
        toast.error(res.message || "Không thể cập nhật danh mục. Vui lòng kiểm tra lại dữ liệu.");
        return;
      }
      const updated = unwrapEnvelope<{
        name?: string;
        slug?: string;
        description?: string;
        updatedAt?: string;
      }>(res.data);
      setCategories((prev) =>
        prev.map((c) =>
          c.id === editingId
            ? {
                ...c,
                name: updated?.name || form.name.trim(),
                slug: updated?.slug || form.slug.trim(),
                description: updated?.description ?? form.description.trim(),
                icon: form.icon,
                updatedAt: updated?.updatedAt ? updated.updatedAt.replace("T", " ").slice(0, 16) : now,
              }
            : c
        )
      );
      toast.success(`Đã cập nhật danh mục "${form.name.trim()}"!`);
    }
    handleCancel();
  };

  const [changing, setChanging] = useState(false);
  async function toggleCategory(cat: Category) {
    const active = cat.active === false;
    setChanging(true);
    try {
      const res = await apiClient(`/api/admin/categories/${cat.id}/visibility`, {
        method: "PUT", body: JSON.stringify({ active }),
      });
      if (!res.ok) return toast.error(res.message || "Không thể đổi trạng thái danh mục");
      setCategories(prev => prev.map(c => c.id === cat.id ? { ...c, active } : c));
      toast.success(active ? "Đã bật danh mục" : "Đã ẩn danh mục và ngừng nhận đặt vé mới");
    } finally {
      setChanging(false);
    }
  }

  const handleDelete = async (cat: Category) => {
    if (!confirm(`Xoá danh mục "${cat.name}"? Thao tác này không thể hoàn tác.`)) return;
    const res = await apiClient(`/api/admin/categories/${cat.id}`, { method: "DELETE" });
    if (!res.ok) {
      toast.error(
        res.message ||
          (res.status === 409
            ? `Không thể xóa danh mục "${cat.name}" vì đang có sự kiện sử dụng.`
            : `Không thể xóa danh mục "${cat.name}" khỏi hệ thống.`)
      );
      return;
    }
    setCategories((prev) => prev.filter((c) => c.id !== cat.id));
    toast.info(`Đã xoá danh mục "${cat.name}"`);
    if (editingId === cat.id) handleCancel();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">Quản lý Danh mục Sự kiện</h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {categories.length} danh mục · {filtered.length} đang hiển thị
            </p>
          </div>
        </div>
        <Button
          onClick={handleNew}
          className="bg-[#0F766E] hover:bg-[#115E59] text-white gap-2 font-semibold rounded-xl cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Tạo danh mục mới
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* LEFT: Form */}
        <div className="lg:col-span-2">
          <Card className="border-border bg-card shadow-xs rounded-2xl sticky top-20">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
                {isEditing ? (
                  <>
                    <Edit className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                    {editingId === -1 ? "Tạo danh mục mới" : `Sửa danh mục #${editingId}`}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 text-muted-foreground" />
                    Chọn danh mục để sửa
                  </>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {!isEditing ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Layers className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="text-xs sm:text-sm">
                    Nhấn nút &quot;Tạo danh mục mới&quot;
                    <br />
                    hoặc chọn 1 danh mục ở bảng bên phải để chỉnh sửa
                  </p>
                </div>
              ) : (
                <form onSubmit={handleSave} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="cat-name" className="text-xs font-semibold">
                      Tên danh mục <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="cat-name"
                      value={form.name}
                      onChange={(e) => handleNameChange(e.target.value)}
                      placeholder="VD: Âm nhạc & Concert"
                      className={cn(formErrors.name && "border-destructive")}
                    />
                    {formErrors.name && <p className="text-xs text-destructive">{formErrors.name}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cat-slug" className="text-xs font-semibold">
                      Slug (URL) <span className="text-destructive">*</span>
                    </Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground select-none">
                        /cat/
                      </span>
                      <Input
                        id="cat-slug"
                        value={form.slug}
                        onChange={(e) =>
                          setForm((p) => ({
                            ...p,
                            slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                          }))
                        }
                        placeholder="am-nhac"
                        className={cn("pl-12", formErrors.slug && "border-destructive")}
                      />
                    </div>
                    {formErrors.slug && <p className="text-xs text-destructive">{formErrors.slug}</p>}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="cat-desc" className="text-xs font-semibold">
                      Mô tả
                    </Label>
                    <textarea
                      id="cat-desc"
                      value={form.description}
                      onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                      placeholder="Mô tả ngắn về danh mục này..."
                      rows={3}
                      className="w-full text-xs sm:text-sm rounded-xl border border-border bg-background px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] resize-none"
                    />
                  </div>

                  <div className="flex gap-2 pt-2">
                    <Button
                      type="submit"
                      className="flex-1 bg-[#0F766E] hover:bg-[#115E59] text-white gap-1.5 text-xs font-bold rounded-xl cursor-pointer"
                    >
                      <Save className="h-4 w-4" />
                      {editingId === -1 ? "Tạo mới" : "Lưu thay đổi"}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleCancel}
                      className="gap-1.5 text-xs rounded-xl cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                      Huỷ
                    </Button>
                  </div>
                </form>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT: Table */}
        <div className="lg:col-span-3 space-y-4">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                resetPage();
              }}
              placeholder="Tìm danh mục theo tên, slug, mô tả..."
              className="w-full pl-9 pr-4 py-2 text-xs sm:text-sm border border-border rounded-xl bg-card focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>

          <Card className="border-border bg-card shadow-xs rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b border-border">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">
                      ID
                    </th>
                    <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">
                      Tên / Slug
                    </th>
                    <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider hidden md:table-cell">
                      Mô tả
                    </th>
                    <th className="text-center px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {paginatedCategories.map((cat) => {
                    const Icon = ICON_MAP[cat.icon] || Tag;
                    const isRowEditing = editingId === cat.id;
                    return (
                      <tr
                        key={cat.id}
                        className={cn(
                          "transition-colors hover:bg-muted/30",
                          isRowEditing && "bg-[#0F766E]/5 ring-1 ring-inset ring-[#0F766E]/20"
                        )}
                      >
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs text-muted-foreground">#{cat.id}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400 shrink-0">
                              <Icon className="h-4 w-4" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <p className="font-semibold text-foreground text-xs sm:text-sm">
                                  {cat.name}
                                </p>
                                {typeof cat.eventCount === "number" && (
                                  <span className="px-1.5 py-0.5 rounded bg-muted text-[10px] font-bold text-muted-foreground">
                                    {cat.eventCount} SK
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-muted-foreground font-mono">{cat.slug}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell">
                          <p className="text-xs text-muted-foreground line-clamp-2 max-w-[220px]">
                            {cat.description || "—"}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <Button role="switch" aria-label={`Trạng thái ${cat.name}`}
                              aria-checked={cat.active !== false} disabled={changing || isEditing}
                              variant="outline" size="sm" onClick={() => toggleCategory(cat)}
                              className={cat.active === false ? "text-muted-foreground" : "text-teal-700"}>
                              {cat.active === false ? "Đã tắt" : "Đang bật"}
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleEdit(cat)}
                              className={cn(
                                "h-7 px-2.5 text-xs gap-1 rounded-lg cursor-pointer",
                                isRowEditing && "border-[#0F766E] text-[#0F766E] bg-[#0F766E]/5"
                              )}
                            >
                              <Edit className="h-3 w-3" />
                              Sửa
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDelete(cat)}
                              className="h-7 px-2.5 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30 gap-1 rounded-lg cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                              Xoá
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {paginatedCategories.length === 0 && (
                    <tr>
                      <td colSpan={4} className="text-center py-12 text-muted-foreground">
                        <Layers className="h-10 w-10 mx-auto mb-2 opacity-30" />
                        <p className="text-sm">Không tìm thấy danh mục nào</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <AdminPagination
              currentPage={currentPage}
              pageSize={pageSize}
              totalItems={totalItems}
              totalPages={totalPages}
              itemLabel="danh mục"
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}

