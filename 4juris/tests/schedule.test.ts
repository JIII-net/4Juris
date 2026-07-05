import { describe, it, expect } from "vitest";
import { reminderTimes, clientSmsMessage } from "../src/domains/notify/schedule";
import { pesosToCentavos, formatPeso } from "../src/lib/money";

describe("reminderTimes", () => {
  const due = new Date("2026-08-11T01:00:00Z"); // Aug 11 9:00 AM Manila
  it("arms 7d/3d/1d + morning-of when all are in the future", () => {
    const now = new Date("2026-07-20T00:00:00Z");
    const times = reminderTimes(due, now);
    expect(times).toHaveLength(4);
    expect(times[3].toISOString()).toBe("2026-08-10T22:00:00.000Z"); // 6 AM Manila
  });
  it("drops offsets already in the past (late-added hearing)", () => {
    const now = new Date("2026-08-09T00:00:00Z");
    const times = reminderTimes(due, now);
    expect(times).toHaveLength(2); // 1d + morning-of only
  });
  it("morning-of never fires after the hearing itself", () => {
    const early = new Date("2026-08-11T00:30:00Z"); // 8:30 AM Manila hearing... 6AM ok
    const now = new Date("2026-07-01T00:00:00Z");
    for (const t of reminderTimes(early, now)) expect(t.getTime()).toBeLessThan(early.getTime());
  });
  it("returns sorted ascending", () => {
    const now = new Date("2026-07-01T00:00:00Z");
    const times = reminderTimes(due, now).map((t) => t.getTime());
    expect([...times].sort((a, b) => a - b)).toEqual(times);
  });
});

describe("client SMS (privacy decision)", () => {
  it("never includes a case name — firm + schedule only", () => {
    const msg = clientSmsMessage({ firmName: "Reyes Law Office", whenText: "Aug 12 (Wed), 9:00 AM", location: "RTC Branch 19, Imus" });
    expect(msg).toBe("Reminder from Reyes Law Office: your hearing is on Aug 12 (Wed), 9:00 AM at RTC Branch 19, Imus.");
  });
});

describe("money", () => {
  it("parses pesos to centavos exactly", () => {
    expect(pesosToCentavos("3,500")).toBe(350000n);
    expect(pesosToCentavos("₱1,234.56")).toBe(123456n);
  });
  it("rejects garbage", () => {
    expect(() => pesosToCentavos("3.5.1")).toThrow();
  });
  it("formats without float drift", () => {
    expect(formatPeso(350000n)).toBe("₱3,500");
    expect(formatPeso(123456n)).toBe("₱1,234.56");
    expect(formatPeso(-5000n)).toBe("-₱50");
  });
});
