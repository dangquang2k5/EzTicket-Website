import { expect, test, type Page } from "@playwright/test";

function revenueCard(page: Page) {
  return page.locator('[data-slot="card"]').filter({ hasText: "Tổng doanh thu bán vé" });
}

const an = { fullName: "An", email: "an@example.test", phone: "0900000001" };

function order(id: number, amount: number, quantity = 1) {
  return { id, orderCode: "D" + id, userName: id === 1 ? "An" : "Bình",
    userEmail: id === 1 ? an.email : "binh@example.test", eventTitle: "E" + id,
    createdAt: "2027-01-10T" + (id === 1 ? "09" : "10") + ":00:00", paidAt: "2027-01-10T11:00:00",
    status: "PAID", paymentStatus: "SUCCEEDED", paymentMethod: amount ? "VNPAY" : "FREE",
    totalAmount: amount, items: [{ ticketTypeId: id, ticketTypeName: "A", quantity, unitPrice: amount / quantity }] };
}

function event(id: number, soldQuantity: number, totalQuantity: number, price = 100000) {
  const ticketTypes = [{ id, price, soldQuantity, totalQuantity }];
  return { id, title: "E" + id, status: "OPEN", ticketTypes, showings: [{ id, status: "OPEN", ticketTypes }] };
}

async function fixture(page: Page, role: "USER" | "ADMIN" | "guest", orders = [order(2, 200000), order(1, 100000)],
  events = [event(1, 1, 10), event(2, 1, 10)]) {
  const requests: string[] = [];
  if (role !== "guest") await page.addInitScript(user => {
    localStorage.setItem("ezticket_token", "test-only");
    localStorage.setItem("ezticket_user", JSON.stringify(user));
  }, { ...an, role });
  await page.route(url => url.origin === "http://localhost:8080" || url.pathname.startsWith("/api/auth/"), async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const headers = { "access-control-allow-origin": request.headers().origin ?? "http://localhost:3100",
      "access-control-allow-credentials": "true", "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
      "access-control-allow-headers": "authorization,content-type" };
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    requests.push(path);
    if (path === "/api/users/me" || path === "/api/users/profile") return route.fulfill({ headers, json: { ...an, role } });
    const data = path === "/api/admin/orders" ? orders : path === "/api/admin/events" ? events : [];
    await route.fulfill({ headers, json: { success: true, data } });
  });
  return requests;
}

for (const missingEmail of [false, true]) {
  test(missingEmail ? "UT-006 email is required" : "UT-005 passwords must match", async ({ page }) => {
    const requests = await fixture(page, "guest");
    await page.goto("/register");
    await page.getByPlaceholder(/Nhập họ tên/).fill("An");
    const email = page.locator('form input[type="email"]');
    if (!missingEmail) await email.fill(an.email);
    const passwords = page.locator('form input[type="password"]');
    await passwords.first().fill("Abcd123!");
    await passwords.last().fill(missingEmail ? "Abcd123!" : "Abcd124!");
    await page.getByRole("checkbox").check();
    await page.locator('form button[type="submit"]').click();
    if (missingEmail) {
      await expect(email).toBeFocused();
      expect(await email.evaluate((input: HTMLInputElement) => input.validity.valueMissing)).toBe(true);
    } else {
      await expect(page.getByText("Mật khẩu xác nhận không khớp.")).toBeVisible();
    }
    expect(requests).not.toContain("/api/auth/register");
  });
}

test("UT-012 regular buyer cannot load admin orders", async ({ page }) => {
  const requests = await fixture(page, "USER");
  await page.goto("/admin/orders");
  await expect(page.getByText("Không có quyền truy cập")).toBeVisible();
  expect(requests).not.toContain("/api/admin/orders");
});

