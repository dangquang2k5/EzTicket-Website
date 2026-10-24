import { expect, test, type BrowserContext } from "@playwright/test";
import type { AdminDashboard, AdminEventOption } from "../../src/types/admin";

const options: AdminEventOption[] = [
  { id: 1, title: "Đêm nhạc dưới tán cây", slug: "dem-nhac", status: "OPEN", bannerUrl: null,
    venue: "Nhà hát Thành phố", city: "Hồ Chí Minh", organizerName: "Nhà hát Xanh", showings: [
      { id: 11, startTime: "2099-12-01T19:00:00+07:00", endTime: "2099-12-01T22:00:00+07:00", status: "OPEN", ticketTypes: [
        { id: 101, name: "Hạng A", price: 300000, totalQuantity: 100, soldQuantity: 20, heldQuantity: 2, availableQuantity: 78, maxPerOrder: 4, status: "OPEN" }] },
      { id: 12, startTime: "2099-12-02T19:00:00+07:00", endTime: "2099-12-02T22:00:00+07:00", status: "OPEN", ticketTypes: [
        { id: 102, name: "Hạng A", price: 300000, totalQuantity: 50, soldQuantity: 10, heldQuantity: 0, availableQuantity: 40, maxPerOrder: 4, status: "OPEN" }] }] },
  { id: 2, title: "Triển lãm ký ức", slug: "trien-lam", status: "OPEN", bannerUrl: null,
    venue: "Không gian Nghệ thuật", city: "Hà Nội", organizerName: "Studio Ký Ức", showings: [
      { id: 21, startTime: "2099-12-03T09:00:00+07:00", endTime: "2099-12-03T18:00:00+07:00", status: "OPEN", ticketTypes: [
        { id: 201, name: "Tiêu chuẩn", price: 300000, totalQuantity: 50, soldQuantity: 5, heldQuantity: 0, availableQuantity: 45, maxPerOrder: 4, status: "OPEN" }] }] },
];

function dashboard(query: URLSearchParams): AdminDashboard {
  const selected = options.filter(event => !query.has("eventId") || event.id === Number(query.get("eventId")));
  const events = selected.map(event => {
    const showings = event.showings.filter(showing => !query.has("showingId") || showing.id === Number(query.get("showingId")));
    const tiers = showings.flatMap(showing => showing.ticketTypes);
    const totalCapacity = tiers.reduce((sum, tier) => sum + tier.totalQuantity, 0);
    const ticketsSold = tiers.reduce((sum, tier) => sum + tier.soldQuantity, 0);
    return { eventId: event.id, title: event.title, slug: event.slug, bannerUrl: event.bannerUrl, venue: event.venue, city: event.city,
      status: event.status, revenue: showings.length * 600000, paidOrders: showings.length, ticketsSold, totalCapacity,
      occupancyRate: totalCapacity ? ticketsSold / totalCapacity * 100 : 0, issuedTickets: showings.length * 2,
      checkedInTickets: showings.length, showingCount: showings.length };
  });
  const totalCapacity = events.reduce((sum, event) => sum + event.totalCapacity, 0);
  const ticketsSold = events.reduce((sum, event) => sum + event.ticketsSold, 0);
  const totalRevenue = events.reduce((sum, event) => sum + event.revenue, 0);
  return { generatedAt: "2026-10-24T12:00:00+07:00", from: query.get("from") || "2026-10-01", to: query.get("to") || "2026-10-24",
    summary: { totalRevenue, paidOrders: events.reduce((sum, event) => sum + event.paidOrders, 0), ticketsSold, totalCapacity,
      occupancyRate: totalCapacity ? ticketsSold / totalCapacity * 100 : 0, issuedTickets: events.reduce((sum, event) => sum + event.issuedTickets, 0),
      checkedInTickets: events.reduce((sum, event) => sum + event.checkedInTickets, 0), reviewRequiredOrders: 1 },
    dailyRevenue: [{ date: query.get("from") || "2026-10-01", revenue: totalRevenue / 2, paidOrders: 1, tickets: 2 },
      { date: query.get("to") || "2026-10-24", revenue: totalRevenue / 2, paidOrders: 2, tickets: 4 }], events, eventOptions: options };
}

