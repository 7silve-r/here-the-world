import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { putBinary } from "../src/publishing/upload";
import type { UploadTicket } from "../src/api/generated";

class UploadRequest {
  static latest: UploadRequest;
  method = "";
  url = "";
  status = 0;
  withCredentials = true;
  headers = new Map<string, string>();
  upload = {
    onprogress: undefined as ((event: ProgressEvent) => void) | undefined,
  };
  onload?: () => void;
  onerror?: () => void;
  onabort?: () => void;
  send = vi.fn();

  constructor() {
    UploadRequest.latest = this;
  }

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
  }

  setRequestHeader(name: string, value: string) {
    this.headers.set(name, value);
  }

  abort() {
    this.onabort?.();
  }
}

const ticket: UploadTicket = {
  uploadId: "upload_test",
  assetId: "asset_test",
  uploadUrl: "https://world.example/api/v1/media/upload?ticket=test",
  method: "PUT",
  headers: { "Content-Type": "image/png" },
  expiresAt: "2099-01-01T00:00:00Z",
  maxBytes: 1024,
};
const file = new File(["image"], "image.png", { type: "image/png" });

beforeEach(() => vi.stubGlobal("XMLHttpRequest", UploadRequest));
afterEach(() => vi.unstubAllGlobals());

describe("binary upload transport", () => {
  it("sends the file to the supplied URL and reports progress", async () => {
    const progress = vi.fn();
    const pending = putBinary(
      ticket,
      file,
      new AbortController().signal,
      progress,
    );
    const request = UploadRequest.latest;
    expect([request.method, request.url]).toEqual(["PUT", ticket.uploadUrl]);
    expect(request.withCredentials).toBe(false);
    expect(request.headers.get("Content-Type")).toBe("image/png");
    expect(request.send).toHaveBeenCalledWith(file);
    request.upload.onprogress?.({
      lengthComputable: true,
      loaded: 2,
      total: 4,
    } as ProgressEvent);
    expect(progress).toHaveBeenCalledWith(50);
    request.status = 204;
    request.onload?.();
    await expect(pending).resolves.toBeUndefined();
  });

  it("maps an expired upload ticket to a retryable error", async () => {
    const pending = putBinary(
      ticket,
      file,
      new AbortController().signal,
      vi.fn(),
    );
    const assertion = expect(pending).rejects.toMatchObject({
      status: 410,
      code: "UPLOAD_EXPIRED",
    });
    UploadRequest.latest.status = 410;
    UploadRequest.latest.onload?.();
    await assertion;
  });

  it("cancels an active request when its signal is aborted", async () => {
    const controller = new AbortController();
    const pending = putBinary(ticket, file, controller.signal, vi.fn());
    const assertion = expect(pending).rejects.toMatchObject({
      name: "AbortError",
    });
    controller.abort();
    await assertion;
  });
});
