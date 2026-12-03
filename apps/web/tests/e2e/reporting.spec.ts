import { expect, test } from "@playwright/test";

const score = {
  submission_id: "writing-one",
  assessment_id: "assessment-one",
  overall_band: 6.5,
  score_source: "teacher_approved",
  submitted_at: "2026-11-17T08:00:00+07:00",
};
const skills = { writing: [], speaking: [], reading: [], listening: [] };
const report = {
  learner_id: "learner-1",
  start_at: "2026-11-16T00:00:00+07:00",
  end_at: "2026-11-23T00:00:00+07:00",
  as_of: "2026-11-21T09:00:00+07:00",
  timezone: "Asia/Ho_Chi_Minh",
  empty: false,
  submission_count: 2,
  activity_count: null,
  plan_completion: { due: null, completed: null, completion_ratio: null },
  processing_status_counts: { awaiting_teacher: 1 },
  trend: { ...skills, writing: [score] },
  weaknesses: [],
  next_week_recommendations: [],
  insights: null,
};

test("báo cáo học viên vừa khung ở bốn kích thước, giữ điểm chờ và có tuần rỗng", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    switch (url.pathname.split("/api/v1")[1]) {
      case "/auth/me":
        return route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "learner-1" } });
      case "/reports/weekly":
        return route.fulfill({
          json:
            url.searchParams.get("week_start") === "2026-11-16"
              ? report
              : {
                  ...report,
                  empty: true,
                  submission_count: 0,
                  processing_status_counts: {},
                  trend: skills,
                },
        });
      case "/reports/study-overview":
        return route.fulfill({
          json: {
            days: Array.from({ length: 7 }, (_, index) => ({ date: `2026-11-${16 + index}`, seconds: index * 1200 })),
            measured: 2,
            missing: 0,
          },
        });
      case "/reports/submissions":
        return route.fulfill({ json: { items: [], next_cursor: null } });
      case "/submissions/writing-one/detail": {
        const selectedRevision = Number(url.searchParams.get("revision") ?? "2");
        return route.fulfill({
          json: {
            ...score,
            skill: "writing",
            status: "published",
            score_source: selectedRevision === 1 ? "ai_estimate" : score.score_source,
            selected_revision: selectedRevision,
            score_history: [
              { ...score, revision: 2, published_at: "2026-11-21T07:00:00Z" },
              { ...score, score_source: "ai_estimate", revision: 1, published_at: "2026-11-19T07:00:00Z" },
            ],
            content: { writing_input: { essay: "Fixture Writing." } },
            criteria: { GRA: 6 },
            comments: { GRA: "Kiểm tra hòa hợp chủ ngữ và động từ." },
            word_count: 197,
            flags: ["under_length"],
            corrections: [
              {
                original: "The results shows an increase.",
                suggestion: "The results show an increase.",
                reason: "Chia động từ theo chủ ngữ số nhiều.",
                category: "grammar",
              },
            ],
            feedback_status: "partial",
            model_fallback: true,
          },
        });
      }
      default:
        return route.fulfill({ status: 404, json: {} });
    }
  });
  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("/reports?week=2026-11-16");
    await expect(page.getByRole("heading", { name: "Báo cáo tiến độ học tập" })).toBeVisible();
    await expect(page.getByRole("figure", { name: /Số giờ học/ })).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "1 bài đang chờ giáo viên duyệt." })).toBeVisible();
    await expect(page.getByText("Giáo viên đã duyệt", { exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await page.goto("/reports?week=2026-11-16&submission=writing-one&revision=1");
    const heading = page.getByRole("heading", { name: "Kết quả bài writing-one" });
    await expect(heading).toBeFocused();
    await expect(page.getByRole("link", { name: /^Lần chấm 1/ })).toHaveAttribute("aria-current", "true");
    await expect(page.getByRole("status").filter({ hasText: "Đã có lần chấm mới hơn." })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await expect(page.getByText("197 từ · do hệ thống đếm khi chấm")).toBeVisible();
    await expect(page.getByRole("list", { name: "Cờ cần lưu ý" })).toContainText("Chưa đủ số từ tối thiểu");
    await expect(page.getByText("Kiểm tra hòa hợp chủ ngữ và động từ.")).toBeVisible();
    const corrections = page.getByRole("region", { name: "Gợi ý sửa câu" });
    await expect(corrections).toContainText("The results show an increase.");
    await expect(corrections).toContainText("Chia động từ theo chủ ngữ số nhiều.");
    await expect(page.getByText("Chấm bằng mô hình dự phòng.")).toBeVisible();
    await expect(page.getByText(/Chỉ hiển thị các gợi ý sửa câu/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    const latest = page.getByRole("link", { name: "Xem lần chấm mới nhất" });
    await page.keyboard.press("Tab");
    await expect(latest).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/week=2026-11-16&submission=writing-one&revision=2$/);
    await expect(page.getByRole("link", { name: /^Lần chấm 2/ })).toHaveAttribute("aria-current", "true");
    await expect(heading).toBeFocused();
    await expect(latest).toHaveCount(0);
    await expect(corrections).toHaveCount(0);
  }
  await expect(page.getByText("Fixture Writing.")).toBeVisible();
  await page.getByLabel("Tuần báo cáo").fill("2026-11-09");
  await expect(page.getByText("Chưa ghi nhận dữ liệu trong tuần này.")).toBeVisible();
});

test("link lịch sử Writing chọn sẵn bộ lọc và giữ bộ lọc khi xem lại bài", async ({ page }) => {
  const requestedSkills: (string | null)[] = [];
  const historyUrl = "/reports?history=writing#uc10-learner-history";
  const item = {
    ...score,
    skill: "writing",
    task_type: "task2",
    task_label: "Task 2",
    title: "Bài Writing đã lưu",
    processing_status: "completed",
  };
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.route("**/api/v1/**", (route) => {
    const url = new URL(route.request().url());
    switch (url.pathname) {
      case "/api/v1/auth/me":
        return route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "learner-1" } });
      case "/api/v1/reports/weekly":
        return route.fulfill({ json: report });
      case "/api/v1/reports/study-overview":
        return route.fulfill({ json: { days: [], measured: 0, missing: 0 } });
      case "/api/v1/reports/submissions": {
        const skill = url.searchParams.get("skill");
        requestedSkills.push(skill);
        return route.fulfill({ json: { items: skill === "writing" ? [item] : [], next_cursor: null } });
      }
      case "/api/v1/submissions/writing-one/detail":
        return route.fulfill({
          json: {
            ...item,
            status: "published",
            selected_revision: Number(url.searchParams.get("revision") ?? 2),
            score_history: [
              { ...score, revision: 2, published_at: "2026-11-20T02:00:00Z" },
              { ...score, revision: 1, published_at: "2026-11-19T02:00:00Z" },
            ],
            content: { writing_input: { essay: "Fixture Writing." } },
          },
        });
      default:
        return route.fulfill({ status: 404, json: {} });
    }
  });

  for (const [width, height] of [
    [1440, 900],
    [1024, 768],
    [390, 844],
    [320, 640],
  ]) {
    await page.setViewportSize({ width, height });
    await page.goto("about:blank");
    await page.goto(historyUrl);
    const history = page.getByRole("region", { name: "Lịch sử bài đã làm" });
    const heading = history.getByRole("heading", { name: "Lịch sử bài đã làm" });
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
    await expect(history.getByRole("button", { name: "Writing", pressed: true })).toBeVisible();
    const open = history.getByRole("link", { name: /^Xem lại Bài Writing đã lưu/ });
    await expect(open).toHaveAttribute("href", "/reports?history=writing&submission=writing-one");
    await open.click();
    await expect(page.getByRole("heading", { name: "Kết quả bài writing-one" })).toBeFocused();
    await page.getByRole("link", { name: /^Lần chấm 1/ }).click();
    await expect(page).toHaveURL(/history=writing&submission=writing-one&revision=1$/);
    await page.getByRole("link", { name: "Xem lần chấm mới nhất" }).click();
    await expect(page).toHaveURL(/history=writing&submission=writing-one&revision=2$/);
    await page.getByRole("link", { name: "Đóng kết quả" }).click();
    await expect(page).toHaveURL((url) => url.pathname + url.search + url.hash === historyUrl);
    await expect(heading).toBeFocused();
    await expect(heading).toBeInViewport();
    await expect(history.getByRole("button", { name: "Writing", pressed: true })).toBeVisible();
  }
  expect(requestedSkills.length).toBeGreaterThanOrEqual(4);
  expect(new Set(requestedSkills)).toEqual(new Set(["writing"]));
});