async function adminBackend(context: BrowserContext, role = "ADMIN") {
  const state = { dashboardQueries: [] as URLSearchParams[], exports: [] as URLSearchParams[], failDashboard: false, failExport: false };
  await context.addInitScript(role => {
    localStorage.setItem("ezticket_token", "admin-browser-token");
    localStorage.setItem("ezticket_user", JSON.stringify({ email: "admin@example.test", fullName: "Nguyễn An", role }));
  }, role);
  await context.route("http://localhost:8080/**", async route => {
    const request = route.request(), url = new URL(request.url());
    const headers = { "access-control-allow-origin": request.headers().origin ?? "http://localhost:3100",
      "access-control-allow-credentials": "true", "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "authorization,content-type" };
    if (request.method() === "OPTIONS") { await route.fulfill({ status: 204, headers }); return; }
    if (url.pathname === "/api/v1/admin/dashboard") {
      state.dashboardQueries.push(url.searchParams);
      if (state.failDashboard) { await route.fulfill({ status: 403, headers, json: { success: false, message: "Không có quyền xem báo cáo." } }); return; }
      await route.fulfill({ headers, json: { success: true, data: dashboard(url.searchParams) } }); return;
    }
    if (url.pathname === "/api/v1/admin/attendees/export") {
      state.exports.push(url.searchParams);
      if (state.failExport) { await route.fulfill({ status: 403, headers, json: { success: false, message: "Không có quyền xuất danh sách." } }); return; }
      await route.fulfill({ headers: { ...headers, "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
        body: Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x00]) }); return;
    }
    if (url.pathname === "/api/v1/admin/attendees") {
      const number = Number(url.searchParams.get("page") || "0"), size = Number(url.searchParams.get("size") || "20");
      const content = Array.from({ length: Math.max(0, Math.min(size, 21 - number * size)) }, (_, offset) => {
        const index = number * size + offset + 1;
        return { ticketCode: "ADMIN-TICKET-" + index, holderName: "Khách " + index, buyerName: "Nguyễn An", buyerEmail: "buyer@example.test",
          buyerPhone: "0900000000", eventId: 1, eventTitle: options[0].title, showingId: 11, showingStartTime: options[0].showings[0].startTime,
          ticketTypeName: "Hạng A", orderCode: "ORDER-" + index, unitPrice: 300000, status: index === 1 ? "USED" : "VALID",
          checkedInAt: index === 1 ? "2099-12-01T18:30:00+07:00" : null, paidAt: "2026-10-24T12:00:00+07:00" };
      });
      await route.fulfill({ headers, json: { success: true, data: { content, totalElements: 21, totalPages: 2, number, size } } }); return;
    }
    if (url.pathname === "/api/v1/admin/orders") {
      await route.fulfill({ headers, json: { success: true, data: { content: [{ id: 1, orderCode: "EZT-001", customerName: "Nguyễn An", customerEmail: "buyer@example.test",
        eventId: 1, eventTitle: options[0].title, showingId: 11, showingStartTime: options[0].showings[0].startTime, status: "PAID", paymentStatus: "SUCCEEDED", paymentMethod: "VNPAY",
        totalAmount: 600000, quantity: 2, issuedTickets: 2, createdAt: "2026-10-24T11:50:00+07:00", paidAt: "2026-10-24T12:00:00+07:00", holdExpiresAt: "2026-10-24T12:10:00+07:00" }],
        totalElements: 1, totalPages: 1, number: 0, size: 15 } } }); return;
    }
    await route.fulfill({ status: 404, headers, json: { success: false, message: "Not found" } });
  });
  return state;
}

