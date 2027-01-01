import { expect, test, type BrowserContext } from "@playwright/test";

const cardsPath = "/api/events/cards";

function eventFixture(id = 1, free = false) {
  const tier = { id, showingId: id * 10 + 1, color: "#22c55e", zone: "A", description: "", name: "VIP",
    price: free ? 0 : 100000, totalQuantity: 4, soldQuantity: 0, heldQuantity: 0, availableQuantity: 4,
    maxPerOrder: 4, status: "OPEN" };
  const showing = { id: tier.showingId, startTime: "2099-12-01T19:00:00+07:00", endTime: "2099-12-01T22:00:00+07:00",
    status: "OPEN", salesOpen: true, ticketTypes: [tier] };
  return { id, title: id === 101 ? "Su kien trang hai" : "Regression Event " + id, slug: "regression-" + id,
    description: "Regression fixture", descriptionText: "Regression fixture", bannerUrl: "/event-placeholder.svg",
    venue: "Hà Nội", address: "10 Tràng Tiền", city: "Hà Nội", startTime: showing.startTime, endTime: showing.endTime,
    status: "OPEN", salesOpen: true, category: { id: 1, name: "Âm nhạc", slug: "music" }, organizer: null,
    ticketTypes: [tier], showings: [showing] };
}

function eventCard(event: ReturnType<typeof eventFixture>) {
  const { id, title, slug, descriptionText, bannerUrl, venue, city, startTime, endTime, status, salesOpen, category } = event;
  const [tier] = event.ticketTypes;
  return {
    id, title, slug, descriptionText, bannerUrl, venue, city, startTime, endTime, status, salesOpen, category,
    minPrice: tier.price, tierCount: 1, totalQuantity: tier.totalQuantity, soldQuantity: tier.soldQuantity,
    availableQuantity: salesOpen ? tier.availableQuantity : 0,
    showings: event.showings.map(slot => ({ startTime: slot.startTime, salesOpen: salesOpen && slot.salesOpen })),
  };
}

