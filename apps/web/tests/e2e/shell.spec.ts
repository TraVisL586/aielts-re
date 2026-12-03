import { expect, test } from "@playwright/test";

// Smoke test của khung app: route, shell, nav, chặn đăng nhập. Chạy với phiên khách (VITE_DEV_SESSION_ROLE trống).

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ status: 401, json: {} }));
});

test("Hub dùng shell immersive, có nav và nút Đăng nhập", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("main#main")).toHaveAttribute("data-variant", "immersive");
  await expect(page.getByRole("navigation", { name: "Điều hướng chính" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Đăng nhập" })).toBeVisible();
});

test("khách mở /study bị chuyển sang /login?next=/study", async ({ page }) => {
  await page.goto("/study");
  await expect(page).toHaveURL(/\/login\?next=%2Fstudy&reason=required$/);
});

test("phòng Writing ở shell focus, Esc quay về danh sách", async ({ page }) => {
  await page.goto("/writing/demo-room");
  await expect(page.locator("main#main")).toHaveAttribute("data-variant", "focus");
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/writing$/);
});

test("màn hẹp thu nav vào Sheet", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/writing");
  await page.getByRole("button", { name: "Mở menu điều hướng" }).click();
  const sheet = page.getByRole("dialog", { name: "Điều hướng" });
  await expect(sheet.getByRole("link", { name: "Speaking" })).toBeVisible();
});