test("giáo viên lọc hàng đợi, xác nhận quyết định rồi mở nhật ký", async ({ page }) => {
  let submitted = false;
  let requestedClasses = false;
  const review = {
    review_id: "review-1",
    assessment_id: "assessment-1",
    submission_id: "writing-1",
    learner_id: "learner-1",
    skill: "writing",
    task_type: "task2",
    revision: 1,
    status: "pending_review",
    reasons_json: '["direct_writing_review"]',
    criteria_json: "{}",
    overall_band: null,
    direct_writing_review: true,
    not_assessed: [],
    publication: null,
    decision: null,
    source_snapshot: { writing_input: { essay: "Fixture Writing." } },
  };
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.split("/api/v1")[1];
    if (path === "/auth/me")
      return route.fulfill({ json: { role: "teacher", display_name: "Giáo viên thử", actor_id: "teacher-1" } });
    if (path === "/teacher/classes") requestedClasses = true;
    if (path === "/teacher/approval-queue") {
      expect(new URL(route.request().url()).searchParams.has("class_id")).toBe(false);
      return route.fulfill({ json: { items: [review], next_cursor: null } });
    }
    if (path === "/teacher/reviews/review-1")
      return route.fulfill({
        json: submitted
          ? {
              ...review,
              status: "published_teacher",
              publication: { effective_score: 6, score_source: "teacher_approved", assessment_id: "assessment-1" },
            }
          : review,
      });
    if (path === "/teacher/action") {
      expect(route.request().headers()["idempotency-key"]).toBeTruthy();
      expect(route.request().postDataJSON()).toMatchObject({
        action: "edit",
        expected_revision: 1,
        replacement_criteria: { TR: 6, CC: 6, LR: 6, GRA: 6 },
      });
      submitted = true;
      return route.fulfill({ status: 202, json: { decision_id: "decision-1", revision: 2, status: "resume_pending" } });
    }
    if (path === "/teacher/audit-logs") return route.fulfill({ json: { items: [], next_cursor: null } });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto("/teacher/approval?class_id=class-a");
  await expect(page.getByRole("link", { name: "Mở bài" })).toHaveAttribute("href", "/teacher/review/review-1");
  await expect(page.getByLabel("Lớp", { exact: true })).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    page.viewportSize()!.width,
  );
  expect(requestedClasses).toBe(false);
  await page.getByLabel("Lý do").selectOption("direct_writing_review");
  await page.getByRole("link", { name: "Mở bài" }).click();
  await expect(page).toHaveURL(/\/teacher\/review\/review-1\?reason=direct_writing_review$/);
  await expect(page.getByRole("heading", { name: "Thẩm định bài làm" })).toBeVisible();
  for (const criterion of [
    "Task Response",
    "Coherence and Cohesion",
    "Lexical Resource",
    "Grammatical Range and Accuracy",
  ]) {
    await page.getByRole("spinbutton", { name: criterion }).fill("6");
  }
  await page.getByRole("textbox", { name: "Lý do (bắt buộc)" }).fill("Đã đối chiếu rubric.");
  await page.getByRole("button", { name: "Nhập điểm" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  expect(submitted).toBe(false);
  await page.getByRole("button", { name: "Nhập điểm" }).click();
  await page.getByRole("button", { name: "Gửi quyết định" }).click();
  await expect(page.getByText("Giáo viên đã duyệt", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Xem nhật ký lượt duyệt" }).click();
  await expect(page).toHaveURL(/\/teacher\/audit\?review=review-1/);
  await expect(page.getByLabel("Mã lượt duyệt")).toHaveValue("review-1");
});

test("tra lịch sử Writing từ liên kết báo cáo giáo viên cũ", async ({ page }) => {
  await page.route("**/api/v1/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/me"))
      return route.fulfill({ json: { role: "teacher", display_name: "Giáo viên thử", actor_id: "teacher-1" } });
    if (path.endsWith("/reports/ask")) {
      expect(route.request().postDataJSON().question).toBe("Cho tôi xem các bài Writing đã duyệt trong tháng 2026-11.");
      return route.fulfill({ json: { status: "answered", lines: ["Có một bài Writing."], evidence: [],
        review_links: [{ submission_id: "writing-1", review_id: "review-1", reasons: [] }] } });
    }
    return route.fulfill({ json: { items: [], next_cursor: null } });
  });
  await page.goto("/teacher/reports");
  await expect(page).toHaveURL(/approval\?view=history/);
  await expect(page.getByRole("link", { name: "Báo cáo tuần", exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Hỏi về báo cáo" }).click();
  const form = page.getByRole("dialog", { name: "Hỏi trợ lý báo cáo" }).getByRole("group", { name: "Tra lịch sử" });
  await form.getByLabel("Kỳ tra cứu").selectOption("tháng");
  await form.getByLabel("Thời gian").fill("2026-11");
  await form.getByLabel("Kỹ năng").selectOption("Writing");
  await form.getByRole("button", { name: "Xem lịch sử" }).click();
  await expect(page.getByRole("link", { name: "Mở bài writing-1" })).toHaveAttribute("href", "/teacher/review/review-1");
  for (const [width, height] of [[1440, 900], [1024, 768], [390, 844], [320, 640]]) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect(form.getByRole("button", { name: "Xem lịch sử" })).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
  await page.goto("/teacher/students");
  await expect(page).toHaveURL(/teacher\/approval$/);
});

test("bong bóng giữ câu hỏi qua điều hướng và đóng trước khi thoát phòng tập trung", async ({ page }) => {
  const columns = Array.from({ length: 8 }, (_, index) => `Tiêu chí ${index + 1}`);
  const row = (cells: string[]) => `| ${cells.join(" | ")} |`;
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/me")) {
      return route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "chat-learner" } });
    }
    if (path.endsWith("/reports/ask")) {
      expect(route.request().postDataJSON()).toMatchObject({ week_start: "2026-11-16" });
      return route.fulfill({ json: {
        status: "answered", lines: [], evidence: [],
        markdown: `**Tóm tắt báo cáo**\n\n${row(columns)}\n${row(columns.map(() => "---"))}\n${row(columns.map(() => "Chưa có điểm công bố"))}`,
        links: [{ href: "/writing/custom", label: "Mở phòng tập trung" }],
      } });
    }
    if (path.endsWith("/reports/weekly")) return route.fulfill({ json: report });
    if (path.endsWith("/reports/submissions")) return route.fulfill({ json: { items: [], next_cursor: null } });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/reports?week=2026-11-16");
  const bubble = page.getByRole("button", { name: "Hỏi trợ lý báo cáo", exact: true });
  const dialog = page.getByRole("dialog", { name: "Hỏi trợ lý báo cáo" });
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: "Hỏi về báo cáo" }).click();
  await expect(dialog.getByLabel("Tuần dùng cho câu hỏi báo cáo")).toHaveValue("2026-11-16");
  await dialog.getByRole("button", { name: "Mục tiêu điểm của tôi là bao nhiêu?" }).click();
  const tableRegion = dialog.getByRole("region", { name: "Bảng trong câu trả lời" });
  await expect(tableRegion.getByRole("table")).toBeVisible();
  expect(await tableRegion.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true);
  const input = dialog.getByLabel("Câu hỏi", { exact: true });
  expect((await input.boundingBox())!.y + (await input.boundingBox())!.height).toBeLessThanOrEqual(640);
  await input.fill("Câu hỏi đang nhập");
  await dialog.getByRole("link", { name: "Mở phòng tập trung" }).click();
  await expect(page).toHaveURL(/\/writing\/custom$/);
  await bubble.click();
  await expect(input).toHaveValue("Câu hỏi đang nhập");
  await expect(dialog.getByText("Tóm tắt báo cáo")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(bubble).toBeFocused();
  await expect(page).toHaveURL(/\/writing\/custom$/);
  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/writing$/);
});

