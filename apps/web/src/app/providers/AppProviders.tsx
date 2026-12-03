import type { ReactNode } from "react";
import { MotionProvider } from "../../design-system";
import { SessionProvider } from "../../features/auth";

/** Provider ngoài router. FocusModeProvider nằm trong RootLayout vì cần vị trí hiện tại. */
export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <MotionProvider>
      <SessionProvider>{children}</SessionProvider>
    </MotionProvider>
  );
}