test("admin dashboard filters real report fields and exports every attendee in the chosen showing", async ({ page, context }) => {
  const state = await adminBackend(context);
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Mỗi sự kiện, một góc nhìn rõ ràng." })).toBeVisible();
  await expect(page.getByRole("group", { name: "Biểu đồ doanh thu theo ngày" })).toBeVisible();
  await page.getByLabel("Lọc theo sự kiện", { exact: true }).selectOption("1");
  await page.getByLabel("Lọc theo suất diễn", { exact: true }).selectOption("11");
  await expect.poll(() => state.dashboardQueries.at(-1)?.get("showingId")).toBe("11");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Xuất Excel", exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe("ezticket-danh-sach-khach.xlsx");
  expect(state.exports.at(-1)?.get("eventId")).toBe("1");
  expect(state.exports.at(-1)?.get("showingId")).toBe("11");
  expect(state.exports.at(-1)?.has("from")).toBe(false);
  expect(state.exports.at(-1)?.has("page")).toBe(false);
});

test("attendee pagination goes beyond the first twenty rows and export keeps the full filter", async ({ page, context }) => {
  const state = await adminBackend(context);
  await page.goto("/admin/attendees?eventId=1");
  await expect(page.getByText("Khách 1", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Trang sau", exact: true }).click();
  await expect(page.getByText("Khách 21", { exact: true })).toBeVisible();
  await expect(page.getByText("Khách 1", { exact: true })).toHaveCount(0);
  const downloadEvent = page.waitForEvent("download");
  await page.getByRole("button", { name: "Xuất Excel", exact: true }).click();
  await downloadEvent;
  expect(state.exports.at(-1)?.get("eventId")).toBe("1");
  expect(state.exports.at(-1)?.has("page")).toBe(false);
});

test("admin errors offer a retry and a failed Excel request never downloads a fake file", async ({ page, context }) => {
  const state = await adminBackend(context);
  state.failDashboard = true;
  await page.goto("/admin");
  await expect(page.locator("main#admin-main [role='alert']")).toContainText("Không có quyền xem báo cáo.");
  state.failDashboard = false;
  await page.getByRole("button", { name: "Thử lại", exact: true }).click();
  await expect(page.getByRole("group", { name: "Biểu đồ doanh thu theo ngày" })).toBeVisible();
  state.failExport = true;
  let downloaded = false;
  page.on("download", () => { downloaded = true; });
  await page.getByRole("button", { name: "Xuất Excel", exact: true }).click();
  await expect(page.locator("main#admin-main [role='alert']")).toContainText("Không có quyền xuất danh sách.");
  expect(downloaded).toBe(false);
});

test("admin mobile menu navigates and report tables stay within the viewport", async ({ page, context }) => {
  await adminBackend(context);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin");
  await expect(page.getByRole("group", { name: "Biểu đồ doanh thu theo ngày" })).toBeVisible();
  const pageScrollsHorizontally = await page.evaluate(() => { window.scrollTo(800, 0); return window.scrollX > 0; });
  expect(pageScrollsHorizontally).toBe(false);
  const tableScroller = page.locator("main#admin-main .overflow-x-auto").last();
  expect(await tableScroller.evaluate(element => element.scrollWidth > element.clientWidth)).toBe(true);
  await page.getByRole("button", { name: "Mở menu quản trị", exact: true }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Khách tham dự", exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/attendees$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Khách 1", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => { window.scrollTo(800, 0); return window.scrollX === 0; })).toBe(true);
});

test("a normal user cannot load the administrator report UI", async ({ page, context }) => {
  const state = await adminBackend(context, "USER");
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "Khu vực dành cho quản trị viên" })).toBeVisible();
  expect(state.dashboardQueries).toHaveLength(0);
  await expect(page.getByRole("button", { name: "Xuất Excel", exact: true })).toHaveCount(0);
});
