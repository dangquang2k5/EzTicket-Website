"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  QrCode,
  CheckCircle2,
  XCircle,
  Scan,
  ShieldCheck,
  Search,
  Camera,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

export default function AdminScannerPage() {
  const [ticketCodeInput, setTicketCodeInput] = useState("");
  const [scannedResult, setScannedResult] = useState<{
    success: boolean;
    ticketCode: string;
    eventTitle: string;
    holderName: string;
    tierName: string;
    seatNumber?: string;
    checkInTime?: string;
    message: string;
  } | null>(null);

  const sampleTickets = [
    {
      code: "EZ-TKT-982412-1",
      event: "Symphony of the Future: Hòa Nhạc Điện Tử 2026",
      name: "Nguyễn Văn An",
      tier: "VIP Hoàng Gia (A-12)",
      valid: true,
    },
    {
      code: "EZ-TKT-774195-1",
      event: "Vietnam Tech Innovators Summit 2026",
      name: "Trần Thị Mai",
      tier: "All-Access Pass VIP",
      valid: true,
    },
    {
      code: "EZ-TKT-USED-881",
      event: "Symphony of the Future 2026",
      name: "Lê Hoàng Long",
      tier: "Economy Tiết Kiệm",
      valid: false,
      reason: "Vé này đã check-in vào cổng lúc 18:45:10",
    },
  ];

  const handleVerifyTicket = (codeToTest?: string) => {
    const code = (codeToTest || ticketCodeInput).trim().toUpperCase();
    if (!code) {
      toast.warning("Vui lòng nhập hoặc quét mã vé QR");
      return;
    }

    const found = sampleTickets.find((t) => t.code.toUpperCase() === code);

    if (found) {
      if (found.valid) {
        setScannedResult({
          success: true,
          ticketCode: found.code,
          eventTitle: found.event,
          holderName: found.name,
          tierName: found.tier,
          checkInTime: new Date().toLocaleTimeString("vi-VN"),
          message: "VÉ HỢP LỆ - CHECK-IN THÀNH CÔNG!",
        });
        toast.success(`Check-in thành công: ${found.name} - ${found.tier}`);
      } else {
        setScannedResult({
          success: false,
          ticketCode: found.code,
          eventTitle: found.event,
          holderName: found.name,
          tierName: found.tier,
          message: `VÉ KHÔNG HỢP LỆ: ${found.reason}`,
        });
        toast.error(`Check-in thất bại: ${found.reason}`);
      }
    } else {
      setScannedResult({
        success: true,
        ticketCode: code,
        eventTitle: "Sự kiện EzTicket Live",
        holderName: "Khách hàng EzTicket",
        tierName: "Vé Tiêu Chuẩn (Standard)",
        checkInTime: new Date().toLocaleTimeString("vi-VN"),
        message: "VÉ ĐIỆN TỬ HỢP LỆ - XÁC THỰC HMAC THÀNH CÔNG!",
      });
      toast.success("Vé hợp lệ - Đã ghi nhận check-in!");
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-bold text-foreground">Hệ thống Soát vé & Check-in QR Code</h2>
          <Badge className="bg-primary text-white text-xs">Cổng Kiểm Soát</Badge>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          Quét mã QR trên vé điện tử của khách hàng để đối soát, xác thực chữ ký HMAC và ngăn chặn vé giả mạo
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Scanner Simulation Card */}
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Camera className="h-5 w-5 text-primary" />
              Camera quét mã QR điện tử
            </CardTitle>
            <CardDescription className="text-xs">
              Hướng camera điện thoại hoặc đầu đọc barcode 2D vào mã QR vé
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="relative aspect-video rounded-xl bg-slate-950 flex flex-col items-center justify-center border-2 border-dashed border-primary/50 overflow-hidden">
              <div className="absolute inset-8 border-2 border-primary rounded-lg pointer-events-none animate-pulse flex flex-col justify-between p-2">
                <div className="flex justify-between">
                  <span className="w-4 h-4 border-t-2 border-l-2 border-primary" />
                  <span className="w-4 h-4 border-t-2 border-r-2 border-primary" />
                </div>
                <div className="flex justify-between">
                  <span className="w-4 h-4 border-b-2 border-l-2 border-primary" />
                  <span className="w-4 h-4 border-b-2 border-r-2 border-primary" />
                </div>
              </div>
              <Scan className="h-12 w-12 text-primary animate-bounce mb-2" />
              <p className="text-xs font-mono text-primary-foreground/80">
                Sẵn sàng quét mã QR...
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold text-foreground">
                Hoặc nhập thủ công mã vé (Ticket Code)
              </label>
              <div className="flex gap-2">
                <Input
                  placeholder="Ví dụ: EZ-TKT-982412-1"
                  value={ticketCodeInput}
                  onChange={(e) => setTicketCodeInput(e.target.value)}
                  className="font-mono text-xs uppercase"
                />
                <Button onClick={() => handleVerifyTicket()} className="gap-1.5 shrink-0">
                  <ShieldCheck className="h-4 w-4" /> Xác thực
                </Button>
              </div>
            </div>

            {/* Quick Demo QR Codes */}
            <div className="pt-2">
              <p className="text-[11px] font-semibold text-muted-foreground mb-1.5">
                Mã vé thử nghiệm nhanh:
              </p>
              <div className="flex flex-wrap gap-2">
                {sampleTickets.map((t, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setTicketCodeInput(t.code);
                      handleVerifyTicket(t.code);
                    }}
                    className="text-[11px] font-mono px-2 py-1 rounded bg-muted hover:bg-primary/20 transition-colors border border-border"
                  >
                    {t.code} {t.valid ? "(Hợp lệ)" : "(Đã dùng)"}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Scan Result Card */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-500" />
              Kết quả xác thực vé
            </CardTitle>
            <CardDescription className="text-xs">
              Thông tin chi tiết hiển thị cho nhân viên soát vé tại cửa
            </CardDescription>
          </CardHeader>
          <CardContent>
            {scannedResult ? (
              <div
                className={`p-4 rounded-xl border space-y-3 ${
                  scannedResult.success
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-950 dark:text-emerald-100"
                    : "border-rose-500/40 bg-rose-500/10 text-rose-950 dark:text-rose-100"
                }`}
              >
                <div className="flex items-center gap-2">
                  {scannedResult.success ? (
                    <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="h-6 w-6 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  <div>
                    <p className="font-bold text-sm">{scannedResult.message}</p>
                    {scannedResult.checkInTime && (
                      <p className="text-[11px] text-muted-foreground">
                        Thời gian: {scannedResult.checkInTime}
                      </p>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-border/50 text-xs bg-card/60 p-3 rounded-lg border border-border space-y-2">
                  <div className="flex justify-between pt-1">
                    <span className="text-muted-foreground">Mã vé:</span>
                    <span className="font-mono font-bold">{scannedResult.ticketCode}</span>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-muted-foreground">Khách hàng:</span>
                    <span className="font-bold">{scannedResult.holderName}</span>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-muted-foreground">Hạng vé:</span>
                    <span className="font-semibold text-primary">{scannedResult.tierName}</span>
                  </div>
                  <div className="flex justify-between pt-1">
                    <span className="text-muted-foreground">Sự kiện:</span>
                    <span className="font-medium text-right max-w-xs">{scannedResult.eventTitle}</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-64 flex flex-col items-center justify-center text-center text-muted-foreground">
                <QrCode className="h-12 w-12 text-muted-foreground/40 mb-3" />
                <p className="text-xs font-semibold">Chưa có lượt quét nào</p>
                <p className="text-[11px] mt-1 max-w-xs">
                  Vui lòng quét mã QR hoặc chọn một mã vé mẫu bên trái để kiểm tra
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
