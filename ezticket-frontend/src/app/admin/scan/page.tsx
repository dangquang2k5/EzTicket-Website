"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Html5QrcodeScanner } from "html5-qrcode";
import {
  ApiError,
  api,
  apiClient,
  unwrapEnvelope,
  type CheckInResult,
  type VerifyResult,
} from "@/lib/api";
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
  History,
} from "lucide-react";
import { cn, normalizeVietnamIso } from "@/lib/utils";

type Banner = { kind: "idle" } | { kind: "ok" | "error"; text: string };
interface ScanHistoryEntry {
  id: number;
  time: string;
  ok: boolean;
  summary: string;
}

interface ScanShowingOption {
  id: number;
  startTime: string;
  status: string;
  checkedInCount?: number;
  ticketTypes: Array<{ soldQuantity?: number; totalQuantity?: number }>;
}

interface ScanEventOption {
  id: number;
  title: string;
  showings: ScanShowingOption[];
}

const SCAN_REGION_ID = "ezticket-scan-region";
const RESCAN_COOLDOWN_MS = 3000;

export default function AdminScanPage() {
  const catalog = usePublicEvents();
  const [adminEvents, setAdminEvents] = useState<ScanEventOption[] | null>(null);
  const [syncWarning, setSyncWarning] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const scanCountByShowingRef = useRef<Record<number, number>>({});
  const [sessionCheckInsByShowing, setSessionCheckInsByShowing] = useState<Record<number, number>>(
    {}
  );

  const syncAdminEvents = useCallback(async () => {
    const snapshot = { ...scanCountByShowingRef.current };
    try {
      const res = await apiClient<unknown>("/api/admin/events");
      const list = unwrapEnvelope<
        Array<{
          id: number;
          title: string;
          showings?: Array<{
            id: number;
            startTime?: string;
            status?: string;
            checkedInCount?: number;
            ticketTypes?: Array<{ soldQuantity?: number; totalQuantity?: number }>;
          }>;
        }>
      >(res.data);
      if (!mountedRef.current) return;
      if (!res.ok || !Array.isArray(list)) {
        setSyncWarning(
          "Không đồng bộ được số lượt đã check-in từ máy chủ. Bộ đếm đang tạm tính theo phiên hiện tại."
        );
        return;
      }
      setSyncWarning(null);
      if (list.length === 0) return;
      setAdminEvents(
        list.map((ev) => ({
          id: ev.id,
          title: ev.title,
          showings: (ev.showings || []).map((s) => ({
            id: s.id,
            startTime: s.startTime || "",
            status: s.status || "OPEN",
            checkedInCount: s.checkedInCount ?? 0,
            ticketTypes: s.ticketTypes || [],
          })),
        }))
      );
      setSessionCheckInsByShowing(() => {
        const next: Record<number, number> = {};
        for (const [sidKey, currentSeq] of Object.entries(scanCountByShowingRef.current)) {
          const sid = Number(sidKey);
          const diff = currentSeq - (snapshot[sid] ?? 0);
          if (diff > 0) {
            next[sid] = diff;
          }
        }
        return next;
      });
    } catch {
      if (mountedRef.current) {
        setSyncWarning(
          "Không đồng bộ được số lượt đã check-in từ máy chủ. Bộ đếm đang tạm tính theo phiên hiện tại."
        );
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const kickoff = window.setTimeout(() => {
      void syncAdminEvents();
    }, 0);
    return () => {
      mountedRef.current = false;
      window.clearTimeout(kickoff);
    };
  }, [syncAdminEvents]);

  const eventsList: ScanEventOption[] = adminEvents ?? catalog.events;
  const [eventId, setEventId] = useState<number | null>(null);
  const [showingId, setShowingId] = useState<number | null>(null);
  const event = eventsList.find((e) => e.id === eventId);
  const selectedShowing = event?.showings.find((s) => s.id === showingId);

  const [banner, setBanner] = useState<Banner>({ kind: "idle" });
  const [manualCode, setManualCode] = useState("");
  const [gate, setGate] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const lastScanRef = useRef({ content: "", at: 0 });
  const contentHandler = useRef<(content: string) => void>(() => {});
  const cameraCleanup = useRef<Promise<void>>(Promise.resolve());

  const [scanHistory, setScanHistory] = useState<ScanHistoryEntry[]>([]);

  const sessionCheckIns = showingId ? (sessionCheckInsByShowing[showingId] ?? 0) : 0;

  const showingSold = selectedShowing
    ? selectedShowing.ticketTypes.reduce((sum, t) => sum + (t.soldQuantity || 0), 0)
    : 0;
  const showingCapacity = selectedShowing
    ? selectedShowing.ticketTypes.reduce((sum, t) => sum + (t.totalQuantity || 0), 0)
    : 0;
  const targetTickets = showingSold > 0 ? showingSold : showingCapacity;
  const persistedCheckedIn = selectedShowing?.checkedInCount ?? 0;
  const totalCheckedIn = persistedCheckedIn + sessionCheckIns;
  const progressPct =
    targetTickets > 0 ? Math.min(100, Math.round((totalCheckedIn / targetTickets) * 100)) : 0;

  const pushHistory = (ok: boolean, summary: string) => {
    const time = new Date().toLocaleTimeString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    setScanHistory((prev) => [{ id: Date.now(), time, ok, summary }, ...prev.slice(0, 5)]);
  };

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
        const msg =
          "HỢP LỆ — " +
          checkedIn.code +
          " · " +
          verified.buyer +
          " · " +
          verified.ticketType;
        setBanner({ kind: "ok", text: msg });
        scanCountByShowingRef.current[showingId] =
          (scanCountByShowingRef.current[showingId] ?? 0) + 1;
        setSessionCheckInsByShowing((prev) => ({
          ...prev,
          [showingId]: (prev[showingId] ?? 0) + 1,
        }));
        void syncAdminEvents();
        pushHistory(true, `${checkedIn.code} · ${verified.ticketType}`);
      } catch (error) {
        const errText =
          error instanceof ApiError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Không thể xác thực. Vui lòng kiểm tra kết nối.";
        setBanner({ kind: "error", text: errText });
        pushHistory(false, errText);
      } finally {
        busyRef.current = false;
        setBusy(false);
      }
    },
    [eventId, showingId, gate, syncAdminEvents]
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

  return (
    <section className="space-y-6 max-w-5xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-400">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">Trạm Soát vé QR (Check-in Cổng)</h2>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Chọn đúng sự kiện &amp; suất diễn để đối chiếu chữ ký số HMAC và ghi nhận vào cổng
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold bg-card border border-border px-3.5 py-2 rounded-xl">
          <span className="text-muted-foreground">Đã check-in:</span>
          <span className="text-[#0F766E] dark:text-teal-400 text-base font-extrabold font-mono">
            {totalCheckedIn}
          </span>
          {targetTickets > 0 && (
            <>
              <span className="text-muted-foreground">/</span>
              <span className="text-foreground font-mono">{targetTickets} vé</span>
            </>
          )}
        </div>
      </div>

      {/* Progress bar when showing selected */}
      {selectedShowing && targetTickets > 0 && (
        <div className="space-y-1.5 bg-card border border-border rounded-2xl p-4">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium">
              <Users className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
              Tiến độ check-in suất đang chọn ({totalCheckedIn}/{showingSold} vé đã bán · {showingCapacity} phát hành)
            </span>
            <span className="font-bold font-mono text-[#0F766E] dark:text-teal-400">
              {progressPct}%
            </span>
          </div>
          <div className="h-2 bg-muted rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#0F766E] to-[#14B8A6] rounded-full transition-all duration-500"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Loading / Error */}
      {catalog.loading && !adminEvents && (
        <p role="status" className="text-sm text-muted-foreground animate-pulse">
          Đang tải danh sách sự kiện…
        </p>
      )}
      {catalog.error && !adminEvents && (
        <p role="alert" className="text-sm text-destructive">
          {catalog.error}
        </p>
      )}
      {syncWarning && (
        <p className="text-xs text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3.5 py-2">
          {syncWarning}
        </p>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT: Configuration, Camera & Manual Input */}
        <div className="space-y-5">
          <Card className="border-border bg-card shadow-xs rounded-2xl">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
                <ScanLine className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                1. Cấu hình ca soát vé
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground block">
                  Sự kiện soát vé <span className="text-destructive">*</span>
                </label>
                <select
                  aria-label="Sự kiện soát vé"
                  className="block w-full rounded-xl border border-border bg-background px-3 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  value={eventId ?? ""}
                  disabled={busy || (catalog.loading && !adminEvents)}
                  onChange={(e) => {
                    setEventId(Number(e.target.value) || null);
                    setShowingId(null);
                    reset();
                    void syncAdminEvents();
                  }}
                >
                  <option value="">— Chọn sự kiện —</option>
                  {eventsList.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground block">
                  Suất diễn soát vé <span className="text-destructive">*</span>
                </label>
                <select
                  aria-label="Suất diễn soát vé"
                  className="block w-full rounded-xl border border-border bg-background px-3 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] disabled:opacity-50"
                  value={showingId ?? ""}
                  disabled={busy || !event}
                  onChange={(e) => {
                    setShowingId(Number(e.target.value) || null);
                    reset();
                    void syncAdminEvents();
                  }}
                >
                  <option value="">— Chọn suất diễn —</option>
                  {event?.showings.map((showing) => (
                    <option key={showing.id} value={showing.id}>
                      {new Date(normalizeVietnamIso(showing.startTime)).toLocaleString("vi-VN", {
                        timeZone: "Asia/Ho_Chi_Minh",
                      })}{" "}
                      · {showing.status}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground block">
                  Cổng soát vé (tùy chọn)
                </label>
                <input
                  aria-label="Cổng soát vé"
                  className="block w-full rounded-xl border border-border bg-background px-3 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E]"
                  maxLength={50}
                  value={gate}
                  onChange={(e) => setGate(e.target.value)}
                  disabled={busy}
                  placeholder="VD: Cổng A1 - VIP"
                />
              </div>
            </CardContent>
          </Card>

          {/* Camera Region */}
          <Card className="border-border bg-card shadow-xs rounded-2xl overflow-hidden">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
                <QrCode className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                2. Camera quét trực tiếp
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div
                id={SCAN_REGION_ID}
                className={cn("min-h-[200px] bg-background", !showingId && "hidden")}
              />
              {!showingId && (
                <div className="flex flex-col items-center justify-center py-10 px-4 text-center text-muted-foreground">
                  <QrCode className="h-11 w-11 mb-2.5 opacity-25" />
                  <p className="text-xs sm:text-sm font-medium">
                    Vui lòng chọn sự kiện và suất diễn để kích hoạt máy quét camera
                  </p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Manual QR input */}
          <Card className="border-border bg-card shadow-xs rounded-2xl">
            <CardContent className="p-4 sm:p-5 space-y-3">
              <label className="text-xs font-semibold text-foreground block">
                Hoặc dán chuỗi mã QR soát vé (từ máy quét cầm tay / nút &ldquo;Sao chép mã QR soát vé&rdquo;)
              </label>
              <textarea
                aria-label="Nội dung mã QR"
                className="mt-1 block min-h-20 w-full rounded-xl border border-border bg-background p-3 text-xs sm:text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#0F766E]/20 focus:border-[#0F766E] resize-none"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                disabled={busy}
                placeholder="Dán toàn bộ chuỗi mã QR có chữ ký HMAC (payload.signature)..."
              />
              <div className="flex gap-2">
                <Button
                  disabled={busy || !showingId || !manualCode.trim()}
                  onClick={() => void handleContent(manualCode.trim())}
                  className="flex-1 bg-[#0F766E] hover:bg-[#115E59] text-white gap-2 font-bold rounded-xl cursor-pointer"
                >
                  <ShieldCheck aria-hidden="true" className="h-4 w-4" />
                  Xác thực mã
                </Button>
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={reset}
                  className="gap-2 rounded-xl cursor-pointer"
                >
                  <RefreshCcw aria-hidden="true" className="h-4 w-4" />
                  Quét tiếp
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT: Live Validation Result & History */}
        <div className="space-y-5">
          <Card className="border-border bg-card shadow-xs rounded-2xl">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-sm font-bold text-foreground flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#0F766E] dark:text-teal-400" />
                Kết quả đối soát tại cổng
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {busy && (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-background border border-border">
                  <Clock className="h-5 w-5 text-[#0F766E] animate-spin" />
                  <p role="status" className="text-sm font-medium text-muted-foreground">
                    Đang xác thực chữ ký QR…
                  </p>
                </div>
              )}

              {!busy && banner.kind === "idle" && (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground text-center">
                  <ScanLine className="h-12 w-12 mb-3 opacity-25" />
                  <p className="text-sm font-semibold">Sẵn sàng nhận mã vé tiếp theo</p>
                  <p className="text-xs mt-1">
                    Trạng thái hợp lệ / từ chối sẽ hiển thị nổi bật tại đây
                  </p>
                </div>
              )}

              {!busy && banner.kind !== "idle" && (
                <div
                  role="alert"
                  aria-label="Kết quả soát vé"
                  className={cn(
                    "rounded-2xl p-5 border-2 flex items-start gap-3 text-sm",
                    banner.kind === "ok"
                      ? "bg-[#D1FAE5] border-[#A7F3D0] text-[#065F46]"
                      : "bg-[#FEE2E2] border-[#FCA5A5] text-[#991B1B]"
                  )}
                >
                  {banner.kind === "ok" ? (
                    <CheckCircle2 aria-hidden="true" className="h-5 w-5 mt-0.5 shrink-0" />
                  ) : (
                    <XCircle aria-hidden="true" className="h-5 w-5 mt-0.5 shrink-0" />
                  )}
                  <span className="font-bold break-all">{banner.text}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Recent Scan Log */}
          {scanHistory.length > 0 && (
            <Card className="border-border bg-card shadow-xs rounded-2xl">
              <CardHeader className="pb-3 border-b border-border">
                <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-2">
                  <History className="h-3.5 w-3.5 text-[#0F766E] dark:text-teal-400" />
                  Nhật ký quét gần nhất
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-3 space-y-2">
                {scanHistory.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-background/70 border border-border/60 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2 w-2 rounded-full shrink-0 ${
                          entry.ok ? "bg-emerald-500" : "bg-rose-500"
                        }`}
                      />
                      <span className="font-medium text-foreground truncate">{entry.summary}</span>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                      {entry.time}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Result Legend */}
          <Card className="border-border bg-card shadow-xs rounded-2xl">
            <CardHeader className="pb-3 border-b border-border">
              <CardTitle className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Quy chuẩn mã phản hồi
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-3 space-y-2.5">
              {[
                {
                  label: "Hợp lệ",
                  desc: "Chữ ký đúng, đúng suất diễn, cho phép qua cổng",
                  color: "bg-[#D1FAE5] text-[#065F46] border-[#A7F3D0]",
                },
                {
                  label: "Đã sử dụng",
                  desc: "Vé đã check-in trước đó — từ chối quét lặp",
                  color: "bg-slate-200 text-slate-800 border-slate-300",
                },
                {
                  label: "Sai suất diễn",
                  desc: "Vé hợp lệ nhưng thuộc ngày/ca biểu diễn khác",
                  color: "bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]",
                },
                {
                  label: "Không hợp lệ / Hủy",
                  desc: "Sai chữ ký HMAC, vé đã hủy hoặc suất đã kết thúc",
                  color: "bg-[#FEE2E2] text-[#991B1B] border-[#FCA5A5]",
                },
              ].map((s) => (
                <div key={s.label} className="flex items-center gap-3">
                  <Badge className={cn("text-[11px] font-semibold border shrink-0", s.color)}>
                    {s.label}
                  </Badge>
                  <span className="text-xs text-muted-foreground">{s.desc}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
