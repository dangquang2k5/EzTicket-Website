import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

// Install minimal browser globals for session/api modules before dynamic import.
const storageMap = new Map<string, string>();
const dispatchedEvents: string[] = [];

const mockLocalStorage: Storage = {
  get length() {
    return storageMap.size;
  },
  clear() {
    storageMap.clear();
  },
  getItem(key: string) {
    return storageMap.has(key) ? (storageMap.get(key) ?? null) : null;
  },
  key(index: number) {
    return [...storageMap.keys()][index] ?? null;
  },
  removeItem(key: string) {
    storageMap.delete(key);
  },
  setItem(key: string, value: string) {
    storageMap.set(key, String(value));
  },
};

const globalAny = globalThis as unknown as {
  window?: Record<string, unknown>;
  localStorage?: Storage;
  Event?: typeof Event;
  fetch?: typeof fetch;
};

globalAny.localStorage = mockLocalStorage;
globalAny.window = {
  location: { hostname: "localhost", origin: "http://localhost:3000" },
  localStorage: mockLocalStorage,
  dispatchEvent: (event: Event) => {
    dispatchedEvents.push(event.type);
    return true;
  },
  URL: {
    createObjectURL: () => "blob:mock",
    revokeObjectURL: () => {},
  },
};

const {
  formatVND,
  formatDate,
  normalizeVietnamIso,
  normalizeVi,
  isEventPast,
} = await import("@/lib/utils");

const {
  normalizePaymentMethod,
  formatPaymentMethodLabel,
  SUPPORTED_PAYMENT_LABELS,
} = await import("@/lib/payment-labels");

const {
  TOKEN_KEY,
  USER_KEY,
  SESSION_EVENT,
  sessionToken,
  saveSession,
  updateUserSession,
  clearSession,
  tokenExpiresAt,
} = await import("@/lib/session");

const {
  getApiBaseUrl,
  refreshAccessToken,
  apiClient,
  unwrapEnvelope,
  ApiError,
} = await import("@/lib/api");

const {
  tierView,
  availableTickets,
  canSelectTickets,
  defaultShowing,
  forShowing,
  applyInventory,
  isInventorySnapshot,
  ticketColor,
} = await import("@/types/events");

const { listPublicEvents, getPublicEvent } = await import("@/lib/events-api");

const originalFetch = globalAny.fetch;

describe("frontend utils", () => {
  it("normalizes Vietnamese diacritics, dates and VND formatting", () => {
    assert.equal(normalizeVi("  Đêm Nhạc Acoustic Hà Nội  "), "dem nhac acoustic ha noi");
    assert.equal(formatVND(250000), `${(250000).toLocaleString("vi-VN")} ₫`);

    assert.equal(normalizeVietnamIso(null), "");
    assert.equal(normalizeVietnamIso("  "), "");
    assert.equal(normalizeVietnamIso("2026-12-20"), "2026-12-20T00:00:00+07:00");
    assert.equal(normalizeVietnamIso("2026-12-20 19:30:00"), "2026-12-20T19:30:00+07:00");
    assert.equal(normalizeVietnamIso("2026-12-20T19:30:00Z"), "2026-12-20T19:30:00Z");
    assert.match(formatDate("2026-12-20T00:00:00+07:00"), /20\/12\/2026/);
    assert.equal(formatDate("not-a-date"), "not-a-date");
  });

  it("evaluates isEventPast across status, salesOpen and timestamps", () => {
    assert.equal(isEventPast("ENDED", true, "2099-01-01T00:00:00+07:00"), true);
    assert.equal(isEventPast("OPEN", true, "2020-01-01T00:00:00+07:00"), false);
    assert.equal(isEventPast("CLOSED", false, "2020-01-01T00:00:00+07:00"), true);
    assert.equal(isEventPast("OPEN", false, "2099-01-01T00:00:00+07:00"), false);
    assert.equal(isEventPast("OPEN", false, null, null), false);
  });
});

