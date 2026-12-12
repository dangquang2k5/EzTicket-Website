import { expect, test, type BrowserContext, type Page } from "@playwright/test";

function eventFixture(id = 1) {
  const tier = {
    id,
    showingId: id * 10 + 1,
    color: "#22c55e",
    zone: "A",
    description: "",
    name: "VIP",
    price: 100000,
    totalQuantity: 10,
    soldQuantity: 0,
    heldQuantity: 0,
    availableQuantity: 10,
    maxPerOrder: 4,
    status: "OPEN",
  };
  const showing = {
    id: tier.showingId,
    startTime: "2099-12-01T19:00:00+07:00",
    endTime: "2099-12-01T22:00:00+07:00",
    status: "OPEN",
    salesOpen: true,
    ticketTypes: [tier],
  };
  return {
    id,
    title: `Responsive Event ${id}`,
    slug: `regression-${id}`,
    description: "Mobile and tablet E2E fixture",
    descriptionText: "Mobile and tablet E2E fixture",
    bannerUrl: "/event-placeholder.svg",
    venue: "Nhà hát Lớn Hà Nội",
    address: "1 Tràng Tiền",
    city: "Hà Nội",
    startTime: showing.startTime,
    endTime: showing.endTime,
    status: "OPEN",
    salesOpen: true,
    category: { id: 1, name: "Âm nhạc", slug: "am-nhac" },
    organizer: null,
    ticketTypes: [tier],
    showings: [showing],
  };
}

async function setupCustomerBackend(context: BrowserContext) {
  const events = Array.from({ length: 15 }, (_, idx) => eventFixture(idx + 1));
  const state = { paid: false, held: false };

  await context.addInitScript(() => {
    localStorage.setItem("ezticket_token", "mobile-token");
    localStorage.setItem(
      "ezticket_user",
      JSON.stringify({ email: "buyer@example.test", fullName: "Test Buyer", role: "USER" })
    );
  });

  await context.route("http://localhost:8080/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const headers = {
      "access-control-allow-origin": request.headers().origin ?? "http://localhost:3000",
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "authorization,content-type",
    };
    const ok = (data: unknown) => route.fulfill({ json: { success: true, data }, headers });

    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    if (path.startsWith("/ws-ezticket")) {
      await route.fulfill({ status: 404, headers, body: "offline test" });
      return;
    }
    if (path === "/api/events") {
      const pageNum = Number(url.searchParams.get("page") ?? 0);
      await ok(pageNum === 0 ? events : []);
    } else if (path === "/api/events/by-slug/regression-1") {
      await ok(events[0]);
    } else if (path === "/api/events/1/inventory") {
      await ok({
        eventId: 1,
        eventStatus: "OPEN",
        salesOpen: true,
        streamId: "mobile-stream",
        revision: 1,
        asOf: new Date().toISOString(),
        reason: "SNAPSHOT",
        ticketTypes: events[0].ticketTypes,
        showings: events[0].showings,
      });
    } else if (path === "/api/payments/config") {
      await ok({ vnpayEnabled: false, payosEnabled: true });
    } else if (path === "/api/bookings/hold") {
      state.held = true;
      await ok({
        orderId: 77,
        orderCode: "ORD-MOBILE-77",
        totalAmount: 100000,
        serverTime: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      });
    } else if (path === "/api/payments/payos/orders/77/checkout") {
      await ok({
        orderId: 77,
        orderCode: "ORD-MOBILE-77",
        payosOrderCode: 77123456,
        paymentLinkId: "pl-77",
        bin: "970422",
        accountNumber: "000123451982",
        accountName: "NGUYEN HUU QUY",
        amount: 100000,
        description: "EZORDMOBILE77",
        checkoutUrl: "https://pay.payos.vn/web/pl-77",
        qrCode: "00020101021238570010A000000727012700069704220112000123451982530370454061000005802VN6304ABCD",
        expiresAt: new Date(Date.now() + 600000).toISOString(),
      });
    } else if (path === "/api/payments/orders/77") {
      await ok({
        orderCode: "ORD-MOBILE-77",
        orderStatus: state.paid ? "PAID" : "HOLDING",
        paymentStatus: state.paid ? "SUCCEEDED" : "PENDING",
        totalAmount: 100000,
        message: state.paid ? "Thanh toán thành công, vé đã được phát hành." : "Đang chờ xác nhận thanh toán.",
      });
    } else if (path === "/api/tickets/my") {
      await ok({
        content: [
          {
            code: "TICKET-M1",
            showingId: 11,
            eventTitle: "Responsive Event 1",
            eventTime: "2099-12-01T19:00:00+07:00",
            venue: "Nhà hát Lớn Hà Nội",
            ticketType: "VIP",
            status: "VALID",
          },
        ],
        totalElements: 1,
        totalPages: 1,
      });
    } else if (path === "/api/tickets/TICKET-M1") {
      await ok({
        code: "TICKET-M1",
        showingId: 11,
        eventTitle: "Responsive Event 1",
        eventTime: "2099-12-01T19:00:00+07:00",
        venue: "Nhà hát Lớn Hà Nội",
        ticketType: "VIP",
        status: "VALID",
        holderName: "Test Buyer",
        buyerEmail: "buyer@example.test",
        qrContent: "signed-qr-m1",
        qrSignature: "sig-m1",
        checkedInAt: null,
      });
    } else if (path === "/api/orders/my") {
      await ok({
        content: [
          {
            id: 77,
            orderCode: "ORD-MOBILE-77",
            eventTitle: "Responsive Event 1",
            totalAmount: 100000,
            paymentMethod: "PAYOS",
            paymentStatus: "SUCCEEDED",
            orderStatus: "PAID",
            createdAt: "2026-12-07T15:00:00+07:00",
          },
        ],
        totalElements: 1,
        totalPages: 1,
      });
    } else {
      await route.fulfill({ status: 404, json: { message: "Unexpected " + path }, headers });
    }
  });

  return state;
}

