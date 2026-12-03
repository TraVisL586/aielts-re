import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { clearWorkspaceScrollPositions, WorkspaceScroll } from "./WorkspaceScroll";

afterEach(() => {
  clearWorkspaceScrollPositions();
  window.sessionStorage.clear();
});

describe("WorkspaceScroll", () => {
  it("có role region, aria-label, tabIndex=0 và khôi phục scrollTop theo scrollKey", () => {
    const { unmount } = render(
      <WorkspaceScroll label="Sổ tay từ vựng" scrollKey="notebook-test">
        <p>Mục 1</p>
      </WorkspaceScroll>,
    );
    const region = screen.getByRole("region", { name: "Sổ tay từ vựng" });
    expect(region.tabIndex).toBe(0);

    Object.defineProperty(region, "scrollTop", { value: 240, writable: true });
    fireEvent.scroll(region);
    unmount();

    render(
      <WorkspaceScroll label="Sổ tay từ vựng" scrollKey="notebook-test">
        <p>Mục 1</p>
      </WorkspaceScroll>,
    );
    expect(screen.getByRole("region", { name: "Sổ tay từ vựng" }).scrollTop).toBe(240);
  });
});
