/**
 * Tiện ích test dùng chung cho mọi module. Dùng thay cho việc tự dựng router/provider trong từng file test.
 *
 *   import { renderWithProviders, screen } from "../../test/render";
 *   renderWithProviders(<WritingRoomsRoute />, { route: "/writing", session: "learner" });
 *
 * Chọn phần tử theo role/label (screen.getByRole…), không theo class CSS.
 */
import { render, type RenderOptions } from "@testing-library/react";
import type { ReactElement } from "react";
import { createMemoryRouter, Outlet, RouterProvider, type RouteObject } from "react-router-dom";
import { FocusModeProvider } from "../app/providers/FocusModeProvider";
import { MotionProvider } from "../design-system";
import { SessionProvider, type Session, type SessionRole } from "../features/auth";

export interface RenderWithProvidersOptions extends Omit<RenderOptions, "wrapper"> {
  /** URL ban đầu, ví dụ "/vocabulary?screen=review". */
  route?: string;
  /** Mẫu path để đọc useParams, ví dụ "/writing/:roomId". Mặc định khớp mọi đường dẫn. */
  path?: string;
  /** "guest" (mặc định) | "learner" | "teacher" | Session đầy đủ. */
  session?: "guest" | SessionRole | Session;
  /** Route phụ để kiểm điều hướng, ví dụ { path: "/login", element: <p>login</p> }. */
  extraRoutes?: RouteObject[];
}

export function toSession(value: RenderWithProvidersOptions["session"]): Session {
  if (!value || value === "guest") return { status: "guest", identity: null };
  if (value === "learner") return { status: "learner", identity: { displayName: "Học viên thử" } };
  if (value === "teacher") return { status: "teacher", identity: { displayName: "Giáo viên thử" } };
  return value;
}

export function renderWithProviders(ui: ReactElement, options: RenderWithProvidersOptions = {}) {
  const { route = "/", path = "*", session, extraRoutes = [], ...rest } = options;
  const router = createMemoryRouter(
    [
      {
        element: (
          <FocusModeProvider>
            <Outlet />
          </FocusModeProvider>
        ),
        children: [...extraRoutes, { path, element: ui }],
      },
    ],
    { initialEntries: [route] },
  );
  const result = render(
    <MotionProvider>
      <SessionProvider initial={toSession(session)}>
        <RouterProvider router={router} />
      </SessionProvider>
    </MotionProvider>,
    rest,
  );
  return { ...result, router };
}

export * from "@testing-library/react";