async function backend(context: BrowserContext, options: { admin?: boolean; free?: boolean; paged?: boolean; vnpayEnabled?: boolean; payosEnabled?: boolean; demoEnabled?: boolean } = {}) {
  const event = eventFixture(1, options.free);
  const state = { paid: false, held: false, refreshes: 0, denyRefresh: false, blockRefresh: false,
    releaseRefresh: () => {}, checkInFails: false, checkedInCount: 0, verifies: [] as unknown[], checkIns: [] as unknown[], checkoutCalls: 0,
    vnpayCheckouts: [] as unknown[], payosCheckouts: [] as unknown[], blockFirstStatus: false, statusRequests: 0, releaseStatus: () => {} };
  await context.addInitScript(({ admin }) => {
    localStorage.setItem("ezticket_token", "browser-token");
    localStorage.setItem("ezticket_user", JSON.stringify({ email: "buyer@example.test", fullName: "Test Buyer", role: admin ? "ADMIN" : "USER" }));
  }, { admin: !!options.admin });
  const ticket = (index: number) => ({ code: "TICKET-" + index, showingId: 11, eventTitle: "Ticket " + index,
    eventTime: "2099-12-01T19:00:00+07:00", venue: "Hà Nội", ticketType: "VIP", status: "VALID" });
  await context.route(url => url.pathname === cardsPath || url.origin === "http://localhost:8080" || url.pathname.startsWith("/api/auth/"), async route => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const headers = { "access-control-allow-origin": request.headers().origin ?? "http://localhost:3000",
      "access-control-allow-credentials": "true", "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "authorization,content-type" };
    const success = (data: unknown) => route.fulfill({ json: { success: true, data }, headers });
    if (request.method() === "OPTIONS") { await route.fulfill({ status: 204, headers }); return; }
    if (path === "/api/auth/logout") { await route.fulfill({ status: 204, headers }); return; }
    if (path === "/api/auth/refresh") {
      state.refreshes++;
      if (state.blockRefresh) await new Promise<void>(resolve => { state.releaseRefresh = resolve; });
      else await new Promise(resolve => setTimeout(resolve, 100));
      await route.fulfill({ status: state.denyRefresh ? 403 : 200, headers, json: state.denyRefresh
        ? { message: "Tài khoản đã bị khóa" }
        : { accessToken: "refreshed-token", email: "buyer@example.test", role: "USER", expiresIn: 900 } });
      return;
    }
    if (/^\/api\/(tickets|bookings|payments|orders)(\/|$)/.test(path) && request.headers().authorization === "Bearer expired-token") {
      await route.fulfill({ status: 401, json: { message: "Access token expired" }, headers }); return;
    }
    if (path.startsWith("/ws-ezticket")) { await route.fulfill({ status: 404, headers, body: "offline test" }); return; }
    if (path === cardsPath || path === "/api/events") {
      const page = Number(url.searchParams.get("page") ?? 0);
      const rows = options.paged
        ? Array.from({ length: 101 }, (_, i) => eventFixture(i + 1)).slice(page * 100, (page + 1) * 100)
        : [event];
      await success(path === cardsPath ? rows.map(eventCard) : rows);
    } else if (path === "/api/admin/events") {
      await success([{ ...event, showings: event.showings.map((s) => ({ ...s, checkedInCount: state.checkedInCount })) }]);
    } else if (path === "/api/events/by-slug/regression-1") {
      await success(event);
    } else if (path === "/api/events/1/inventory") {
      await success({ eventId: 1, eventStatus: "OPEN", salesOpen: true, streamId: "regression-stream", revision: 1,
        asOf: new Date().toISOString(), reason: "SNAPSHOT", ticketTypes: event.ticketTypes, showings: event.showings });
    } else if (path === "/api/bookings/hold") {
      state.held = true;
      await success({ orderId: 17, orderCode: "ORD-REGRESSION", totalAmount: options.free ? 0 : 100000,
        serverTime: new Date().toISOString(), expiresAt: new Date(Date.now() + 600000).toISOString() });
    } else if (path === "/api/payments/config") {
      await success({ vnpayEnabled: !!options.vnpayEnabled, payosEnabled: !!options.payosEnabled, demoEnabled: options.demoEnabled });
    } else if (path === "/api/payments/vnpay/orders/17/checkout") {
      state.vnpayCheckouts.push(request.postDataJSON());
      await success({
        orderId: 17,
        orderCode: "ORD-REGRESSION",
        paymentRequestRef: "EZ1234567890abcdef1234567890abcdef",
        paymentUrl: "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=EZ123",
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      });
    } else if (path === "/api/payments/payos/orders/17/checkout") {
      state.payosCheckouts.push(request.postDataJSON());
      await success({
        orderId: 17,
        orderCode: "ORD-REGRESSION",
        payosOrderCode: 17123456,
        paymentLinkId: "payos-link-17",
        bin: "970422",
        accountNumber: "000123456789",
        accountName: "NGUYEN QUANG TEST",
        amount: 100000,
        description: "EZORDREGRESSION",
        checkoutUrl: "https://pay.payos.vn/web/payos-link-17",
        qrCode: "00020101021238570010A0000007270127000697042201120001234567890208QRIBFTTA530370454061000005802VN62190815EZORDREGRESSION6304ABCD",
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      });
    } else if (path === "/api/payments/orders/17/confirm-free") {
      state.paid = true;
      await success({ orderStatus: "PAID", paymentStatus: "SUCCEEDED", totalAmount: 0, message: "Vé đã được phát hành" });
    } else if (path === "/api/payments/orders/17/checkout") {
      state.checkoutCalls++;
      await route.fulfill({ status: 503, json: { message: "Checkout disabled in test" }, headers });
    } else if (path === "/api/payments/orders/17") {
      state.statusRequests++;
      const data = { orderCode: "ORD-REGRESSION", orderStatus: state.paid ? "PAID" : "HOLDING",
        paymentStatus: state.paid ? "SUCCEEDED" : "PENDING", totalAmount: options.free ? 0 : 100000, message: "Đang chờ xác nhận" };
      if (state.blockFirstStatus && state.statusRequests === 1) await new Promise<void>(resolve => { state.releaseStatus = resolve; });
      await success(data);
    } else if (path === "/api/tickets/my") {
      const page = Number(url.searchParams.get("page") ?? 0);
      await success({ content: Array.from({ length: page === 0 ? 10 : 2 }, (_, i) => ticket(page * 10 + i + 1)),
        totalElements: 12, totalPages: 2, number: page });
    } else if (/\/api\/tickets\/TICKET-\d+\/pdf$/.test(path)) {
      await route.fulfill({ body: "%PDF-1.4 test", headers: { ...headers, "content-type": "application/pdf" } });
    } else if (/\/api\/tickets\/TICKET-\d+$/.test(path)) {
      await success({ ...ticket(1), holderName: "Test Buyer", buyerEmail: "buyer@example.test",
        qrContent: "signed-qr", qrSignature: "signature", checkedInAt: null });
    } else if (path === "/api/tickets/verify") {
      const body = request.postDataJSON();
      state.verifies.push(body);
      if (body.qrContent !== "valid-qr") await route.fulfill({ status: 400, json: { message: "VÉ KHÔNG HỢP LỆ", errorCode: "INVALID_SIGNATURE" }, headers });
      else await success({ valid: true, code: "TICKET-1", buyer: "Test Buyer", ticketType: "VIP", status: "VALID", message: "HỢP LỆ" });
    } else if (path === "/api/tickets/TICKET-1/check-in") {
      state.checkIns.push(request.postDataJSON());
      if (state.checkInFails) await route.fulfill({ status: 409, json: { message: "VÉ ĐÃ SỬ DỤNG", errorCode: "ALREADY_USED" }, headers });
      else {
        state.checkedInCount += 1;
        await success({ code: "TICKET-1", status: "USED", checkInAt: new Date().toISOString(), gate: "A1" });
      }
    } else { await route.fulfill({ status: 404, json: { message: "Unexpected endpoint " + path }, headers }); }
  });
  return state;
}

