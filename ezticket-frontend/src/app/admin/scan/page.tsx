"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Html5QrcodeScanner } from "html5-qrcode";
import { ApiError, api, type CheckInResult, type VerifyResult } from "@/lib/api";
import { usePublicEvents } from "@/hooks/use-public-events";
import { Button } from "@/components/ui/button";
import { AdminCard, AdminHeading, adminField } from "@/components/admin/admin-ui";
import { ScanLine, ShieldCheck } from "lucide-react";

type Banner = { kind: "idle" } | { kind: "ok" | "error"; text: string };
const SCAN_REGION_ID = "ezticket-scan-region";
const RESCAN_COOLDOWN_MS = 3000;

export default function AdminScanPage() {
  const catalog = usePublicEvents();
  const [eventId, setEventId] = useState<number | null>(null);
  const [showingId, setShowingId] = useState<number | null>(null);
  const event = catalog.events.find(event => event.id === eventId);
  const [banner, setBanner] = useState<Banner>({ kind: "idle" });
  const [manualCode, setManualCode] = useState("");
  const [gate, setGate] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const lastScanRef = useRef({ content: "", at: 0 });
  const contentHandler = useRef<(content: string) => void>(() => {});
  const cameraCleanup = useRef<Promise<void>>(Promise.resolve());

  const handleContent = useCallback(async (qrContent: string) => {
    if (!eventId || !showingId) { setBanner({ kind: "error", text: "Vui lòng chọn sự kiện và suất diễn trước khi quét." }); return; }
    const now = Date.now();
    if (busyRef.current || (lastScanRef.current.content === qrContent && now - lastScanRef.current.at < RESCAN_COOLDOWN_MS)) return;
    lastScanRef.current = { content: qrContent, at: now };
    busyRef.current = true;
    setBusy(true);
    setBanner({ kind: "idle" });
    try {
      const verified = await api.post<VerifyResult>("/tickets/verify", { qrContent, eventId, showingId });
      if (!verified.valid || !verified.code) throw new Error("VÉ KHÔNG HỢP LỆ");
      const checkedIn = await api.post<CheckInResult>("/tickets/" + encodeURIComponent(verified.code) + "/check-in",
        { gate: gate || undefined, showingId });
      if (checkedIn.status !== "USED" || checkedIn.code !== verified.code) throw new Error("Không xác nhận được kết quả check-in.");
      setBanner({ kind: "ok", text: "HỢP LỆ — " + checkedIn.code + " · " + verified.buyer + " · " + verified.ticketType });
    } catch (error) {
      setBanner({ kind: "error", text: error instanceof ApiError ? error.message
        : error instanceof Error ? error.message : "Không thể xác thực. Vui lòng kiểm tra kết nối." });
    } finally { busyRef.current = false; setBusy(false); }
  }, [eventId, showingId, gate]);

  useEffect(() => { contentHandler.current = content => { void handleContent(content); }; }, [handleContent]);

  useEffect(() => {
    if (!showingId) return;
    let disposed = false;
    let scanner: Html5QrcodeScanner | undefined;
    const ready = cameraCleanup.current.then(async () => {
      const { Html5QrcodeScanner } = await import("html5-qrcode");
      if (disposed) return;
      scanner = new Html5QrcodeScanner(SCAN_REGION_ID, { fps: 10, qrbox: { width: 260, height: 260 } }, false);
      scanner.render(content => contentHandler.current(content), () => undefined);
    }).catch(() => {
      if (!disposed) setBanner({ kind: "error", text: "Không khởi động được camera. Bạn có thể dán nội dung QR bên dưới." });
    });
    return () => {
      disposed = true;
      cameraCleanup.current = ready.then(async () => { await scanner?.clear(); }).catch(() => {});
    };
  }, [showingId]);

  const reset = () => { lastScanRef.current = { content: "", at: 0 }; setBanner({ kind: "idle" }); setManualCode(""); };
  return <section className="max-w-5xl space-y-6">
    <AdminHeading eyebrow="Chào đón từng trải nghiệm" title="Soát vé QR" description="Chọn đúng suất diễn. Chỉ cho khách vào khi máy chủ xác nhận check-in thành công." />
    <div className="grid grid-cols-3 gap-3">{["Chọn suất diễn", "Quét hoặc nhập mã", "Xác nhận đón khách"].map((label, index) => <div key={label} className="flex items-center gap-2 rounded-xl border border-border bg-card p-3"><span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary">0{index + 1}</span><span className="text-[10px] font-medium sm:text-xs">{label}</span></div>)}</div>
    {catalog.loading && <p role="status">Đang tải sự kiện…</p>}
    {catalog.error && <p role="alert">{catalog.error}</p>}
    <AdminCard className="space-y-5 p-5 sm:p-6">
    <div><h2 className="text-sm font-semibold">Thông tin cổng soát vé</h2><p className="mt-1 text-xs text-muted-foreground">Mã QR được kiểm tra đúng với suất diễn đang chọn.</p></div>
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-1.5 text-xs font-medium text-muted-foreground">Sự kiện
        <select aria-label="Sự kiện soát vé" className={adminField}
          value={eventId ?? ""} disabled={busy || catalog.loading}
          onChange={e => { setEventId(Number(e.target.value) || null); setShowingId(null); reset(); }}>
          <option value="">Chọn sự kiện</option>
          {catalog.events.map(event => <option key={event.id} value={event.id}>{event.title}</option>)}
        </select>
      </label>
      <label className="space-y-1.5 text-xs font-medium text-muted-foreground">Suất diễn
        <select aria-label="Suất diễn soát vé" className={adminField}
          value={showingId ?? ""} disabled={busy || !event}
          onChange={e => { setShowingId(Number(e.target.value) || null); reset(); }}>
          <option value="">Chọn suất diễn</option>
          {event?.showings.map(showing => <option key={showing.id} value={showing.id}>
            {new Date(showing.startTime).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} · {showing.status}
          </option>)}
        </select>
      </label>
    </div>
    <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">Cổng soát vé (tùy chọn)
      <input aria-label="Cổng soát vé" className={adminField} maxLength={50}
        value={gate} onChange={e => setGate(e.target.value)} disabled={busy} placeholder="VD: Cổng A1" />
    </label>
    </AdminCard>
    <AdminCard className="space-y-5 p-5 sm:p-6">
    <div className="flex items-center gap-3"><span className="flex size-10 items-center justify-center rounded-xl bg-primary/8 text-primary"><ScanLine className="size-5" /></span><div><h2 className="text-sm font-semibold">Máy quét QR</h2><p className="mt-1 text-xs text-muted-foreground">Dùng camera hoặc dán nội dung mã từ vé của khách.</p></div></div>
    {!showingId && <div className="flex min-h-40 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-muted/30 text-center"><ScanLine className="size-8 text-primary/50" /><p className="text-xs text-muted-foreground">Chọn sự kiện và suất diễn để mở camera.</p></div>}
    <div id={SCAN_REGION_ID} className={showingId ? "overflow-hidden rounded-xl bg-white text-slate-800" : "hidden"} />
    <label className="block text-xs font-medium text-muted-foreground">Hoặc dán nội dung đầy đủ của mã QR
      <textarea aria-label="Nội dung mã QR" className="mt-2 block min-h-28 w-full resize-y rounded-xl border border-border bg-background p-3 font-mono text-xs text-foreground outline-none focus:border-primary focus:ring-3 focus:ring-primary/10"
        value={manualCode} onChange={e => setManualCode(e.target.value)} disabled={busy}
        placeholder="Nội dung QR có chữ ký từ vé EzTicket" />
    </label>
    <div className="flex gap-3">
      <Button className="h-11 rounded-xl px-5" disabled={busy || !showingId || !manualCode.trim()} onClick={() => void handleContent(manualCode.trim())}>Xác thực mã</Button>
      <Button className="h-11 rounded-xl px-5" variant="outline" disabled={busy} onClick={reset}>Quét tiếp</Button>
    </div>
    {banner.kind !== "idle" && <div role="alert" aria-label="Kết quả soát vé" className={"rounded-lg p-4 text-white " + (banner.kind === "ok" ? "bg-emerald-700" : "bg-red-700")}>{banner.text}</div>}
    {busy && <p role="status">Đang xác thực…</p>}
    <p className="flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground"><ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />Mỗi vé chỉ sử dụng một lần. Nếu kết nối gián đoạn, hãy kiểm tra lại trước khi cho khách vào.</p>
    </AdminCard>
  </section>;
}
