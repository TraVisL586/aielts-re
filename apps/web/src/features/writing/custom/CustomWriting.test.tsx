import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assessment, essay } from "../../../../tests/fixtures/writing";
import { jsonResponse } from "../../../../tests/fixtures/http";
import { useFocusMode } from "../../../app/providers";
import { fireEvent, renderWithProviders, screen, waitFor, within } from "../../../test/render";
import type { RunEvent } from "../../../types/writingRun";
import { CustomWritingRoute } from "./CustomWritingRoute";

const RUN = "custom-run";
const TASK1_PROMPT = "The chart below shows the number of visitors to three museums between 2000 and 2020.";
const json = (value: unknown, status = 200) => jsonResponse(JSON.stringify(value), { status });

function context(status: "needs_review" | "confirmed", value: number | null = 120) {
  return {
    context_id: "ctx-upload",
    revision: status === "confirmed" ? 2 : 1,
    schema_version: "task1-context-v1",
    source: "upload",
    preset_id: null,
    status,
    prompt: TASK1_PROMPT,
    context_sha256: "hash",
    validation_issues: status === "confirmed" ? [] : ["Giá trị năm 2020 khó đọc."],
    data: {
      panels: [
        {
          kind: "chart",
          chart_type: "bar",
          title: "Museum visitors",
          unit: "thousand",
          series: [{ label: "Museum A", values: [{ category: "2000", value, precision: "approximate" }] }],
        },
      ],
      uncertainties: ["Nhãn trục tung mờ"],
    },
  };
}

function event(seq: number, stage: RunEvent["stage"], status: RunEvent["status"]): RunEvent {
  return {
    run_id: RUN,
    seq,
    stage,
    node: stage,
    status,
    operation: null,
    attempt: 1,
    step_budget: { used: seq, limit: 12 },
  };
}

type Call = { url: string; method: string; body: unknown };

/** Backend giả: đọc ảnh → dữ kiện cần kiểm, xác nhận → đã xác nhận, rồi /writing/runs như phòng viết thường. */
function stubBackend() {
  const calls: Call[] = [];
  let task: "task1" | "task2" = "task2";
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      calls.push({ url, method, body: typeof init?.body === "string" ? JSON.parse(init.body) : init?.body });
      if (method === "POST" && url.endsWith("/api/v1/writing/task1-context")) return json(context("needs_review"));
      if (method === "POST" && url.endsWith("/task1-context/ctx-upload/confirm"))
        return json(context("confirmed", 135));
      if (method === "POST" && url.endsWith("/api/v1/writing/runs")) {
        task = (calls[calls.length - 1].body as { task_type: "task1" | "task2" }).task_type;
        return json(
          { run_id: RUN, status: "queued", poll_url: `/runs/${RUN}`, result_url: `/runs/${RUN}/result` },
          202,
        );
      }
      if (url.includes(`/runs/${RUN}?`)) {
        return json({
          run_id: RUN,
          status: "succeeded",
          step_budget: { used: 2, limit: 12 },
          events: [event(1, "metrics", "completed"), event(2, "finalization", "completed")],
          next_seq: 2,
          has_more: false,
          result_url: `/runs/${RUN}/result`,
          error: null,
        });
      }
      if (url.endsWith(`/runs/${RUN}/result`)) return json(assessment(essay, task));
      return json({ detail: "not stubbed" }, 404);
    }),
  );
  return calls;
}

function FocusProbe() {
  const focus = useFocusMode();
  return (
    <div>
      <p data-testid="focus-title">{focus.active ? focus.title : "không tập trung"}</p>
      <button type="button" onClick={focus.requestExit}>
        Thoát (shell)
      </button>
    </div>
  );
}

function renderCustom() {
  return renderWithProviders(
    <>
      <FocusProbe />
      <CustomWritingRoute />
    </>,
    {
      route: "/writing/custom",
      path: "/writing/custom",
      session: "learner",
      extraRoutes: [{ path: "/writing", element: <p>Danh sách đề</p> }],
    },
  );
}

const promptBox = () => screen.getByRole("textbox", { name: /Đề bài/ });
const startButton = () => screen.getByRole("button", { name: "Bắt đầu viết" });
const png = (size = 1024) => new File([new Uint8Array(size)], "chart.png", { type: "image/png" });

