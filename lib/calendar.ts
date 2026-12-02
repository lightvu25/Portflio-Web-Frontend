import type { AvailabilityResponse } from "@/types/availability";
import type { Slot } from "@/types/booking";

export const VIETNAM_TIMEZONE = "Asia/Ho_Chi_Minh";

export const WEEKDAY_LABELS_VI = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

export type SeatAvailabilityState =
  | "PAST"
  | "LOADING"
  | "AVAILABLE_FULL"
  | "AVAILABLE_HALF"
  | "FULL";

/** Returns current calendar date ("YYYY-MM-DD") in Vietnam timezone (UTC+7). */
export function getTodayIsoVi(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: VIETNAM_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function parseYearMonth(isoDate: string): { year: number; month: number } {
  const [y, m] = isoDate.split("-");
  return {
    year: Number(y),
    month: Number(m),
  };
}

export function formatYearMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

export function getMonthRange(
  year: number,
  month: number,
): { start: string; end: string; daysInMonth: number } {
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const ym = formatYearMonthKey(year, month);
  return {
    start: `${ym}-01`,
    end: `${ym}-${String(daysInMonth).padStart(2, "0")}`,
    daysInMonth,
  };
}

export function shiftMonth(
  year: number,
  month: number,
  delta: number,
): { year: number; month: number } {
  const d = new Date(Date.UTC(year, month - 1 + delta, 1));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
  };
}

/** Builds a Monday-first calendar grid (padded with nulls to multiples of 7). */
export function buildMonthGrid(year: number, month: number): (string | null)[] {
  const { daysInMonth } = getMonthRange(year, month);
  const firstWeekday = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
  const leadingNulls = (firstWeekday + 6) % 7;
  const ym = formatYearMonthKey(year, month);

  const cells: (string | null)[] = [];
  for (let i = 0; i < leadingNulls; i++) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(`${ym}-${String(day).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export function getUserSeatState(params: {
  date: string;
  today: string;
  availability: AvailabilityResponse | undefined;
  isFullDay: boolean;
}): SeatAvailabilityState {
  const { date, today, availability, isFullDay } = params;
  if (date < today) return "PAST";
  if (!availability) return "LOADING";

  const morningFree = availability.morning === "AVAILABLE";
  const afternoonFree = availability.afternoon === "AVAILABLE";

  if (isFullDay) {
    return morningFree && afternoonFree ? "AVAILABLE_FULL" : "FULL";
  }

  if (morningFree && afternoonFree) return "AVAILABLE_FULL";
  if (morningFree || afternoonFree) return "AVAILABLE_HALF";
  return "FULL";
}

export function isSeatSelectable(state: SeatAvailabilityState): boolean {
  return state === "AVAILABLE_FULL" || state === "AVAILABLE_HALF";
}

/**
 * If the preferred slot is already taken and the other slot is free,
 * automatically switches to the remaining open slot.
 */
export function resolveAutoSlot(
  availability: AvailabilityResponse | undefined,
  preferred: Slot,
): Slot {
  if (!availability) return preferred;
  const morningFree = availability.morning === "AVAILABLE";
  const afternoonFree = availability.afternoon === "AVAILABLE";

  if (preferred === "MORNING" && !morningFree && afternoonFree) {
    return "AFTERNOON";
  }
  if (preferred === "AFTERNOON" && !afternoonFree && morningFree) {
    return "MORNING";
  }
  return preferred;
}
