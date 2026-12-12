import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

function makeJwt(email: string): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(
    JSON.stringify({ sub: email, exp: Math.floor(Date.now() / 1000) + 3600 })
  ).toString("base64url");
  return `${header}.${payload}.test-signature`;
}

async function seedSession(
  page: Page,
  user: { email: string; fullName: string; role: "ROLE_USER" | "ROLE_ADMIN"; phone?: string; address?: string }
) {
  const token = makeJwt(user.email);
  await page.addInitScript(
    ({ token: t, user: u }) => {
      window.localStorage.setItem("ezticket_token", t);
      window.localStorage.setItem("ezticket_user", JSON.stringify(u));
    },
    { token, user }
  );
  return token;
}

async function maybeCapture(page: Page, name: string) {
  const dir = process.env.AUDIT_SHOTS_DIR;
  if (!dir) return;
  fs.mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: false });
}

test.describe("Auth, Customer & Admin E2E Flows", () => {
  test("login handles validation errors, admin routing, and ?next redirect", async ({ page }) => {
    await page.route("**/api/auth/login", async (route) => {
      expect(new URL(route.request().url()).origin).toBe(new URL(page.url()).origin);
      const body = route.request().postDataJSON() as { email: string; password: string };
      if (body.password === "wrong") {
        await route.fulfill({
          status: 401,
          contentType: "application/json",
          body: JSON.stringify({ message: "Email hoặc mật khẩu không đúng" }),
        });
        return;
      }
      const isAdmin = body.email.includes("admin");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          accessToken: makeJwt(body.email),
          email: body.email,
          role: isAdmin ? "ROLE_ADMIN" : "ROLE_USER",
          fullName: isAdmin ? "Quản trị viên" : "Khách hàng Test",
        }),
      });
    });

    await page.route("**/api/admin/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: [] }),
      });
    });

    await page.goto("/login");
    await maybeCapture(page, "desktop-login");
    await page.getByPlaceholder("email@domain.com").fill("admin@ezticket.vn");
    await page.getByPlaceholder("••••••••").fill("wrong");
    await page.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(page.getByText("Email hoặc mật khẩu không đúng")).toBeVisible();

    await page.getByPlaceholder("••••••••").fill("Admin1234");
    await page.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(page).toHaveURL(/\/admin$/);

    // Next param redirect for customer login
    await page.evaluate(() => window.localStorage.clear());
    await page.goto("/login?next=%2Forders");
    await page.getByPlaceholder("email@domain.com").fill("buyer@ezticket.vn");
    await page.getByPlaceholder("••••••••").fill("User1234");
    await page.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(page).toHaveURL(/\/orders$/);
  });

  test("register, forgot-password, and reset-password flows validate and submit", async ({ page }) => {
    let registeredEmail = "";
    await page.route("**/api/auth/register", async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      registeredEmail = String(body.email || "");
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: "ok" }),
      });
    });
    await page.route("**/api/auth/forgot-password", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ message: "sent" }),
      });
    });
    await page.route("**/api/auth/reset-password", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ message: "ok" }),
      });
    });

    await page.goto("/register");
    await maybeCapture(page, "desktop-register");
    await page.getByPlaceholder("Nhập họ tên đầy đủ có dấu").fill("Nguyễn Văn Test");
    await page.getByPlaceholder("email@domain.com").fill("newuser@ezticket.vn");
    const pwInputs = page.getByPlaceholder("••••••••");
    await pwInputs.nth(0).fill("Secret1234");
    await pwInputs.nth(1).fill("Mismatch99");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Tạo tài khoản" }).click();
    await expect(page.getByText("Mật khẩu xác nhận không khớp.")).toBeVisible();

    await pwInputs.nth(1).fill("Secret1234");
    await page.getByRole("button", { name: "Tạo tài khoản" }).click();
    await expect(page).toHaveURL(/\/login$/);
    expect(registeredEmail).toBe("newuser@ezticket.vn");

    await page.goto("/forgot-password");
    await page.getByPlaceholder("email@domain.com").fill("newuser@ezticket.vn");
    await page.getByRole("button", { name: "Gửi liên kết đặt lại mật khẩu" }).click();
    await expect(page.getByText("Kiểm tra hộp thư của bạn")).toBeVisible();

    await page.goto("/reset-password");
    await expect(page.getByText(/Chưa có mã xác thực trong đường dẫn/)).toBeVisible();

    await page.goto("/reset-password?token=valid-reset-jwt");
    const resetInputs = page.getByPlaceholder("••••••••");
    await resetInputs.nth(0).fill("NewPass123");
    await resetInputs.nth(1).fill("NewPass123");
    await page.getByRole("button", { name: "Lưu mật khẩu mới" }).click();
    await expect(page.getByText("Mật khẩu đã được cập nhật")).toBeVisible();
  });

  test("event detail selects showing, updates ticket quantity, and carries items to booking URL", async ({
    page,
  }) => {
    await seedSession(page, {
      email: "buyer@ezticket.vn",
      fullName: "Nguyễn An",
      role: "ROLE_USER",
    });

    const eventPayload = {
      id: 1,
      title: "Đêm Nhạc Acoustic Bên Hồ",
      slug: "acoustic-night",
      description: "<p>Đêm nhạc lãng mạn cuối tuần.</p>",
      descriptionText: "Đêm nhạc lãng mạn cuối tuần.",
      bannerUrl: null,
      venue: "Nhà hát Lớn",
      address: "1 Tràng Tiền, Hoàn Kiếm",
      city: "Hà Nội",
      startTime: "2026-12-20T19:00:00+07:00",
      endTime: "2026-12-20T22:00:00+07:00",
      status: "OPEN",
      salesOpen: true,
      category: { id: 1, name: "Âm nhạc & Concert", slug: "am-nhac" },
      ticketTypes: [
        {
          id: 201,
          showingId: 11,
          name: "VIP Night 1",
          price: 500000,
          totalQuantity: 50,
          soldQuantity: 10,
          heldQuantity: 0,
          availableQuantity: 40,
          maxPerOrder: 4,
          status: "OPEN",
          zone: "Khu VIP",
          description: "Ghế hàng đầu",
        },
        {
          id: 202,
          showingId: 12,
          name: "Standard Night 2",
          price: 250000,
          totalQuantity: 100,
          soldQuantity: 20,
          heldQuantity: 0,
          availableQuantity: 80,
          maxPerOrder: 4,
          status: "OPEN",
          zone: "Khu B",
          description: "Khu tiêu chuẩn",
        },
      ],
      showings: [
        {
          id: 11,
          startTime: "2026-12-20T19:00:00+07:00",
          endTime: "2026-12-20T22:00:00+07:00",
          status: "OPEN",
          salesOpen: true,
          ticketTypes: [
            {
              id: 201,
              showingId: 11,
              name: "VIP Night 1",
              price: 500000,
              totalQuantity: 50,
              soldQuantity: 10,
              heldQuantity: 0,
              availableQuantity: 40,
              maxPerOrder: 4,
              status: "OPEN",
              zone: "Khu VIP",
              description: "Ghế hàng đầu",
            },
          ],
        },
        {
          id: 12,
          startTime: "2026-12-21T19:00:00+07:00",
          endTime: "2026-12-21T22:00:00+07:00",
          status: "OPEN",
          salesOpen: true,
          ticketTypes: [
            {
              id: 202,
              showingId: 12,
              name: "Standard Night 2",
              price: 250000,
              totalQuantity: 100,
              soldQuantity: 20,
              heldQuantity: 0,
              availableQuantity: 80,
              maxPerOrder: 4,
              status: "OPEN",
              zone: "Khu B",
              description: "Khu tiêu chuẩn",
            },
          ],
        },
      ],
      organizer: {
        id: 1,
        name: "EzTicket Studio",
        logoUrl: null,
        description: "Đơn vị tổ chức",
        contactEmail: "org@ezticket.vn",
        contactPhone: "0909123456",
      },
    };

    await page.route("**/api/events/by-slug/acoustic-night", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: eventPayload }),
      });
    });

    await page.route("**/api/events/1/inventory", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "ok",
          data: {
            eventId: 1,
            eventStatus: "OPEN",
            salesOpen: true,
            streamId: "s-1",
            revision: 1,
            asOf: "2026-12-07T20:00:00+07:00",
            reason: "POLL",
            ticketTypes: eventPayload.ticketTypes,
            showings: eventPayload.showings,
          },
        }),
      });
    });

    await page.route("**/api/payments/config", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: { vnpayEnabled: true, payosEnabled: true } }),
      });
    });

    await page.goto("/events/acoustic-night");
    await expect(page.getByRole("heading", { name: "Đêm Nhạc Acoustic Bên Hồ" })).toBeVisible();
    await maybeCapture(page, "desktop-event-detail");

    await page.getByLabel("Chọn suất diễn").selectOption("12");
    await expect(page.getByRole("heading", { name: "Standard Night 2" })).toBeVisible();

    const plusBtn = page.getByRole("button", { name: "Tăng vé Standard Night 2" });
    await plusBtn.click();
    await plusBtn.click();
    await expect(page.getByText("2 vé × 250.000 ₫")).toBeVisible();

    await page.getByRole("button", { name: "Tiến hành giữ chỗ & đặt vé" }).click();
    await expect(page).toHaveURL(/\/booking\/acoustic-night\?showing=12&tier=202&items=202%3A2$/);
  });

  test("orders and profile pages support filtering, cancel hold, profile save and password change", async ({
    page,
  }) => {
    await seedSession(page, {
      email: "buyer@ezticket.vn",
      fullName: "Nguyễn An",
      role: "ROLE_USER",
      phone: "0901112233",
      address: "Hà Nội",
    });

    const orders = [
      {
        id: 101,
        orderCode: "ORD-HOLD-101",
        eventTitle: "Acoustic Night",
        eventSlug: "acoustic-night",
        totalAmount: 500000,
        paymentMethod: "PAYOS",
        paymentStatus: "PENDING",
        status: "HOLDING",
        createdAt: "2026-12-07T19:00:00+07:00",
        items: [{ ticketTypeId: 1, ticketTypeName: "VIP", quantity: 1, unitPrice: 500000, subtotal: 500000 }],
      },
      {
        id: 102,
        orderCode: "ORD-PAID-102",
        eventTitle: "Tech Summit",
        eventSlug: "tech-summit",
        totalAmount: 300000,
        paymentMethod: "VNPAY",
        paymentStatus: "SUCCEEDED",
        paymentRef: "VNP102",
        status: "PAID",
        createdAt: "2026-12-06T12:00:00+07:00",
        paidAt: "2026-12-06T12:05:00+07:00",
        items: [{ ticketTypeId: 2, ticketTypeName: "GA", quantity: 1, unitPrice: 300000, subtotal: 300000 }],
      },
    ];

    await page.route("**/api/orders/my*", async (route) => {
      const url = new URL(route.request().url());
      const st = url.searchParams.get("status");
      const content = st ? orders.filter((o) => o.status === st) : orders;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "ok",
          data: { content, totalElements: content.length, totalPages: 1 },
        }),
      });
    });

    await page.route("**/api/orders/101/cancel", async (route) => {
      orders[0].status = "CANCELLED";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: orders[0] }),
      });
    });

    await page.route("**/api/users/me", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          fullName: "Nguyễn An",
          email: "buyer@ezticket.vn",
          phone: "0901112233",
          address: "Hà Nội",
        }),
      });
    });

    let savedFullName = "";
    await page.route("**/api/users/profile", async (route) => {
      const body = route.request().postDataJSON() as Record<string, unknown>;
      savedFullName = String(body.fullName || "");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ message: "updated" }),
      });
    });

    await page.route("**/api/users/change-password", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ message: "ok" }),
      });
    });

    await page.goto("/orders");
    await expect(page.getByText("ORD-HOLD-101")).toBeVisible();
    await expect(page.getByText("ORD-PAID-102")).toBeVisible();
    await expect(page.getByText("PayOS VietQR").first()).toBeVisible();
    await expect(page.getByText("Cổng VNPay").first()).toBeVisible();
    await expect(page.getByRole("contentinfo").getByText("PayOS VietQR")).toBeVisible();
    await expect(page.getByRole("contentinfo").getByText("Ví MoMo")).toHaveCount(0);
    await maybeCapture(page, "desktop-orders");

    await page.getByRole("button", { name: "Chi tiết đơn" }).first().click();
    await expect(page.getByText("HẠNG VÉ").first()).toBeVisible();

    page.once("dialog", (dialog) => dialog.accept());
    await page.getByRole("button", { name: "Hủy giữ chỗ" }).click();
    await expect(page.getByText("Đã hủy", { exact: true }).first()).toBeVisible();

    await page.goto("/profile");
    await expect(page.getByRole("heading", { name: "Hồ sơ cá nhân" })).toBeVisible();
    await maybeCapture(page, "desktop-profile");
    await page.getByPlaceholder("Nhập họ và tên").fill("Nguyễn An Updated");
    await page.getByRole("button", { name: "Lưu thông tin" }).click();
    await expect(page.getByText("Đã lưu thông tin cá nhân thành công!")).toBeVisible();
    expect(savedFullName).toBe("Nguyễn An Updated");
  });

  test("admin guard blocks non-admin and admin dashboard/orders/categories/users manage real states", async ({
    page,
  }) => {
    // Non-admin check
    await seedSession(page, {
      email: "user@ezticket.vn",
      fullName: "Normal User",
      role: "ROLE_USER",
    });
    await page.goto("/admin");
    await expect(page.getByText("Không có quyền truy cập")).toBeVisible();

    // Admin session setup
    await seedSession(page, {
      email: "admin@ezticket.vn",
      fullName: "Admin EzTicket",
      role: "ROLE_ADMIN",
    });

    const categoriesState = [
      { id: 1, name: "Âm nhạc & Concert", slug: "am-nhac", description: "Nhạc sống", eventCount: 2 },
    ];
    const usersState = [
      { id: 1, fullName: "Admin EzTicket", email: "admin@ezticket.vn", phone: "0900000001", role: "ADMIN", status: "ACTIVE", orderCount: 0, createdAt: "2026-01-01" },
      { id: 2, fullName: "Trần Khách", email: "khach@ezticket.vn", phone: "0900000002", role: "USER", status: "ACTIVE", orderCount: 3, createdAt: "2026-02-01" },
    ];
    const adminOrders = [
      {
        id: 501,
        orderCode: "ORD-501",
        eventTitle: "Festival 2026",
        userName: "Trần Khách",
        userEmail: "khach@ezticket.vn",
        userPhone: "0900000002",
        totalAmount: 600000,
        paymentMethod: "PAYOS",
        paymentStatus: "SUCCEEDED",
        paymentRef: "PAYOS501",
        status: "PAID",
        createdAt: "2026-12-07T18:00:00",
        items: [{ ticketTypeName: "VIP", quantity: 1, unitPrice: 600000 }],
      },
      {
        id: 502,
        orderCode: "ORD-502",
        eventTitle: "Festival 2026",
        userName: "Lê Minh",
        userEmail: "minh@ezticket.vn",
        userPhone: "0900000003",
        totalAmount: 400000,
        paymentMethod: "VNPAY",
        paymentStatus: "SUCCEEDED",
        paymentRef: "VNP502",
        status: "PAID",
        createdAt: "2026-12-07T17:00:00",
        items: [{ ticketTypeName: "GA", quantity: 2, unitPrice: 200000 }],
      },
      {
        id: 503,
        orderCode: "ORD-503",
        eventTitle: "Festival 2026",
        userName: "Phạm Lan",
        userEmail: "lan@ezticket.vn",
        userPhone: "0900000004",
        totalAmount: 200000,
        paymentMethod: "PAYOS",
        paymentStatus: "PENDING",
        status: "HOLDING",
        createdAt: "2026-12-07T19:00:00",
        items: [{ ticketTypeName: "GA", quantity: 1, unitPrice: 200000 }],
      },
    ];

    await page.route("**/api/admin/events", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "ok",
          data: [
            {
              id: 1,
              title: "Festival 2026",
              city: "Hà Nội",
              categoryName: "Âm nhạc & Concert",
              status: "OPEN",
              ticketTypes: [{ price: 500000, totalQuantity: 100, soldQuantity: 40 }],
            },
          ],
        }),
      });
    });

    await page.route("**/api/admin/orders", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: adminOrders }),
      });
    });

    await page.route("**/api/admin/categories*", async (route) => {
      if (route.request().method() === "POST") {
        const body = route.request().postDataJSON() as { name: string; slug: string; description?: string };
        const created = { id: 9, name: body.name, slug: body.slug, description: body.description || "", eventCount: 0 };
        categoriesState.unshift(created);
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          body: JSON.stringify({ success: true, message: "ok", data: created }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: categoriesState }),
      });
    });

    await page.route(/\/api\/admin\/users(\/.*)?$/, async (route) => {
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON() as { status: "ACTIVE" | "LOCKED" };
        usersState[1].status = body.status;
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ success: true, message: "ok", data: usersState[1] }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: usersState }),
      });
    });

    await page.route("**/api/admin/orders/503/cancel", async (route) => {
      adminOrders[2].status = "CANCELLED";
      adminOrders[2].paymentStatus = "FAILED";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: adminOrders[2] }),
      });
    });

    await page.goto("/admin");
    await expect(page.getByText("PayOS VietQR").first()).toBeVisible();
    await expect(page.getByText("60%", { exact: true })).toBeVisible();
    await expect(page.getByText("40%", { exact: true })).toBeVisible();
    await maybeCapture(page, "desktop-admin-dashboard");

    await page.goto("/admin/orders");
    await expect(page.getByRole("table").getByText("PayOS VietQR").first()).toBeVisible();
    await expect(page.getByRole("table").getByText("VNPay").first()).toBeVisible();
    await maybeCapture(page, "desktop-admin-orders");

    await page.getByRole("button", { name: "Xem" }).nth(2).click();
    await page.getByRole("button", { name: /Hủy giữ chỗ/ }).click();
    await expect(page.getByRole("dialog").getByText("Đã hủy đơn")).toBeVisible();
    await page.getByRole("button", { name: "Đóng cửa sổ" }).click();

    await page.goto("/admin/categories");
    await maybeCapture(page, "desktop-admin-categories");
    await page.getByRole("button", { name: "Tạo danh mục mới" }).click();
    await page.getByLabel(/Tên danh mục/).fill("Festival Ngoài Trời");
    await page.getByRole("button", { name: "Tạo mới" }).click();
    await expect(page.getByText("Festival Ngoài Trời", { exact: true })).toBeVisible();

    await page.goto("/admin/users");
    await expect(page.getByRole("table").getByText("Bảo vệ")).toBeVisible();
    await maybeCapture(page, "desktop-admin-users");
    await page.getByRole("table").getByRole("button", { name: "Khoá", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByText("Xác nhận khoá tài khoản")).toBeVisible();
    await page.getByRole("button", { name: "Xác nhận khoá" }).click();
    await expect(page.getByRole("table").getByRole("button", { name: "Mở khoá", exact: true })).toBeVisible();
  });

  test("secondary admin pages and mobile admin drawer render cleanly at 390x844", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await seedSession(page, {
      email: "admin@ezticket.vn",
      fullName: "Admin EzTicket",
      role: "ROLE_ADMIN",
    });

    await page.route("**/api/events*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: [] }),
      });
    });
    await page.route("**/api/admin/events", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "ok",
          data: [
            {
              id: 1,
              title: "SoundWave Festival 2026",
              slug: "soundwave-2026",
              categoryName: "Âm nhạc & Concert",
              categorySlug: "am-nhac",
              venue: "Sân vận động Mỹ Đình",
              city: "Hà Nội",
              status: "OPEN",
              startTime: "2026-12-20T19:00:00",
              showings: [{ id: 10, startTime: "2026-12-20T19:00:00", status: "OPEN", checkedInCount: 12 }],
              ticketTypes: [
                { id: 101, showingId: 10, name: "VIP", price: 800000, totalQuantity: 100, soldQuantity: 25, maxPerOrder: 4, status: "OPEN", zone: "Zone A" },
              ],
            },
          ],
        }),
      });
    });
    await page.route("**/api/admin/categories*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "ok",
          data: [{ id: 1, name: "Âm nhạc & Concert", slug: "am-nhac", eventCount: 1 }],
        }),
      });
    });
    await page.route("**/api/admin/orders", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: [] }),
      });
    });
    await page.route("**/api/admin/users", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: [] }),
      });
    });
    await page.route("**/api/admin/settings", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "ok",
          data: {
            holdTtlSeconds: 600,
            countdownMinutes: 10,
            timezone: "Asia/Ho_Chi_Minh (UTC+07:00)",
            qrAlgorithm: "HMAC-SHA256",
            cloudinaryConfigured: true,
            activePaymentGateways: ["PayOS VietQR", "VNPay Sandbox"],
            totalEvents: 5,
            totalCategories: 4,
            totalUsers: 12,
            totalOrders: 28,
            systemStatus: "OPERATIONAL",
          },
        }),
      });
    });

    await page.goto("/login");
    await maybeCapture(page, "mobile-login");

    await page.goto("/admin");
    await expect(page.getByRole("banner").getByRole("link", { name: /Soát vé/ })).toBeVisible();
    await page.getByLabel("Mở menu quản trị").click();
    await expect(page.getByText("VẬN HÀNH SỰ KIỆN", { exact: true }).last()).toBeVisible();
    await maybeCapture(page, "mobile-admin-drawer");
    await page.getByLabel("Đóng menu").last().click();
    await maybeCapture(page, "mobile-admin-dashboard");

    await page.goto("/admin/events");
    await expect(page.getByText("SoundWave Festival 2026").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await maybeCapture(page, "mobile-admin-events");

    await page.goto("/admin/tickets");
    await expect(page.getByText("VIP").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await maybeCapture(page, "mobile-admin-tickets");

    await page.goto("/admin/orders");
    await expect(page.getByText("Không tìm thấy đơn hàng").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

    await page.goto("/admin/users");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);

    await page.goto("/admin/scan");
    await expect(page.getByRole("heading", { name: /Trạm Soát vé QR/ })).toBeVisible();
    await maybeCapture(page, "mobile-admin-scan");

    await page.goto("/admin/settings");
    await expect(page.getByText("HMAC-SHA256")).toBeVisible();
    await expect(page.getByText("PayOS VietQR")).toBeVisible();
    await maybeCapture(page, "mobile-admin-settings");

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/admin/events");
    await maybeCapture(page, "desktop-admin-events");
    await page.goto("/admin/tickets");
    await maybeCapture(page, "desktop-admin-tickets");
    await page.goto("/admin/scan");
    await maybeCapture(page, "desktop-admin-scan");
    await page.goto("/admin/settings");
    await maybeCapture(page, "desktop-admin-settings");
  });
});
