import { expect, test } from "@playwright/test";

const topic = {
  id: "learning",
  title: "Learning a skill",
  source: "se373",
  source_label: "SE373",
  author: "Nhóm 11",
  license: "SE373 group-authored",
};
const question = { id: "learning:p1-1", part: 1, prompt: "What skill do you enjoy?", cues: [], prepare_seconds: 0 };
const transcript = "I enjoy repairing bicycles with my brother. We practise at home and help our friends fix theirs.";
const result = {
  run_id: "speaking-fixture",
  overall: 6.5,
  mode: "audio",
  next_step: "Thêm ví dụ cụ thể.",
  warnings: [],
  criteria: [
    { criterion: "FC", band: 6.5, feedback: "Ý rõ.", evidence: { turn_id: 1, start: 0, end: 7, quote: "I enjoy" } },
    { criterion: "PR", band: 6.5, feedback: "Trọng âm rõ." },
  ],
  turns: [{ id: 1, part: 1, question: question.prompt, transcript, audio: null }],
};

function useSyntheticMicrophone() {
  navigator.mediaDevices.getUserMedia = async () => {
    const context = new AudioContext();
    const output = context.createMediaStreamDestination();
    const oscillator = context.createOscillator();
    oscillator.connect(output);
    oscillator.start();
    window.addEventListener("silence-test-mic", () => oscillator.disconnect(), { once: true });
    await context.resume();
    const track = output.stream.getAudioTracks()[0];
    const originalStop = track.stop.bind(track);
    track.stop = () => {
      originalStop();
      if (context.state !== "closed") void context.close();
    };
    return output.stream;
  };
}

const partTwoQuestion = {
  id: "learning:p2",
  part: 2,
  prompt: "Describe a skill you learned.",
  cues: ["How you learned it"],
  prepare_seconds: 60,
};
const partThreeQuestion = {
  id: "learning:p3-1",
  part: 3,
  prompt: "Why do adults learn new skills?",
  cues: [],
  prepare_seconds: 0,
};