describe("frontend session & api client", () => {
  beforeEach(() => {
    storageMap.clear();
    dispatchedEvents.length = 0;
    globalAny.window!.location = { hostname: "localhost", origin: "http://localhost:3000" };
  });

  afterEach(() => {
    globalAny.fetch = originalFetch;
  });

  it("persists, patches and safely clears session only when expectedToken matches", () => {
    saveSession({
      accessToken: "tok-1",
      email: "user@ezticket.vn",
      role: "ROLE_USER",
      fullName: "Nguyen An",
    });
    assert.equal(sessionToken(), "tok-1");
    assert.equal(dispatchedEvents.includes(SESSION_EVENT), true);

    // Same user refresh without fullName preserves prior fullName
    saveSession({
      accessToken: "tok-2",
      email: "user@ezticket.vn",
      role: "ROLE_USER",
    });
    const storedAfter = JSON.parse(storageMap.get(USER_KEY) || "{}");
    assert.equal(storedAfter.fullName, "Nguyen An");

    updateUserSession({ phone: "0901234567" });
    assert.equal(JSON.parse(storageMap.get(USER_KEY) || "{}").phone, "0901234567");

    // Stale clear with old token must NOT wipe tok-2
    clearSession("tok-1");
    assert.equal(sessionToken(), "tok-2");

    clearSession("tok-2");
    assert.equal(sessionToken(), null);
    assert.equal(storageMap.get(TOKEN_KEY), undefined);
  });

  it("extracts JWT expiration timestamps and handles invalid JWTs safely", () => {
    const expSec = Math.floor(Date.now() / 1000) + 600;
    const payload = Buffer.from(JSON.stringify({ sub: "u@ezticket.vn", exp: expSec })).toString("base64url");
    assert.equal(tokenExpiresAt(`hdr.${payload}.sig`), expSec * 1000);
    assert.equal(tokenExpiresAt("invalid"), null);
    assert.equal(tokenExpiresAt("hdr.not-json.sig"), null);
  });

  it("resolves API base URL, unwraps envelopes, and extracts validation errors", async () => {
    assert.equal(getApiBaseUrl(), "http://localhost:8080");
    globalAny.window!.location = { hostname: "tickets.example.com", origin: "https://tickets.example.com" };
    assert.equal(getApiBaseUrl(), "https://tickets.example.com");

    globalAny.window!.location = { hostname: "localhost", origin: "http://localhost:3000" };
    assert.deepEqual(unwrapEnvelope({ success: true, message: "OK", data: { id: 1 } }), { id: 1 });
    assert.deepEqual(unwrapEnvelope({ raw: 42 }), { raw: 42 });

    globalAny.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: false,
          message: "Dữ liệu không hợp lệ",
          errorCode: "VALIDATION_ERROR",
          errors: { email: "Email không đúng định dạng", fullName: "Bắt buộc" },
        }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    const failed = await apiClient("/api/auth/register", { method: "POST", body: "{}" });
    assert.equal(failed.ok, false);
    assert.equal(failed.status, 400);
    assert.equal(failed.errorCode, "VALIDATION_ERROR");
    assert.match(failed.message || "", /Email không đúng định dạng/);
  });

  it("coalesces concurrent refreshAccessToken calls and retries 401 cleanly", async () => {
    saveSession({ accessToken: "expired-tok", email: "a@b.vn", role: "ROLE_USER", fullName: "A" });
    let refreshCount = 0;

    globalAny.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/auth/refresh")) {
        assert.equal(url, "/api/auth/refresh");
        assert.equal(init?.credentials, "same-origin");
        refreshCount += 1;
        return new Response(
          JSON.stringify({ accessToken: "fresh-tok", email: "a@b.vn", role: "ROLE_USER" }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      const headers = new Headers(init?.headers);
      if (headers.get("Authorization") === "Bearer expired-tok") {
        return new Response(JSON.stringify({ message: "Expired" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ success: true, message: "ok", data: { ok: true } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    const [t1, t2] = await Promise.all([refreshAccessToken(), refreshAccessToken()]);
    assert.equal(refreshCount, 1);
    assert.equal(t1, "fresh-tok");
    assert.equal(t2, "fresh-tok");

    storageMap.set(TOKEN_KEY, "expired-tok");
    const retried = await apiClient<{ data: { ok: boolean } }>("/api/users/me");
    assert.equal(retried.ok, true);
    assert.equal(sessionToken(), "fresh-tok");

    // Simulate logout mid-refresh -> late refresh must not restore logged out session
    let releaseRefresh!: () => void;
    const gate = new Promise<void>((r) => {
      releaseRefresh = r;
    });
    globalAny.fetch = (async () => {
      await gate;
      return new Response(
        JSON.stringify({ accessToken: "zombie-tok", email: "a@b.vn", role: "ROLE_USER" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as typeof fetch;
    const inflight = refreshAccessToken();
    clearSession();
    releaseRefresh();
    assert.equal(await inflight, null);
    assert.equal(sessionToken(), null);
  });
});

describe("frontend event domain helpers & events-api", () => {
  afterEach(() => {
    globalAny.fetch = originalFetch;
  });

  it("computes showing availability, selection guards, inventory merge and snapshot validation", () => {
    const vip = tierView({
      id: 10,
      showingId: 2,
      name: "VIP",
      price: 500000,
      totalQuantity: 10,
      soldQuantity: 4,
      heldQuantity: 1,
      availableQuantity: 5,
      maxPerOrder: 4,
      status: "OPEN",
      color: null,
      zone: null,
      description: null,
    });
    assert.equal(vip.color, "#10b981");
    assert.equal(vip.zone, "VIP");
    assert.equal(availableTickets(vip), 5);
    assert.equal(ticketColor("amber"), "#f59e0b");
    assert.equal(ticketColor("#0F766E"), "#0F766E");

    const baseEvent = {
      id: 1,
      title: "Concert",
      slug: "concert",
      category: { id: 1, name: "Âm nhạc", slug: "am-nhac" },
      description: "Desc",
      longDescription: "<p>Desc</p>",
      bannerUrl: "https://cdn.example/img.jpg",
      venue: "Stadium",
      address: "Hà Nội",
      city: "Hà Nội",
      startTime: "2026-12-20T19:00:00+07:00",
      endTime: "2026-12-20T22:00:00+07:00",
      status: "OPEN" as const,
      salesOpen: true,
      minPrice: 0,
      maxPrice: 0,
      ticketTypes: [vip],
      organizer: { id: 1, name: "Org", logoUrl: null, description: "", contactEmail: null, contactPhone: null },
      showings: [
        {
          id: 1,
          startTime: "2026-12-19T19:00:00+07:00",
          endTime: null,
          status: "CLOSED" as const,
          salesOpen: false,
          ticketTypes: [{ ...vip, id: 9, showingId: 1, status: "CLOSED" as const, availableQuantity: 0 }],
        },
        {
          id: 2,
          startTime: "2026-12-20T19:00:00+07:00",
          endTime: "2026-12-20T22:00:00+07:00",
          status: "OPEN" as const,
          salesOpen: true,
          ticketTypes: [vip],
        },
      ],
    };

    assert.equal(defaultShowing(baseEvent)?.id, 2);
    assert.equal(canSelectTickets(baseEvent, vip), true);
    assert.equal(canSelectTickets(baseEvent, baseEvent.showings[0].ticketTypes[0]), false);

    const focused = forShowing(baseEvent, 2);
    assert.equal(focused.minPrice, 500000);
    assert.equal(focused.maxPrice, 500000);

    const validSnapshot = {
      eventId: 1,
      eventStatus: "OPEN" as const,
      salesOpen: true,
      streamId: "stream-abc",
      revision: 3,
      asOf: "2026-12-07T20:00:00+07:00",
      reason: "HOLD",
      ticketTypes: [
        {
          id: 10,
          showingId: 2,
          name: "VIP",
          price: 500000,
          totalQuantity: 10,
          soldQuantity: 5,
          heldQuantity: 1,
          availableQuantity: 4,
          maxPerOrder: 4,
          status: "OPEN" as const,
          color: null,
          zone: "A",
          description: "",
        },
      ],
      showings: [
        {
          id: 2,
          startTime: "2026-12-20T19:00:00+07:00",
          endTime: null,
          status: "OPEN" as const,
          salesOpen: true,
          ticketTypes: [
            {
              id: 10,
              showingId: 2,
              name: "VIP",
              price: 500000,
              totalQuantity: 10,
              soldQuantity: 5,
              heldQuantity: 1,
              availableQuantity: 4,
              maxPerOrder: 4,
              status: "OPEN" as const,
              color: null,
              zone: "A",
              description: "",
            },
          ],
        },
      ],
    };

    assert.equal(isInventorySnapshot(validSnapshot, 1), true);
    assert.equal(isInventorySnapshot(validSnapshot, 999), false);
    assert.equal(
      isInventorySnapshot(
        {
          ...validSnapshot,
          ticketTypes: [{ ...validSnapshot.ticketTypes[0], availableQuantity: -1 }],
        },
        1
      ),
      false
    );

    const merged = applyInventory(baseEvent, validSnapshot);
    assert.equal(merged.ticketTypes[0].availableQuantity, 4);
    assert.equal(applyInventory(baseEvent, { ...validSnapshot, eventId: 999 }), baseEvent);
  });

  it("maps public API events with fallback banners and prevents infinite pagination loops", async () => {
    globalAny.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: true,
          message: "ok",
          data: {
            id: 7,
            title: "SoundWave",
            slug: "le-hoi-am-nhac-mua-he",
            description: "<p>Full</p>",
            descriptionText: "Plain summary",
            bannerUrl: "https://cdn.ezticket.vn/legacy.jpg",
            venue: "My Dinh",
            address: null,
            city: "Ha Noi",
            startTime: "2026-12-20T19:00:00+07:00",
            endTime: null,
            status: "OPEN",
            salesOpen: true,
            category: { id: 1, name: "", slug: "am-nhac" },
            ticketTypes: [
              {
                id: 11,
                showingId: 100,
                name: "GA",
                price: 300000,
                totalQuantity: 100,
                soldQuantity: 0,
                heldQuantity: 0,
                availableQuantity: 100,
                maxPerOrder: 4,
                status: "OPEN",
                color: null,
                zone: null,
                description: null,
              },
            ],
            showings: [
              {
                id: 100,
                startTime: "2026-12-20T19:00:00+07:00",
                endTime: null,
                status: "OPEN",
                salesOpen: true,
                ticketTypes: [],
              },
            ],
            organizer: null,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    const detail = await getPublicEvent("le-hoi-am-nhac-mua-he");
    assert.equal(detail.city, "Hà Nội");
    assert.equal(detail.category.name, "Âm nhạc & Concert");
    assert.equal(detail.bannerUrl, "/event-placeholder.svg");
    assert.equal(detail.organizer.name, "Ban tổ chức EzTicket Live");
    assert.equal(detail.minPrice, 300000);

    // Loop guard when page returns 100 identical IDs across consecutive pages
    globalAny.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: true,
          message: "ok",
          data: Array.from({ length: 100 }, (_, i) => ({
            id: i + 1,
            title: `Evt ${i}`,
            slug: `evt-${i}`,
            description: null,
            descriptionText: null,
            bannerUrl: "https://res.cloudinary.com/demo/image/upload/v1/ok.jpg",
            venue: "HN",
            address: null,
            city: null,
            startTime: "2026-12-20T19:00:00+07:00",
            endTime: null,
            status: "OPEN",
            salesOpen: true,
            category: { id: 1, name: "Music", slug: "am-nhac" },
            ticketTypes: [],
            showings: [],
            organizer: null,
          })),
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    await assert.rejects(() => listPublicEvents(), (err: unknown) => err instanceof ApiError === false && err instanceof Error);
  });

  it("normalizes and formats payment gateway labels cleanly", () => {
    assert.equal(normalizePaymentMethod("PAYOS"), "PAYOS");
    assert.equal(normalizePaymentMethod("payos_qr"), "PAYOS");
    assert.equal(normalizePaymentMethod("vnpay_atm"), "VNPAY");
    assert.equal(normalizePaymentMethod("VIETQR_BANK"), "VIETQR");
    assert.equal(normalizePaymentMethod("MOMO_WALLET"), "MOMO");
    assert.equal(normalizePaymentMethod("VISA_CARD"), "CREDIT_CARD");
    assert.equal(normalizePaymentMethod("FREE_TICKET"), "DIRECT");
    assert.equal(normalizePaymentMethod(null), "DIRECT");

    assert.equal(formatPaymentMethodLabel("PAYOS"), "PayOS VietQR");
    assert.equal(formatPaymentMethodLabel("VNPAY"), "Cổng VNPay");
    assert.equal(formatPaymentMethodLabel("QRPAY"), "VietQR Ngân hàng");
    assert.equal(formatPaymentMethodLabel("MOMO"), "Ví MoMo");
    assert.equal(formatPaymentMethodLabel("CREDIT_CARD"), "Thẻ quốc tế");
    assert.equal(formatPaymentMethodLabel("FREE_0"), "Miễn phí (0₫)");
    assert.equal(formatPaymentMethodLabel("MANUAL"), "Miễn phí / Đối soát");
    assert.equal(formatPaymentMethodLabel("  ", "Chưa thanh toán"), "Chưa thanh toán");
    assert.deepEqual([...SUPPORTED_PAYMENT_LABELS], [
      "PayOS VietQR",
      "Cổng VNPay",
      "VietQR Ngân hàng",
    ]);
  });

  it("handles blank and CDN fallback banner resolution cleanly", async () => {
    globalAny.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: true,
          message: "ok",
          data: {
            id: 99,
            title: "Blank Banner Event",
            slug: "blank-banner",
            description: null,
            descriptionText: null,
            bannerUrl: "   ",
            venue: "HCM Hall",
            address: null,
            city: "Ho Chi Minh",
            startTime: "2026-12-25T19:00:00+07:00",
            endTime: null,
            status: "OPEN",
            salesOpen: true,
            category: { id: 2, name: "", slug: "cong-nghe" },
            ticketTypes: [],
            showings: [],
            organizer: null,
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    const evt = await getPublicEvent("blank-banner");
    assert.equal(evt.bannerUrl, "/event-placeholder.svg");
    assert.equal(evt.city, "TP. Hồ Chí Minh");
    assert.equal(evt.category.name, "Công nghệ");
  });
});