async function assertNoHorizontalOverflow(page: Page) {
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
}

test("mobile phone viewport supports hamburger navigation, sticky booking checkout, PayOS QR, and account pages without overflow", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const state = await setupCustomerBackend(context);

  await page.goto("/");
  await assertNoHorizontalOverflow(page);

  // Top-right hamburger opens mobile navigation drawer (no bottom tab bar)
  const hamburger = page.getByRole("button", { name: "Toggle menu" });
  await expect(hamburger).toBeVisible();
  await hamburger.click();
  await page.getByRole("link", { name: "Khám phá sự kiện" }).last().click();

  await expect(page).toHaveURL(/\/events$/);
  await assertNoHorizontalOverflow(page);
  await page.getByRole("button", { name: /^Lọc$/ }).click();
  await expect(page.getByRole("button", { name: "Lọc theo danh mục" })).toBeVisible();

  await page.goto("/events/regression-1");
  await assertNoHorizontalOverflow(page);

  await page.goto("/booking/regression-1?tier=1");
  await assertNoHorizontalOverflow(page);
  const mobileBar = page.getByTestId("mobile-booking-bar");
  await expect(mobileBar).toBeVisible();
  await mobileBar.getByRole("button", { name: "Giữ vé 10 phút" }).click();

  await expect(mobileBar.getByRole("button", { name: "Tạo mã VietQR" })).toBeVisible();
  await mobileBar.getByRole("button", { name: "Tạo mã VietQR" }).click();
  await expect(page.getByRole("button", { name: /Lưu ảnh QR/ })).toBeVisible();
  await expect(page.getByRole("link", { name: /Mở trang PayOS/ })).toHaveAttribute(
    "href",
    "https://pay.payos.vn/web/pl-77"
  );
  state.paid = true;
  await expect(page.getByText("Thanh toán thành công", { exact: true })).toBeVisible();

  await page.goto("/my-tickets");
  await assertNoHorizontalOverflow(page);
  await expect(page.getByTestId("user-profile-mobile-nav")).toBeVisible();
  await page.getByRole("button", { name: "Xem QR", exact: true }).first().click();
  await expect(page.getByRole("button", { name: "Đóng cửa sổ" })).toBeVisible();
  await page.getByRole("button", { name: "Đóng cửa sổ" }).click();

  await page.goto("/orders");
  await assertNoHorizontalOverflow(page);
  await expect(page.getByTestId("user-profile-mobile-nav")).toBeVisible();
  await expect(page.getByText("ORD-MOBILE-77", { exact: true })).toBeVisible();
});

test("iPad portrait viewport retains top-corner hamburger navigation and renders layouts cleanly", async ({ page, context }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await setupCustomerBackend(context);

  await page.goto("/");
  await assertNoHorizontalOverflow(page);

  // Between md (768px) and lg (1024px), the hamburger button must remain visible
  const hamburger = page.getByRole("button", { name: "Toggle menu" });
  await expect(hamburger).toBeVisible();
  await hamburger.click();
  await page.getByRole("link", { name: "Khám phá sự kiện" }).last().click();

  await expect(page).toHaveURL(/\/events$/);
  await assertNoHorizontalOverflow(page);

  await page.goto("/my-tickets");
  await assertNoHorizontalOverflow(page);
  await expect(page.getByTestId("user-profile-mobile-nav")).toBeHidden();
});
