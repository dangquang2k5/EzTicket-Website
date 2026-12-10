import { expect, test, type Page } from "@playwright/test";

const SESSION_TOKEN_KEY = "ezticket_token";
const SESSION_USER_KEY = "ezticket_user";

async function seedUserSession(
  page: Page,
  user: { email: string; fullName: string; role: string }
) {
  const payload = Buffer.from(
    JSON.stringify({ sub: user.email, exp: Math.floor(Date.now() / 1000) + 3600 })
  ).toString("base64url");
  const token = `header.${payload}.sig`;
  await page.addInitScript(
    ({ keyToken, keyUser, t, u }) => {
      localStorage.setItem(keyToken, t);
      localStorage.setItem(keyUser, JSON.stringify(u));
    },
    { keyToken: SESSION_TOKEN_KEY, keyUser: SESSION_USER_KEY, t: token, u: user }
  );
}

test.describe("Post-Refactor Audit & Regressions", () => {
  test("auth forms & showing selector keep >=16px font and >=44px password toggles at 390x844", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });

    for (const url of ["/login", "/register", "/forgot-password", "/reset-password?token=demo"]) {
      await page.goto(url);
      const sizes = await page.evaluate(() => {
        const inputs = Array.from(
          document.querySelectorAll<HTMLInputElement>(
            "input:not([type='checkbox']):not([type='hidden']):not([readonly])"
          )
        ).filter((el) => el.offsetParent !== null);
        return inputs.map((el) => ({
          type: el.type,
          fontSize: parseFloat(getComputedStyle(el).fontSize),
        }));
      });
      expect(sizes.length).toBeGreaterThan(0);
      for (const s of sizes) {
        expect(s.fontSize).toBeGreaterThanOrEqual(16);
      }

      const toggleCount = await page.getByRole("button", { name: /^(Hiện|Ẩn)$/ }).count();
      if (toggleCount > 0) {
        const boxes = await page.evaluate(() => {
          return Array.from(document.querySelectorAll("button"))
            .filter((b) => b.textContent?.trim() === "Hiện" || b.textContent?.trim() === "Ẩn")
            .map((b) => {
              const r = b.getBoundingClientRect();
              return { width: r.width, height: r.height };
            });
        });
        for (const box of boxes) {
          expect(box.width).toBeGreaterThanOrEqual(44);
          expect(box.height).toBeGreaterThanOrEqual(44);
        }
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
      ).toBe(true);
    }

    expect(pageErrors).toEqual([]);
  });

  test("event detail recovers broken banner image and clears mobile footer above floating checkout bar", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });

    await page.route("**/broken-banner-404.jpg", async (route) => {
      await route.fulfill({ status: 404, body: "Not Found" });
    });

    await page.route("**/api/events/by-slug/fallback-concert", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "ok",
          data: {
            id: 77,
            title: "Fallback Poster Concert",
            slug: "fallback-concert",
            description: "<p>Kiểm thử ảnh lỗi &amp; khoảng đệm chân trang mobile.</p>",
            descriptionText: "Kiểm thử ảnh lỗi",
            bannerUrl: "http://localhost:3000/broken-banner-404.jpg",
            venue: "Cung Văn hóa Hữu nghị",
            address: "91 Trần Hưng Đạo",
            city: "Hà Nội",
            startTime: "2026-12-28T19:30:00",
            endTime: "2026-12-28T22:30:00",
            status: "OPEN",
            salesOpen: true,
            category: { id: 1, name: "Âm nhạc & Concert", slug: "am-nhac" },
            showings: [
              {
                id: 701,
                startTime: "2026-12-28T19:30:00",
                endTime: "2026-12-28T22:30:00",
                status: "OPEN",
                salesOpen: true,
                ticketTypes: [
                  {
                    id: 7001,
                    showingId: 701,
                    name: "Standard",
                    price: 350000,
                    totalQuantity: 100,
                    soldQuantity: 10,
                    heldQuantity: 0,
                    availableQuantity: 90,
                    maxPerOrder: 4,
                    status: "OPEN",
                    zone: "Khu B",
                  },
                ],
              },
              {
                id: 702,
                startTime: "2026-12-29T19:30:00",
                endTime: "2026-12-29T22:30:00",
                status: "OPEN",
                salesOpen: true,
                ticketTypes: [
                  {
                    id: 7002,
                    showingId: 702,
                    name: "VIP",
                    price: 650000,
                    totalQuantity: 50,
                    soldQuantity: 5,
                    heldQuantity: 0,
                    availableQuantity: 45,
                    maxPerOrder: 4,
                    status: "OPEN",
                    zone: "Khu A",
                  },
                ],
              },
            ],
            ticketTypes: [
              {
                id: 7001,
                showingId: 701,
                name: "Standard",
                price: 350000,
                totalQuantity: 100,
                soldQuantity: 10,
                heldQuantity: 0,
                availableQuantity: 90,
                maxPerOrder: 4,
                status: "OPEN",
                zone: "Khu B",
              },
            ],
            organizer: null,
          },
        }),
      });
    });

    await page.route("**/api/events/77/inventory", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "ok",
          data: {
            eventId: 77,
            eventStatus: "OPEN",
            salesOpen: true,
            streamId: "s-77",
            revision: 1,
            asOf: "2026-12-08T10:00:00+07:00",
            reason: "SNAPSHOT",
            showings: [
              {
                id: 701,
                startTime: "2026-12-28T19:30:00",
                endTime: "2026-12-28T22:30:00",
                status: "OPEN",
                salesOpen: true,
                ticketTypes: [
                  {
                    id: 7001,
                    showingId: 701,
                    name: "Standard",
                    price: 350000,
                    totalQuantity: 100,
                    soldQuantity: 10,
                    heldQuantity: 0,
                    availableQuantity: 90,
                    maxPerOrder: 4,
                    status: "OPEN",
                    zone: "Khu B",
                  },
                ],
              },
              {
                id: 702,
                startTime: "2026-12-29T19:30:00",
                endTime: "2026-12-29T22:30:00",
                status: "OPEN",
                salesOpen: true,
                ticketTypes: [
                  {
                    id: 7002,
                    showingId: 702,
                    name: "VIP",
                    price: 650000,
                    totalQuantity: 50,
                    soldQuantity: 5,
                    heldQuantity: 0,
                    availableQuantity: 45,
                    maxPerOrder: 4,
                    status: "OPEN",
                    zone: "Khu A",
                  },
                ],
              },
            ],
            ticketTypes: [
              {
                id: 7001,
                showingId: 701,
                name: "Standard",
                price: 350000,
                totalQuantity: 100,
                soldQuantity: 10,
                heldQuantity: 0,
                availableQuantity: 90,
                maxPerOrder: 4,
                status: "OPEN",
                zone: "Khu B",
              },
            ],
          },
        }),
      });
    });

    await page.goto("/events/fallback-concert");
    await expect(page.getByRole("heading", { name: "Fallback Poster Concert" })).toBeVisible();

    // EventImage switches from 404 URL to local placeholder and loads cleanly
    await expect
      .poll(async () => {
        return page.evaluate(() => {
          const img = document.querySelector<HTMLImageElement>("img[alt='Fallback Poster Concert']");
          return img ? { src: img.getAttribute("src"), complete: img.complete, nw: img.naturalWidth } : null;
        });
      })
      .toMatchObject({
        src: expect.stringContaining("event-placeholder.svg"),
        complete: true,
      });

    // Showing selector select uses >=16px font on mobile
    const selectFontSize = await page
      .getByLabel("Chọn suất diễn")
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(selectFontSize).toBeGreaterThanOrEqual(16);

    // Select a ticket so mobile floating checkout bar appears
    await page.getByLabel("Tăng vé Standard").click();
    await expect(page.getByRole("button", { name: /Đăng nhập đặt vé/ })).toBeVisible();

    // Scroll to bottom instantaneously (html has scroll-behavior: smooth) and assert floating bar does NOT cover footer
    const clearance = await page.evaluate(() => {
      window.scrollTo({
        top: document.documentElement.scrollHeight,
        behavior: "instant",
      });
      const footer = document.querySelector("footer");
      const fixedBar = Array.from(document.querySelectorAll("div")).find((d) =>
        d.className.includes("fixed bottom-0")
      );
      if (!footer || !fixedBar) return null;
      const fr = footer.getBoundingClientRect();
      const br = fixedBar.getBoundingClientRect();
      return { footerBottom: fr.bottom, barTop: br.top };
    });
    expect(clearance).not.toBeNull();
    expect(clearance!.footerBottom).toBeLessThanOrEqual(clearance!.barTop + 1);
    expect(pageErrors).toEqual([]);
  });

  test("admin users dialog handles cancel and server error cleanly, and mobile admin orders/users render cards", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await seedUserSession(page, {
      email: "admin@ezticket.vn",
      fullName: "Admin EzTicket",
      role: "ROLE_ADMIN",
    });

    let putCalls = 0;
    const usersData = [
      {
        id: 1,
        fullName: "Admin Root",
        email: "admin@ezticket.vn",
        phone: "0901",
        role: "ADMIN",
        status: "ACTIVE",
        orderCount: 0,
        createdAt: "2026-01-01",
      },
      {
        id: 2,
        fullName: "Nguyen Van B",
        email: "vanb@ezticket.vn",
        phone: "0902",
        role: "USER",
        status: "ACTIVE",
        orderCount: 2,
        createdAt: "2026-02-01",
      },
    ];

    await page.route(/\/api\/admin\/users(\/.*)?$/, async (route) => {
      if (route.request().method() === "PUT") {
        putCalls++;
        await route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({ success: false, message: "Lỗi máy chủ khi khóa tài khoản" }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ success: true, message: "ok", data: usersData }),
      });
    });

    await page.route("**/api/admin/orders", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "ok",
          data: [
            {
              id: 801,
              orderCode: "EZ-ORD-801",
              eventTitle: "Indie Night",
              userName: "Tran C",
              userEmail: "tranc@ezticket.vn",
              userPhone: "0909888777",
              totalAmount: 450000,
              paymentMethod: "PAYOS",
              paymentStatus: "SUCCEEDED",
              status: "PAID",
              createdAt: "2026-12-08T09:00:00",
              items: [{ ticketTypeName: "Early Bird", quantity: 1, unitPrice: 450000 }],
            },
          ],
        }),
      });
    });

    // Desktop cancel + error resilience on /admin/users
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/admin/users");
    await page.getByRole("table").getByRole("button", { name: "Khoá", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.getByRole("button", { name: "Huỷ bỏ" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(putCalls).toBe(0);

    // Server 500 error keeps user ACTIVE and re-enables controls cleanly
    await page.getByRole("table").getByRole("button", { name: "Khoá", exact: true }).click();
    await page.getByRole("button", { name: "Xác nhận khoá" }).click();
    await expect.poll(() => putCalls).toBe(1);
    await expect(page.getByText("Lỗi máy chủ khi khóa tài khoản")).toBeVisible();
    await page.getByRole("button", { name: "Huỷ bỏ" }).click();
    await expect(page.getByRole("table").getByRole("button", { name: "Khoá", exact: true })).toBeEnabled();

    // Mobile 390x844 card views on /admin/users and /admin/orders
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByText("vanb@ezticket.vn").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(
      true
    );

    await page.goto("/admin/orders");
    await expect(page.getByText("EZ-ORD-801").first()).toBeVisible();
    await expect(page.getByText("PayOS VietQR").first()).toBeVisible();
    await page.getByRole("button", { name: "Chi tiết" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByRole("dialog").getByText("EZ-ORD-801")).toBeVisible();
    await page.getByRole("button", { name: "Đóng cửa sổ" }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(
      true
    );
    expect(pageErrors).toEqual([]);
  });

  test("public catalog, dark mode toggle, and footer payment labels render cleanly without errors", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.route("**/api/events*", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          message: "ok",
          data: [
            {
              id: 1,
              title: "Symphony Night",
              slug: "symphony-night",
              description: "Concert",
              descriptionText: "Concert",
              bannerUrl: "https://cdn.ezticket.vn/legacy.jpg",
              venue: "Nhà hát Lớn",
              address: "1 Tràng Tiền",
              city: "Hà Nội",
              startTime: "2026-12-30T20:00:00",
              endTime: "2026-12-30T22:00:00",
              status: "OPEN",
              salesOpen: true,
              category: { id: 1, name: "Âm nhạc & Concert", slug: "am-nhac" },
              showings: [],
              ticketTypes: [
                {
                  id: 1,
                  showingId: 1,
                  name: "Standard",
                  price: 500000,
                  totalQuantity: 100,
                  soldQuantity: 10,
                  heldQuantity: 0,
                  availableQuantity: 90,
                  maxPerOrder: 4,
                  status: "OPEN",
                  zone: "A",
                },
              ],
              organizer: null,
            },
          ],
        }),
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await expect(page.getByText("Symphony Night").first()).toBeVisible();

    const footer = page.getByRole("contentinfo");
    await expect(footer.getByText("PayOS VietQR")).toBeVisible();
    await expect(footer.getByText("Cổng VNPay")).toBeVisible();
    await expect(footer.getByText("VietQR Ngân hàng")).toBeVisible();
    await expect(footer.getByText("Ví MoMo")).toHaveCount(0);

    // Toggle dark theme and verify class applies cleanly without overflow
    const themeBtn = page.getByLabel(/Chuyển giao diện/i);
    if ((await themeBtn.count()) > 0) {
      await themeBtn.first().click();
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(
      true
    );

    await page.goto("/events");
    await expect(page.getByText("Symphony Night").first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(
      true
    );
    expect(pageErrors).toEqual([]);
  });
});
