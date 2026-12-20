import { describe, expect, it } from "vitest";
import { passVerdict, tokenFromScan } from "@/features/admin/scan/verdict";

const TOKEN = "a".repeat(32) + "0123456789abcdef0123456789abcdef";
const NOW = Date.parse("2026-12-20T04:00:00Z");
const soon = "2026-12-20T05:00:00Z";
const later = "2026-12-23T05:00:00Z";

describe("tokenFromScan", () => {
  it("reads the token from a full pass URL or a bare path", () => {
    expect(tokenFromScan(`https://gokarnaride.example/admin/scan/${TOKEN}`)).toBe(TOKEN);
    expect(tokenFromScan(`/admin/scan/${TOKEN}?x=1`)).toBe(TOKEN);
  });
  it("rejects anything that isn't a pass", () => {
    expect(tokenFromScan("https://example.com/")).toBeNull();
    expect(tokenFromScan(`/admin/scan/${TOKEN.slice(1)}`)).toBeNull();
    expect(tokenFromScan(`/admin/scan/${TOKEN}extra`)).toBeNull();
    expect(tokenFromScan("GK2612-AB3CD")).toBeNull();
  });
});

describe("passVerdict", () => {
  it("allows handover only for confirmed bookings", () => {
    expect(passVerdict("confirmed", soon, NOW)).toMatchObject({ tone: "go", action: { anchor: "handover" } });
    expect(passVerdict("confirmed", later, NOW)).toMatchObject({ tone: "wait", action: { anchor: "handover" } });
  });
  it("blocks handover when payment isn't verified or the booking isn't approved", () => {
    expect(passVerdict("awaiting_payment", soon, NOW)).toMatchObject({ tone: "stop", action: { anchor: "payments" } });
    for (const s of ["new_request", "pending_confirmation", "quotation_sent"] as const) {
      expect(passVerdict(s, soon, NOW)).toMatchObject({ tone: "stop", action: null });
    }
  });
  it("blocks handover for dead bookings", () => {
    for (const s of ["cancelled", "rejected", "expired", "no_show"] as const) {
      expect(passVerdict(s, soon, NOW).tone).toBe("stop");
    }
  });
  it("points in-progress rentals to return and deposit", () => {
    expect(passVerdict("active", soon, NOW).action?.anchor).toBe("return");
    expect(passVerdict("handed_over", soon, NOW).action?.anchor).toBe("return");
    expect(passVerdict("returned", soon, NOW).action?.anchor).toBe("deposit");
    expect(passVerdict("completed", soon, NOW)).toMatchObject({ tone: "done", action: null });
  });
});
