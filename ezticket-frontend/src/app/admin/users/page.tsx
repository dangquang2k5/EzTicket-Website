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
import { apiClient } from "@/lib/api";

type UserRole = "USER" | "ADMIN";
type UserStatus = "ACTIVE" | "LOCKED";

interface AdminUser {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  role: UserRole;
  status: UserStatus;
  createdAt: string;
}

const INITIAL_USERS: AdminUser[] = [
  { id: 1, fullName: "Nguyễn Minh Quân", email: "admin@ezticket.vn", phone: "0901234567", role: "ADMIN", status: "ACTIVE", createdAt: "2026-01-01" },
  { id: 2, fullName: "Trần Thị Mai", email: "mai.tran@gmail.com", phone: "0912345678", role: "USER", status: "ACTIVE", createdAt: "2026-03-10" },
  { id: 3, fullName: "Lê Hoàng Long", email: "longle@yahoo.com", phone: "0933445566", role: "USER", status: "ACTIVE", createdAt: "2026-03-15" },
  { id: 4, fullName: "Phạm Quốc Tuấn", email: "tuanpq@running.org", phone: "0905123456", role: "USER", status: "ACTIVE", createdAt: "2026-04-02" },
  { id: 5, fullName: "Vũ Hải Đăng", email: "haidang@yahoo.com", phone: "0977112233", role: "USER", status: "LOCKED", createdAt: "2026-04-20" },
  { id: 6, fullName: "Đặng Thị Lan", email: "lan.dang@outlook.com", phone: "0988998877", role: "USER", status: "ACTIVE", createdAt: "2026-05-11" },
  { id: 7, fullName: "Hoàng Văn Minh", email: "minhhoang@techvn.vn", phone: "0966554433", role: "USER", status: "ACTIVE", createdAt: "2026-05-25" },
  { id: 8, fullName: "Bùi Thị Thanh", email: "thanh.bui@example.com", phone: "0944332211", role: "USER", status: "LOCKED", createdAt: "2026-06-01" },
  { id: 9, fullName: "Ngô Trung Hiếu", email: "hieu.ngo@fastmail.vn", phone: "0922110099", role: "USER", status: "ACTIVE", createdAt: "2026-06-15" },
  { id: 10, fullName: "Đinh Thị Kim Oanh", email: "kimoanhdinh@gmail.com", phone: "0911223344", role: "ADMIN", status: "ACTIVE", createdAt: "2026-06-28" },
  { id: 11, fullName: "Lý Văn Thịnh", email: "thinh.ly@business.vn", phone: "0900112233", role: "USER", status: "ACTIVE", createdAt: "2026-07-04" },
  { id: 12, fullName: "Phan Thúy Hà", email: "thuyhaphan@mail.vn", phone: "0988001122", role: "USER", status: "ACTIVE", createdAt: "2026-07-19" },
];

