import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { enablePageTransitions } from "./pageTransitions";
import { AppProviders } from "./providers/AppProviders";
import { routes } from "./routes";

const router = enablePageTransitions(createBrowserRouter(routes));

/** Chỉ ghép provider + router. Bảng route ở routes.tsx, shell ở shells/. */
export default function App() {
  return (
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  );
}
