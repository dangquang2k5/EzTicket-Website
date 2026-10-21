"use client";

import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Settings, Save, ShieldCheck, Bell, CreditCard, Sparkles, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";

export default function AdminSettingsPage() {
  const [countdownMinutes, setCountdownMinutes] = useState(10);
  const [warningSeconds, setWarningSeconds] = useState(180);
  const [maxTicketsPerCustomer, setMaxTicketsPerCustomer] = useState(6);
  const [platformFeePercent, setPlatformFeePercent] = useState(0);

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    toast.success("Đã lưu các thiết lập cổng bán vé EzTicket thành công!");
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-bold text-foreground">Cài đặt Hệ thống & Cổng bán vé</h2>
          <Badge variant="outline" className="text-xs">Cấu hình Global</Badge>
        </div>
        <p className="text-xs text-muted-foreground mt-0.5">
          Quy định tham số giữ chỗ đếm ngược (Scrum 25), hạn mức đặt vé và tích hợp cổng thanh toán trực tuyến
        </p>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6 max-w-3xl">
        {/* Booking & Countdown Parameters */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-primary" />
              Quy định Giữ chỗ & Đồng hồ Đếm ngược (Scrum 25)
            </CardTitle>
            <CardDescription className="text-xs">
              Thiết lập thời gian timeout giữ chỗ vé tạm thời trong Redis/Database
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="cfg-hold-time" className="text-xs font-semibold">
                  Thời gian giữ chỗ tối đa (Phút)
                </Label>
                <Input
                  id="cfg-hold-time"
                  type="number"
                  min="3"
                  max="30"
                  value={countdownMinutes}
                  onChange={(e) => setCountdownMinutes(Number(e.target.value))}
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground">Mặc định: 10 phút (600 giây)</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="cfg-warn-time" className="text-xs font-semibold">
                  Ngưỡng bật cảnh báo khẩn cấp (Giây)
                </Label>
                <Input
                  id="cfg-warn-time"
                  type="number"
                  min="30"
                  max="300"
                  value={warningSeconds}
                  onChange={(e) => setWarningSeconds(Number(e.target.value))}
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-muted-foreground">Đồng hồ nhấp nháy đỏ khi dưới ngưỡng này</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cfg-max-tkt" className="text-xs font-semibold">
                Số lượng vé tối đa trên 1 đơn hàng (Mặc định toàn sàn)
              </Label>
              <Input
                id="cfg-max-tkt"
                type="number"
                min="1"
                max="20"
                value={maxTicketsPerCustomer}
                onChange={(e) => setMaxTicketsPerCustomer(Number(e.target.value))}
                className="font-mono text-xs max-w-xs"
              />
            </div>
          </CardContent>
        </Card>

        {/* Payment Gateways */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-emerald-500" />
              Tích hợp Cổng thanh toán (Payment Gateways)
            </CardTitle>
            <CardDescription className="text-xs">
              Trạng thái kết nối các đối tác thanh toán điện tử
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-card">
              <div>
                <p className="font-bold text-foreground">VNPAY QR Gateway</p>
                <p className="text-[11px] text-muted-foreground">Tích hợp thanh toán quét mã các ứng dụng ngân hàng</p>
              </div>
              <Badge className="bg-emerald-500 text-white text-[10px]">ĐÃ KẾT NỐI</Badge>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-card">
              <div>
                <p className="font-bold text-foreground">MoMo Business</p>
                <p className="text-[11px] text-muted-foreground">Thanh toán ví điện tử MoMo One-Pay</p>
              </div>
              <Badge className="bg-emerald-500 text-white text-[10px]">ĐÃ KẾT NỐI</Badge>
            </div>

            <div className="flex items-center justify-between p-3 rounded-lg border border-border bg-card">
              <div>
                <p className="font-bold text-foreground">VietQR Pro (Napas 247)</p>
                <p className="text-[11px] text-muted-foreground">Chuyển khoản liên ngân hàng tự động đối soát giao dịch</p>
              </div>
              <Badge className="bg-emerald-500 text-white text-[10px]">ĐÃ KẾT NỐI</Badge>
            </div>
          </CardContent>
        </Card>

        <div className="flex justify-end">
          <Button type="submit" className="gap-2 shadow-sm shadow-primary/25">
            <Save className="h-4 w-4" /> Lưu cấu hình
          </Button>
        </div>
      </form>
    </div>
  );
}