for (const mode of ["practice", "mock", "study"] as const) {
  test(`Part 2 xử lý bản ghi khi hết giờ trong ${mode}`, async ({ page }) => {
    const mock = mode === "mock";
    const study = mode === "study";
    const activityId = "assigned-part-two";
    const otherPartThree = { ...partThreeQuestion, id: "learning:p3-2", prompt: "How do people keep learning?" };
    let submitted = false;
    const state = {
      id: "4".repeat(32),
      part: 2,
      revision: 4,
      status: "active",
      audio_required: true,
      question: partTwoQuestion,
      question_since: 0,
      turns: [],
    };
    await page.addInitScript(useSyntheticMicrophone);
    await page.addInitScript(() => Object.defineProperty(window, "speechSynthesis", { value: undefined }));
    await page.clock.install();
    await page.route("**/api/v1/**", async (route) => {
      const url = new URL(route.request().url());
      switch (url.pathname) {
        case "/api/v1/auth/me":
          return route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "fixture" } });
        case "/api/v1/speaking/topics":
          return route.fulfill({ json: [topic] });
        case "/api/v1/speaking/topics/learning":
          return route.fulfill({ json: { ...topic, questions: [partTwoQuestion, partThreeQuestion, otherPartThree] } });
        case "/api/v1/study/learning/assigned-part-two":
          return route.fulfill({
            json: {
              activity: { id: activityId, link: "/speaking", format: "speaking", resource_id: partTwoQuestion.id },
              title: "Luyện câu nói theo lộ trình",
              status: submitted ? "completed" : "active",
              completion_source: submitted ? "uc03_verified" : null,
              format: "speaking",
              can_start: !submitted,
            },
          });
        case "/api/v1/speaking/assess": {
          const form = route.request().postData() ?? "";
          expect(form.match(/name="practice_question_id"/g)).toHaveLength(1);
          expect(form).toContain(`name="practice_question_id"\r\n\r\n${partTwoQuestion.id}\r\n`);
          if (study) expect(form).toContain(`name="study_activity_id"\r\n\r\n${activityId}\r\n`);
          submitted = true;
          return route.fulfill({
            contentType: "application/x-ndjson",
            body:
              JSON.stringify({
                type: "result",
                result: { ...result, turns: [{ ...result.turns[0], part: 2, question: partTwoQuestion.prompt }] },
              }) + "\n",
          });
        }
        case "/api/v1/speaking/voices":
          return route.fulfill({ json: [] });
        case "/api/v1/speaking/mock/current":
          return route.fulfill({ body: "null", contentType: "application/json" });
        case "/api/v1/speaking/mock/start":
          return route.fulfill({ json: { state, token: null } });
        case "/api/v1/speaking/mock/prepare":
          return route.fulfill({ json: { ...state, question_since: await page.evaluate(() => Date.now() / 1000) } });
        case "/api/v1/speaking/respond":
          expect(route.request().postData()).toContain('name="time_limit"');
          return route.fulfill({ json: { ...state, part: 3, revision: 5, question: partThreeQuestion } });
        case "/api/v1/speaking/practice-question":
          expect(url.searchParams.get("part")).toBe("3");
          return route.fulfill({ json: partThreeQuestion });
        default:
          return route.fulfill({ status: 404, json: {} });
      }
    });
    if (mock) {
      await page.goto("/speaking?mode=mock");
      await page.getByRole("checkbox", { name: /Tôi đồng ý/ }).check();
      await page.getByRole("button", { name: "Bắt đầu thi thử" }).click();
    } else {
      const assigned = study ? `&study_activity=${activityId}&question=${partTwoQuestion.id}` : "";
      await page.goto(`/speaking?mode=review&section=parts${assigned}`);
      if (!study) await page.getByRole("button", { name: "Luyện tập ngay" }).click();
      await page.getByRole("checkbox", { name: /Tôi đồng ý/ }).check();
    }
    await expect(page.getByRole("heading", { name: partTwoQuestion.prompt })).toBeVisible();
    const prepare = page.getByRole("button", { name: /Bắt đầu .*chuẩn bị|Bắt đầu chuẩn bị/ });
    await prepare.click();
    await expect(prepare).toHaveCount(0);
    await expect(page.getByRole("timer", { name: "Thời gian chuẩn bị" })).toContainText(/01:00|00:59/);
    await page.clock.fastForward(60_000);
    await expect(page.getByRole("timer", { name: "Thời gian ghi âm" })).toContainText(/02:00|01:59/);
    // Keep enough real MediaRecorder samples before accelerating the application clock.
    await page.waitForTimeout(1_300);
    await page.clock.fastForward(120_000);
    if (!study) await expect(page.getByRole("heading", { name: partThreeQuestion.prompt })).toBeVisible();
    if (mock) return;
    if (study) {
      await expect(page.getByRole("button", { name: "Tiếp tục Part 3" })).toHaveCount(0);
    } else {
      await page.getByRole("button", { name: "Xem bản ghi Part 2" }).click();
    }
    await expect(page.getByRole("heading", { name: partTwoQuestion.prompt })).toBeVisible();
    await page.getByRole("button", { name: "Chấm câu trả lời" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Nộp bài" }).click();
    await expect(page.getByRole("heading", { name: "Kết quả Speaking" })).toBeVisible();
    expect(submitted).toBe(true);
    if (study) {
      await expect(page.getByText("Đã ghi nhận hoàn thành buổi học Speaking")).toBeVisible();
      await expect(page.getByText(/uc03_verified/)).toHaveCount(0);
      await expect(page.getByRole("link", { name: "Quay lại buổi học" })).toBeVisible();
      await page.setViewportSize({ width: 320, height: 640 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
      const roadmapLink = page.getByRole("link", { name: "Về lộ trình học" });
      await expect(roadmapLink).toBeVisible();
      const box = await roadmapLink.boundingBox();
      expect(box !== null && box.x >= 0 && box.x + box.width <= 320).toBe(true);
    }
  });
}

test("Part 2 trong phòng luyện nói chờ chuẩn bị và tự chuyển sang Part 3", async ({ page }) => {
  await page.clock.install();
  await page.addInitScript(useSyntheticMicrophone);
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/auth/me")
      return route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "fixture" } });
    if (path === "/api/v1/speaking/topics") return route.fulfill({ json: [topic] });
    return route.fulfill({ status: 404, json: {} });
  });
  let started = false;
  let ended = false;
  await page.routeWebSocket("**/api/v1/speaking/live", (socket) => {
    socket.onMessage((frame) => {
      if (typeof frame !== "string") return;
      const { type } = JSON.parse(frame);
      if (type === "start") {
        socket.send(JSON.stringify({ type: "ready" }));
        socket.send(JSON.stringify({ type: "turn_complete" }));
      } else if (type === "answer_start") {
        started = true;
      } else if (type === "answer_end") {
        ended = true;
        socket.send(JSON.stringify({ type: "transcript", role: "examiner", text: partThreeQuestion.prompt }));
        socket.send(JSON.stringify({ type: "turn_complete" }));
      }
    });
  });
  await page.goto("/speaking?mode=review&section=room");
  await page.getByLabel("Phần luyện").selectOption("2");
  await page.getByRole("checkbox", { name: /Tôi đồng ý/ }).check();
  await page.getByRole("button", { name: "Vào phòng luyện nói" }).click();
  await expect(page.getByRole("timer", { name: "Thời gian chuẩn bị" })).toContainText(/01:00|00:59/);
  expect(started).toBe(false);
  await page.clock.fastForward(60_000);
  await expect(page.getByRole("timer", { name: "Thời gian trả lời còn lại" })).toContainText(/02:00|01:59/);
  await expect.poll(() => started).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("silence-test-mic")));
  await page.clock.fastForward(6_000);
  expect(ended).toBe(false);
  await page.clock.fastForward(114_000);
  await expect(page.getByText(/^Part 3 · /)).toBeVisible();
  await page.getByText(/Transcript hội thoại/).click();
  await expect(page.getByText(partThreeQuestion.prompt)).toBeVisible();
  expect(ended).toBe(true);
});

