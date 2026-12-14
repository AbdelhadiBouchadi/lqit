import { afterEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ insert: vi.fn() }));

vi.mock("@/database", () => ({ db }));
vi.mock("@/lib/demo", () => ({ isDemoUser: () => false }));
// the router itself isn't under test here: any builder call returns the builder
vi.mock("@/trpc/init", () => {
  const builder: unknown = new Proxy(() => builder, { get: () => builder, apply: () => builder });
  return { createTRPCRouter: (routes: unknown) => routes, protectedProcedure: builder };
});

const { recordStatusChanges } = await import("./procedures");

afterEach(() => vi.restoreAllMocks());

describe("recordStatusChanges", () => {
  it("never fails the status change it records", async () => {
    db.insert.mockReturnValue({ values: () => Promise.reject(new Error("connection reset")) });
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(recordStatusChanges("u1", [{ id: "l1", from: "new", to: "contacted" }])).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledWith("lead history not written", expect.objectContaining({ leadIds: ["l1"] }));
  });

  it("writes nothing when the status didn't move", async () => {
    db.insert.mockClear();
    await recordStatusChanges("u1", [{ id: "l1", from: "new", to: "new" }]);
    expect(db.insert).not.toHaveBeenCalled();
  });
});