test("UT-015 profile email cannot be edited or submitted", async ({ page }) => {
  await fixture(page, "USER");
  await page.goto("/profile");
  const email = page.locator('form input[type="email"]');
  await expect(email).toHaveValue(an.email);
  await expect(email).toBeDisabled();
  await email.evaluate((input: HTMLInputElement) => {
    input.value = "b@example.test";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await page.getByPlaceholder("Nhập họ và tên").fill("An Lê");
  const saving = page.waitForRequest(req => req.url().endsWith("/api/users/profile") && req.method() === "PUT");
  await page.getByRole("button", { name: "Lưu thông tin" }).click();
  const payload = (await saving).postDataJSON();
  expect(payload.fullName).toBe("An Lê");
  expect(payload).not.toHaveProperty("email");
});

test("UT-061 order list retains server order, most recent first", async ({ page }) => {
  const requests = await fixture(page, "ADMIN");
  await page.goto("/admin/orders");
  await expect(page.locator("tbody tr")).toHaveText([/D2.*Bình/, /D1.*An/]);
  expect(requests).toContain("/api/admin/orders");
});

for (const [id, keyword, code, customer] of [["062", "D1", "D1", "An"], ["063", "Bình", "D2", "Bình"], ["064", "D9", "", ""]]) {
  test("UT-" + id + " search orders by " + keyword, async ({ page }) => {
    await fixture(page, "ADMIN");
    await page.goto("/admin/orders");
    const rows = page.locator("tbody tr");
    await expect(rows).toHaveCount(2);
    await page.getByPlaceholder(/Tìm theo mã đơn/).fill(keyword);
    await expect(rows).toHaveCount(1);
    if (code) {
      await expect(rows).toContainText(code);
      await expect(rows).toContainText(customer);
    } else {
      await expect(rows).toContainText("Không tìm thấy đơn hàng");
      await expect(page.getByText("0 đơn hàng phù hợp")).toBeVisible();
    }
  });
}

test("UT-067 paid lines only, excluding pending and review orders", async ({ page }) => {
  await fixture(page, "ADMIN", [order(1, 200000), order(2, 300000),
    { ...order(3, 100000), status: "HOLDING", paymentStatus: "PENDING" },
    { ...order(4, 50000), paymentStatus: "REVIEW_REQUIRED" }]);
  await page.goto("/admin");
  await expect(revenueCard(page).getByText("500.000 ₫", { exact: true })).toBeVisible();
  await expect(page.getByText("2 đơn thanh toán thành công")).toBeVisible();
});

test("UT-068 free tickets count without adding revenue", async ({ page }) => {
  await fixture(page, "ADMIN", [order(1, 200000, 2), order(2, 0)], [event(1, 2, 10), event(2, 1, 10, 0)]);
  await page.goto("/admin");
  await expect(page.getByText("3 / 20", { exact: true })).toBeVisible();
  await expect(revenueCard(page).getByText("200.000 ₫", { exact: true })).toBeVisible();
});

test("UT-069 cancelled showings and empty capacity", async ({ page }) => {
  const first = event(1, 20, 80);
  const cancelled = { ...event(3, 10, 20).showings[0], status: "CANCELLED" };
  first.showings.push(cancelled);
  first.ticketTypes = [...first.ticketTypes, ...cancelled.ticketTypes];
  await fixture(page, "ADMIN", [order(1, 2000000, 20)], [first, event(2, 0, 0)]);
  await page.goto("/admin");
  const rows = page.getByTestId("event-performance");
  await expect(rows.first()).toContainText("20/80");
  await expect(rows.first()).toContainText("25% lấp đầy");
  await page.getByLabel("Lọc hiệu suất theo sự kiện").selectOption("2");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("E2");
  await expect(rows).toContainText("0% lấp đầy");
});

test("UT-070 filter uses date paid in Vietnam", async ({ page }) => {
  await fixture(page, "ADMIN", [
    { ...order(1, 100000), createdAt: "2027-01-09T23:59:00", paidAt: "2027-01-09T17:05:00Z" },
    { ...order(2, 200000), paidAt: "2027-01-11T00:05:00" },
  ]);
  await page.goto("/admin");
  await expect(revenueCard(page).getByText("300.000 ₫", { exact: true })).toBeVisible();
  await page.getByLabel(/Ngày thanh toán/).fill("2027-01-10");
  await expect(page.getByText("1 đơn thanh toán thành công")).toBeVisible();
  await expect(revenueCard(page).getByText("100.000 ₫", { exact: true })).toBeVisible();
  await expect(page.getByText("300.000 ₫", { exact: true })).toHaveCount(0);
});

test("UT-071 rank by historical line prices", async ({ page }) => {
  await fixture(page, "ADMIN", [order(1, 200000, 2), order(2, 400000)],
    [event(1, 2, 10, 300000), event(2, 1, 10, 400000)]);
  await page.goto("/admin");
  const rows = page.getByTestId("event-performance");
  await expect(rows.first()).toContainText("E2");
  await expect(rows.first()).toContainText("400.000 ₫");
  await expect(rows.last()).toContainText("E1");
  await expect(rows.last()).toContainText("200.000 ₫");
});

test("UT-072 xuất toàn bộ suất đã lọc từ trang thứ hai", async ({ page }) => {
  await fixture(page, "ADMIN");
  let exported = "";
  await page.route(url => url.pathname.startsWith("/api/admin/attendees") || url.pathname === "/api/admin/reports/dashboard", async route => {
    const req = route.request();
    const url = new URL(req.url());
    const headers = { "access-control-allow-origin": req.headers().origin, "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,OPTIONS", "access-control-allow-headers": "authorization,content-type" };
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (url.pathname.endsWith("/export")) {
      exported = url.search;
      return route.fulfill({ headers, contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", body: "mock" });
    }
    const startTime = "2027-01-10T19:00:00+07:00";
    const number = Number(url.searchParams.get("page"));
    const data = url.pathname.endsWith("/dashboard")
      ? { eventOptions: [{ id: 7, title: "E1", showings: [{ id: 11, startTime }] }] }
      : { totalPages: 2, totalElements: 21, content: [{ id: number + 1, ticketCode: number ? "V21" : "V1",
          holderName: "An", eventTitle: "E1", showingStartTime: startTime, ticketTypeName: "VIP" }] };
    await route.fulfill({ headers, json: { success: true, data } });
  });
  await page.goto("/admin/attendees");
  await page.getByRole("combobox", { name: "Sự kiện" }).selectOption("7");
  await page.getByRole("combobox", { name: "Suất diễn" }).selectOption("11");
  await page.getByRole("button", { name: "Sau", exact: true }).click();
  await expect(page.getByText("V21")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Xuất Excel" }).click();
  expect((await download).suggestedFilename()).toBe("ezticket-attendees.xlsx");
  expect(exported).toBe("?eventId=7&showingId=11");
});
