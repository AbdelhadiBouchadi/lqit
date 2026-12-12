import { beforeEach, describe, expect, it, vi } from "vitest";

const stagehand = vi.hoisted(() => {
  const page = {};
  const browser = {
    context: { activePage: vi.fn(async () => page), newPage: async () => page },
    disconnect: vi.fn(async () => undefined),
  };
  const instance = { close: vi.fn(async () => undefined) };
  return {
    browser,
    instance,
    connect: vi.fn<(options: Record<string, unknown>) => Promise<typeof browser>>(async () => browser),
    create: vi.fn(async () => instance),
  };
});

vi.mock("@browserbasehq/stagehand", () => ({
  browserbase: { connect: stagehand.connect },
  Stagehand: { create: stagehand.create },
  getExtensionArchive: async () => {
    throw new Error("the tests pass their own archive");
  },
}));

const { createBrowserDriver } = await import("./browser");
type Client = NonNullable<Parameters<typeof createBrowserDriver>[0]["client"]>;

const fakeClient = () => {
  let uploads = 0;
  const extensions = {
    create: vi.fn(async () => ({ id: `ext-${++uploads}` })),
    delete: vi.fn(async () => undefined),
  };
  const sessions = {
    create: vi.fn<(params: Record<string, unknown>) => Promise<{ id: string }>>(async () => ({ id: "session-1" })),
  };
  return { extensions, sessions, client: { extensions, sessions } as unknown as Client };
};

const archive = async () => new Uint8Array([0x50, 0x4b, 0x03, 0x04]);

describe("createBrowserDriver", () => {
  beforeEach(() => {
    stagehand.connect.mockClear();
    stagehand.create.mockClear();
    stagehand.browser.disconnect.mockClear();
    stagehand.instance.close.mockClear();
  });

  it("uploads the extension once and gives every session of the run the same id", async () => {
    const fake = fakeClient();
    const uploaded = vi.fn();
    const driver = createBrowserDriver({ apiKey: "key", client: fake.client, archive, onExtensionUploaded: uploaded });
    await Promise.all([driver.createSession(300), driver.createSession(300)]);
    expect(fake.extensions.create).toHaveBeenCalledTimes(1);
    expect(fake.sessions.create.mock.calls.map(([params]) => params.extensionId)).toEqual(["ext-1", "ext-1"]);
    expect(fake.sessions.create.mock.calls[0]?.[0]).toMatchObject({ api_timeout: 300, keepAlive: false });
    expect(uploaded).toHaveBeenCalledExactlyOnceWith("ext-1");
  });

  it("connects to the session the driver created, with the extension already inside", async () => {
    const fake = fakeClient();
    const driver = createBrowserDriver({ apiKey: "key", client: fake.client, archive });
    const { id } = await driver.createSession(300);
    await driver.attach(id, async () => ({ data: {} }) as never);
    expect(stagehand.connect).toHaveBeenCalledExactlyOnceWith({ apiKey: "key", sessionId: "session-1" });
    expect(stagehand.create).toHaveBeenCalledWith(expect.objectContaining({ model: { generate: expect.any(Function) } }));
  });

  it("turns Stagehand's server cache off, so a reading always comes from the live page", async () => {
    const fake = fakeClient();
    const driver = createBrowserDriver({ apiKey: "key", client: fake.client, archive });
    await driver.attach((await driver.createSession(300)).id, async () => ({ data: {} }) as never);
    expect(stagehand.create).toHaveBeenCalledWith(expect.objectContaining({ cache: false }));
  });

  it("deletes the upload once, however often cleanup runs", async () => {
    const fake = fakeClient();
    const driver = createBrowserDriver({ apiKey: "key", client: fake.client, archive });
    await driver.createSession(300);
    await driver.cleanup();
    await driver.cleanup();
    expect(fake.extensions.delete).toHaveBeenCalledExactlyOnceWith("ext-1");
  });

  it("deletes nothing when no session was created", async () => {
    const fake = fakeClient();
    const driver = createBrowserDriver({ apiKey: "key", client: fake.client, archive });
    await driver.cleanup();
    expect(fake.extensions.delete).not.toHaveBeenCalled();
  });

  it("fails the session when the upload fails, and tries the upload again for the next one", async () => {
    const fake = fakeClient();
    fake.extensions.create.mockRejectedValueOnce(new Error("upload refused"));
    const driver = createBrowserDriver({ apiKey: "key", client: fake.client, archive });
    await expect(driver.createSession(300)).rejects.toThrow("upload refused");
    expect(fake.sessions.create).not.toHaveBeenCalled();
    await driver.createSession(300);
    expect(fake.extensions.create).toHaveBeenCalledTimes(2);
    expect(fake.sessions.create.mock.calls[0]?.[0]).toMatchObject({ extensionId: "ext-1" });
  });

  it("disconnects the browser and rethrows the original error when Stagehand can't start", async () => {
    const fake = fakeClient();
    const driver = createBrowserDriver({ apiKey: "key", client: fake.client, archive });
    const failure = new Error("stagehand refused the browser");
    stagehand.create.mockRejectedValueOnce(failure);
    await expect(driver.attach("session-1", async () => ({ data: {} }) as never)).rejects.toBe(failure);
    expect(stagehand.browser.disconnect).toHaveBeenCalledTimes(1);
    expect(stagehand.instance.close).not.toHaveBeenCalled();
  });

  it("closes Stagehand too when the page lookup fails", async () => {
    const fake = fakeClient();
    const driver = createBrowserDriver({ apiKey: "key", client: fake.client, archive });
    const failure = new Error("no page");
    stagehand.browser.context.activePage.mockRejectedValueOnce(failure);
    await expect(driver.attach("session-1", async () => ({ data: {} }) as never)).rejects.toBe(failure);
    expect(stagehand.instance.close).toHaveBeenCalledTimes(1);
    expect(stagehand.browser.disconnect).toHaveBeenCalledTimes(1);
  });
});