test("scanner alias uses the real flow and never accepts arbitrary codes or failed check-ins", async ({ page, context }) => {
  const state = await backend(context, { admin: true });
  await page.goto("/admin/scanner");
  await expect(page).toHaveURL(/\/admin\/scan$/);
  await expect(page.getByRole("button", { name: "Xác thực mã", exact: true })).toBeDisabled();
  await page.getByLabel("Sự kiện soát vé", { exact: true }).selectOption("1");
  await page.getByLabel("Suất diễn soát vé", { exact: true }).selectOption("11");
  await page.getByLabel("Cổng soát vé", { exact: true }).fill("A1");
  await page.getByLabel("Nội dung mã QR").fill("NOT-A-REAL-TICKET");
  await page.getByRole("button", { name: "Xác thực mã", exact: true }).click();
  await expect(page.getByRole("alert", { name: "Kết quả soát vé" })).toContainText("VÉ KHÔNG HỢP LỆ");
  expect(state.checkIns).toHaveLength(0);
  await page.getByRole("button", { name: "Quét tiếp" }).click();
  state.checkInFails = true;
  await page.getByLabel("Nội dung mã QR").fill("valid-qr");
  await page.getByRole("button", { name: "Xác thực mã", exact: true }).click();
  await expect(page.getByRole("alert", { name: "Kết quả soát vé" })).toHaveText("VÉ ĐÃ SỬ DỤNG");
  await page.getByRole("button", { name: "Quét tiếp" }).click();
  state.checkInFails = false;
  await page.getByLabel("Nội dung mã QR").fill("valid-qr");
  await page.getByRole("button", { name: "Xác thực mã", exact: true }).click();
  await expect(page.getByRole("alert", { name: "Kết quả soát vé" })).toContainText("HỢP LỆ — TICKET-1");
  await expect(page.getByText(/Tiến độ check-in suất đang chọn \(1\/0 vé đã bán · 4 phát hành\)/)).toBeVisible();
  expect(state.verifies.at(-1)).toEqual({ qrContent: "valid-qr", eventId: 1, showingId: 11 });
  expect(state.checkIns.at(-1)).toEqual({ gate: "A1", showingId: 11 });
  await page.reload();
  await page.getByLabel("Sự kiện soát vé", { exact: true }).selectOption("1");
  await page.getByLabel("Suất diễn soát vé", { exact: true }).selectOption("11");
  await expect(page.getByText(/Tiến độ check-in suất đang chọn \(1\/0 vé đã bán · 4 phát hành\)/)).toBeVisible();
});

