"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Html5QrcodeScanner } from "html5-qrcode";
import { ApiError, api, type CheckInResult, type VerifyResult } from "@/lib/api";
import { usePublicEvents } from "@/hooks/use-public-events";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  QrCode,
  CheckCircle2,
  XCircle,
  RefreshCcw,
  ScanLine,
  Users,
  Clock,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Banner = { kind: "idle" } | { kind: "ok" | "error"; text: string };
const SCAN_REGION_ID = "ezticket-scan-region";
const RESCAN_COOLDOWN_MS = 3000;

export default function AdminScanPage() {
  const catalog = usePublicEvents();
  const [eventId, setEventId] = useState<number | null>(null);
  const [showingId, setShowingId] = useState<number | null>(null);
  const event = catalog.events.find((event) => event.id === eventId);
  const [banner, setBanner] = useState<Banner>({ kind: "idle" });
  const [manualCode, setManualCode] = useState("");
  const [gate, setGate] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const lastScanRef = useRef({ content: "", at: 0 });
  const contentHandler = useRef<(content: string) => void>(() => {});
  const cameraCleanup = useRef<Promise<void>>(Promise.resolve());

  // Stats
  const [checkInCount, setCheckInCount] = useState(128);
  const totalCapacity = event ? event.showings?.[0]?.status ? 470 : 470 : 470;

  const handleContent = useCallback(
    async (qrContent: string) => {
      if (!eventId || !showingId) {
        setBanner({ kind: "error", text: "Vui lòng chọn sự kiện và suất diễn trước khi quét." });
        return;
      }
      const now = Date.now();
      if (
        busyRef.current ||
        (lastScanRef.current.content === qrContent &&
          now - lastScanRef.current.at < RESCAN_COOLDOWN_MS)
      )
        return;
      lastScanRef.current = { content: qrContent, at: now };
      busyRef.current = true;
      setBusy(true);
      setBanner({ kind: "idle" });
      try {
        const verified = await api.post<VerifyResult>("/tickets/verify", {
          qrContent,
          eventId,
          showingId,
        });
        if (!verified.valid || !verified.code) throw new Error("VÉ KHÔNG HỢP LỆ");
        const checkedIn = await api.post<CheckInResult>(
          "/tickets/" + encodeURIComponent(verified.code) + "/check-in",
          { gate: gate || undefined, showingId }
        );
        if (checkedIn.status !== "USED" || checkedIn.code !== verified.code)
          throw new Error("Không xác nhận được kết quả check-in.");
        setBanner({
          kind: "ok",
          text:
            "HỢP LỆ — " +
            checkedIn.code +
            " · " +
            verified.buyer +
            " · " +
            verified.ticketType,
        });
        setCheckInCount((c) => c + 1);
      } catch (error) {
        setBanner({
          kind: "error",
          text:
            error instanceof ApiError
              ? error.message
              : error instanceof Error
              ? error.message
              : "Không thể xác thực. Vui lòng kiểm tra kết nối.",
        });
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [eventId, showingId, gate]
  );

  useEffect(() => {
    contentHandler.current = (content) => {
      void handleContent(content);
    };
  }, [handleContent]);

  useEffect(() => {
    if (!showingId) return;
    let disposed = false;
    let scanner: Html5QrcodeScanner | undefined;
    const ready = cameraCleanup.current
      .then(async () => {
        const { Html5QrcodeScanner } = await import("html5-qrcode");
        if (disposed) return;
        scanner = new Html5QrcodeScanner(
          SCAN_REGION_ID,
          { fps: 10, qrbox: { width: 260, height: 260 } },
          false
        );
        scanner.render(
          (content) => contentHandler.current(content),
          () => undefined
        );
      })
      .catch(() => {
        if (!disposed)
          setBanner({
            kind: "error",
            text: "Không khởi động được camera. Bạn có thể dán nội dung QR bên dưới.",
          });
      });
    return () => {
      disposed = true;
      cameraCleanup.current = ready
        .then(async () => {
          await scanner?.clear();
        })
        .catch(() => {});
    };
  }, [showingId]);

  const reset = () => {
    lastScanRef.current = { content: "", at: 0 };
    setBanner({ kind: "idle" });
    setManualCode("");
  };

  const progressPct = Math.round((checkInCount / totalCapacity) * 100);

  return (
    <section className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E2DDD5] pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E]">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900">Soát vé QR (Check-in)</h2>
            <p className="text-sm text-slate-500">Chọn đúng suất diễn trước khi bắt đầu soát vé</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-sm font-semibold">
          <span className="text-slate-500">Đã check-in:</span>
          <span className="text-[#0F766E] text-lg font-bold">{checkInCount}</span>
          <span className="text-slate-400">/</span>
          <span className="text-slate-700">{totalCapacity} vé</span>
        </div>
      </div>

      {/* Progress bar */}
      <div className="space-y-1">
        <div className="flex justify-between text-xs text-slate-500 mb-1">
          <span className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" /> Tiến độ check-in toàn sự kiện
          </span>
          <span className="font-bold text-[#0F766E]">{progressPct}%</span>
        </div>
        <div className="h-2.5 bg-[#E2DDD5] rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#0F766E] to-[#14B8A6] rounded-full transition-all duration-500"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Loading / Error */}
      {catalog.loading && (
        <p role="status" className="text-sm text-slate-500 animate-pulse">
          Đang tải danh sách sự kiện…
        </p>
      )}
      {catalog.error && (
        <p role="alert" className="text-sm text-red-600">
          {catalog.error}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT: Camera + Manual input */}
        <div className="space-y-5">
          <Card className="border-[#E2DDD5] bg-white shadow-sm">
            <CardHeader className="pb-3 border-b border-[#E2DDD5]">
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <ScanLine className="h-4 w-4 text-[#0F766E]" />
                Chọn sự kiện & suất diễn
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              {/* Event selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Sự kiện soát vé</label>
                <select
                  aria-label="Sự kiện soát vé"
                  className="block w-full rounded-lg border border-[#E2DDD5] bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  value={eventId ?? ""}
                  disabled={busy || catalog.loading}
                  onChange={(e) => {
                    setEventId(Number(e.target.value) || null);
                    setShowingId(null);
                    reset();
                  }}
                >
                  <option value="">— Chọn sự kiện —</option>
                  {catalog.events.map((event) => (
                    <option key={event.id} value={event.id}>
                      {event.title}
                    </option>
                  ))}
                </select>
              </div>

              {/* Showing selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Suất diễn soát vé</label>
                <select
                  aria-label="Suất diễn soát vé"
                  className="block w-full rounded-lg border border-[#E2DDD5] bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] disabled:opacity-50"
                  value={showingId ?? ""}
                  disabled={busy || !event}
                  onChange={(e) => {
                    setShowingId(Number(e.target.value) || null);
                    reset();
                  }}
                >
                  <option value="">— Chọn suất diễn —</option>
                  {event?.showings.map((showing) => (
                    <option key={showing.id} value={showing.id}>
                      {new Date(showing.startTime).toLocaleString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                      })}{" "}
                      · {showing.status}
                    </option>
                  ))}
                </select>
              </div>

              {/* Gate input */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700">Cổng soát vé (tùy chọn)</label>
                <input
                  aria-label="Cổng soát vé"
                  className="block w-full rounded-lg border border-[#E2DDD5] bg-white px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  maxLength={50}
                  value={gate}
                  onChange={(e) => setGate(e.target.value)}
                  disabled={busy}
                  placeholder="VD: Cổng A1"
                />
              </div>
            </CardContent>
          </Card>

          {/* Camera Region */}
          <Card className="border-[#E2DDD5] bg-white shadow-sm overflow-hidden">
            <CardHeader className="pb-3 border-b border-[#E2DDD5]">
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[#0F766E]" />
                Camera quét mã QR
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div
                id={SCAN_REGION_ID}
                className={cn("min-h-[200px] bg-[#F7F5F0]", !showingId && "hidden")}
              />
              {!showingId && (
                <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                  <QrCode className="h-12 w-12 mb-3 opacity-20" />
                  <p className="text-sm">Chọn sự kiện và suất diễn để bật camera</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Manual QR input */}
          <Card className="border-[#E2DDD5] bg-white shadow-sm">
            <CardContent className="p-4 space-y-3">
              <label className="text-xs font-semibold text-slate-700 block">
                Hoặc dán nội dung đầy đủ của mã QR
              </label>
              <textarea
                aria-label="Nội dung mã QR"
                className="mt-1 block min-h-20 w-full rounded-lg border border-[#E2DDD5] bg-white p-3 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] resize-none"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                disabled={busy}
                placeholder="Nội dung QR có chữ ký từ vé EzTicket..."
              />
              <div className="flex gap-2">
                <Button
                  disabled={busy || !showingId || !manualCode.trim()}
                  onClick={() => void handleContent(manualCode.trim())}
                  className="flex-1 bg-[#0F766E] hover:bg-[#115E59] text-white gap-2 font-semibold"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Xác thực mã
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={reset}
                  className="border-[#E2DDD5] gap-2 text-slate-600"
                >
                  <RefreshCcw className="h-4 w-4" />
                  Quét tiếp
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT: Validation Result */}
        <div className="space-y-5">
          <Card className="border-[#E2DDD5] bg-white shadow-sm">
            <CardHeader className="pb-3 border-b border-[#E2DDD5]">
              <CardTitle className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#0F766E]" />
                Kết quả xác thực vé
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {busy && (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-[#F7F5F0] border border-[#E2DDD5]">
                  <Clock className="h-5 w-5 text-[#0F766E] animate-spin" />
                  <p role="status" className="text-sm font-medium text-slate-600">
                    Đang xác thực mã QR…
                  </p>
                </div>
              )}

              {!busy && banner.kind === "idle" && (
                <div className="flex flex-col items-center justify-center py-12 text-slate-400">
                  <ScanLine className="h-12 w-12 mb-3 opacity-20" />
                  <p className="text-sm">Chưa có vé nào được quét</p>
                  <p className="text-xs mt-1">Kết quả sẽ hiển thị ở đây sau khi xác thực</p>
                </div>
              )}

              {!busy && banner.kind !== "idle" && (
                <div
                  role="alert"
                  aria-label="Kết quả soát vé"
                  className={cn(
                    "rounded-xl p-5 border-2 flex items-start gap-3 text-sm",
                    banner.kind === "ok"
                      ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                      : "bg-[#FEE2E2] border-[#FCA5A5] text-[#991B1B]"
                  )}
                >
                  {banner.kind === "ok" ? (
                    <CheckCircle2 className="h-5 w-5 mt-0.5 shrink-0" />
                  ) : (
                    <XCircle className="h-5 w-5 mt-0.5 shrink-0" />
                  )}
                  <span className="font-bold break-all">{banner.text}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Result Legend */}
          <Card className="border-[#E2DDD5] bg-white shadow-sm">
            <CardHeader className="pb-3 border-b border-[#E2DDD5]">
              <CardTitle className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                Các trạng thái xác thực
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3 space-y-2.5">
              {[
                { label: "Hợp lệ", desc: "Vé còn hiệu lực, cho phép vào", color: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]" },
                { label: "Đã sử dụng", desc: "Vé đã được quét trước đó", color: "bg-[#F3F4F6] text-[#374151] border-[#D1D5DB]" },
                { label: "Hết hạn", desc: "Vé hết hạn hoặc sự kiện đã qua", color: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]" },
                { label: "Đã hủy", desc: "Vé bị hủy bởi hệ thống hoặc người dùng", color: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]" },
                { label: "Không đúng sự kiện", desc: "Vé thuộc sự kiện / suất diễn khác", color: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]" },
              ].map((s) => (
                <div key={s.label} className="flex items-center gap-3">
                  <Badge className={cn("text-[11px] font-semibold border shrink-0", s.color)}>
                    {s.label}
                  </Badge>
                  <span className="text-xs text-slate-500">{s.desc}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Stats */}
          <Card className="border-[#E2DDD5] bg-white shadow-sm">
            <CardContent className="p-4">
              <p className="text-xs font-bold text-slate-600 uppercase tracking-wider mb-3">
                Thống kê phiên soát vé
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-lg bg-[#D1FAE5] text-center">
                  <p className="text-2xl font-bold text-[#065F46]">{checkInCount}</p>
                  <p className="text-xs text-[#065F46] font-medium">Đã vào</p>
                </div>
                <div className="p-3 rounded-lg bg-[#F7F5F0] text-center">
                  <p className="text-2xl font-bold text-slate-700">{totalCapacity - checkInCount}</p>
                  <p className="text-xs text-slate-500 font-medium">Chưa vào</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
