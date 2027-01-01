import { test, expect, type BrowserContext, type WebSocketRoute } from "@playwright/test";
import type { InventorySnapshot } from "../../src/types/events";

const tier = { id: 1, showingId: 11, color: "#ef4444", zone: "A", description: "", name: "VIP", price: 100000, totalQuantity: 5, soldQuantity: 0,
  heldQuantity: 0, availableQuantity: 5, maxPerOrder: 4, status: "OPEN" as const };
const fixtureEvent = {
  id: 1, title: "Realtime Test Event", slug: "realtime-test", description: "Live inventory",
  bannerUrl: "/event-placeholder.svg", venue: "Hà Nội", city: "Hà Nội",
  startTime: "2099-12-01T19:00:00+07:00", endTime: "2099-12-01T22:00:00+07:00",
  status: "OPEN", salesOpen: true, category: { id: 1, name: "Âm nhạc", slug: "music" },
};
const showing = { id: 11, startTime: fixtureEvent.startTime, endTime: fixtureEvent.endTime,
  status: "OPEN" as const, salesOpen: true, ticketTypes: [{ ...tier }] };

async function backend(context: BrowserContext, multiple = false, revision = 1) {
  const second = { ...showing, id: 12, startTime: "2099-12-02T19:00:00+07:00", endTime: "2099-12-02T22:00:00+07:00",
    ticketTypes: [{ ...tier, id: 2, showingId: 12, price: 200000, totalQuantity: 9, availableQuantity: 9, color: "#3366ff" }] };
  const allShowings = multiple ? [showing, second] : [showing];
  let current: InventorySnapshot = { eventId: 1, eventStatus: "OPEN", salesOpen: true,
    streamId: "test-stream", revision, asOf: new Date().toISOString(), reason: "SNAPSHOT",
    ticketTypes: allShowings.flatMap(s => s.ticketTypes), showings: allShowings };
  const sockets: Array<{ socket: WebSocketRoute; subscription: string; closed: boolean }> = [];
  const holds: unknown[] = [];
  let paid = false;
  let orderTotal = 0;
  const send = (payload: InventorySnapshot) => {
    for (const connection of sockets.filter(item => !item.closed && item.subscription)) {
      const body = JSON.stringify(payload);
      const frame = "MESSAGE\nsubscription:" + connection.subscription
        + "\nmessage-id:" + payload.revision + "\ndestination:/topic/events/1\ncontent-type:application/json\n\n" + body + "\0";
      connection.socket.send("a" + JSON.stringify([frame]));
    }
  };
  const change = (available: number, held: number, sold = 0, reason = "HOLD_CREATED", showingId = 11) => {
    current = { ...current, revision: current.revision + 1, asOf: new Date().toISOString(), reason,
      ticketTypes: current.ticketTypes.map(t => t.showingId !== showingId ? t : { ...t,
        availableQuantity: available, heldQuantity: held, soldQuantity: sold, status: available === 0 ? "SOLD_OUT" : "OPEN" }) };
    current.showings = current.showings.map(s => ({ ...s, ticketTypes: current.ticketTypes.filter(t => t.showingId === s.id) }));
    send(current);
  };
  await context.addInitScript(() => {
    localStorage.setItem("ezticket_token", "browser-test-token");
    localStorage.setItem("ezticket_user", JSON.stringify({ email: "buyer@example.test", fullName: "Buyer", role: "USER" }));
  });
  await context.route("http://localhost:8080/**", async route => {
    const path = new URL(route.request().url()).pathname;
    const headers = {
      "access-control-allow-origin": route.request().headers()["origin"] ?? "http://localhost:3000",
      "access-control-allow-credentials": "true",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "authorization,content-type",
    };
    if (route.request().method() === "OPTIONS") { await route.fulfill({ status: 204, headers }); return; }
    let data: unknown;
    if (path === "/ws-ezticket/info") {
      await route.fulfill({ json: { websocket: true, cookie_needed: false, origins: ["*:*"], entropy: 1 }, headers });
      return;
    } else if (path === "/api/events") {
      data = [{ ...fixtureEvent, ticketTypes: current.ticketTypes, showings: current.showings }];
    } else if (path === "/api/events/by-slug/realtime-test") {
      data = { ...fixtureEvent, ticketTypes: current.ticketTypes, showings: current.showings,
        address: "10 Tràng Tiền, Hà Nội", description: "<p>Nội dung <strong>nhạc kịch</strong></p>",
        organizer: { id: 21, name: "Nhà hát Việt", logoUrl: "/event-placeholder.svg", description: "<p>Giới thiệu nhà hát</p>",
          contactEmail: "contact@example.test", contactPhone: "0123456789" } };
    } else if (path === "/api/events/1/inventory") {
      data = current;
    } else if (path === "/api/bookings/hold") {
      const request = route.request().postDataJSON() as { items: Array<{ ticketTypeId: number; quantity: number }> };
      holds.push(request);
      const quantity = request.items.reduce((sum, item) => sum + item.quantity, 0);
      const selected = current.ticketTypes.find(t => t.id === request.items[0].ticketTypeId)!;
      orderTotal = quantity * selected.price;
      change(selected.totalQuantity - quantity, quantity, 0, "HOLD_CREATED", selected.showingId);
      data = { orderId: 17, orderCode: "ORD-BROWSER-TEST", totalAmount: orderTotal,
        serverTime: new Date().toISOString(), expiresAt: new Date(Date.now() + 600000).toISOString() };
    } else if (path === "/api/payments/orders/17") {
      data = { orderStatus: paid ? "PAID" : "HOLDING", paymentStatus: paid ? "SUCCEEDED" : null,
        totalAmount: orderTotal, message: "" };
    } else {
      await route.fulfill({ status: 404, json: { message: "Unexpected endpoint " + path }, headers });
      return;
    }
    await route.fulfill({ json: { success: true, data }, headers,
      status: path === "/api/bookings/hold" ? 201 : 200 });
  });
  await context.routeWebSocket(/\/ws-ezticket\/.*\/websocket/, socket => {
    const connection = { socket, subscription: "", closed: false };
    sockets.push(connection);
    socket.onMessage(message => {
      const frames = JSON.parse(String(message)) as string[];
      for (const frame of frames) {
        if (frame.startsWith("CONNECT") || frame.startsWith("STOMP")) {
          socket.send("a" + JSON.stringify(["CONNECTED\nversion:1.2\nheart-beat:0,0\n\n\0"]));
        } else if (frame.startsWith("SUBSCRIBE")) {
          const id = /\nid:([^\n]+)/.exec(frame)?.[1] ?? "";
          if (frame.includes("destination:/topic/")) connection.subscription = id;
          else socket.send("a" + JSON.stringify(["MESSAGE\nsubscription:" + id
            + "\nmessage-id:initial\ncontent-type:application/json\n\n" + JSON.stringify(current) + "\0"]));
        } else if (frame.startsWith("DISCONNECT")) {
          connection.closed = true;
          socket.close();
        }
      }
    });
    socket.onClose(() => { connection.closed = true; });
    socket.send("o");
  });
  return {
    change, send, holds, current: () => current, confirmPayment: () => { paid = true; },
    ready: () => sockets.filter(item => item.subscription && !item.closed).length,
    disconnect: () => sockets.filter(item => !item.closed).forEach(item => {
      item.closed = true; item.socket.close({ code: 1001, reason: "Reconnect test" });
    }),
  };
}