test("khách không thấy bong bóng hỏi báo cáo", async ({ page }) => {
  await page.route("**/api/v1/auth/me", (route) => route.fulfill({ status: 401, json: {} }));
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: "Đăng nhập", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Hỏi trợ lý báo cáo", exact: true })).toHaveCount(0);
});

for (const [width, height, reducedMotion] of [[1440, 900, "no-preference"], [320, 640, "reduce"]] as const) {
  test(`hiện câu hỏi, ba chấm rồi câu trả lời ở ${width} px`, async ({ page }) => {
    const question = "Cho tôi xem báo cáo tuần. " + "a".repeat(340);
    const greeting = [
      "Xin chào! 👋 Mình là trợ lý hỗ trợ báo cáo học tập IELTS của bạn.",
      "",
      "Mình có thể giúp bạn:",
      "",
      "- 🎯 Xem **band mục tiêu** và **ngày thi dự kiến**",
      "- 📊 Tra cứu **điểm đã công bố**",
      "- 📈 Xem **báo cáo tuần**",
      "- 📝 Kiểm tra **trạng thái bài nộp**",
      "- 🗓️ Gợi ý thêm **buổi luyện Writing/Speaking** vào lộ trình",
      "",
      "Bạn muốn xem thông tin gì hôm nay? 😊",
    ].join("\n");
    let reply!: () => void;
    const waiting = new Promise<void>((resolve) => { reply = resolve; });

    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion });
    await page.route("**/api/v1/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path.endsWith("/auth/me")) {
        return route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "bubble-learner" } });
      }
      if (path.endsWith("/reports/ask")) {
        expect(route.request().postDataJSON().question).toBe(question);
        await waiting;
        return route.fulfill({ json: { status: "answered", lines: [], markdown: greeting, evidence: [] } });
      }
      return route.fulfill({ status: 404, json: {} });
    });

    await page.goto("/writing");
    await page.getByRole("button", { name: "Hỏi trợ lý báo cáo", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Hỏi trợ lý báo cáo" });
    const input = dialog.getByLabel("Câu hỏi", { exact: true });
    const sentQuestion = dialog.getByRole("group", { name: "Câu hỏi đã gửi" });
    const assistant = dialog.getByRole("group", { name: "Phản hồi của trợ lý" });
    const status = dialog.getByRole("status");
    const dots = assistant.locator('[aria-hidden="true"] > span');
    await input.fill(question);
    await input.press("Enter");
    try {
      await expect(sentQuestion).toHaveText(question);
      await expect(status).toHaveText("Đang đọc báo cáo…");
      await expect(dots).toHaveCount(3);
      await expect(dots.first()).toBeInViewport();
      if (reducedMotion === "reduce") {
        await expect(dots.first()).toHaveCSS("animation-name", "none");
      } else {
        await expect(dots.first()).not.toHaveCSS("animation-name", "none");
      }
      expect((await sentQuestion.boundingBox())!.x).toBeGreaterThan((await assistant.boundingBox())!.x);
      await input.fill("Câu tiếp theo");
      await expect(sentQuestion).toHaveText(question);
    } finally {
      reply();
    }
    await expect(assistant.getByText("band mục tiêu", { exact: true })).toBeVisible();
    await expect(assistant.locator("strong", { hasText: "band mục tiêu" })).toHaveCount(1);
    await expect(assistant.getByRole("listitem")).toHaveCount(5);
    await expect(status).toBeEmpty();
    await expect(dots).toHaveCount(0);
    await expect(sentQuestion).toHaveText(question);
    await expect(input).toHaveValue("Câu tiếp theo");
  });
}

