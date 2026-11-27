/**
 * One end-to-end journey across both roles. Expects a freshly seeded database
 * (`npm run db:seed`).
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "hentham123";

async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/dang-nhap");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập" }).click();
}

async function logout(page: Page) {
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await expect(page.getByRole("link", { name: "Đăng nhập" }).first()).toBeVisible();
}

async function expectAccessible(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
}

test("family registers, gets approved, books and cancels; staff checks in a visitor", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  const name = "Phan Thị Kiểm Thử";

  await test.step("a new family member registers and asks to be linked", async () => {
    await page.goto("/");
    await expectAccessible(page);
    await page.getByRole("link", { name: "Tạo tài khoản người nhà" }).first().click();
    await page.getByLabel("Họ và tên").fill(name);
    await page.getByLabel("Email").fill(email);
    await page.getByLabel("Mật khẩu", { exact: true }).fill("matkhau-an-toan");
    await page.getByLabel("Nhập lại mật khẩu").fill("matkhau-an-toan");
    await page.getByRole("button", { name: "Tạo tài khoản" }).click();

    await expect(page.getByRole("heading", { name: "Người thân", level: 1 })).toBeVisible();
    await page.getByLabel("Họ tên người thân").fill("võ văn thành");
    await page.getByLabel("Số phòng").fill("b101");
    await page.getByLabel("Bạn là gì của người thân?").fill("Con");
    await page.getByRole("button", { name: "Gửi yêu cầu" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Đã gửi yêu cầu" })).toBeVisible();
    await expect(page.getByText("Chờ duyệt")).toBeVisible();
    await logout(page);
  });

  await test.step("staff approve the link and check in today's visitor by code", async () => {
    await login(page, "nhanvien1@hentham.vn");
    await expect(page.getByRole("heading", { name: "Hôm nay", level: 1 })).toBeVisible();
    await expectAccessible(page);

    // Read a waiting visitor's code from the list and type it like the front desk would.
    const button = page.getByRole("button", { name: /^Check-in [A-Z2-9]{6}$/ }).first();
    const code = (await button.textContent())!.replace("Check-in ", "").trim();
    await page.getByLabel("Mã lịch của khách").fill(code.toLowerCase());
    await page.getByRole("button", { name: "Check-in", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Đã check-in" })).toBeVisible();

    await page.getByRole("link", { name: "Duyệt liên kết" }).click();
    await page.getByRole("button", { name: `Duyệt ${name}` }).click();
    await expect(page.getByRole("status").filter({ hasText: "Đã duyệt liên kết" })).toBeVisible();

    await page.getByRole("link", { name: "Lịch tuần" }).click();
    await expect(page.getByRole("table")).toBeVisible();
    await expectAccessible(page);
    await logout(page);
  });

  await test.step("the family books a visit in three steps", async () => {
    await login(page, email, "matkhau-an-toan");
    await page.getByRole("link", { name: "Đặt lịch thăm" }).first().click();
    // Only one approved relative, so step 1 is skipped.
    await expect(page.locator('[aria-current="step"]')).toContainText("Chọn ngày và giờ");
    await expectAccessible(page);

    // Pick a later day so the visit is still more than 2 hours away and can be cancelled.
    await page.locator('a[href*="date="]:not([aria-current])').filter({ hasText: "Còn chỗ" }).first().click();
    await page
      .getByRole("link", { name: /^\d{2}:\d{2}\s*Còn \d+ chỗ$/ })
      .first()
      .click();
    await expect(page.locator('[aria-current="step"]')).toContainText("Xác nhận");
    await page.getByLabel("2 người").check();
    await page.getByRole("button", { name: "Xác nhận đặt lịch" }).click();

    await expect(page.getByText("Đặt lịch thành công!")).toBeVisible();
    await expect(page.getByRole("img", { name: /Mã QR của lịch thăm/ })).toBeVisible();
    await expect(page.getByText("2 người")).toBeVisible();
    await expectAccessible(page);
  });

  await test.step("…and cancels it", async () => {
    await page.getByRole("button", { name: "Huỷ lịch thăm này" }).click();
    await page.getByRole("button", { name: "Có, huỷ lịch" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Đã huỷ lịch thăm" })).toBeVisible();
    await page.getByRole("link", { name: "Lịch của tôi", exact: true }).click();
    await expect(page.getByText("Bạn chưa có lịch thăm nào sắp tới.")).toBeVisible();
  });
});
