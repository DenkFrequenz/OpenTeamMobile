import { afterEach, describe, expect, it, vi } from "vitest";
import { probeH264 } from "../vendor/novnc/core/util/codec-probe.js";

const config = { codec: "avc1.42401f" };
function fixture(mode: string) {
  const close = vi.fn(), frameClose = vi.fn(), constructed = vi.fn();
  let release: (v: unknown) => void = () => {};
  class VideoDecoder {
    static isConfigSupported = vi.fn(() => {
      if (mode === "rejected") return Promise.reject(new Error("unavailable"));
      if (mode === "pending") return new Promise(r => { release = r; });
      return Promise.resolve({ supported: mode !== "unsupported" });
    });
    state = "configured";
    constructor(public callbacks: any) { constructed(); }
    configure() { if (mode === "throws") throw new Error("configure failed"); }
    decode() {
      if (mode === "error") this.callbacks.error(new Error("decode failed"));
      if (mode === "success") this.callbacks.output({ close: frameClose });
    }
    flush() { return mode === "flush-pending" ? new Promise(() => {}) : Promise.resolve(); }
    close() { this.state = "closed"; close(); }
  }
  return { api: { VideoDecoder, EncodedVideoChunk: class {} }, close, frameClose, constructed, release: () => release({ supported: true }) };
}
afterEach(() => vi.useRealTimers());
describe("optional H264 probe", () => {
  it("releases a working decoder and its frame", async () => {
    const f = fixture("success");
    expect(await probeH264(config, new Uint8Array(), f.api)).toBe(true);
    expect(f.close).toHaveBeenCalledOnce();
    expect(f.frameClose).toHaveBeenCalledOnce();
  });
  for (const mode of ["rejected", "unsupported", "throws", "error", "no-frame"]) {
    it(`falls back for ${mode}`, async () => {
      const f = fixture(mode);
      expect(await probeH264(config, new Uint8Array(), f.api)).toBe(false);
      if (f.constructed.mock.calls.length) expect(f.close).toHaveBeenCalledOnce();
    });
  }
  for (const mode of ["pending", "flush-pending"]) {
    it(`bounds ${mode} and ignores late platform completion`, async () => {
      vi.useFakeTimers();
      const f = fixture(mode);
      const result = probeH264(config, new Uint8Array(), f.api, 100);
      await vi.advanceTimersByTimeAsync(100);
      expect(await result).toBe(false);
      f.release();
      await Promise.resolve();
      if (mode === "pending") expect(f.constructed).not.toHaveBeenCalled();
      else expect(f.close).toHaveBeenCalledOnce();
    });
  }
  it("supports WebViews without WebCodecs", async () => {
    expect(await probeH264(config, new Uint8Array(), {})).toBe(false);
  });
});
