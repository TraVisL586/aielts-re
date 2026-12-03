import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import {
  ClayButton,
  ConfirmDialog,
  EstimateLabel,
  Field,
  IconButton,
  Input,
  NotImplemented,
  PendingReviewNotice,
  ProgressBar,
  SourceAttribution,
  Tabs,
  Toast,
  compliance,
} from "..";

describe("ClayButton", () => {
  it("loading khóa nút và đặt aria-busy", () => {
    render(<ClayButton loading>Nộp bài</ClayButton>);
    const button = screen.getByRole("button", { name: "Nộp bài" });
    expect(button).toHaveProperty("disabled", true);
    expect(button.getAttribute("aria-busy")).toBe("true");
  });

  it("có to thì là link", () => {
    render(
      <MemoryRouter>
        <ClayButton to="/writing">Bắt đầu</ClayButton>
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Bắt đầu" }).getAttribute("href")).toBe("/writing");
  });
});

it("IconButton lấy label làm tên truy cập", () => {
  render(<IconButton label="Đóng" icon={<span>x</span>} />);
  expect(screen.getByRole("button", { name: "Đóng" })).toBeTruthy();
});

it("Field nối label, hint, error vào control", () => {
  render(
    <Field label="Email" hint="Dùng email trường" error="Sai định dạng">
      <Input />
    </Field>,
  );
  const input = screen.getByLabelText("Email");
  expect(input.getAttribute("aria-invalid")).toBe("true");
  const described = input.getAttribute("aria-describedby")!.split(" ");
  expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual([
    "Dùng email trường",
    "Sai định dạng",
  ]);
});

it("Tabs đổi tab bằng mũi tên và bỏ qua tab bị khóa", () => {
  function Demo() {
    const [value, setValue] = useState<"a" | "b" | "c">("a");
    return (
      <Tabs
        label="Màn"
        value={value}
        onChange={setValue}
        items={[
          { value: "a", label: "A" },
          { value: "b", label: "B", disabled: true },
          { value: "c", label: "C" },
        ]}
      />
    );
  }
  render(<Demo />);
  fireEvent.keyDown(screen.getByRole("tab", { name: "A" }), {
    key: "ArrowRight",
  });
  expect(screen.getByRole("tab", { name: "C" }).getAttribute("aria-selected")).toBe("true");
  expect(screen.getByRole("tab", { name: "C" }).tabIndex).toBe(0);
});

describe("EstimateLabel", () => {
  it("hiển thị band đúng như server trả, kèm nhãn nguồn", () => {
    render(<EstimateLabel value={6.25} kind="ai" caption="Band tổng" />);
    const label = screen.getByLabelText(/Band tổng: band 6\.3|Band tổng: band 6\.2/);
    expect(label.textContent).toContain("Ước lượng · AI");
  });

  it("phân biệt giáo viên đã duyệt", () => {
    render(<EstimateLabel value={7} kind="teacher-approved" />);
    expect(screen.getByText("Giáo viên đã duyệt")).toBeTruthy();
    expect(screen.getByText("7.0")).toBeTruthy();
  });
});

it("PendingReviewNotice không hiện số", () => {
  render(<PendingReviewNotice />);
  expect(screen.getByRole("status").textContent).toBe(compliance.PENDING_TEACHER_REVIEW);
});

it("NotImplemented hiện badge 501", () => {
  render(<NotImplemented label="Xuất PDF" />);
  expect(screen.getByText(compliance.NOT_IMPLEMENTED)).toBeTruthy();
});

it("SourceAttribution không render khi thiếu license", () => {
  const { container } = render(<SourceAttribution source="X" license={undefined} />);
  expect(container.textContent).toBe("");
  render(<SourceAttribution source="Nguồn A" license="CC BY 4.0" />);
  expect(screen.getByText(/Giấy phép: CC BY 4\.0/)).toBeTruthy();
});

it("ProgressBar giới hạn giá trị trong khoảng", () => {
  render(<ProgressBar value={140} max={100} label="Tiến độ" />);
  expect(screen.getByRole("progressbar", { name: "Tiến độ" }).getAttribute("aria-valuenow")).toBe("100");
});

it("ConfirmDialog với requireText chỉ bật nút khi gõ đúng", () => {
  const onConfirm = vi.fn();
  render(
    <ConfirmDialog
      open
      onCancel={() => undefined}
      onConfirm={onConfirm}
      title="Xóa?"
      consequence="Không thể hoàn tác."
      confirmLabel="Xóa vĩnh viễn"
      requireText="XOA"
    />,
  );
  const confirm = screen.getByRole("button", {
    name: "Xóa vĩnh viễn",
    hidden: true,
  });
  expect(confirm).toHaveProperty("disabled", true);
  fireEvent.change(screen.getByLabelText('Gõ "XOA" để xác nhận'), {
    target: { value: "XOA" },
  });
  expect(confirm).toHaveProperty("disabled", false);
  fireEvent.click(confirm);
  expect(onConfirm).toHaveBeenCalledOnce();
});

describe("Toast", () => {
  it("hiển thị với role status, xử lý nút hành động và nút đóng", () => {
    const onAction = vi.fn();
    const onDismiss = vi.fn();
    render(
      <Toast
        tone="success"
        message="Đã lưu thẻ vào sổ tay."
        action={{ label: "Xem thẻ", onClick: onAction }}
        onDismiss={onDismiss}
      />,
    );
    expect(screen.getByRole("status").textContent).toContain("Đã lưu thẻ vào sổ tay.");
    fireEvent.click(screen.getByRole("button", { name: "Xem thẻ" }));
    expect(onAction).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Đóng thông báo" }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("ẩn hoàn toàn khi open=false", () => {
    render(<Toast open={false} message="Ẩn" />);
    expect(screen.queryByRole("status")).toBeNull();
  });
});
