"use client";

import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Search,
  Users,
  Lock,
  LockOpen,
  Filter,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  User,
  CheckCircle2,
  XCircle,
  Calendar,
  Mail,
  Phone,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { apiClient, unwrapEnvelope } from "@/lib/api";

type UserRole = "USER" | "ADMIN";
type UserStatus = "ACTIVE" | "LOCKED";

interface AdminUser {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  orderCount?: number;
  createdAt: string;
}

const PAGE_SIZE = 8;

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | UserRole>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | UserStatus>("ALL");
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    apiClient<unknown>("/api/admin/users")
      .then((res) => {
        const list = unwrapEnvelope<
          Array<{
            id: number;
            fullName: string;
            email: string;
            phone?: string;
            role: UserRole;
            status: UserStatus;
            orderCount?: number;
            createdAt?: string;
          }>
        >(res.data);
        if (!active || !res.ok || !Array.isArray(list)) return;
        setUsers(
          list.map((u) => ({
            id: u.id,
            fullName: u.fullName || u.email.split("@")[0],
            email: u.email,
            phone: u.phone || "—",
            role: u.role === "ADMIN" ? "ADMIN" : "USER",
            status: u.status === "LOCKED" ? "LOCKED" : "ACTIVE",
            orderCount: u.orderCount,
            createdAt: (u.createdAt || "2026-01-01").slice(0, 10),
          }))
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filtered = users.filter((u) => {
    const matchSearch =
      u.fullName.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase()) ||
      u.phone.includes(search);
    const matchRole = roleFilter === "ALL" || u.role === roleFilter;
    const matchStatus = statusFilter === "ALL" || u.status === statusFilter;
    return matchSearch && matchRole && matchStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const handleToggleStatus = async (userId: number, currentStatus: UserStatus) => {
    const newStatus: UserStatus = currentStatus === "ACTIVE" ? "LOCKED" : "ACTIVE";
    const res = await apiClient(`/api/admin/users/${userId}/status`, {
      method: "PUT",
      body: JSON.stringify({ status: newStatus }),
    });
    if (!res.ok) {
      toast.error(res.message || "Không thể thay đổi trạng thái tài khoản này");
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, status: newStatus } : u)));
    const action = newStatus === "LOCKED" ? "Đã khoá" : "Đã mở khoá";
    toast.success(`${action} tài khoản thành công`);
  };

  const handleSearch = (val: string) => {
    setSearch(val);
    setPage(1);
  };
  const handleRole = (val: "ALL" | UserRole) => {
    setRoleFilter(val);
    setPage(1);
  };
  const handleStat = (val: "ALL" | UserStatus) => {
    setStatusFilter(val);
    setPage(1);
  };

  const totalActive = users.filter((u) => u.status === "ACTIVE").length;
  const totalLocked = users.filter((u) => u.status === "LOCKED").length;
  const totalAdmins = users.filter((u) => u.role === "ADMIN").length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">Quản lý Người dùng</h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              {users.length} tài khoản · {filtered.length} kết quả hiển thị
            </p>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-border bg-card shadow-xs rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#D1FAE5] flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5 text-[#065F46]" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Đang hoạt động</p>
              <p className="text-xl font-extrabold font-mono text-foreground">{totalActive}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-xs rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#FEE2E2] flex items-center justify-center">
              <Lock className="h-5 w-5 text-[#991B1B]" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Bị khoá</p>
              <p className="text-xl font-extrabold font-mono text-foreground">{totalLocked}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-xs rounded-2xl">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#FEF3C7] flex items-center justify-center">
              <ShieldCheck className="h-5 w-5 text-[#92400E]" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Quản trị viên</p>
              <p className="text-xl font-extrabold font-mono text-foreground">{totalAdmins}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row flex-wrap gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Tìm theo họ tên, email, số điện thoại..."
            className="pl-9 bg-card border-border rounded-xl text-xs"
          />
        </div>
        <div className="flex gap-1.5 items-center flex-wrap">
          <Filter className="h-4 w-4 text-muted-foreground shrink-0 mr-1" />
          {(["ALL", "USER", "ADMIN"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => handleRole(r)}
              className={cn(
                "px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border cursor-pointer",
                roleFilter === r
                  ? "bg-[#0F766E] text-white border-[#0F766E]"
                  : "text-muted-foreground border-border hover:border-[#0F766E]/40 bg-card"
              )}
            >
              {r === "ALL" ? "Tất cả quyền" : r}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5 items-center flex-wrap">
          {(["ALL", "ACTIVE", "LOCKED"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => handleStat(s)}
              className={cn(
                "px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border cursor-pointer",
                statusFilter === s
                  ? "bg-[#0F766E] text-white border-[#0F766E]"
                  : "text-muted-foreground border-border hover:border-[#0F766E]/40 bg-card"
              )}
            >
              {s === "ALL" ? "Mọi trạng thái" : s === "ACTIVE" ? "Hoạt động" : "Bị khoá"}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <Card className="border-border bg-card shadow-xs rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 border-b border-border">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">ID</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Họ tên</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider hidden md:table-cell">Email</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider hidden lg:table-cell">SĐT</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Quyền</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Trạng thái</th>
                <th className="text-left px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider hidden lg:table-cell">Ngày tạo</th>
                <th className="text-center px-4 py-3 font-semibold text-muted-foreground text-xs uppercase tracking-wider">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {paginated.map((u) => (
                <tr key={u.id} className="hover:bg-muted/30 transition-colors">
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs text-muted-foreground">#{u.id}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={cn(
                          "h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                          u.role === "ADMIN"
                            ? "bg-[#FEF3C7] text-[#92400E]"
                            : "bg-[#E6F4F1] text-[#0F766E]"
                        )}
                      >
                        {u.fullName.split(" ").slice(-1)[0].slice(0, 2).toUpperCase()}
                      </div>
                      <div>
                        <span className="font-semibold text-foreground text-xs block">{u.fullName}</span>
                        {typeof u.orderCount === "number" && (
                          <span className="text-[10px] text-muted-foreground">{u.orderCount} đơn hàng</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Mail className="h-3 w-3 shrink-0" />
                      {u.email}
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Phone className="h-3 w-3 shrink-0" />
                      {u.phone || "—"}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    {u.role === "ADMIN" ? (
                      <Badge className="bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] gap-1 text-[11px] font-semibold">
                        <ShieldCheck className="h-3 w-3" /> ADMIN
                      </Badge>
                    ) : (
                      <Badge className="bg-[#E6F4F1] text-[#0F766E] border border-teal-200 gap-1 text-[11px] font-semibold">
                        <User className="h-3 w-3" /> USER
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {u.status === "ACTIVE" ? (
                      <Badge className="bg-[#D1FAE5] text-[#065F46] border border-[#A7F3D0] gap-1 text-[11px] font-semibold">
                        <CheckCircle2 className="h-3 w-3" /> Hoạt động
                      </Badge>
                    ) : (
                      <Badge className="bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] gap-1 text-[11px] font-semibold">
                        <XCircle className="h-3 w-3" /> Bị khoá
                      </Badge>
                    )}
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell">
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Calendar className="h-3 w-3" />
                      {u.createdAt}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {u.role !== "ADMIN" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleStatus(u.id, u.status)}
                        className={cn(
                          "h-7 px-2.5 text-xs gap-1 font-semibold rounded-lg cursor-pointer",
                          u.status === "ACTIVE"
                            ? "border-red-200 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                            : "border-[#A7F3D0] text-[#065F46] hover:bg-[#D1FAE5]"
                        )}
                      >
                        {u.status === "ACTIVE" ? (
                          <>
                            <Lock className="h-3 w-3" /> Khoá
                          </>
                        ) : (
                          <>
                            <LockOpen className="h-3 w-3" /> Mở khoá
                          </>
                        )}
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground italic">Bảo vệ</span>
                    )}
                  </td>
                </tr>
              ))}
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-muted-foreground">
                    <Users className="h-10 w-10 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">Không tìm thấy người dùng nào</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="border-t border-border px-4 py-3 flex flex-wrap items-center justify-between gap-2 bg-muted/30">
          <p className="text-xs text-muted-foreground">
            Hiển thị {filtered.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}–
            {Math.min(page * PAGE_SIZE, filtered.length)} /{" "}
            <span className="font-semibold text-foreground">{filtered.length}</span> người dùng
          </p>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="outline"
              disabled={page === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 w-7 p-0 rounded-lg"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPage(p)}
                className={cn(
                  "h-7 w-7 text-xs rounded-lg font-semibold transition-all cursor-pointer",
                  p === page
                    ? "bg-[#0F766E] text-white"
                    : "text-muted-foreground hover:bg-muted border border-border bg-card"
                )}
              >
                {p}
              </button>
            ))}
            <Button
              size="sm"
              variant="outline"
              disabled={page === totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="h-7 w-7 p-0 rounded-lg"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

