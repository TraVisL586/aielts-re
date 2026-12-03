import { expect, test } from "@playwright/test";

test("đăng ký, đăng nhập, mở tài khoản và đổi mật khẩu", async ({ page }) => {
  let signedIn = false;
  let registered = false;
  let erasureRequested = false;
  let password = "fixture-password";
  const identity = { role: "learner", display_name: "Học viên thử", actor_id: "learner-fixture" };
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.split("/api/v1")[1];
    if (path === "/auth/me") return route.fulfill(signedIn ? { json: identity } : { status: 401, json: {} });
    if (path === "/auth/register") {
      expect(route.request().postDataJSON()).toMatchObject({
        username: "fixture",
        display_name: identity.display_name,
      });
      registered = true;
      return route.fulfill({ status: 201, json: identity });
    }
    if (path === "/auth/login") {
      if (!registered || route.request().postDataJSON().password !== password) {
        return route.fulfill({ status: 401, json: { detail: { code: "INVALID_CREDENTIALS" } } });
      }
      signedIn = true;
      return route.fulfill({ json: identity });
    }
    if (path === "/auth/change-password") {
      password = route.request().postDataJSON().new_password;
      signedIn = false;
      return route.fulfill({ status: 204 });
    }
    if (path === "/auth/learning-erasure") {
      if (route.request().method() === "POST") {
        expect(route.request().postDataJSON()).toEqual({ current_password: password });
        erasureRequested = true;
        signedIn = false;
        return route.fulfill({ status: 202, json: { status: "pending", receipt: "fixture-receipt" } });
      }
      return route.fulfill({
        json: erasureRequested ? { status: "pending", receipt: "fixture-receipt" } : { status: "none" },
      });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/account");
  await expect(page).toHaveURL(/\/login\?next=%2Faccount/);
  await page.getByRole("button", { name: "Đăng ký học viên" }).click();
  await page.getByLabel("Tên hiển thị").fill(identity.display_name);
  await page.getByLabel("Tên đăng nhập").fill("fixture");
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page.getByRole("status")).toContainText("Đã tạo tài khoản");
  await page.getByLabel("Tên đăng nhập").fill("fixture");
  await page.getByLabel("Mật khẩu").fill("incorrect-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page.getByRole("alert")).toHaveText("Tên đăng nhập hoặc mật khẩu chưa đúng.");
  await page.getByLabel("Mật khẩu").fill(password);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/account$/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Tài khoản", exact: true })).toBeVisible();
  await expect(page.getByText("Học viên thử · Học viên")).toBeVisible();
  await page.getByLabel("Mật khẩu hiện tại").fill(password);
  await page.getByLabel("Mật khẩu mới (bắt buộc)", { exact: true }).fill("fixture-new-password");
  await page.getByLabel("Xác nhận mật khẩu mới").fill("fixture-new-password");
  await page.getByRole("button", { name: "Lưu mật khẩu mới" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Faccount/);

  async function signInAgain() {
    await page.getByLabel("Tên đăng nhập").fill("fixture");
    await page.getByLabel("Mật khẩu").fill(password);
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page).toHaveURL(/\/account$/);
  }

  await signInAgain();
  await page.getByLabel("Mật khẩu để xác nhận xóa").fill(password);
  await page.getByRole("button", { name: "Xóa lịch sử học tập" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("button", { name: "Gửi yêu cầu xóa" })).toBeDisabled();
  await dialog.getByRole("textbox").fill("XÓA");
  await dialog.getByRole("button", { name: "Gửi yêu cầu xóa" }).click();
  await expect(page).toHaveURL(/\/login\?next=%2Faccount/);
  await signInAgain();
  await expect(page.getByRole("status")).toContainText("fixture-receipt");
});