beforeEach(() => {
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => "blob:chart"), revokeObjectURL: vi.fn() }));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("CustomWritingRoute — đề tự soạn", () => {
  it("Task 2: nhập đề rồi vào phòng viết với đúng đề đó", () => {
    stubBackend();
    renderCustom();
    expect(screen.getByTestId("focus-title").textContent).toBe("Đề tự soạn");
    expect(startButton()).toHaveProperty("disabled", true);
    fireEvent.change(promptBox(), { target: { value: "  Some people think homework should be banned.  " } });
    fireEvent.click(startButton());
    expect(screen.getByTestId("focus-title").textContent).toBe("Task 2 · Đề tự soạn");
    expect(screen.getByText("Some people think homework should be banned.")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: "Bài làm của bạn" })).toBeTruthy();
  });

  it("đã nhập đề mà bấm Thoát: hỏi trước khi xóa", () => {
    stubBackend();
    renderCustom();
    fireEvent.change(promptBox(), { target: { value: "Draft prompt" } });
    fireEvent.click(screen.getByRole("button", { name: "Thoát (shell)" }));
    const dialog = screen.getByRole("dialog", { name: "Rời trang soạn đề?" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Ở lại" }));
    expect(promptBox()).toHaveProperty("value", "Draft prompt");
  });

  it("Task 1: từ chối ảnh sai định dạng hoặc quá 5 MB", () => {
    stubBackend();
    renderCustom();
    fireEvent.click(screen.getByRole("radio", { name: "Task 1" }));
    const file = screen.getByLabelText(/Ảnh đề Task 1/);
    fireEvent.change(file, { target: { files: [new File(["x"], "chart.gif", { type: "image/gif" })] } });
    expect(screen.getByText("Chỉ nhận ảnh PNG, JPEG hoặc WebP.")).toBeTruthy();
    fireEvent.change(file, { target: { files: [png(5 * 1024 * 1024 + 1)] } });
    expect(screen.getByText("Ảnh lớn hơn 5 MB. Hãy chọn ảnh nhỏ hơn.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Đọc dữ kiện từ ảnh" })).toHaveProperty("disabled", true);
  });

  it("Task 1: đọc ảnh, sửa và xác nhận dữ kiện, rồi chấm kèm đúng context", async () => {
    const calls = stubBackend();
    renderCustom();
    fireEvent.click(screen.getByRole("radio", { name: "Task 1" }));
    fireEvent.change(promptBox(), { target: { value: TASK1_PROMPT } });
    fireEvent.change(screen.getByLabelText(/Ảnh đề Task 1/), { target: { files: [png()] } });
    fireEvent.click(screen.getByRole("button", { name: "Đọc dữ kiện từ ảnh" }));

    const review = await screen.findByRole("region", { name: "Kiểm tra dữ kiện đọc từ ảnh" });
    expect(within(review).getByText("Cần kiểm tra")).toBeTruthy();
    expect(within(review).getByText("Giá trị năm 2020 khó đọc.")).toBeTruthy();
    expect(startButton()).toHaveProperty("disabled", true);

    fireEvent.change(within(review).getByRole("spinbutton", { name: "Giá trị dòng 1" }), { target: { value: "135" } });
    fireEvent.click(within(review).getByRole("button", { name: "Đã đối chiếu: Nhãn trục tung mờ" }));
    fireEvent.click(within(review).getByRole("button", { name: "Tôi đã đối chiếu ảnh và xác nhận dữ kiện" }));
    expect(await within(review).findByText("Đã xác nhận")).toBeTruthy();

    const confirm = calls.find((call) => call.url.endsWith("/confirm"))!;
    expect(confirm.body).toMatchObject({
      revision: 1,
      data: {
        panels: [{ series: [{ values: [{ category: "2000", value: 135, precision: "approximate" }] }] }],
        uncertainties: [],
      },
    });

    fireEvent.click(startButton());
    expect(screen.getByRole("img", { name: "Ảnh đề Task 1 bạn đã tải lên" }).getAttribute("src")).toBe("blob:chart");
    fireEvent.change(screen.getByRole("textbox", { name: "Bài làm của bạn" }), { target: { value: essay } });
    fireEvent.click(screen.getByRole("button", { name: "Nộp bài để chấm" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Nộp bài" }));
    await waitFor(() => expect(calls.some((call) => call.url.endsWith("/api/v1/writing/runs"))).toBe(true));
    expect(calls.find((call) => call.url.endsWith("/api/v1/writing/runs"))!.body).toMatchObject({
      task_type: "task1",
      prompt: TASK1_PROMPT,
      context_id: "ctx-upload",
      context_revision: 2,
    });
  });

  it("sửa đề sau khi đã đọc ảnh thì bỏ dữ kiện cũ", async () => {
    stubBackend();
    renderCustom();
    fireEvent.click(screen.getByRole("radio", { name: "Task 1" }));
    fireEvent.change(promptBox(), { target: { value: TASK1_PROMPT } });
    fireEvent.change(screen.getByLabelText(/Ảnh đề Task 1/), { target: { files: [png()] } });
    fireEvent.click(screen.getByRole("button", { name: "Đọc dữ kiện từ ảnh" }));
    await screen.findByRole("region", { name: "Kiểm tra dữ kiện đọc từ ảnh" });
    fireEvent.change(promptBox(), { target: { value: `${TASK1_PROMPT} Summarise.` } });
    expect(screen.queryByRole("region", { name: "Kiểm tra dữ kiện đọc từ ảnh" })).toBeNull();
    expect(screen.getByRole("button", { name: "Đọc dữ kiện từ ảnh" })).toHaveProperty("disabled", false);
  });
});
