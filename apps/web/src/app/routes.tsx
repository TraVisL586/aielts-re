import type { ComponentType } from "react";
import { Navigate, Outlet, type RouteObject } from "react-router-dom";

// auth nằm trong bundle chính (SessionProvider, nav), nên import tĩnh thay vì lazy.
import { AccountRoute, LoginRoute, RequireRole, type SessionRole } from "../features/auth";
import { FocusModeProvider } from "./providers/FocusModeProvider";
import type { RouteHandle } from "./providers/routeHandle";
import { AppShell } from "./shells/AppShell";

/**
 * Bảng route theo docs/ux/sitemap.md. Chỉ integrator sửa file này.
 * Mỗi module được nạp lười qua `features/<x>/index.ts`; chủ UC chỉ thay nội dung index.ts của mình.
 */

type Access = "public" | SessionRole | "any";

/** Nạp lười một export của feature và bọc RequireRole khi route cần đăng nhập. */
function lazyRoute<M>(load: () => Promise<M>, pick: (m: M) => ComponentType, access: Access = "public") {
  return async () => {
    const Page = pick(await load());
    if (access === "public") return { Component: Page };
    return {
      Component: function GuardedRoute() {
        return (
          <RequireRole role={access}>
            <Page />
          </RequireRole>
        );
      },
    };
  };
}

const h = (handle: RouteHandle) => handle;

const dashboard = () => import("../features/dashboard");
const study = () => import("../features/study");
const writing = () => import("../features/writing");
const speaking = () => import("../features/speaking");
const vocabulary = () => import("../features/vocabulary");
const reporting = () => import("../features/reporting");

function RootLayout() {
  return (
    <FocusModeProvider>
      <Outlet />
    </FocusModeProvider>
  );
}

const learnerRoutes: RouteObject[] = [
  {
    index: true,
    handle: h({ shell: "immersive" }),
    lazy: lazyRoute(dashboard, (m) => m.DashboardRoute),
  },
  { path: "login", handle: h({ shell: "focus" }), Component: LoginRoute },
  {
    path: "account",
    handle: h({ shell: "workspace" }),
    element: (
      <RequireRole role="any">
        <AccountRoute />
      </RequireRole>
    ),
  },

  {
    path: "study",
    handle: h({ shell: "workspace" }),
    lazy: lazyRoute(study, (m) => m.StudyRoute, "learner"),
  },
  {
    path: "study/proposals/:proposalId",
    handle: h({ shell: "workspace" }),
    lazy: lazyRoute(study, (m) => m.StudyProposalRoute, "learner"),
  },
  {
    path: "study/learn/:activityId",
    handle: h({ shell: "focus", exitTo: "/study" }),
    lazy: lazyRoute(study, (m) => m.StudyLearningRoute, "learner"),
  },

  {
    path: "writing",
    handle: h({ shell: "workspace" }),
    lazy: lazyRoute(writing, (m) => m.WritingRoomsRoute),
  },
  {
    path: "writing/custom",
    handle: h({ shell: "focus", exitTo: "/writing" }),
    lazy: lazyRoute(writing, (m) => m.CustomWritingRoute, "learner"),
  },
  {
    path: "writing/focus/:activityId",
    handle: h({ shell: "focus", exitTo: "/study" }),
    lazy: lazyRoute(writing, (m) => m.WritingFocusRoute, "learner"),
  },
  {
    // Khách dùng thử được: module tự khóa phần lưu dữ liệu và hiện GuestTrialMeter.
    path: "writing/:roomId",
    handle: h({ shell: "focus", exitTo: "/writing" }),
    lazy: lazyRoute(writing, (m) => m.WritingRoomRoute),
  },

  // ?mode=review|mock và ?screen=… do module đọc; module tự chặn phần cần đăng nhập.
  {
    path: "speaking",
    handle: h({ shell: "workspace" }),
    lazy: lazyRoute(speaking, (m) => m.SpeakingRoute),
  },
  {
    path: "vocabulary",
    handle: h({ shell: "workspace" }),
    lazy: lazyRoute(vocabulary, (m) => m.VocabularyRoute),
  },
  {
    path: "vocabulary/review/:sessionId",
    handle: h({ shell: "focus", exitTo: "/vocabulary" }),
    lazy: lazyRoute(vocabulary, (m) => m.VocabularyReviewRoute, "learner"),
  },

  {
    path: "reports",
    handle: h({ shell: "workspace" }),
    lazy: lazyRoute(reporting, (m) => m.LearnerReportRoute, "learner"),
  },

  { path: "dashboard", element: <Navigate to="/" replace /> },
];

const teacher = (handle: Omit<RouteHandle, "audience">): RouteHandle => ({
  ...handle,
  audience: "teacher",
});

const teacherRoutes: RouteObject[] = [
  { path: "teacher", element: <Navigate to="/teacher/approval" replace /> },
  {
    path: "teacher/approval",
    handle: teacher({ shell: "workspace" }),
    lazy: lazyRoute(reporting, (m) => m.TeacherApprovalRoute, "teacher"),
  },
  {
    path: "teacher/review/:reviewId",
    handle: teacher({ shell: "workspace" }),
    lazy: lazyRoute(reporting, (m) => m.TeacherReviewRoute, "teacher"),
  },
  {
    path: "teacher/reports",
    handle: teacher({ shell: "workspace" }),
    element: (
      <RequireRole role="teacher">
        <Navigate to="/teacher/approval?view=history" replace />
      </RequireRole>
    ),
  },
  {
    path: "teacher/audit",
    handle: teacher({ shell: "workspace" }),
    lazy: lazyRoute(reporting, (m) => m.TeacherAuditRoute, "teacher"),
  },
  {
    path: "teacher/students",
    handle: teacher({ shell: "workspace" }),
    element: (
      <RequireRole role="teacher">
        <Navigate to="/teacher/approval" replace />
      </RequireRole>
    ),
  },
];

const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: "__ds",
        handle: h({ shell: "workspace" }),
        lazy: async () => ({
          Component: (await import("./DesignSystemGallery")).DesignSystemGallery,
        }),
      },
    ]
  : [];

export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      {
        element: <AppShell />,
        children: [
          ...learnerRoutes,
          ...teacherRoutes,
          ...devRoutes,
          {
            path: "*",
            handle: h({ shell: "workspace" }),
            lazy: async () => ({
              Component: (await import("./NotFoundPage")).NotFoundPage,
            }),
          },
        ],
      },
    ],
  },
];