test("khách ôn một câu, nhận kết quả có nguồn và dùng hết lượt", async ({ page }) => {
  let requests = 0;
  await page.addInitScript(useSyntheticMicrophone);
  await page.route("**/api/v1/**", async (route) => {
    switch (new URL(route.request().url()).pathname) {
      case "/api/v1/auth/me":
        return route.fulfill({ status: 401, json: {} });
      case "/api/v1/guest/trial":
        return route.fulfill({
          json: { features: { speaking: { limit: 1, used: requests, remaining: 1 - requests } } },
        });
      case "/api/v1/speaking/topics":
        return route.fulfill({ json: [topic] });
      case "/api/v1/speaking/voices":
        return route.fulfill({ json: [] });
      case "/api/v1/speaking/topics/learning":
        return route.fulfill({ json: { ...topic, questions: [question] } });
      case "/api/v1/speaking/assess":
        expect(route.request().postData()).toContain('name="audio"; filename="candidate.wav"');
        expect(route.request().postData()).toContain(question.id);
        requests++;
        return route.fulfill({
          contentType: "application/x-ndjson",
          body: [
            { type: "progress", stage: "score", status: "running", role: "single" },
            { type: "result", result },
          ]
            .map((frame) => JSON.stringify(frame))
            .join("\n"),
        });
      default:
        return route.fulfill({ status: 404 });
    }
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/speaking?mode=review");
  await expect(page.getByRole("tab")).toHaveText(["Ôn tập", "Thi thử"]);
  await expect(page.getByRole("heading", { name: "Chọn chủ đề để luyện tập" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("tab", { name: "Ôn tập" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Thi thử" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("heading", { name: "Đăng nhập để tiếp tục" })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("tab", { name: "Ôn tập" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("radio", { name: "Ôn luyện từng Part" }).check();
  await expect(page.getByText(/Còn 1\/1 lượt dùng thử/)).toBeVisible();
  await page.getByRole("button", { name: "Lưu đề Learning a skill" }).click();
  await page.getByRole("button", { name: "Đã lưu (1)" }).click();
  const card = page.getByRole("article").filter({ has: page.getByRole("heading", { name: topic.title }) });
  const centerX = (element: HTMLElement) => {
    const { left, width } = element.getBoundingClientRect();
    return left + width / 2;
  };
  const cardCenter = await card.evaluate(centerX);
  for (const name of ["Xem câu hỏi", "Luyện tập ngay"]) {
    const buttonCenter = await card.getByRole("button", { name, exact: true }).evaluate(centerX);
    expect(Math.abs(buttonCenter - cardCenter)).toBeLessThan(2);
  }
  await page.getByRole("button", { name: "Xem câu hỏi", exact: true }).click();
  const library = page.getByRole("dialog", { name: topic.title });
  await expect(library.getByText(/Giấy phép: SE373 group-authored/)).toBeVisible();
  await library.getByRole("radio", { name: "Part 1" }).check();
  await expect(library.getByRole("button", { name: "Luyện câu này" })).toBeVisible();
  await library.getByRole("button", { name: "Quay lại chủ đề" }).click();
  await page.getByRole("button", { name: "Luyện tập ngay" }).click();
  await expect(page.getByRole("heading", { name: question.prompt })).toBeVisible();
  await expect(page.getByRole("button", { name: "Chấm câu trả lời" })).toBeDisabled();
  await expect(page.getByRole("textbox", { name: "Câu trả lời bằng tiếng Anh" })).toHaveCount(0);
  await page.getByRole("checkbox", { name: /Tôi đồng ý/ }).check();
  await page.getByRole("button", { name: "Ghi âm", exact: true }).click();
  await expect(page.getByRole("timer")).toContainText("00:02");
  await page.getByRole("button", { name: "Dừng ghi âm", exact: true }).click();
  const player = page.getByRole("group", { name: "Trình phát bản ghi" });
  const speed = player.getByRole("combobox", { name: "Tốc độ phát bản thu" });
  const loop = player.getByRole("button", { name: "Lặp bản thu" });
  await expect(loop).toHaveAttribute("aria-pressed", "false");
  await speed.selectOption("0.5");
  await speed.selectOption("2");
  const recording = player.locator("audio");
  await player.getByRole("button", { name: "Phát bản thu" }).click();
  await expect(recording).toHaveJSProperty("ended", true);
  await loop.click();
  await expect(loop).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Ghi âm lại", exact: true }).click();
  await expect(page.getByRole("timer")).toContainText("00:02");
  await page.getByRole("button", { name: "Dừng ghi âm", exact: true }).click();
  await expect(loop).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("button", { name: "Chấm câu trả lời" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Nộp bài" }).click();
  await expect(page.getByRole("heading", { name: "Kết quả Speaking" })).toBeVisible();
  await expect(page.getByRole("article", { name: "Pronunciation" })).toBeVisible();
  await expect(page.getByText(/Kết quả dùng thử không được lưu/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Transcript và dẫn chứng" })).toBeVisible();
  await page.getByRole("button", { name: "Xem trong bài" }).click();
  await expect(page.getByRole("region", { name: "Transcript câu 1" })).toContainText("I enjoy");
  await page.getByRole("button", { name: "Quay lại" }).click();
  await expect(page.getByText(/đã dùng hết lượt thử/)).toBeVisible();
  expect(requests).toBe(1);
});

test("học viên có hội thoại trong Ôn tập và mở lịch sử thi thử bằng nút", async ({ page }) => {
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    switch (url.pathname) {
      case "/api/v1/auth/me":
        return route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "fixture" } });
      case "/api/v1/speaking/topics":
        return route.fulfill({ json: [topic] });
      case "/api/v1/speaking/voices":
        return route.fulfill({ json: [] });
      case "/api/v1/speaking/mock/current":
        return route.fulfill({ body: "null", contentType: "application/json" });
      case "/api/v1/speaking/history":
        if (url.searchParams.get("limit") === "30") expect(url.searchParams.get("mode")).toBe("mock");
        return route.fulfill({ json: { entries: [], total: 0, mock_total: 0, summaries: [] } });
      default:
        return route.fulfill({ status: 404, json: {} });
    }
  });
  await page.goto("/speaking");
  await expect(page.getByRole("heading", { name: "Phòng luyện nói của bạn" })).toBeVisible();
  await page.getByRole("button", { name: "Thử loa / tai nghe" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Đã phát “Hello AIELTS”" })).toBeVisible();
  await expect(page.getByRole("tab")).toHaveText(["Ôn tập", "Thi thử"]);
  await page.getByRole("tab", { name: "Thi thử" }).click();
  await expect(page.getByRole("button", { name: "Bắt đầu thi thử" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "Gửi giáo viên" })).toHaveCount(0);
  await expect(page.getByRole("checkbox", { name: /Giữ bản ghi/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Lịch sử thi thử (0)" }).click();
  const history = page.getByRole("dialog", { name: "Lịch sử thi thử" });
  await expect(history.getByRole("heading", { name: "Chưa có bài thi thử đã hoàn thành" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(history).toHaveCount(0);
});

test("phòng luyện nói kết nối lại rồi cho học viên mở, tắt micro và gửi lượt trả lời", async ({ page }) => {
  const audio = Buffer.alloc(2_400).toString("base64");
  let attempts = 0;
  let audioFrames = 0;
  let finishQuestion: (() => void) | undefined;
  await page.addInitScript(useSyntheticMicrophone);
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/auth/me")
      return route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "fixture" } });
    if (path === "/api/v1/speaking/topics") return route.fulfill({ json: [topic] });
    if (path === "/api/v1/speaking/history")
      return route.fulfill({ json: { entries: [], total: 0, mock_total: 0, summaries: [] } });
    if (path === "/api/v1/speaking/reporting/classes")
      return route.fulfill({ json: { classes: [], review_available: false } });
    if (path === "/api/v1/speaking/assess") {
      expect(route.request().postData()).toContain('name="room_mode"');
      return route.fulfill({
        contentType: "application/x-ndjson",
        body: [
          { type: "progress", stage: "score", status: "running", role: "single" },
          { type: "result", result },
        ]
          .map((frame) => JSON.stringify(frame))
          .join("\n"),
      });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.routeWebSocket("**/api/v1/speaking/live", (socket) => {
    const attempt = ++attempts;
    socket.onMessage((frame) => {
      if (typeof frame !== "string") {
        audioFrames++;
        return;
      }
      const send = (message: object) => socket.send(JSON.stringify(message));
      const { type } = JSON.parse(frame);
      if (type === "start" && attempt === 1) {
        send({ type: "error", detail: "Giám khảo chưa kết nối được." });
      } else if (type === "start") {
        send({ type: "ready" });
        send({ type: "transcript", role: "examiner", text: "What skill" });
        send({ type: "audio", data: audio });
        finishQuestion = () => {
          send({ type: "transcript", role: "examiner", text: " do you enjoy?" });
          send({ type: "turn_complete" });
        };
      } else if (type === "answer_end") {
        send({ type: "transcript", role: "user", text: transcript });
        send({ type: "audio", data: audio });
        send({ type: "turn_complete" });
      }
    });
  });
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/speaking?mode=review&section=room");
  const enter = page.getByRole("button", { name: "Vào phòng luyện nói" });
  await expect(enter).toBeDisabled();
  await page.getByRole("checkbox", { name: /Tôi đồng ý/ }).check();
  await expect(enter).toBeEnabled();
  await enter.click();
  await expect(page.getByRole("alert").filter({ hasText: "Giám khảo chưa kết nối được." })).toBeVisible();
  await page.getByRole("button", { name: "Thử kết nối lại" }).click();
  const room = page.getByRole("region", { name: "Phòng luyện nói", exact: true });
  const transcriptDrawer = room.getByText(/Transcript hội thoại/);
  await expect(transcriptDrawer).toBeVisible();
  await expect(room.getByRole("list", { name: "Hội thoại trực tiếp" })).toBeHidden();
  await transcriptDrawer.click();
  await expect(room.getByRole("paragraph").filter({ hasText: /^What skill$/ })).toBeVisible();
  expect(audioFrames).toBe(0);
  finishQuestion?.();
  const caption = room.getByRole("paragraph").filter({ hasText: question.prompt });
  await expect(caption).toBeVisible();
  await transcriptDrawer.click();
  await expect(room.getByRole("list", { name: "Hội thoại trực tiếp" })).toBeHidden();
  const mute = page.getByRole("button", { name: "Tắt micro", exact: true });
  await expect(room.getByRole("status")).toHaveText("Đang ghi âm");
  const liveCaption = room.getByRole("region", { name: "Lời nói trực tiếp của bạn" });
  await expect(liveCaption).toBeVisible();
  const subtitles = room.getByRole("button", { name: "Phụ đề" });
  await subtitles.click();
  await expect(liveCaption).toBeHidden();
  await subtitles.click();
  await expect(liveCaption).toBeVisible();
  const hold = room.getByRole("button", { name: "Giữ lượt" });
  await hold.click();
  await expect(room.getByRole("button", { name: "Nói xong" })).toBeVisible();
  await hold.click();
  await expect.poll(() => audioFrames).toBeGreaterThan(0);
  await mute.click();
  await expect(room.getByRole("status")).toHaveText("Micro đang tắt");
  await page.getByRole("button", { name: "Bật lại micro" }).click();
  await page.evaluate(() => window.dispatchEvent(new Event("silence-test-mic")));
  await transcriptDrawer.click();
  await expect(room.getByRole("list", { name: "Hội thoại trực tiếp" })).toContainText(transcript, { timeout: 9_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Kết thúc hội thoại" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Kết thúc & Chấm điểm", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Kết quả Speaking" })).toBeVisible();
  await expect(page.getByText("Bản ghi toàn bộ phiên luyện nói (từ đầu đến cuối)")).toBeVisible();
  await page.getByRole("button", { name: "Quay lại" }).click();
  await expect(enter).toBeFocused();
  await page.reload();
  await page.getByText("Lịch sử phiên luyện nói", { exact: true }).click();
  const saved = page.getByRole("button", { name: "Tải bản ghi" });
  await expect(saved).toHaveCount(1);
  const downloaded = page.waitForEvent("download");
  await saved.click();
  expect((await downloaded).suggestedFilename()).toMatch(/^aielts-luyen-noi-[\w-]+\.wav$/);
  await page.getByRole("button", { name: "Xóa", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Xóa bản ghi", exact: true }).click();
  await expect(saved).toHaveCount(0);
});

test("đồng ý ở phòng chờ, nghe câu đầu tự động và gửi bản ghi trong phòng thi", async ({ page }) => {
  const state = {
    id: "2".repeat(32),
    part: 1,
    revision: 0,
    status: "active",
    question,
    turns: [],
    result: null,
  };
  const nextQuestion = { ...question, id: "learning:p1-2", prompt: "Who taught you that skill?" };
  // Half a second of 16 kHz mono PCM for the browser's audio playback path.
  const wave = Buffer.alloc(44 + 16_000);
  Buffer.from("52494646a43e000057415645666d74201000000001000100803e0000007d00000200100064617461803e0000", "hex").copy(
    wave,
  );
  const readQuestions = new Set<string>();
  await page.addInitScript(useSyntheticMicrophone);
  await page.addInitScript(() => Object.defineProperty(window, "speechSynthesis", { value: undefined }));
  await page.route("**/api/v1/**", async (route) => {
    switch (new URL(route.request().url()).pathname) {
      case "/api/v1/auth/me":
        return route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "fixture" } });
      case "/api/v1/speaking/topics":
        return route.fulfill({ json: [topic] });
      case "/api/v1/speaking/voices":
        return route.fulfill({ json: [] });
      case "/api/v1/speaking/mock/current":
        return route.fulfill({ body: "null", contentType: "application/json" });
      case "/api/v1/speaking/mock/start":
        expect(route.request().postDataJSON()).toEqual({
          retain_audio: true,
          audio_required: true,
          prepare_after_prompt: true,
        });
        return route.fulfill({ json: { state, token: null } });
      case "/api/v1/speaking/question-audio": {
        const body = route.request().postDataJSON();
        expect(body.session_id).toBe(state.id);
        readQuestions.add(body.question_id);
        return route.fulfill({ contentType: "audio/wav", body: wave });
      }
      case "/api/v1/speaking/respond":
        expect(route.request().postData()).toMatch(/name="consent"\r\n\r\ntrue/);
        return route.fulfill({
          json: { ...state, revision: 1, question: nextQuestion, turns: [result.turns[0]] },
        });
      case "/api/v1/speaking/history":
        return route.fulfill({ json: { entries: [], total: 0, mock_total: 0, summaries: [] } });
      default:
        return route.fulfill({ status: 404, json: {} });
    }
  });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/speaking?mode=mock");
  const start = page.getByRole("button", { name: "Bắt đầu thi thử" });
  await expect(start).toBeDisabled();
  await expect(page.getByText("Tùy chọn thi")).toHaveCount(0);
  await expect(page.getByLabel("Hình thức trả lời")).toHaveCount(0);
  await page.getByRole("checkbox", { name: /Tôi đồng ý/ }).check();
  await expect(start).toBeEnabled();
  expect(readQuestions.size).toBe(0);
  await start.click();
  await expect(page.getByRole("heading", { name: question.prompt })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Examiner đang đọc câu hỏi" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  expect([...readQuestions]).toEqual([question.id]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.getByRole("button", { name: "Ghi âm", exact: true }).click();
  await expect(page.getByRole("timer")).toContainText("00:02");
  await page.getByRole("button", { name: "Dừng ghi âm", exact: true }).click();
  await page.getByRole("button", { name: "Gửi câu trả lời" }).click();
  await expect(page.getByRole("heading", { name: nextQuestion.prompt })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Examiner đang đọc câu hỏi" })).toBeVisible();
  expect([...readQuestions]).toEqual([question.id, nextQuestion.id]);
  await page.getByRole("button", { name: "Tạm rời phòng" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Tạm rời phòng" }).click();
  await expect(start).toBeDisabled();
  await expect(page.getByText("Tùy chọn thi")).toHaveCount(0);
});

test("khôi phục đủ chín lượt thi thử rồi chấm với hai giám khảo", async ({ page }) => {
  const state = {
    id: "1".repeat(32),
    part: 3,
    revision: 9,
    status: "ready",
    question: null,
    turns: Array.from({ length: 9 }, (_, index) => ({ ...result.turns[0], id: index + 1 })),
    result: null,
  };
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => new MediaStream();
  });
  await page.route("**/api/v1/**", async (route) => {
    switch (new URL(route.request().url()).pathname) {
      case "/api/v1/auth/me":
        return route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "fixture" } });
      case "/api/v1/speaking/topics":
        return route.fulfill({ json: [topic] });
      case "/api/v1/speaking/voices":
        return route.fulfill({ json: [] });
      case "/api/v1/speaking/mock/current":
      case "/api/v1/speaking/resume":
        return route.fulfill({ json: state });
      case "/api/v1/speaking/mock/start":
        expect(route.request().postDataJSON()).toEqual({
          retain_audio: true,
          replace_session_id: state.id,
          audio_required: true,
          prepare_after_prompt: true,
        });
        return route.fulfill({
          json: {
            state: { ...state, id: "3".repeat(32), part: 1, turns: [], question, status: "active" },
            token: null,
          },
        });
      case "/api/v1/speaking/history":
        return route.fulfill({ json: { entries: [], total: 0, mock_total: 0, summaries: [] } });
      case "/api/v1/speaking/evaluate":
        expect(route.request().postDataJSON()).toMatchObject({
          session_id: state.id,
          consent: true,
          grading_mode: "panel",
        });
        return route.fulfill({ json: result });
      default:
        return route.fulfill({ status: 404, json: {} });
    }
  });
  await page.goto("/speaking?mode=mock");
  const resume = page.getByRole("button", { name: "Khôi phục phiên đã lưu" });
  await expect(resume).toBeDisabled();
  await expect(page.getByText("Tùy chọn thi")).toHaveCount(0);
  await page.getByRole("checkbox", { name: /Tôi đồng ý/ }).check();
  await expect(resume).toBeEnabled();
  await page.getByRole("button", { name: "Bắt đầu phiên mới", exact: true }).click();
  const replace = page.getByRole("dialog", { name: "Bắt đầu phiên mới?" });
  await expect(replace).toContainText("phiên đang dở cùng câu trả lời và bản thu");
  await page.keyboard.press("Escape");
  await expect(replace).toBeHidden();
  await resume.click();
  await expect(page.getByText("9/9 lượt đã lưu")).toBeVisible();
  await expect(page.getByRole("button", { name: "Xóa phiên" })).toBeHidden();
  await page.getByText("Quản lý phiên", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Đồng bộ phiên" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Xóa phiên" })).toBeVisible();
  await page.getByText("Quản lý phiên", { exact: true }).click();
  await expect(page.getByText("Hội thoại đã lưu (9 lượt)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Chấm toàn phiên" })).toBeEnabled();
  await page.getByRole("button", { name: "Chấm với 2 giám khảo" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Nộp bài" }).click();
  await expect(page.getByRole("heading", { name: "Kết quả Speaking" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Bắt đầu bài thi mới" })).toBeVisible();
  await page.getByRole("button", { name: "Bắt đầu bài thi mới" }).click();
  await page.getByRole("checkbox", { name: /Tôi đồng ý/ }).check();
  await page.getByRole("button", { name: "Bắt đầu phiên mới", exact: true }).click();
  await replace.getByRole("button", { name: "Đồng ý và bắt đầu phiên mới" }).click();
  await expect(page.getByRole("heading", { name: question.prompt })).toBeVisible();
});

test("rớt WebSocket vẫn lưu bản ghi hội thoại và Xóa lịch sử học tập dọn sạch IndexedDB theo tài khoản", async ({
  page,
}) => {
  const audio = Buffer.alloc(2_400).toString("base64");
  let audioFrames = 0;
  let loggedIn = true;
  let closeSocket: (() => Promise<void>) | undefined;
  await page.addInitScript(useSyntheticMicrophone);
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/auth/me") {
      return loggedIn
        ? route.fulfill({ json: { role: "learner", display_name: "Học viên thử", actor_id: "fixture-erase" } })
        : route.fulfill({ status: 401, json: {} });
    }
    if (path === "/api/v1/auth/learning-erasure") {
      if (route.request().method() === "POST") {
        loggedIn = false;
        return route.fulfill({ json: { status: "pending", receipt: "ER-E2E" } });
      }
      return route.fulfill({ json: { status: "none" } });
    }
    if (path === "/api/v1/speaking/topics") return route.fulfill({ json: [topic] });
    if (path === "/api/v1/speaking/history")
      return route.fulfill({ json: { entries: [], total: 0, mock_total: 0, summaries: [] } });
    if (path === "/api/v1/speaking/reporting/classes")
      return route.fulfill({ json: { classes: [], review_available: false } });
    if (path === "/api/v1/speaking/assess") {
      return route.fulfill({
        contentType: "application/x-ndjson",
        body: [
          { type: "progress", stage: "score", status: "running", role: "single" },
          { type: "result", result },
        ]
          .map((frame) => JSON.stringify(frame))
          .join("\n"),
      });
    }
    return route.fulfill({ status: 404, json: {} });
  });
  await page.routeWebSocket("**/api/v1/speaking/live", (socket) => {
    closeSocket = () => socket.close();
    socket.onMessage((frame) => {
      if (typeof frame !== "string") {
        audioFrames++;
        return;
      }
      const { type } = JSON.parse(frame);
      if (type === "start") {
        socket.send(JSON.stringify({ type: "ready" }));
        socket.send(JSON.stringify({ type: "audio", data: audio }));
        socket.send(JSON.stringify({ type: "turn_complete" }));
      }
    });
  });

  await page.goto("/speaking?mode=review&section=room");
  await page.getByRole("checkbox", { name: /Tôi đồng ý/ }).check();
  await page.getByRole("button", { name: "Vào phòng luyện nói" }).click();
  await expect.poll(() => audioFrames).toBeGreaterThan(0);

  // Giả lập rớt WebSocket giữa chừng sau khi micro đã gửi dữ liệu -> bấm kết thúc vẫn mở xác nhận chấm điểm
  await closeSocket?.();
  await expect(page.getByRole("alert")).toContainText("Kết nối phòng nói đã đóng");
  await page.getByRole("button", { name: "Kết thúc hội thoại" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Kết thúc & Chấm điểm", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Kết quả Speaking" })).toBeVisible();
  await expect(page.getByText("Bản ghi toàn bộ phiên luyện nói (từ đầu đến cuối)")).toBeVisible();
  await page.getByRole("button", { name: "Quay lại" }).click();

  // Mở lịch sử phòng chờ -> bản ghi có đủ kết quả chấm IELTS và nút tải bản ghi
  await page.getByText("Lịch sử phiên luyện nói", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Xem phân tích & điểm IELTS" })).toHaveCount(1);
  const saved = page.getByRole("button", { name: "Tải bản ghi" });
  await expect(saved).toHaveCount(1);

  // Vào trang tài khoản và Xóa lịch sử học tập -> bản thu IndexedDB của tài khoản bị xóa
  await page.goto("/account");
  await page.getByLabel(/Mật khẩu để xác nhận xóa/).fill("secret123");
  await page.getByRole("button", { name: "Xóa lịch sử học tập" }).click();
  const dialog = page.getByRole("dialog", { name: "Xóa lịch sử học tập?" });
  await dialog.getByRole("textbox").fill("XÓA");
  await dialog.getByRole("button", { name: "Gửi yêu cầu xóa" }).click();

  // Đăng nhập lại với cùng actor_id -> bản thu IndexedDB không còn đọc lại được
  loggedIn = true;
  await page.goto("/speaking?mode=review&section=room");
  await page.getByText("Lịch sử phiên luyện nói", { exact: true }).click();
  await expect(page.getByRole("button", { name: "Tải bản ghi" })).toHaveCount(0);
});
