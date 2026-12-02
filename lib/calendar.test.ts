import { describe, expect, it } from "vitest";
import {
  buildMonthGrid,
  formatYearMonthKey,
  getMonthRange,
  getTodayIsoVi,
  getUserSeatState,
  isSeatSelectable,
  parseYearMonth,
  resolveAutoSlot,
  shiftMonth,
} from "./calendar";
import type { AvailabilityResponse } from "@/types/availability";

const avail = (
  morning: AvailabilityResponse["morning"],
  afternoon: AvailabilityResponse["afternoon"],
  date = "2026-12-15",
): AvailabilityResponse => ({
  date,
  morning,
  afternoon,
  fullDayAvailable: morning === "AVAILABLE" && afternoon === "AVAILABLE",
});

describe("calendar utilities", () => {
  it("computes today in Asia/Ho_Chi_Minh across UTC midnight boundary", () => {
    // 2026-12-01 18:30 UTC is 2026-12-02 01:30 in Vietnam (UTC+7)
    const utcEvening = new Date("2026-12-01T18:30:00Z");
    expect(getTodayIsoVi(utcEvening)).toBe("2026-12-02");

    // 2026-12-01 16:59 UTC is 2026-12-01 23:59 in Vietnam
    const justBeforeMidnightVi = new Date("2026-12-01T16:59:59Z");
    expect(getTodayIsoVi(justBeforeMidnightVi)).toBe("2026-12-01");
  });

  it("handles month ranges, leap years, and month shifting", () => {
    expect(parseYearMonth("2026-12-02")).toEqual({ year: 2026, month: 12 });
    expect(formatYearMonthKey(2026, 2)).toBe("2026-02");

    expect(getMonthRange(2026, 2)).toEqual({
      start: "2026-02-01",
      end: "2026-02-28",
      daysInMonth: 28,
    });
    expect(getMonthRange(2024, 2)).toEqual({
      start: "2024-02-01",
      end: "2024-02-29",
      daysInMonth: 29,
    });
    expect(getMonthRange(2026, 12)).toEqual({
      start: "2026-12-01",
      end: "2026-12-31",
      daysInMonth: 31,
    });

    expect(shiftMonth(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(shiftMonth(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
  });

  it("builds a Monday-first month grid padded to full weeks", () => {
    // Dec 2026: 2026-12-01 is Tuesday -> 1 leading null (Monday)
    const grid = buildMonthGrid(2026, 12);
    expect(grid.length % 7).toBe(0);
    expect(grid[0]).toBeNull();
    expect(grid[1]).toBe("2026-12-01");
    expect(grid.filter(Boolean)).toHaveLength(31);
  });

  it("derives cinema seat states accurately for HALF_DAY and FULL_DAY", () => {
    const today = "2026-12-10";

    expect(
      getUserSeatState({
        date: "2026-12-09",
        today,
        availability: avail("AVAILABLE", "AVAILABLE", "2026-12-09"),
        isFullDay: false,
      }),
    ).toBe("PAST");

    expect(
      getUserSeatState({
        date: "2026-12-15",
        today,
        availability: undefined,
        isFullDay: false,
      }),
    ).toBe("LOADING");

    // Both slots free -> AVAILABLE_FULL for both package types
    const freeDay = avail("AVAILABLE", "AVAILABLE");
    expect(
      getUserSeatState({ date: "2026-12-15", today, availability: freeDay, isFullDay: false }),
    ).toBe("AVAILABLE_FULL");
    expect(
      getUserSeatState({ date: "2026-12-15", today, availability: freeDay, isFullDay: true }),
    ).toBe("AVAILABLE_FULL");

    // 1 slot blocked/booked -> AVAILABLE_HALF for HALF_DAY, FULL for FULL_DAY
    const halfTaken = avail("BLOCKED", "AVAILABLE");
    const halfState = getUserSeatState({
      date: "2026-12-15",
      today,
      availability: halfTaken,
      isFullDay: false,
    });
    expect(halfState).toBe("AVAILABLE_HALF");
    expect(isSeatSelectable(halfState)).toBe(true);

    const fullDayOnHalfTaken = getUserSeatState({
      date: "2026-12-15",
      today,
      availability: halfTaken,
      isFullDay: true,
    });
    expect(fullDayOnHalfTaken).toBe("FULL");
    expect(isSeatSelectable(fullDayOnHalfTaken)).toBe(false);

    // Both slots taken (BOOKED + BLOCKED, BLOCKED + BLOCKED, BOOKED + BOOKED) -> FULL
    for (const fullTaken of [
      avail("BOOKED", "BLOCKED"),
      avail("BLOCKED", "BLOCKED"),
      avail("BOOKED", "BOOKED"),
    ]) {
      const state = getUserSeatState({
        date: "2026-12-15",
        today,
        availability: fullTaken,
        isFullDay: false,
      });
      expect(state).toBe("FULL");
      expect(isSeatSelectable(state)).toBe(false);
    }
  });

  it("auto-switches showtime slot when one slot is taken", () => {
    expect(resolveAutoSlot(avail("BLOCKED", "AVAILABLE"), "MORNING")).toBe("AFTERNOON");
    expect(resolveAutoSlot(avail("AVAILABLE", "BOOKED"), "AFTERNOON")).toBe("MORNING");
    expect(resolveAutoSlot(avail("AVAILABLE", "AVAILABLE"), "AFTERNOON")).toBe("AFTERNOON");
    expect(resolveAutoSlot(undefined, "MORNING")).toBe("MORNING");
  });
});
