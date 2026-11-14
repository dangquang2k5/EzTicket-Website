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
import { apiClient } from "@/lib/api";

interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
  icon: string;
  createdAt: string;
  updatedAt: string;
}

const INITIAL_CATEGORIES: Category[] = [
  { id: 1, name: "Âm nhạc", slug: "music", description: "Concert, live music, biểu diễn âm nhạc các thể loại", icon: "music", createdAt: "2026-01-01 08:00", updatedAt: "2026-10-15 09:30" },
  { id: 2, name: "Công nghệ", slug: "technology", description: "Hội nghị, hội thảo công nghệ, tech talk, hackathon", icon: "tech", createdAt: "2026-01-01 08:00", updatedAt: "2026-10-20 14:10" },
  { id: 3, name: "Thể thao", slug: "sports", description: "Giải đấu, marathon, sự kiện thể thao mọi cấp độ", icon: "sports", createdAt: "2026-01-01 08:00", updatedAt: "2026-11-01 10:00" },
  { id: 4, name: "Workshop", slug: "workshop", description: "Hội thảo, khoá học ngắn hạn, training chuyên sâu", icon: "workshop", createdAt: "2026-01-01 08:00", updatedAt: "2026-10-05 16:45" },
  { id: 5, name: "Nghệ thuật", slug: "arts", description: "Triển lãm nghệ thuật, kịch, múa, nhiếp ảnh", icon: "arts", createdAt: "2026-01-01 08:00", updatedAt: "2026-09-28 11:00" },
];

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  music: Music,
  tech: Cpu,
  sports: Dumbbell,
  workshop: BookOpen,
  arts: Palette,
};

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>(INITIAL_CATEGORIES);
  const [searchQuery, setSearchQuery] = useState("");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState({ name: "", slug: "", description: "", icon: "music" });
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const isEditing = editingId !== null;

  useEffect(() => {
    let active = true;
    apiClient<Array<{ id: number; name: string; slug: string; description?: string; createdAt?: string; updatedAt?: string }>>("/api/admin/categories")
      .then((res) => {
        if (!active || !res.ok || !res.data || res.data.length === 0) return;
        setCategories(
          res.data.map((c) => ({
            id: c.id,
            name: c.name,
            slug: c.slug,
            description: c.description || "",
            icon: c.slug.includes("nhac") || c.slug.includes("music")
              ? "music"
              : c.slug.includes("the-thao") || c.slug.includes("sport")
              ? "sports"
              : c.slug.includes("workshop")
              ? "workshop"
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
    const now = new Date().toLocaleString("vi-VN").replace(",", "").slice(0, 16).replace("T", " ");
    if (editingId === -1) {
      const res = await apiClient<{ id: number; name: string; slug: string; description?: string }>("/api/admin/categories", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          slug: form.slug.trim(),
          description: form.description.trim(),
        }),
      });
      const newCat: Category = {
        id: res.ok && res.data ? res.data.id : Math.max(0, ...categories.map((c) => c.id)) + 1,
        name: form.name.trim(),
        slug: form.slug.trim(),
        description: form.description.trim(),
        icon: form.icon,
        createdAt: now,
        updatedAt: now,
      };
      setCategories([newCat, ...categories]);
      toast.success(`Đã tạo danh mục "${form.name}" thành công!`);
    } else {
      await apiClient(`/api/admin/categories/${editingId}`, {
        method: "PUT",
        body: JSON.stringify({
          name: form.name.trim(),
          slug: form.slug.trim(),
          description: form.description.trim(),
        }),
      });
      setCategories((prev) =>
        prev.map((c) =>
          c.id === editingId
            ? { ...c, name: form.name, slug: form.slug, description: form.description, icon: form.icon, updatedAt: now }
            : c
        )
      );
      toast.success(`Đã cập nhật danh mục "${form.name}"!`);
    }
    handleCancel();
  };

  const handleDelete = async (cat: Category) => {
    if (!confirm(`Xoá danh mục "${cat.name}"? Thao tác này không thể hoàn tác.`)) return;
    const res = await apiClient(`/api/admin/categories/${cat.id}`, { method: "DELETE" });
    if (!res.ok && res.status === 409) {
      toast.error(res.message || `Không thể xóa danh mục "${cat.name}" vì đang có sự kiện sử dụng.`);
      return;
    }
    setCategories((prev) => prev.filter((c) => c.id !== cat.id));
    toast.info(`Đã xoá danh mục "${cat.name}"`);
    if (editingId === cat.id) handleCancel();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD5] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E]">
            <Layers className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Quản lý Danh mục</h2>
            <p className="text-sm text-slate-500">{categories.length} danh mục · {filtered.length} đang hiển thị</p>
          </div>
        </div>
        <Button
          onClick={handleNew}
          className="bg-[#0F766E] hover:bg-[#115E59] text-white gap-2 font-semibold"
        >
          <Plus className="h-4 w-4" />
          Tạo danh mục mới
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* LEFT: Form */}
        <div className="lg:col-span-2">
          <Card className="border-[#E2DDD5] bg-white shadow-sm sticky top-6">
            <CardHeader className="pb-3 border-b border-[#E2DDD5]">
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                {isEditing ? (
                  <>
                    <Edit className="h-4 w-4 text-[#0F766E]" />
                    {editingId === -1 ? "Tạo danh mục mới" : `Sửa danh mục #${editingId}`}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4 text-slate-400" />
                    Chọn danh mục để sửa
                  </>
                )}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {!isEditing ? (
                <div className="text-center py-8 text-slate-400">
                  <Layers className="h-10 w-10 mx-auto mb-3 opacity-30" />
                  <p className="text-sm">Nhấn nút &quot;Tạo danh mục mới&quot;<br />hoặc chọn 1 danh mục để chỉnh sửa</p>
                </div>
              ) : (
                <form onSubmit={handleSave} className="space-y-4">
                  {/* Tên */}
                  <div className="space-y-1.5">
                    <Label htmlFor="cat-name" className="text-xs font-semibold text-slate-700">
                      Tên danh mục *
                    </Label>
                    <Input
                      id="cat-name"
                      value={form.name}
                      onChange={(e) => handleNameChange(e.target.value)}
                      placeholder="VD: Âm nhạc & Concert"
                      className={cn(
                        "border-[#E2DDD5] focus:border-[#0F766E] focus:ring-[#0F766E]/20",
                        formErrors.name && "border-red-400"
                      )}
                    />
                    {formErrors.name && <p className="text-xs text-red-500">{formErrors.name}</p>}
                  </div>

                  {/* Slug */}
                  <div className="space-y-1.5">
                    <Label htmlFor="cat-slug" className="text-xs font-semibold text-slate-700">
                      Slug (URL) *
                    </Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 select-none">/cat/</span>
                      <Input
                        id="cat-slug"
                        value={form.slug}
                        onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }))}
                        placeholder="am-nhac"
                        className={cn(
                          "pl-12 border-[#E2DDD5] focus:border-[#0F766E] focus:ring-[#0F766E]/20",
                          formErrors.slug && "border-red-400"
                        )}
                      />
                    </div>
                    {formErrors.slug && <p className="text-xs text-red-500">{formErrors.slug}</p>}
                  </div>

                  {/* Mô tả */}
                  <div className="space-y-1.5">
                    <Label htmlFor="cat-desc" className="text-xs font-semibold text-slate-700">
                      Mô tả
                    </Label>
                    <textarea
                      id="cat-desc"
                      value={form.description}
                      onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                      placeholder="Mô tả ngắn về danh mục này..."
                      rows={3}
                      className="w-full text-sm rounded-lg border border-[#E2DDD5] bg-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] resize-none"
                    />
                  </div>

                  {/* Icon */}
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold text-slate-700">Icon biểu tượng</Label>
                    <div className="grid grid-cols-5 gap-2">
                      {Object.entries(ICON_MAP).map(([key, Icon]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setForm((p) => ({ ...p, icon: key }))}
                          className={cn(
                            "flex flex-col items-center gap-1 p-2 rounded-lg border text-xs transition-all",
                            form.icon === key
                              ? "border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E]"
                              : "border-[#E2DDD5] text-slate-500 hover:border-[#0F766E]/40"
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-2 pt-2">
                    <Button type="submit" className="flex-1 bg-[#0F766E] hover:bg-[#115E59] text-white gap-1.5 text-sm">
                      <Save className="h-4 w-4" />
                      {editingId === -1 ? "Tạo mới" : "Lưu thay đổi"}
                    </Button>
                    <Button type="button" variant="outline" onClick={handleCancel} className="border-[#E2DDD5] gap-1.5 text-sm">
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
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm danh mục theo tên, slug, mô tả..."
              className="w-full pl-9 pr-4 py-2.5 text-sm border border-[#E2DDD5] rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
            />
          </div>

          <Card className="border-[#E2DDD5] bg-white shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F7F5F0] border-b border-[#E2DDD5]">
                  <tr>
                    <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider">ID</th>
                    <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider">Tên / Slug</th>
                    <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider hidden md:table-cell">Mô tả</th>
                    <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider hidden lg:table-cell">Ngày tạo</th>
                    <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider hidden lg:table-cell">Cập nhật</th>
                    <th className="text-center px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2DDD5]">
                  {filtered.map((cat) => {
                    const Icon = ICON_MAP[cat.icon] || Tag;
                    const isRowEditing = editingId === cat.id;
                    return (
                      <tr
                        key={cat.id}
                        className={cn(
                          "transition-colors hover:bg-[#F7F5F0]",
                          isRowEditing && "bg-[#0F766E]/5 ring-1 ring-inset ring-[#0F766E]/20"
                        )}
                      >
                        <td className="px-4 py-3">
                          <span className="font-mono text-xs text-slate-400">#{cat.id}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F766E]/10 text-[#0F766E] shrink-0">
                              <Icon className="h-4 w-4" />
                            </div>
                            <div>
                              <p className="font-semibold text-slate-900">{cat.name}</p>
                              <p className="text-xs text-slate-400 font-mono">{cat.slug}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell">
                          <p className="text-xs text-slate-500 line-clamp-2 max-w-[180px]">{cat.description || "—"}</p>
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell">
                          <span className="text-xs text-slate-400 whitespace-nowrap">{cat.createdAt}</span>
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell">
                          <span className="text-xs text-slate-400 whitespace-nowrap">{cat.updatedAt}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleEdit(cat)}
                              className={cn(
                                "h-7 px-2.5 text-xs border-[#E2DDD5] gap-1",
                                isRowEditing
                                  ? "border-[#0F766E] text-[#0F766E] bg-[#0F766E]/5"
                                  : "text-slate-600 hover:text-[#0F766E] hover:border-[#0F766E]/40"
                              )}
                            >
                              <Edit className="h-3 w-3" />
                              Sửa
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDelete(cat)}
                              className="h-7 px-2.5 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 gap-1"
                            >
                              <Trash2 className="h-3 w-3" />
                              Xoá
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-12 text-slate-400">
                        <Layers className="h-10 w-10 mx-auto mb-2 opacity-30" />
                        <p className="text-sm">Không tìm thấy danh mục nào</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

