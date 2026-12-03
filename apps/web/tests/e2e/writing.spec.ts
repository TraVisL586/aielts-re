import { expect, test } from "@playwright/test";

test("gửi Task 2 trực tiếp và xem đúng bài chờ duyệt", async ({ page }) => {
  const draft = "Public transport can help residents reach schools and jobs.";
  const keys: string[] = [];
  let aiPosts = 0;
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (path === "/api/v1/auth/me") {
      return route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "learner-writing" } });
    }
    if (path.endsWith("/panel/capabilities")) return route.fulfill({ json: { configured: false } });
    if (path.endsWith("/submissions/writing-review")) {
      const key = request.headers()["idempotency-key"];
      expect(key).toMatch(/^[0-9a-f]{64}$/);
      keys.push(key);
      expect(request.postDataJSON()).toMatchObject({ essay: draft, task_type: "task2" });
      return route.fulfill({
        status: 202,
        json: { submission_id: "writing-teacher-fixture", status: "pending_review" },
      });
    }
    if (path.endsWith("/submissions/writing-teacher-fixture/detail")) {
      return route.fulfill({
        json: {
          skill: "writing",
          status: "pending_review",
          score_history: [],
          submitted_at: "2026-11-21T08:00:00Z",
          content: { writing_input: { essay: draft } },
        },
      });
    }
    if (path.includes("/writing/") && request.method() === "POST") aiPosts += 1;
    return route.fulfill({ status: 404, json: {} });
  });

  await page.setViewportSize({ width: 390, height: 844 });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.goto("/writing/urban-transport?mode=mock");
    await page.getByRole("textbox", { name: "Bài làm của bạn" }).fill(draft);
    await page.getByRole("button", { name: "Gửi giáo viên duyệt" }).click();
    const dialog = page.getByRole("dialog", { name: "Gửi bài trực tiếp cho giáo viên?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Xác nhận gửi bài" }).click();
    await expect(page.getByText("Đã gửi giáo viên duyệt.")).toBeVisible();
  }
  expect(keys).toHaveLength(2);
  expect(new Set(keys).size).toBe(1);
  expect(aiPosts).toBe(0);
  await page.getByRole("link", { name: "Xem bài đã gửi" }).click();
  await expect(page).toHaveURL(/\/reports\?submission=writing-teacher-fixture/);
  await expect(page.getByRole("heading", { name: "Kết quả bài writing-teacher-fixture" })).toBeVisible();
  await expect(page.getByText("Chưa có lần công bố điểm.")).toBeVisible();
});
