"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Clock,
  CreditCard,
  ShieldCheck,
  Cloud,
  Database,
  RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { apiClient, unwrapEnvelope } from "@/lib/api";

interface PortalSettingsDto {
  holdTtlSeconds?: number;
  countdownMinutes?: number;
  timezone?: string;
  qrAlgorithm?: string;
  cloudinaryConfigured?: boolean;
  activePaymentGateways?: string[];
  totalEvents?: number;
  totalCategories?: number;
  totalUsers?: number;
  totalOrders?: number;
  systemStatus?: string;
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<PortalSettingsDto | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSettings = useCallback(async (notify = false) => {
    if (notify) setLoading(true);
    try {
      const res = await apiClient<unknown>("/api/admin/settings");
      const data = unwrapEnvelope<PortalSettingsDto>(res.data);
      if (res.ok && data) {
        setSettings(data);
        if (notify) toast.success("Đã cập nhật thông số vận hành mới nhất");
      } else if (notify) {
        toast.error(res.message || "Không thể tải thông số hệ thống");
      }
    } catch {
      if (notify) toast.error("Không thể kết nối máy chủ Backend");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiClient<unknown>("/api/admin/settings")
      .then((res) => {
        if (!active) return;
        const data = unwrapEnvelope<PortalSettingsDto>(res.data);
        if (res.ok && data) {
          setSettings(data);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const holdSeconds = settings?.holdTtlSeconds ?? 600;
  const holdMinutes = settings?.countdownMinutes ?? Math.max(1, Math.round(holdSeconds / 60));
  const gateways = settings?.activePaymentGateways ?? [
    "VietQR Napas 247",
    "Ví điện tử MoMo",
    "Thẻ Quốc tế (Visa / MasterCard)",
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold text-foreground">Thông số Hệ thống</h2>
            <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[11px]">
              {settings?.systemStatus === "OPERATIONAL" || !loading ? "Đang vận hành" : "Đang kiểm tra…"}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Tổng quan tham số giữ chỗ, bảo mật vé QR, lưu trữ đám mây và các kênh thanh toán hiện hành của máy chủ
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={loading}
          onClick={() => void loadSettings(true)}
          className="gap-1.5 text-xs rounded-xl cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Làm mới
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Tham số Giữ chỗ &amp; Bảo mật
            </CardTitle>
            <CardDescription className="text-xs">
              Cấu hình thời gian thực từ máy chủ Backend
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-center justify-between py-2 border-b border-border/60">
              <span className="text-muted-foreground">Thời gian khóa giữ vé (TTL)</span>
              <span className="font-mono font-bold text-foreground">
                {holdMinutes} phút ({holdSeconds}s)
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-border/60">
              <span className="text-muted-foreground">Múi giờ chuẩn hệ thống</span>
              <span className="font-mono font-semibold text-foreground">
                {settings?.timezone || "Asia/Ho_Chi_Minh (UTC+07:00)"}
              </span>
            </div>
            <div className="flex items-center justify-between py-2 border-b border-border/60">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
                Chuẩn chữ ký vé QR
              </span>
              <Badge variant="outline" className="font-mono text-[11px]">
                {settings?.qrAlgorithm || "HMAC-SHA256"}
              </Badge>
            </div>
            <div className="flex items-center justify-between py-2">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <Cloud className="h-3.5 w-3.5 text-sky-500" />
                Lưu trữ ảnh Cloudinary
              </span>
              <Badge
                className={
                  settings?.cloudinaryConfigured
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-[10px]"
                    : "bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 text-[10px]"
                }
              >
                {settings?.cloudinaryConfigured ? "ĐÃ KẾT NỐI" : "MẶC ĐỊNH"}
              </Badge>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-emerald-500" />
              Phương thức Thanh toán Hỗ trợ
            </CardTitle>
            <CardDescription className="text-xs">
              Các kênh đối soát thanh toán đang hoạt động trên cổng đặt vé
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {gateways.map((gw) => (
              <div
                key={gw}
                className="flex items-center justify-between p-2.5 rounded-xl border border-border bg-muted/20"
              >
                <span className="font-semibold text-foreground">{gw}</span>
                <Badge className="bg-emerald-500 text-white text-[10px]">ĐANG BẬT</Badge>
              </div>
            ))}
            <div className="flex items-center justify-between p-2.5 rounded-xl border border-border bg-muted/20">
              <span className="font-semibold text-foreground">Vé miễn phí (0 ₫)</span>
              <Badge className="bg-emerald-500 text-white text-[10px]">TỰ ĐỘNG PHÁT HÀNH</Badge>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Database className="h-4 w-4 text-primary" />
            Quy mô Cơ sở dữ liệu PostgreSQL
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 rounded-xl border border-border bg-muted/20">
              <p className="text-muted-foreground">Sự kiện</p>
              <p className="text-lg font-extrabold font-mono text-foreground mt-0.5">
                {settings ? (settings.totalEvents ?? 0).toLocaleString("vi-VN") : "—"}
              </p>
            </div>
            <div className="p-3 rounded-xl border border-border bg-muted/20">
              <p className="text-muted-foreground">Danh mục</p>
              <p className="text-lg font-extrabold font-mono text-foreground mt-0.5">
                {settings ? (settings.totalCategories ?? 0).toLocaleString("vi-VN") : "—"}
              </p>
            </div>
            <div className="p-3 rounded-xl border border-border bg-muted/20">
              <p className="text-muted-foreground">Người dùng</p>
              <p className="text-lg font-extrabold font-mono text-foreground mt-0.5">
                {settings ? (settings.totalUsers ?? 0).toLocaleString("vi-VN") : "—"}
              </p>
            </div>
            <div className="p-3 rounded-xl border border-border bg-muted/20">
              <p className="text-muted-foreground">Đơn hàng</p>
              <p className="text-lg font-extrabold font-mono text-foreground mt-0.5">
                {settings ? (settings.totalOrders ?? 0).toLocaleString("vi-VN") : "—"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