test("my tickets displays pages beyond ten tickets", async ({ page, context }) => {
  await backend(context);
  await page.goto("/my-tickets");
  await expect(page.getByText("Trang 1 / 2", { exact: true })).toBeVisible();
  await expect(page.getByText("Ticket 1", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Trang sau" }).click();
  await expect(page.getByText("Trang 2 / 2", { exact: true })).toBeVisible();
  await expect(page.getByText("Ticket 11", { exact: true })).toBeVisible();
  await expect(page.getByText("Ticket 1", { exact: true })).toHaveCount(0);
  await page.getByLabel("Lọc trạng thái vé").selectOption("CANCELLED");
  await expect(page.getByText("Trang 1 / 2", { exact: true })).toBeVisible();
});

test("a single refresh retries concurrent detail and PDF requests", async ({ page, context }) => {
  const state = await backend(context);
  await page.goto("/my-tickets");
  await expect(page.getByText("Ticket 1", { exact: true })).toBeVisible();
  await page.evaluate(() => { localStorage.setItem("ezticket_token", "expired-token"); window.dispatchEvent(new Event("ezticket-session")); });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Xem QR", exact: true }).first().click();
  await page.getByRole("button", { name: "Tải PDF", exact: true }).first().click();
  await download;
  await expect(page.getByRole("region", { name: "Chi tiết vé" })).toBeVisible();
  expect(state.refreshes).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem("ezticket_token"))).toBe("refreshed-token");
});

test("a denied refresh clears the expired UI session", async ({ page, context }) => {
  const state = await backend(context);
  state.denyRefresh = true;
  await page.goto("/my-tickets");
  await expect(page.getByText("Ticket 1", { exact: true })).toBeVisible();
  await page.evaluate(() => { localStorage.setItem("ezticket_token", "expired-token"); window.dispatchEvent(new Event("ezticket-session")); });
  await page.getByRole("button", { name: "Xem QR", exact: true }).first().click();
  await expect(page.getByText("để xem vé.", { exact: false })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("ezticket_token"))).toBeNull();
  expect(state.refreshes).toBe(1);
});

test("a late refresh cannot restore a logged-out session", async ({ page, context }) => {
  const state = await backend(context);
  state.blockRefresh = true;
  await page.goto("/my-tickets");
  await expect(page.getByText("Ticket 1", { exact: true })).toBeVisible();
  await page.evaluate(() => { localStorage.setItem("ezticket_token", "expired-token"); window.dispatchEvent(new Event("ezticket-session")); });
  await page.getByRole("button", { name: "Xem QR", exact: true }).first().click();
  await expect.poll(() => state.refreshes).toBe(1);
  await page.getByRole("button", { name: /Test Buyer/ }).click();
  await page.getByRole("menuitem", { name: "Đăng xuất" }).click();
  const response = page.waitForResponse(response => response.url().endsWith("/api/auth/refresh"));
  state.releaseRefresh();
  const refresh = await response;
  expect(new URL(refresh.url()).origin).toBe(new URL(page.url()).origin);
  await refresh.finished();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
  expect(await page.evaluate(() => localStorage.getItem("ezticket_token"))).toBeNull();
});

test("free tickets are issued through confirmation without direct checkout", async ({ page, context }) => {
  const state = await backend(context, { free: true });
  await page.goto("/booking/regression-1?tier=1");
  await page.getByRole("button", { name: "Giữ vé 10 phút", exact: true }).click();
  await page.getByRole("button", { name: "Xác nhận vé miễn phí", exact: true }).click();
  await expect(page.getByText("Đặt vé miễn phí thành công", { exact: true })).toBeVisible();
  expect(state.paid).toBe(true);
  expect(state.checkoutCalls).toBe(0);
});

test("UT-102 the payment result waits for server confirmation", async ({ page, context }) => {
  const state = await backend(context);
  await page.goto("/payments/result?order=17&success=true&code=00&status=PAID");
  await expect(page.getByRole("status")).toContainText("Đang chờ xác nhận");
  await expect(page.getByText("Thanh toán thành công", { exact: true })).toHaveCount(0);
  state.paid = true;
  await expect(page.getByText("Thanh toán thành công", { exact: true })).toBeVisible();
});

test("a delayed holding response cannot overwrite a confirmed free order", async ({ page, context }) => {
  const state = await backend(context, { free: true });
  state.blockFirstStatus = true;
  await page.goto("/booking/regression-1?tier=1");
  await page.getByRole("button", { name: "Giữ vé 10 phút", exact: true }).click();
  await expect.poll(() => state.statusRequests).toBe(1);
  await page.getByRole("button", { name: "Xác nhận vé miễn phí", exact: true }).click();
  await expect(page.getByText("Đặt vé miễn phí thành công", { exact: true })).toBeVisible();
  const response = page.waitForResponse(response => response.url().endsWith("/api/payments/orders/17"));
  state.releaseStatus();
  await (await response).finished();
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
  await expect(page.getByText("Đặt vé miễn phí thành công", { exact: true })).toBeVisible();
});