const PAGE_SIZE = 8;

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>(INITIAL_USERS);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"ALL" | UserRole>("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | UserStatus>("ALL");
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    apiClient<Array<{ id: number; fullName: string; email: string; phone?: string; role: UserRole; status: UserStatus; createdAt?: string }>>("/api/admin/users")
      .then((res) => {
        if (!active || !res.ok || !res.data || res.data.length === 0) return;
        setUsers(
          res.data.map((u) => ({
            id: u.id,
            fullName: u.fullName || u.email.split("@")[0],
            email: u.email,
            phone: u.phone || "0900000000",
            role: u.role === "ADMIN" ? "ADMIN" : "USER",
            status: u.status === "LOCKED" ? "LOCKED" : "ACTIVE",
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
    if (!res.ok && res.status === 400) {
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD5] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E]">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Quản lý Người dùng</h2>
            <p className="text-sm text-slate-500">{users.length} tài khoản · {filtered.length} kết quả lọc</p>
          </div>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <Card className="border-[#E2DDD5] bg-white shadow-sm">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#D1FAE5] flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5 text-[#065F46]" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Đang hoạt động</p>
              <p className="text-xl font-bold text-slate-900">{totalActive}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-[#E2DDD5] bg-white shadow-sm">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#FEE2E2] flex items-center justify-center">
              <Lock className="h-5 w-5 text-[#991B1B]" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Bị khoá</p>
              <p className="text-xl font-bold text-slate-900">{totalLocked}</p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-[#E2DDD5] bg-white shadow-sm">
          <CardContent className="p-4 flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#FEF3C7] flex items-center justify-center">
              <ShieldCheck className="h-5 w-5 text-[#92400E]" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Quản trị viên</p>
              <p className="text-xl font-bold text-slate-900">{totalAdmins}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
            placeholder="Tìm theo họ tên, email, số điện thoại..."
            className="pl-9 border-[#E2DDD5] focus:border-[#0F766E] focus:ring-[#0F766E]/20"
          />
        </div>
        <div className="flex gap-2 items-center">
          <Filter className="h-4 w-4 text-slate-400 shrink-0" />
          {(["ALL", "USER", "ADMIN"] as const).map((r) => (
            <button
              key={r}
              onClick={() => handleRole(r)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border",
                roleFilter === r
                  ? "bg-[#0F766E] text-white border-[#0F766E]"
                  : "text-slate-600 border-[#E2DDD5] hover:border-[#0F766E]/40 bg-white"
              )}
            >
              {r === "ALL" ? "Tất cả" : r}
            </button>
          ))}
        </div>
        <div className="flex gap-2 items-center">
          {(["ALL", "ACTIVE", "LOCKED"] as const).map((s) => (
            <button
              key={s}
              onClick={() => handleStat(s)}
              className={cn(
                "px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border",
                statusFilter === s
                  ? "bg-[#0F766E] text-white border-[#0F766E]"
                  : "text-slate-600 border-[#E2DDD5] hover:border-[#0F766E]/40 bg-white"
              )}
            >
              {s === "ALL" ? "Tất cả" : s === "ACTIVE" ? "Hoạt động" : "Bị khoá"}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <Card className="border-[#E2DDD5] bg-white shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F7F5F0] border-b border-[#E2DDD5]">
              <tr>
                <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider">ID</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider">Họ tên</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider hidden md:table-cell">Email</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider hidden lg:table-cell">SĐT</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider">Quyền</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider">Trạng thái</th>
                <th className="text-left px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider hidden lg:table-cell">Ngày tạo</th>
                <th className="text-center px-4 py-3 font-semibold text-slate-600 text-xs uppercase tracking-wider">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2DDD5]">
              {paginated.map((u) => (
                <tr key={u.id} className="hover:bg-[#F7F5F0] transition-colors">
                  <td className="px-4 py-3">
                    <span className="font-mono text-xs text-slate-400">#{u.id}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className={cn(
                        "h-8 w-8 rounded-full flex items-center justify-center text-xs font-bold shrink-0",
                        u.role === "ADMIN" ? "bg-[#FEF3C7] text-[#92400E]" : "bg-[#E0F2FE] text-[#0369A1]"
                      )}>
                        {u.fullName.split(" ").slice(-1)[0].slice(0, 2).toUpperCase()}
                      </div>
                      <span className="font-medium text-slate-900 text-xs">{u.fullName}</span>
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden md:table-cell">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Mail className="h-3 w-3 shrink-0" />
                      {u.email}
                    </div>
                  </td>
                  <td className="px-4 py-3 hidden lg:table-cell">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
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
                      <Badge className="bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD] gap-1 text-[11px] font-semibold">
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
                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                      <Calendar className="h-3 w-3" />
                      {u.createdAt}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-center">
                    {u.role !== "ADMIN" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleStatus(u.id, u.status)}
                        className={cn(
                          "h-7 px-2.5 text-xs gap-1 font-medium",
                          u.status === "ACTIVE"
                            ? "border-red-200 text-red-600 hover:bg-red-50 hover:border-red-400"
                            : "border-[#A7F3D0] text-[#065F46] hover:bg-[#D1FAE5]"
                        )}
                      >
                        {u.status === "ACTIVE" ? (
                          <><Lock className="h-3 w-3" /> Khoá</>
                        ) : (
                          <><LockOpen className="h-3 w-3" /> Mở khoá</>
                        )}
                      </Button>
                    )}
                    {u.role === "ADMIN" && (
                      <span className="text-xs text-slate-300 italic">Không khả dụng</span>
                    )}
                  </td>
                </tr>
              ))}
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={8} className="text-center py-12 text-slate-400">
                    <Users className="h-10 w-10 mx-auto mb-2 opacity-30" />
                    <p className="text-sm">Không tìm thấy người dùng nào</p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="border-t border-[#E2DDD5] px-4 py-3 flex items-center justify-between bg-[#F7F5F0]">
          <p className="text-xs text-slate-500">
            Hiển thị {Math.min((page - 1) * PAGE_SIZE + 1, filtered.length)}–{Math.min(page * PAGE_SIZE, filtered.length)} trong{" "}
            <span className="font-semibold text-slate-700">{filtered.length}</span> người dùng
          </p>
          <div className="flex items-center gap-1">
            <Button
              size="sm"
              variant="outline"
              disabled={page === 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="h-7 w-7 p-0 border-[#E2DDD5]"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <button
                key={p}
                onClick={() => setPage(p)}
                className={cn(
                  "h-7 w-7 text-xs rounded-md font-semibold transition-all",
                  p === page
                    ? "bg-[#0F766E] text-white"
                    : "text-slate-600 hover:bg-[#F7F5F0] border border-[#E2DDD5] bg-white"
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
              className="h-7 w-7 p-0 border-[#E2DDD5]"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}