test("two pages show a real hold request and live expiry without reloading", async ({ context }, testInfo) => {
  const mock = await backend(context);
  const viewer = await context.newPage();
  const buyer = await context.newPage();
  let navigations = 0;
  viewer.on("request", request => {
    if (request.isNavigationRequest() && request.frame() === viewer.mainFrame()) navigations++;
  });
  await viewer.goto("/events/realtime-test");
  await buyer.goto("/booking/realtime-test?tier=1");
  await expect.poll(mock.ready).toBe(2);
  await expect(viewer.getByText("Còn 5 vé", { exact: true })).toBeVisible();
  await buyer.getByRole("button", { name: "Tăng vé VIP" }).click();
  await buyer.getByRole("button", { name: "Giữ vé 10 phút", exact: true }).click();
  await expect(buyer.getByText("Đơn giữ chỗ ORD-BROWSER-TEST")).toBeVisible();
  await expect(viewer.getByText("Còn 3 vé", { exact: true })).toBeVisible();
  expect(mock.holds).toEqual([{ items: [{ ticketTypeId: 1, quantity: 2 }] }]);
  mock.change(5, 0, 0, "HOLD_EXPIRED");
  await expect(viewer.getByText("Còn 5 vé", { exact: true })).toBeVisible();
  expect(navigations).toBe(1);
  await viewer.screenshot({ path: testInfo.outputPath("live-inventory.png"), fullPage: true });
});