test("phiên hết hạn và tài khoản mới không nhận lại trạng thái chat của phiên cũ", async ({ page }) => {
  const identity = (actor_id: string) => ({ role: "learner", display_name: actor_id, actor_id });
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/me")) return route.fulfill({ json: identity("learner-previous") });
    if (path.endsWith("/auth/login")) return route.fulfill({ json: identity("learner-next") });
    if (path.endsWith("/reports/ask")) return route.fulfill({ status: 401, json: {} });
    return route.fulfill({ status: 404, json: {} });
  });
  await page.goto("/writing");
  const bubble = page.getByRole("button", { name: "Hỏi trợ lý báo cáo", exact: true });
  const chat = page.getByRole("dialog", { name: "Hỏi trợ lý báo cáo" });
  await bubble.click();
  await chat.getByLabel("Câu hỏi", { exact: true }).fill("Câu hỏi riêng của phiên trước");
  await chat.getByRole("button", { name: "Gửi câu hỏi" }).click();
  await expect(page).toHaveURL(/\/login.*reason=session-expired/);
  await expect(bubble).toHaveCount(0);

  await page.getByLabel("Tên đăng nhập").fill("learner-next");
  await page.getByLabel("Mật khẩu").fill("synthetic-password");
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(page).toHaveURL(/\/writing$/);
  await bubble.click();
  await expect(chat.getByLabel("Câu hỏi", { exact: true })).toHaveValue("");
});
