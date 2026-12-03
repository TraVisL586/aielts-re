import { afterEach, expect, it, vi } from "vitest";
import { connectPanelCredential, disconnectPanelCredential } from "./panelConnection";
import { jsonResponse } from "../../tests/fixtures/http";

afterEach(() => {
  disconnectPanelCredential();
  delete window.ieltsPanelHost;
  vi.unstubAllGlobals();
});

it("installs a host only after server verification, holds credential in memory and disconnects", async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(jsonResponse(JSON.stringify({ code: "UNAUTHENTICATED" }), { status: 401 }))
    .mockResolvedValueOnce(
      jsonResponse(
        JSON.stringify({ connected: true, role: "learner", scope: "local-single-user", context_access: true }),
      ),
    );
  vi.stubGlobal("fetch", fetcher);
  await expect(connectPanelCredential("wrong", new AbortController().signal)).rejects.toThrow();
  expect(window.ieltsPanelHost).toBeUndefined();
  await connectPanelCredential("test-memory-credential", new AbortController().signal);
  expect(await window.ieltsPanelHost!.getCredential(new AbortController().signal)).toBe("test-memory-credential");
  expect(localStorage.length).toBe(0);
  expect(sessionStorage.length).toBe(0);
  disconnectPanelCredential();
  expect(window.ieltsPanelHost).toBeUndefined();
});

it("never replaces an external host or removes one installed later", async () => {
  const host = { getCredential: () => "external" };
  window.ieltsPanelHost = host;
  await expect(connectPanelCredential("value", new AbortController().signal)).rejects.toThrow();
  disconnectPanelCredential();
  expect(window.ieltsPanelHost).toBe(host);
});
