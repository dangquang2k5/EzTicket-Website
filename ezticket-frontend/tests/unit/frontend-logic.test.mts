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
} = await import("@/lib/api");

const {
  tierView,
  availableTickets,
  showingLabel,
  canSelectTickets,
  defaultShowing,
  forShowing,
  applyInventory,
  isInventorySnapshot,
  nextInventorySnapshot,
  ticketColor,
} = await import("@/types/events");

const { catalogImage } = await import("@/lib/catalog-image");
describe("catalog images", () => {
  const root = "https://res.cloudinary.com/demo/image/upload/";
  const file = "v123/ticketbox_banners/banner.jpg";
  it("uses a shared limited-size preview for public originals", () => {
    assert.equal(catalogImage(root + file), root + "c_limit,w_960,q_auto,f_auto/" + file);
  });
  it("preserves signed, transformed, external and local URLs", () => {
    for (const url of [root + "s--abc--/" + file, root + "w_300/" + file,
      root + file + "?token=signed", "/event-placeholder.svg", "https://example.com/" + file]) {
      assert.equal(catalogImage(url), url);
    }
  });
});

const { listPublicEvents, listEventCards, getPublicEvent } = await import("@/lib/events-api");

const originalFetch = globalAny.fetch;
const originalApiUrl = process.env.NEXT_PUBLIC_API_URL;

beforeEach(() => {
  storageMap.clear();
  dispatchedEvents.length = 0;
  globalAny.window!.location = { hostname: "localhost", origin: "http://localhost:3000" };
  delete process.env.NEXT_PUBLIC_API_URL;
});