test("UT-016 UT-017 search by name and suggest another keyword for an empty result", async ({ page, context }) => {
  await backend(context);
  const events = [
    { ...eventFixture(1), title: "Đêm nhạc" },
    { ...eventFixture(2), title: "Kịch mùa hè", category: { id: 2, name: "Sân khấu", slug: "theater" } },
  ];
  await context.route(url => url.pathname === cardsPath, route => route.fulfill({
    headers: { "access-control-allow-origin": route.request().headers().origin ?? "http://localhost:3100",
      "access-control-allow-credentials": "true" }, json: { success: true, data: events.map(eventCard) },
  }));
  await page.goto("/events");
  const first = page.getByText("Đêm nhạc", { exact: true });
  const second = page.getByText("Kịch mùa hè", { exact: true });
  await expect(second).toBeVisible();
  const search = page.getByPlaceholder(/Tìm theo tên sự kiện/);
  await search.fill("nhạc");
  await expect(first).toBeVisible();
  await expect(second).toHaveCount(0);
  await search.fill("bóng đá");
  await expect(first).toHaveCount(0);
  await expect(second).toHaveCount(0);
  await expect(page.getByText(/Hãy thử từ khóa khác/)).toBeVisible();
});

for (const path of ["/", "/events"]) {
  test(`cold start on ${path} shows a hint and accepts a response after one minute`, async ({ page }) => {
    await page.clock.install();
    let requests = 0;
    let release!: () => void;
    const waiting = new Promise<void>(resolve => { release = resolve; });
    await page.route(url => url.pathname === cardsPath, async route => {
      requests++;
      await waiting;
      await route.fulfill({ json: { success: true, data: [eventCard(eventFixture())] } });
    });
    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect.poll(() => requests).toBe(1);
    const hint = page.getByText(/Đang kết nối máy chủ/);
    await expect(hint).toHaveCount(0);
    await page.clock.fastForward(5_100);
    await expect(hint).toBeVisible();
    await page.clock.fastForward(56_000);
    await expect(hint).toBeVisible();
    release();
    await expect(page.getByText("Regression Event 1", { exact: true }).first()).toBeVisible();
    await expect(hint).toHaveCount(0);
    expect(requests).toBe(1);
  });

  test(`catalog refreshes price and last ticket on ${path} without reload`, async ({ page }) => {
    await page.clock.install();
    let requests = 0;
    const card = eventCard(eventFixture());
    await page.route(url => url.pathname === cardsPath, route => {
      requests++;
      const data = requests === 1 ? card : requests === 2 ? { ...card, minPrice: 250000 }
        : { ...card, availableQuantity: 0, heldQuantity: 4 };
      return route.fulfill({ headers: { "access-control-allow-origin": "*" }, json: { success: true, data: [data] } });
    });
    await page.goto(path);
    await expect(page.getByText(/100\.000 ₫/).first()).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.clock.fastForward(61_000);
    await expect(page.getByText(/250\.000 ₫/).first()).toBeVisible();
    expect(requests).toBe(2);
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", { configurable: true, value: true });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.clock.fastForward(120_000);
    expect(requests).toBe(2);
    await page.evaluate(() => {
      Reflect.deleteProperty(document, "hidden");
      document.dispatchEvent(new Event("visibilitychange"));
      window.dispatchEvent(new Event("focus"));
    });
    await expect(page.getByText("Tạm hết vé", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Đặt vé", { exact: true })).toHaveCount(0);
    expect(requests).toBe(3);
  });
}

test("cold start stops after two automatic retries and allows manual recovery", async ({ page }) => {
  let requests = 0;
  await page.route(url => url.pathname === cardsPath, route => ++requests <= 3
    ? route.fulfill({ status: 503, json: { success: false } })
    : route.fulfill({ json: { success: true, data: [eventCard(eventFixture())] } }));
  await page.goto("/events");
  const retry = page.getByRole("button", { name: "Thử lại" });
  await expect(retry).toBeVisible({ timeout: 15000 });
  expect(requests).toBe(3);
  await retry.click();
  await expect(page.getByText("Regression Event 1", { exact: true })).toBeVisible();
  expect(requests).toBe(4);
});

test("cold start aborts a stalled request at 90 seconds", async ({ page }) => {
  await page.clock.install();
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  await page.route(url => url.pathname === cardsPath, async route => {
    await waiting;
    await route.abort();
  });
  await page.goto("/events", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Đang tải danh sách sự kiện…")).toBeVisible();
  await page.clock.fastForward(91_000);
  await expect(page.getByRole("button", { name: "Thử lại" })).toBeVisible();
  release();
});

test("catalog keeps the last result during errors and resumes when online", async ({ page }) => {
  await page.clock.install();
  let requests = 0;
  await page.route(url => url.pathname === cardsPath, route => {
    requests++;
    if (requests === 2) return route.fulfill({ status: 503, json: { success: false } });
    return route.fulfill({ headers: { "access-control-allow-origin": "*" },
      json: { success: true, data: [eventCard(eventFixture(requests))] } });
  });
  await page.goto("/events");
  const main = page.locator("main");
  await expect(main.getByText("Regression Event 1", { exact: true })).toBeVisible();
  await page.clock.fastForward(61_000);
  const warning = main.getByText(/Chưa cập nhật được giá/);
  await expect(warning).toBeVisible();
  await expect(main.getByText("Regression Event 1", { exact: true })).toBeVisible();
  await page.clock.fastForward(61_000);
  expect(requests).toBe(2);
  await page.clock.fastForward(60_000);
  await expect(main.getByText("Regression Event 3", { exact: true })).toBeVisible();
  await expect(warning).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(warning).toBeVisible();
  await page.clock.fastForward(180_000);
  expect(requests).toBe(3);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(main.getByText("Regression Event 4", { exact: true })).toBeVisible();
  await expect(warning).toHaveCount(0);
});

test("catalog dates and links follow the first bookable slot in the selected Vietnam month", async ({ page }) => {
  const card = eventCard(eventFixture());
  const slots = [
    { id: 4, startTime: "2099-03-31T18:00:00Z", salesOpen: true, availableQuantity: 2, minPrice: 0 },
    { id: 1, startTime: "2020-01-01T19:00:00+07:00", salesOpen: false, availableQuantity: 0 },
    { id: 2, startTime: "2099-02-01T19:00:00+07:00", salesOpen: true, availableQuantity: 0 },
    { id: 3, startTime: "2099-03-10T19:00:00+07:00", salesOpen: true, availableQuantity: 2, minPrice: 100000 },
  ];
  const other = eventCard(eventFixture(2));
  other.showings[0].startTime = "2099-03-05T19:00:00+07:00";
  await page.route(url => url.pathname === cardsPath, route => route.fulfill({
    headers: { "access-control-allow-origin": "*" },
    json: { success: true, data: [{ ...card, startTime: slots[1].startTime, showings: slots, minPrice: 0 }, other] },
  }));
  await page.goto("/events");
  const main = page.locator("main");
  await expect(main.getByText(/^Regression Event /).first()).toHaveText(other.title);
  await expect(main.getByText(/10\/03\/2099/)).toBeVisible();
  const link = main.getByRole("link", { name: card.title, exact: true }).last();
  await expect(link).toHaveAttribute("href", "/events/regression-1?showing=3");
  await page.getByRole("button", { name: "Lọc theo thời gian tổ chức" }).click();
  await expect(page.getByRole("option", { name: /01 \/ 2020|02 \/ 2099/ })).toHaveCount(0);
  await page.getByRole("option", { name: "Tháng 04 / 2099" }).click();
  await expect(main.getByText(/01\/04\/2099/)).toBeVisible();
  await expect(link).toHaveAttribute("href", "/events/regression-1?showing=4");
  await expect(main.getByText(other.title, { exact: true })).toHaveCount(0);
  await page.goto("/");
  await expect(page.getByText(/10\/03\/2099/).first()).toBeVisible();
});

test("free filter excludes unavailable events with zero price", async ({ page }) => {
  const card = eventCard(eventFixture());
  const rows = [
    { ...card, minPrice: 0, availableQuantity: 0 },
    { ...card, minPrice: 0, availableQuantity: 1 },
    { ...card, minPrice: 100000, availableQuantity: 2 },
  ].map((row, i) => ({ ...row, id: i + 1, slug: "price-" + i, title: "Price " + i }));
  await page.route(url => url.pathname === cardsPath, route => route.fulfill({
    headers: { "access-control-allow-origin": "*" }, json: { success: true, data: rows },
  }));
  await page.goto("/events");
  const main = page.locator("main");
  await expect(main.getByText("Miễn phí", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Vé miễn phí", exact: true }).click();
  await expect(main.getByText("Price 1", { exact: true })).toBeVisible();
  await expect(main.getByText(/^Price [02]$/)).toHaveCount(0);
});

test("catalog separates sold, held and unpriced events from tickets available for sale", async ({ page }) => {
  const card = eventCard(eventFixture());
  const rows = [
    { ...card, soldQuantity: 4, availableQuantity: 0 },
    { ...card, heldQuantity: 4, availableQuantity: 0 },
    { ...card, tierCount: 0, totalQuantity: 0, availableQuantity: 0 },
    card,
  ].map((row, i) => ({ ...row, id: i + 1, slug: "stock-" + i, title: "Stock " + i }));
  await page.route(url => url.pathname === cardsPath, route => route.fulfill({
    headers: { "access-control-allow-origin": "*" }, json: { success: true, data: rows },
  }));
  await page.goto("/events");
  const main = page.locator("main");
  for (const label of ["Hết vé", "Tạm hết vé", "Chưa mở bán"]) {
    await expect(main.getByText(label, { exact: true })).toBeVisible();
  }
  await expect(main.getByText("Đặt vé", { exact: true })).toHaveCount(1);
  await page.getByRole("button", { name: "Đang mở bán", exact: true }).click();
  await expect(main.getByText("Stock 3", { exact: true })).toBeVisible();
  await expect(main.getByText(/^Stock [012]$/)).toHaveCount(0);
});

test("catalog search includes events after the first hundred", async ({ page, context }) => {
  await backend(context, { paged: true });
  await page.goto("/events");
  await page.getByPlaceholder(/Tìm theo tên sự kiện/).fill("Su kien trang hai");
  await expect(page.getByText("Su kien trang hai", { exact: true })).toBeVisible();
});

test("vnpay checkout sends details and redirects to gateway paymentUrl when enabled", async ({ page, context }) => {
  const state = await backend(context, { vnpayEnabled: true });
  await context.route("https://sandbox.vnpayment.vn/**", async route => {
    await route.fulfill({ status: 200, contentType: "text/html", body: "<h1>VNPay Sandbox Gateway</h1>" });
  });
  await page.goto("/booking/regression-1?tier=1");
  await page.getByRole("button", { name: "Giữ vé 10 phút", exact: true }).click();
  await expect(page.getByText("Cổng VNPay sẵn sàng", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Thanh toán qua VNPay/ }).click();
  await expect(page).toHaveURL("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html?vnp_TxnRef=EZ123");
  expect(state.vnpayCheckouts).toHaveLength(1);
  expect(state.vnpayCheckouts[0]).toMatchObject({
    bankCode: "NCB",
    locale: "vn",
    buyerName: "Test Buyer",
    buyerEmail: "buyer@example.test",
    holderNames: ["Test Buyer"],
  });
});

test("checkout hides demo payments when the server does not enable them", async ({ page, context }) => {
  await backend(context, { payosEnabled: true });
  await page.goto("/booking/regression-1?tier=1");
  await page.getByRole("button", { name: "Giữ vé 10 phút", exact: true }).click();
  await expect(page.getByText("PayOS VietQR sẵn sàng")).toBeVisible();
  await expect(page.getByRole("button", { name: /Ví điện tử|Thẻ quốc tế|thanh toán thử/i })).toHaveCount(0);
});

test("checkout labels local demo payments when explicitly enabled", async ({ page, context }) => {
  await backend(context, { demoEnabled: true });
  await page.goto("/booking/regression-1?tier=1");
  await page.getByRole("button", { name: "Giữ vé 10 phút", exact: true }).click();
  await expect(page.getByRole("button", { name: /Ví điện tử.*Demo/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Xác nhận thanh toán thử/ })).toBeEnabled();
});

test("issued PayOS link locks the provider even after reloading the hold", async ({ page, context }) => {
  await backend(context, { vnpayEnabled: true, payosEnabled: true });
  await page.goto("/booking/regression-1?tier=1");
  await page.getByRole("button", { name: "Giữ vé 10 phút", exact: true }).click();
  const vnpay = page.getByRole("button", { name: /Cổng VNPay/ });
  await expect(vnpay).toBeEnabled();
  await page.getByRole("button", { name: /VietQR Ngân hàng/ }).click();
  await page.getByRole("button", { name: /Tạo mã VietQR/ }).click();
  await expect(page.getByText(/Đơn này đang chờ thanh toán qua PayOS/)).toBeVisible();
  await expect(vnpay).toBeDisabled();
  await page.reload();
  await expect(page.getByText("PayOS VietQR sẵn sàng")).toBeVisible();
  await expect(vnpay).toBeDisabled();
});

test("payos vietqr checkout renders dynamic QR and issues tickets when bank transfer succeeds", async ({ page, context }) => {
  const state = await backend(context, { payosEnabled: true });
  await page.goto("/booking/regression-1?tier=1");
  await page.getByRole("button", { name: "Giữ vé 10 phút", exact: true }).click();
  await expect(page.getByText("PayOS VietQR sẵn sàng", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Tạo mã VietQR/ }).click();
  await expect(page.getByText("000123456789", { exact: true })).toBeVisible();
  await expect(page.getByText("NGUYEN QUANG TEST", { exact: true })).toBeVisible();
  await expect(page.getByText("EZORDREGRESSION", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Mở trang PayOS/ })).toHaveAttribute(
    "href",
    "https://pay.payos.vn/web/payos-link-17"
  );
  expect(state.payosCheckouts).toHaveLength(1);
  expect(state.payosCheckouts[0]).toMatchObject({
    buyerName: "Test Buyer",
    buyerEmail: "buyer@example.test",
    holderNames: ["Test Buyer"],
  });
  state.paid = true;
  await expect(page.getByText("Thanh toán thành công", { exact: true })).toBeVisible();
});

test("events catalog paginates cleanly and home page caps upcoming grid", async ({ page, context }) => {
  await backend(context, { paged: true });
  await page.goto("/events");
  await expect(page.getByText("Trang 1 / 9", { exact: true })).toBeVisible();
  await expect(page.getByText("Regression Event 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Regression Event 13", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Trang 2", exact: true }).click();
  await expect(page.getByText("Trang 2 / 9", { exact: true })).toBeVisible();
  await expect(page.getByText("Regression Event 13", { exact: true })).toBeVisible();
  await page.getByPlaceholder(/Tìm theo tên sự kiện/).fill("Su kien trang hai");
  await expect(page.getByText("Trang 1 / 1", { exact: true })).toBeVisible();
  await expect(page.getByText("Su kien trang hai", { exact: true })).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("link", { name: /Xem tất cả 101 sự kiện/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Regression Event 7", exact: true })).toHaveCount(0);
});

test("UT-021 bật tắt danh mục và hiển thị sự kiện công khai", async ({ context, page }) => {
  await backend(context, { admin: true });
  let active = true;
  await page.route(url => ["/api/categories", "/api/admin/categories", "/api/admin/categories/1/visibility", cardsPath].includes(url.pathname), async route => {
    const req = route.request();
    const headers = { "access-control-allow-origin": req.headers().origin, "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,PUT,OPTIONS", "access-control-allow-headers": "authorization,content-type" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (req.method() === "PUT") active = req.postDataJSON().active;
    const cat = { id: 1, name: "Âm nhạc", slug: "music", active, eventCount: 2 };
    const data = new URL(req.url()).pathname === cardsPath
      ? active ? [eventFixture(), { ...eventFixture(2), status: "CLOSED", salesOpen: false }].map(eventCard) : []
      : req.method() === "PUT" ? cat : req.url().endsWith("/api/categories") && !active ? [] : [cat];
    await route.fulfill({ headers, json: { success: true, data } });
  });
  for (const enabled of [false, true]) {
    await page.goto("/admin/categories");
    const toggle = page.getByRole("switch", { name: "Trạng thái Âm nhạc" });
    await expect(toggle).toHaveAttribute("aria-checked", String(!enabled));
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-checked", String(enabled));
    await page.goto("/events");
    if (!enabled) await expect(page.getByText("Không tìm thấy sự kiện nào")).toBeVisible();
    await expect(page.locator('footer a[href="/events?category=music"]')).toHaveCount(enabled ? 1 : 0);
    for (const id of [1, 2]) await expect(page.getByText("Regression Event " + id, { exact: true })).toHaveCount(enabled ? 1 : 0);
  }
});
