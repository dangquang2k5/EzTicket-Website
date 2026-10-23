"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Html5QrcodeScanner } from "html5-qrcode";
import { ApiError, api, type CheckInResult, type VerifyResult } from "@/lib/api";
import { usePublicEvents } from "@/hooks/use-public-events";
import { Button } from "@/components/ui/button";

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
  return <section className="max-w-3xl space-y-5">
    <h1 className="text-2xl font-bold">Soát vé QR</h1>
    <p className="text-sm text-muted-foreground">Chọn đúng suất diễn. Chỉ cho khách vào khi máy chủ xác nhận check-in thành công.</p>
    {catalog.loading && <p role="status">Đang tải sự kiện…</p>}
    {catalog.error && <p role="alert">{catalog.error}</p>}
    <div className="grid gap-4 sm:grid-cols-2">
      <label className="space-y-1">Sự kiện
        <select aria-label="Sự kiện soát vé" className="block w-full rounded border bg-background p-2"
          value={eventId ?? ""} disabled={busy || catalog.loading}
          onChange={e => { setEventId(Number(e.target.value) || null); setShowingId(null); reset(); }}>
          <option value="">Chọn sự kiện</option>
          {catalog.events.map(event => <option key={event.id} value={event.id}>{event.title}</option>)}
        </select>
      </label>
      <label className="space-y-1">Suất diễn
        <select aria-label="Suất diễn soát vé" className="block w-full rounded border bg-background p-2"
          value={showingId ?? ""} disabled={busy || !event}
          onChange={e => { setShowingId(Number(e.target.value) || null); reset(); }}>
          <option value="">Chọn suất diễn</option>
          {event?.showings.map(showing => <option key={showing.id} value={showing.id}>
            {new Date(showing.startTime).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} · {showing.status}
          </option>)}
        </select>
      </label>
    </div>
    <label className="block">Cổng soát vé (tùy chọn)
      <input aria-label="Cổng soát vé" className="block rounded border bg-background p-2" maxLength={50}
        value={gate} onChange={e => setGate(e.target.value)} disabled={busy} placeholder="VD: Cổng A1" />
    </label>
    <div id={SCAN_REGION_ID} className={showingId ? "" : "hidden"} />
    <label className="block">Hoặc dán nội dung đầy đủ của mã QR
      <textarea aria-label="Nội dung mã QR" className="mt-1 block min-h-24 w-full rounded border bg-background p-2"
        value={manualCode} onChange={e => setManualCode(e.target.value)} disabled={busy}
        placeholder="Nội dung QR có chữ ký từ vé EzTicket" />
    </label>
    <div className="flex gap-3">
      <Button disabled={busy || !showingId || !manualCode.trim()} onClick={() => void handleContent(manualCode.trim())}>Xác thực mã</Button>
      <Button variant="outline" disabled={busy} onClick={reset}>Quét tiếp</Button>
    </div>
    {banner.kind !== "idle" && <div role="alert" aria-label="Kết quả soát vé" className={"rounded-lg p-4 text-white " + (banner.kind === "ok" ? "bg-emerald-700" : "bg-red-700")}>{banner.text}</div>}
    {busy && <p role="status">Đang xác thực…</p>}
  </section>;
}