afterEach(() => {
  globalAny.fetch = originalFetch;
  if (originalApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL;
  else process.env.NEXT_PUBLIC_API_URL = originalApiUrl;
});

describe("frontend utils", () => {
  it("normalizeVi_accentedTextWithSpaces_returnsPlainSearchTerm", () => {
    assert.equal(normalizeVi("  Đêm Nhạc Acoustic Hà Nội  "), "dem nhac acoustic ha noi");
  });

  it("formatVND_positiveAmount_usesVietnameseCurrency", () => {
    assert.equal(formatVND(250000), `${(250000).toLocaleString("vi-VN")} ₫`);
  });

  for (const [condition, input, expected] of [
    ["null", null, ""],
    ["blank", "  ", ""],
    ["dateOnly", "2026-12-20", "2026-12-20T00:00:00+07:00"],
    ["localTime", "2026-12-20 19:30:00", "2026-12-20T19:30:00+07:00"],
    ["utc", "2026-12-20T19:30:00Z", "2026-12-20T19:30:00Z"],
  ] as const) {
    it(`normalizeVietnamIso_${condition}_returns${expected || "EmptyString"}`, () => {
      assert.equal(normalizeVietnamIso(input), expected);
    });
  }

  it("formatDate_midnightInVietnam_keepsLocalCalendarDate", () => {
    assert.match(formatDate("2026-12-20T00:00:00+07:00"), /20\/12\/2026/);
  });

  it("formatDate_invalidInput_keepsOriginalText", () => {
    assert.equal(formatDate("not-a-date"), "not-a-date");
  });

  const past = "2020-01-01T00:00:00+07:00";
  const future = "2099-01-01T00:00:00+07:00";
  for (const [condition, status, salesOpen, end, expected] of [
    ["endedBeforeScheduledTime", "ENDED", true, future, true],
    ["salesOpenAfterScheduledTime", "OPEN", true, past, false],
    ["closedAfterScheduledTime", "CLOSED", false, past, true],
    ["futureEvent", "OPEN", false, future, false],
    ["noTime", "OPEN", false, null, false],
  ] as const) {
    it(`isEventPast_${condition}_returns${expected ? "True" : "False"}`, () => {
      assert.equal(isEventPast(status, salesOpen, end, null), expected);
    });
  }
});

describe("frontend session & api client", () => {
  const user = { email: "user@ezticket.vn", role: "ROLE_USER" };
  const session = { ...user, accessToken: "tok-1", fullName: "Nguyen An" };

  it("saveSession_newLogin_storesToken", () => {
    saveSession(session);
    assert.equal(sessionToken(), "tok-1");
  });

  it("saveSession_newLogin_notifiesListeners", () => {
    saveSession(session);
    assert.deepEqual(dispatchedEvents, [SESSION_EVENT]);
  });

  it("saveSession_refreshWithoutFullName_preservesSameUsersName", () => {
    saveSession(session);
    saveSession({ ...user, accessToken: "tok-2" });
    assert.equal(JSON.parse(storageMap.get(USER_KEY) || "{}").fullName, "Nguyen An");
  });

  it("updateUserSession_phoneChanged_updatesStoredPhone", () => {
    saveSession(session);
    updateUserSession({ phone: "0901234567" });
    assert.equal(JSON.parse(storageMap.get(USER_KEY) || "{}").phone, "0901234567");
  });

  it("clearSession_staleToken_keepsNewerSession", () => {
    saveSession(session);
    saveSession({ ...user, accessToken: "tok-2" });
    clearSession("tok-1");
    assert.equal(sessionToken(), "tok-2");
  });

  it("clearSession_matchingToken_removesStoredSession", () => {
    saveSession(session);
    clearSession("tok-1");
    assert.equal(sessionToken(), null);
    assert.equal(storageMap.has(TOKEN_KEY), false);
    assert.equal(storageMap.has(USER_KEY), false);
  });

  it("tokenExpiresAt_validPayload_convertsSecondsToMilliseconds", () => {
    const payload = Buffer.from(JSON.stringify({ exp: 1800000000 })).toString("base64url");
    assert.equal(tokenExpiresAt(`hdr.${payload}.sig`), 1800000000000);
  });

  for (const token of ["invalid", "hdr.not-json.sig"]) {
    it(`tokenExpiresAt_${token}_returnsNull`, () => {
      assert.equal(tokenExpiresAt(token), null);
    });
  }

  it("getApiBaseUrl_localhost_usesLocalBackend", () => {
    assert.equal(getApiBaseUrl(), "http://localhost:8080");
  });

  it("getApiBaseUrl_hostedPage_usesCurrentOrigin", () => {
    globalAny.window!.location = { hostname: "tickets.example.com", origin: "https://tickets.example.com" };
    assert.equal(getApiBaseUrl(), "https://tickets.example.com");
  });

  it("unwrapEnvelope_success_returnsData", () => {
    assert.deepEqual(unwrapEnvelope({ success: true, message: "OK", data: { id: 1 } }), { id: 1 });
  });

  it("unwrapEnvelope_rawResponse_keepsPayload", () => {
    assert.deepEqual(unwrapEnvelope({ raw: 42 }), { raw: 42 });
  });

  it("apiClient_failedRegistration_surfacesFieldValidationError", async () => {
    globalAny.fetch = async () => Response.json({
      success: false,
      message: "Dữ liệu không hợp lệ",
      errorCode: "VALIDATION_ERROR",
      errors: { email: "Email không đúng định dạng", fullName: "Bắt buộc" },
    }, { status: 400 });

    const failed = await apiClient("/api/auth/register", { method: "POST", body: "{}" });
    assert.equal(failed.ok, false);
    assert.equal(failed.status, 400);
    assert.equal(failed.errorCode, "VALIDATION_ERROR");
    assert.match(failed.message || "", /Email không đúng định dạng/);
  });

  it("refreshAccessToken_concurrentCalls_shareOneRequest", async () => {
    saveSession(session);
    const calls: string[] = [];
    globalAny.fetch = async (input) => {
      calls.push(String(input));
      return Response.json({ ...user, accessToken: "fresh-tok" });
    };
    const tokens = await Promise.all([refreshAccessToken(), refreshAccessToken()]);
    assert.deepEqual(calls, ["/api/auth/refresh"]);
    assert.deepEqual(tokens, ["fresh-tok", "fresh-tok"]);
  });

  it("refreshAccessToken_existingSession_sendsCookieToSameOrigin", async () => {
    saveSession(session);
    let credentials: RequestCredentials | undefined;
    globalAny.fetch = async (_, init) => {
      credentials = init?.credentials;
      return Response.json({ ...user, accessToken: "fresh-tok" });
    };
    await refreshAccessToken();
    assert.equal(credentials, "same-origin");
  });

  it("apiClient_unauthorized_retriesWithRefreshedToken", async () => {
    saveSession(session);
    const attempts: (string | null)[] = [];
    globalAny.fetch = async (input, init) => {
      if (String(input) === "/api/auth/refresh") {
        return Response.json({ ...user, accessToken: "fresh-tok" });
      }
      attempts.push(new Headers(init?.headers).get("Authorization"));
      return attempts.length === 1
        ? Response.json({ message: "Expired" }, { status: 401 })
        : Response.json({ success: true, data: { ok: true } });
    };
    const retried = await apiClient("/api/users/me");
    assert.equal(retried.ok, true);
    assert.deepEqual(attempts, ["Bearer tok-1", "Bearer fresh-tok"]);
    assert.equal(sessionToken(), "fresh-tok");
  });

  it("refreshAccessToken_logoutDuringRefresh_doesNotRestoreSession", async () => {
    saveSession(session);
    let releaseRefresh!: () => void;
    const gate = new Promise<void>((resolve) => { releaseRefresh = resolve; });
    globalAny.fetch = async () => {
      await gate;
      return Response.json({ ...user, accessToken: "late-token" });
    };
    const inflight = refreshAccessToken();
    clearSession();
    releaseRefresh();
    assert.equal(await inflight, null);
    assert.equal(sessionToken(), null);
  });
});

describe("event selection and inventory", () => {
  function makeTier() {
    return tierView({
      id: 10, showingId: 2, name: "VIP", price: 500000,
      totalQuantity: 10, soldQuantity: 4, heldQuantity: 1, availableQuantity: 5,
      maxPerOrder: 4, status: "OPEN", color: null, zone: null, description: null,
    });
  }

  function makeEvent() {
    const vip = makeTier();
    const startTime = "2026-12-20T19:00:00+07:00";
    const endTime = "2026-12-20T22:00:00+07:00";
    return {
      id: 1, title: "Concert", slug: "concert",
      category: { id: 1, name: "Âm nhạc", slug: "am-nhac" },
      description: "Desc", longDescription: "<p>Desc</p>",
      bannerUrl: "https://cdn.example/img.jpg",
      venue: "Stadium", address: "Hà Nội", city: "Hà Nội",
      startTime, endTime, status: "OPEN" as const, salesOpen: true,
      minPrice: 0, maxPrice: 0, ticketTypes: [vip],
      organizer: { id: 1, name: "Org", logoUrl: null, description: "", contactEmail: null, contactPhone: null },
      showings: [
        {
          id: 1, startTime: "2026-12-19T19:00:00+07:00", endTime: null,
          status: "CLOSED" as const, salesOpen: false,
          ticketTypes: [{ ...vip, id: 9, showingId: 1, status: "CLOSED" as const, availableQuantity: 0 }],
        },
        { id: 2, startTime, endTime, status: "OPEN" as const, salesOpen: true, ticketTypes: [vip] },
      ],
    };
  }

  function makeSnapshot() {
    const tier = {
      id: 10, showingId: 2, name: "VIP", price: 500000,
      totalQuantity: 10, soldQuantity: 5, heldQuantity: 1, availableQuantity: 4,
      maxPerOrder: 4, status: "OPEN" as const, color: null, zone: "A", description: "",
    };
    return {
      eventId: 1, eventStatus: "OPEN" as const, salesOpen: true,
      streamId: "stream-abc", revision: 3, asOf: "2026-12-07T20:00:00+07:00", reason: "HOLD",
      ticketTypes: [tier],
      showings: [{
        id: 2, startTime: "2026-12-20T19:00:00+07:00", endTime: null,
        status: "OPEN" as const, salesOpen: true, ticketTypes: [{ ...tier }],
      }],
    };
  }

  it("tierView_missingColor_usesDefaultColor", () => {
    assert.equal(makeTier().color, "#10b981");
  });

  it("tierView_missingZone_usesTierName", () => {
    assert.equal(makeTier().zone, "VIP");
  });

  it("showingLabel_allTiersClosed_doesNotReportSoldOut", () => {
    const showing = makeEvent().showings[1];
    assert.equal(showingLabel({ ...showing, status: "SOLD_OUT", ticketTypes: [
      { ...makeTier(), status: "CLOSED", availableQuantity: 0 },
    ] }), "Tạm đóng");
  });

  it("availableTickets_reportedQuantity_returnsAvailableCount", () => {
    assert.equal(availableTickets(makeTier()), 5);
  });

  it("ticketColor_namedColor_resolvesHexValue", () => {
    assert.equal(ticketColor("amber"), "#f59e0b");
  });

  it("ticketColor_hexValue_preservesColor", () => {
    assert.equal(ticketColor("#0F766E"), "#0F766E");
  });

  it("defaultShowing_firstShowingClosed_selectsNextAvailableShowing", () => {
    assert.equal(defaultShowing(makeEvent())?.id, 2);
  });

  it("canSelectTickets_openTierWithStock_allowsSelection", () => {
    const event = makeEvent();
    assert.equal(canSelectTickets(event, event.ticketTypes[0]), true);
  });

  it("canSelectTickets_closedShowing_rejectsSelection", () => {
    const event = makeEvent();
    assert.equal(canSelectTickets(event, event.showings[0].ticketTypes[0]), false);
  });

  it("forShowing_lastFreeTicketHeldAndReleased_updatesBothPriceRanges", () => {
    const snapshot = makeSnapshot();
    const free = { ...snapshot.ticketTypes[0], id: 11, price: 0, availableQuantity: 0, heldQuantity: 5 };
    snapshot.ticketTypes.push(free);
    snapshot.showings[0].ticketTypes.push(free);
    const held = applyInventory(makeEvent(), snapshot);
    assert.equal(held.minPrice, 500000);
    assert.equal(forShowing(held, 2).minPrice, 500000);
    free.heldQuantity = 0;
    free.availableQuantity = 5;
    const released = forShowing(applyInventory(held, snapshot), 2);
    assert.deepEqual([released.minPrice, released.maxPrice], [0, 500000]);
  });

  it("forShowing_singleTier_usesTierPriceForBothBounds", () => {
    const focused = forShowing(makeEvent(), 2);
    assert.deepEqual([focused.minPrice, focused.maxPrice], [500000, 500000]);
  });

  it("nextInventorySnapshot_ignoresStaleAndForeignFramesBeforeUpdatingRevision", () => {
    const frame = (eventId: number, revision: number, availableQuantity: number) => {
      const snapshot = makeSnapshot();
      const tier = { ...snapshot.ticketTypes[0], availableQuantity, heldQuantity: 10 - availableQuantity, soldQuantity: 0 };
      return { ...snapshot, eventId, revision, ticketTypes: [tier], showings: [{ ...snapshot.showings[0], ticketTypes: [tier] }] };
    };
    const current = frame(1, 10, 5);
    assert.equal(nextInventorySnapshot(current, frame(1, 9, 8), 1), current);
    assert.equal(nextInventorySnapshot(current, frame(2, 12, 1), 1), current);
    const latest = nextInventorySnapshot(current, frame(1, 11, 3), 1);
    assert.equal(latest?.revision, 11);
    assert.equal(latest?.showings[0].ticketTypes[0].availableQuantity, 3);
    assert.equal(nextInventorySnapshot(latest, frame(1, 11, 4), 1), latest);
  });

  it("isInventorySnapshot_matchingEvent_acceptsValidStock", () => {
    assert.equal(isInventorySnapshot(makeSnapshot(), 1), true);
  });

  it("isInventorySnapshot_differentEvent_rejectsSnapshot", () => {
    assert.equal(isInventorySnapshot(makeSnapshot(), 999), false);
  });

  it("isInventorySnapshot_negativeAvailability_rejectsSnapshot", () => {
    const snapshot = makeSnapshot();
    snapshot.ticketTypes[0].availableQuantity = -1;
    assert.equal(isInventorySnapshot(snapshot, 1), false);
  });

  it("applyInventory_matchingEvent_updatesAvailability", () => {
    const merged = applyInventory(makeEvent(), makeSnapshot());
    assert.equal(merged.ticketTypes[0].availableQuantity, 4);
  });

  it("applyInventory_differentEvent_returnsOriginalEvent", () => {
    const event = makeEvent();
    assert.equal(applyInventory(event, { ...makeSnapshot(), eventId: 999 }), event);
  });
});

describe("public events API", () => {
  const event = {
    id: 7, title: "SoundWave", slug: "le-hoi-am-nhac-mua-he",
    description: "<p>Full</p>", descriptionText: "Plain summary",
    bannerUrl: "https://cdn.ezticket.vn/legacy.jpg",
    venue: "My Dinh", address: null, city: "Ha Noi",
    startTime: "2026-12-20T19:00:00+07:00", endTime: null, status: "OPEN", salesOpen: true,
    category: { id: 1, name: "", slug: "am-nhac" },
    ticketTypes: [{
      id: 11, showingId: 100, name: "GA", price: 300000,
      totalQuantity: 100, soldQuantity: 0, heldQuantity: 0, availableQuantity: 100,
      maxPerOrder: 4, status: "OPEN", color: null, zone: null, description: null,
    }],
    showings: [{
      id: 100, startTime: "2026-12-20T19:00:00+07:00", endTime: null,
      status: "OPEN", salesOpen: true, ticketTypes: [],
    }],
    organizer: null,
  };

  function loadEvent(overrides: Partial<typeof event> = {}) {
    globalAny.fetch = async () => Response.json({ success: true, data: { ...event, ...overrides } });
    return getPublicEvent(event.slug);
  }

  for (const [city, expected] of [["Ha Noi", "Hà Nội"], ["Ho Chi Minh", "TP. Hồ Chí Minh"]]) {
    it(`getPublicEvent_${city.replaceAll(" ", "")}_usesVietnameseCityName`, async () => {
      assert.equal((await loadEvent({ city })).city, expected);
    });
  }

  for (const [slug, expected] of [["am-nhac", "Âm nhạc & Concert"], ["cong-nghe", "Công nghệ"]]) {
    it(`getPublicEvent_missingCategoryNameFor${slug}_usesLocalizedLabel`, async () => {
      const detail = await loadEvent({ category: { ...event.category, slug } });
      assert.equal(detail.category.name, expected);
    });
  }

  it("getPublicEvent_legacyCdnBanner_usesLocalPlaceholder", async () => {
    assert.equal((await loadEvent()).bannerUrl, "/event-placeholder.svg");
  });

  it("getPublicEvent_blankBanner_usesLocalPlaceholder", async () => {
    assert.equal((await loadEvent({ bannerUrl: "   " })).bannerUrl, "/event-placeholder.svg");
  });

  it("getPublicEvent_missingOrganizer_usesDefaultOrganizer", async () => {
    assert.equal((await loadEvent()).organizer.name, "Ban tổ chức EzTicket Live");
  });

  it("getPublicEvent_singleTier_setsMinimumPrice", async () => {
    assert.equal((await loadEvent()).minPrice, 300000);
  });

  it("listEventCards_noAvailability_usesNearestNonCancelledDateOrLastPastSlot", async () => {
    const slots = [
      { startTime: "2020-02-10T15:00:00+07:00", salesOpen: false },
      { startTime: "2020-01-10T15:00:00+07:00", salesOpen: false },
      { startTime: "2099-01-10T15:00:00+07:00", salesOpen: false, status: "CANCELLED" },
      { startTime: "2099-03-10T15:00:00+07:00", salesOpen: true, availableQuantity: 0 },
    ];
    globalAny.fetch = async () => Response.json({ success: true, data: [
      { ...event, id: 1, showings: slots }, { ...event, id: 2, showings: slots.slice(0, 3) },
    ] });
    const [upcoming, past] = await listEventCards();
    assert.equal(upcoming.startTime, slots[3].startTime);
    assert.equal(past.startTime, slots[0].startTime);
  });

  it("listEventCards_compactPayload_preservesFreeTicketsAndAvailability", async () => {
    globalAny.fetch = async (url) => {
      assert.match(String(url), /\/api\/events\/cards\?page=0&size=100/);
      return Response.json({ success: true, data: [{
        id: 1, title: "Live", category: event.category, descriptionText: " Demo ", tierCount: 2,
        minPrice: 0, totalQuantity: 50, soldQuantity: 12, availableQuantity: 29, showings: [],
      }] });
    };
    const [card] = await listEventCards();
    assert.equal(card.description, "Demo");
    assert.equal(card.minPrice, 0);
    assert.equal(card.availableQuantity, 29);
  });

  it("listEventCards_missingEndpoint_usesLegacyCatalog", async () => {
    const urls: string[] = [];
    globalAny.fetch = async (url) => {
      urls.push(String(url));
      return urls.length === 1
        ? Response.json({ success: false }, { status: 404 })
        : Response.json({ success: true, data: [event] });
    };
    const [card] = await listEventCards();
    assert.equal(urls.length, 2);
    assert.match(urls[1], /\/api\/events\?page=0/);
    assert.equal(card.minPrice, 300000);
  });

  it("listPublicEvents_repeatedFullPage_stopsPaginationWithError", async () => {
    const data = Array.from({ length: 100 }, (_, i) => ({ ...event, id: i + 1, slug: `evt-${i}` }));
    let pages = 0;
    globalAny.fetch = async () => {
      if (++pages > 2) throw new Error("Unexpected third page");
      return Response.json({ success: true, data });
    };
    await assert.rejects(listPublicEvents(), /Không thể tải trang sự kiện tiếp theo/);
    assert.equal(pages, 2);
  });
});

describe("payment labels", () => {
  for (const [method, expected] of [
    ["PAYOS", "PAYOS"], ["payos_qr", "PAYOS"], ["vnpay_atm", "VNPAY"],
    ["VIETQR_BANK", "VIETQR"], ["MOMO_WALLET", "MOMO"], ["VISA_CARD", "CREDIT_CARD"],
    ["FREE_TICKET", "DIRECT"], [null, "DIRECT"],
  ] as const) {
    it(`normalizePaymentMethod_${method?.replaceAll("_", "") ?? "null"}_returns${expected.replaceAll("_", "")}`, () => {
      assert.equal(normalizePaymentMethod(method), expected);
    });
  }

  for (const [method, expected] of [
    ["PAYOS", "PayOS VietQR"], ["VNPAY", "Cổng VNPay"], ["QRPAY", "VietQR Ngân hàng"],
    ["MOMO", "Ví MoMo"], ["CREDIT_CARD", "Thẻ quốc tế"], ["FREE_0", "Miễn phí (0₫)"],
    ["MANUAL", "Miễn phí / Đối soát"],
  ]) {
    it(`formatPaymentMethodLabel_${method.replaceAll("_", "")}_displaysLocalizedLabel`, () => {
      assert.equal(formatPaymentMethodLabel(method), expected);
    });
  }

  it("formatPaymentMethodLabel_blankMethod_displaysSuppliedFallback", () => {
    assert.equal(formatPaymentMethodLabel("  ", "Chưa thanh toán"), "Chưa thanh toán");
  });

  it("supportedPaymentLabels_checkout_listsConfiguredGateways", () => {
    assert.deepEqual([...SUPPORTED_PAYMENT_LABELS], ["PayOS VietQR", "Cổng VNPay", "VietQR Ngân hàng"]);
  });
});