test("only a confirmed order shows success and the buyer can place another order", async ({ page, context }) => {
  const mock = await backend(context);
  await page.goto("/booking/realtime-test?tier=1");
  await expect.poll(mock.ready).toBe(1);
  await page.getByRole("button", { name: "Giữ vé 10 phút", exact: true }).click();
  await expect(page.getByText("Đơn giữ chỗ ORD-BROWSER-TEST")).toBeVisible();
  mock.change(4, 0, 1, "PAYMENT_SUCCEEDED");
  await expect(page.getByText("Thanh toán thành công", { exact: true })).toHaveCount(0);
  mock.confirmPayment();
  await expect(page.getByText("Thanh toán thành công", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Đặt thêm vé", exact: true }).click();
  await expect(page.getByTestId("stock-1")).toHaveText("Còn lại: 4 vé");
  await expect(page.getByRole("button", { name: "Giữ vé 10 phút", exact: true })).toBeDisabled();
  expect(mock.holds).toHaveLength(1);
});

test("UT-115 UT-116 UT-117 only newer stock for the current event changes the booking page", async ({ page, context }) => {
  const mock = await backend(context, false, 10);
  await page.goto("/booking/realtime-test");
  await expect.poll(mock.ready).toBe(1);
  const stock = page.getByTestId("stock-1");
  const expectStock = (count: number) => expect(stock).toHaveText(`Còn lại: ${count} vé`);
  const frame = (eventId: number, revision: number, availableQuantity: number) => {
    const ticketTypes = [{ ...tier, availableQuantity, totalQuantity: Math.max(5, availableQuantity) }];
    mock.send({ ...mock.current(), eventId, revision, ticketTypes, showings: [{ ...showing, ticketTypes }] });
  };
  await expectStock(5);
  frame(1, 9, 8);
  frame(2, 12, 1);
  frame(1, 10, 4);
  mock.change(3, 2);
  await expectStock(3);
  frame(1, 11, 4);
  frame(1, 10, 5);
  frame(2, 13, 1);
  mock.change(2, 3);
  await expectStock(2);
});

test("older and malformed frames cannot overwrite the latest stock", async ({ page, context }) => {
  const mock = await backend(context);
  await page.goto("/booking/realtime-test");
  await expect.poll(mock.ready).toBe(1);
  mock.change(2, 3);
  await expect(page.getByTestId("stock-1")).toHaveText("Còn lại: 2 vé");
  mock.send({ ...mock.current(), revision: 1, ticketTypes: [{ ...tier }] });
  await expect(page.getByTestId("stock-1")).toHaveText("Còn lại: 2 vé");
  mock.send({ ...mock.current(), revision: 99, ticketTypes: [{ ...tier, availableQuantity: -1 }] });
  await expect(page.getByTestId("stock-1")).toHaveText("Còn lại: 2 vé");
});

test("UT-118 a change to S2 leaves selected S1 at five tickets", async ({ page, context }) => {
  const mock = await backend(context, true);
  await page.goto("/events/realtime-test");
  await expect.poll(mock.ready).toBe(1);
  const selector = page.getByLabel("Chọn suất diễn", { exact: true });
  await expect(selector).toHaveValue("11");
  mock.change(1, 8, 0, "HOLD_CREATED", 12);
  await selector.selectOption("12");
  await expect(page.getByTestId("stock-2")).toHaveText("Còn 1 vé");
  await selector.selectOption("11");
  await expect(page.getByTestId("stock-1")).toHaveText("Còn 5 vé");
});

test("UT-119 UT-120 last hold disables buying and expiry allows exactly two tickets", async ({ page, context }) => {
  const mock = await backend(context);
  await page.goto("/booking/realtime-test");
  await expect.poll(mock.ready).toBe(1);
  mock.change(0, 5);
  await expect(page.getByTestId("stock-1")).toHaveText("Tạm hết vé");
  mock.change(0, 0, 5, "PAYMENT_SUCCEEDED");
  await expect(page.getByTestId("stock-1")).toHaveText("Hết vé");
  mock.change(0, 5);
  await expect(page.getByTestId("stock-1")).toHaveText("Tạm hết vé");
  await expect(page.getByRole("button", { name: "Tăng vé VIP" })).toBeDisabled();
  mock.change(2, 3, 0, "HOLD_EXPIRED");
  const increase = page.getByRole("button", { name: "Tăng vé VIP" });
  await expect(increase).toBeEnabled();
  await increase.click();
  await increase.click();
  await expect(increase).toBeDisabled();
  await expect(page.getByTestId("tier-1").getByText("2", { exact: true })).toBeVisible();
});

test("reconnect resubscribes and refreshes missed inventory", async ({ page, context }) => {
  const mock = await backend(context);
  await page.goto("/events/realtime-test");
  await expect.poll(mock.ready).toBe(1);
  mock.disconnect();
  mock.change(4, 1);
  await expect.poll(mock.ready).toBe(1);
  await expect(page.getByText("Còn 4 vé", { exact: true })).toBeVisible();
});

test("catalog showing link selects the requested performance and ignores unknown IDs", async ({ page, context }) => {
  await backend(context, true);
  await page.goto("/events/realtime-test?showing=12");
  await expect(page.getByLabel("Chọn suất diễn", { exact: true })).toHaveValue("12");
  await expect(page.getByTestId("stock-2")).toHaveText("Còn 9 vé");
  await page.goto("/events/realtime-test?showing=9999");
  await expect(page.getByLabel("Chọn suất diễn", { exact: true })).toHaveValue("11");
});

test("organizer and showing selection display the right date price and isolated live stock", async ({ page, context }, testInfo) => {
  const mock = await backend(context, true);
  await page.goto("/events/realtime-test");
  await expect.poll(mock.ready).toBe(1);
  const organizer = page.getByTestId("organizer-card");
  await expect(organizer.getByText("Nhà hát Việt", { exact: true })).toBeVisible();
  await expect(organizer.getByRole("link", { name: "contact@example.test" })).toHaveAttribute("href", "mailto:contact@example.test");
  await expect(page.getByText("10 Tràng Tiền, Hà Nội", { exact: true })).toBeVisible();
  await expect(page.locator(".event-html strong")).toHaveText("nhạc kịch");
  await page.getByLabel("Chọn suất diễn", { exact: true }).selectOption("12");
  await expect(page.getByTestId("tier-1")).toHaveCount(0);
  await expect(page.getByTestId("stock-2")).toHaveText("Còn 9 vé");
  await expect(page.getByTestId("tier-2")).toContainText("200.000");
  mock.change(0, 5);
  await expect(page.getByTestId("stock-2")).toHaveText("Còn 9 vé");
  mock.change(8, 1, 0, "HOLD_CREATED", 12);
  await expect(page.getByTestId("stock-2")).toHaveText("Còn 8 vé");
  await expect(page.getByRole("link", { name: "Chọn mua vé này" })).toHaveAttribute("href", "/booking/realtime-test?showing=12&tier=2");
  await page.screenshot({ path: testInfo.outputPath("organizer-and-showings.png"), fullPage: true });
});

test("changing showing clears selection and a restored hold keeps its original showing", async ({ page, context }) => {
  const mock = await backend(context, true);
  await page.goto("/booking/realtime-test?showing=12&tier=2");
  await expect.poll(mock.ready).toBe(1);
  const selector = page.getByLabel("Chọn suất diễn", { exact: true });
  await expect(selector).toHaveValue("12");
  await selector.selectOption("11");
  await expect(page.getByRole("button", { name: "Giữ vé 10 phút", exact: true })).toBeDisabled();
  await selector.selectOption("12");
  await page.getByRole("button", { name: "Tăng vé VIP" }).click();
  await page.getByRole("button", { name: "Giữ vé 10 phút", exact: true }).click();
  await expect(page.getByText("Đơn giữ chỗ ORD-BROWSER-TEST")).toBeVisible();
  await expect(selector).toBeDisabled();
  expect(mock.holds).toEqual([{ items: [{ ticketTypeId: 2, quantity: 1 }] }]);
  const saved = await page.evaluate(() => sessionStorage.getItem("ezticket_booking_1"));
  await page.goto("/booking/realtime-test?showing=11");
  await expect(page.getByText("Đơn giữ chỗ ORD-BROWSER-TEST")).toBeVisible();
  await expect(selector).toHaveValue("12");
  expect(await page.evaluate(() => sessionStorage.getItem("ezticket_booking_1"))).toBe(saved);
  expect(mock.holds).toHaveLength(1);
});
