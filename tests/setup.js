import { vi } from "vitest";

// Mock `server-only` so vitest (Node env) can import server modules.
// `server-only` is empty at runtime in Node; the build-time enforcement
// is handled by Next.js, not vitest.
vi.mock("server-only", () => ({}));
