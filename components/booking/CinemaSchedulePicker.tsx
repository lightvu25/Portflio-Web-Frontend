"use client";

import {
  WEEKDAY_LABELS_VI,
  buildMonthGrid,
  formatYearMonthKey,
  getUserSeatState,
  isSeatSelectable,
} from "@/lib/calendar";
import { slotLabel } from "@/lib/labels";
import type { AvailabilityResponse } from "@/types/availability";
import type { Slot } from "@/types/booking";

interface CinemaSchedulePickerProps {
  todayIso: string;
  viewYear: number;
  viewMonth: number;
  canGoPrevMonth: boolean;
  canGoNextMonth: boolean;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  availabilityMap: Record<string, AvailabilityResponse>;
  loadingMonth: boolean;
  monthError: string | null;
  onRetryMonth: () => void;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  selectedSlot: Slot;
  onSelectSlot: (slot: Slot) => void;
  isFullDay: boolean;
  staleDateNotice?: string | null;
}

function formatSelectedDateLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function CinemaSchedulePicker({
  todayIso,
  viewYear,
  viewMonth,
  canGoPrevMonth,
  canGoNextMonth,
  onPrevMonth,
  onNextMonth,
  availabilityMap,
  loadingMonth,
  monthError,
  onRetryMonth,
  selectedDate,
  onSelectDate,
  selectedSlot,
  onSelectSlot,
  isFullDay,
  staleDateNotice,
}: CinemaSchedulePickerProps) {
  const cells = buildMonthGrid(viewYear, viewMonth);
  const selectedAvail = selectedDate ? availabilityMap[selectedDate] : undefined;

  return (
    <div className="space-y-4">
      <div className="rounded-[14px] border border-dark-12 bg-dark-08/70 p-4 sm:p-5">
        {/* Cinema screen bar */}
        <div className="mb-4 flex flex-col items-center">
          <div
            aria-hidden="true"
            className="h-1.5 w-3/4 max-w-[260px] rounded-full bg-gradient-to-r from-transparent via-brand-55/75 to-transparent"
          />
          <span className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.22em] text-grey-40">
            Sơ đồ lịch chụp · Chọn ngày
          </span>
        </div>

        {/* Month header */}
        <div className="mb-3 flex items-center justify-between gap-2">
          <button
            type="button"
            disabled={!canGoPrevMonth}
            onClick={onPrevMonth}
            aria-label="Tháng trước"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-dark-15 bg-dark-03 text-sm font-semibold text-absolutewhite transition-colors hover:border-brand-55 hover:text-brand-55 disabled:cursor-not-allowed disabled:opacity-40"
          >
            ←
          </button>
          <div className="text-center">
            <p className="text-sm font-semibold text-absolutewhite">
              Tháng {viewMonth}, {viewYear}
            </p>
            {loadingMonth && (
              <p className="text-[11px] text-grey-50">Đang đồng bộ lịch trống…</p>
            )}
          </div>
          <button
            type="button"
            disabled={!canGoNextMonth}
            onClick={onNextMonth}
            aria-label="Tháng sau"
            className="inline-flex h-9 w-9 items-center justify-center rounded-[10px] border border-dark-15 bg-dark-03 text-sm font-semibold text-absolutewhite transition-colors hover:border-brand-55 hover:text-brand-55 disabled:cursor-not-allowed disabled:opacity-40"
          >
            →
          </button>
        </div>

        {monthError && (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-2 rounded-[10px] bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            <span>{monthError}</span>
            <button
              type="button"
              onClick={onRetryMonth}
              className="shrink-0 font-semibold underline hover:no-underline"
            >
              Thử lại
            </button>
          </div>
        )}

        {/* Weekday header */}
        <div className="mb-1.5 grid grid-cols-7 gap-1.5 text-center sm:gap-2">
          {WEEKDAY_LABELS_VI.map((day) => (
            <div
              key={day}
              className="py-1 text-[11px] font-semibold uppercase tracking-wider text-grey-50"
            >
              {day}
            </div>
          ))}
        </div>

        {/* Cinema seat grid */}
        <div
          role="grid"
          aria-label={`Lịch trống tháng ${formatYearMonthKey(viewYear, viewMonth)}`}
          className="grid grid-cols-7 gap-1.5 sm:gap-2"
        >
          {cells.map((cellDate, idx) => {
            if (!cellDate) {
              return <div key={`empty-${idx}`} className="h-11 sm:h-12" aria-hidden="true" />;
            }

            const avail = availabilityMap[cellDate];
            const seatState = getUserSeatState({
              date: cellDate,
              today: todayIso,
              availability: avail,
              isFullDay,
            });
            const selectable = isSeatSelectable(seatState);
            const isSelected = selectedDate === cellDate && selectable;
            const dayNum = Number(cellDate.slice(8, 10));
            const isToday = cellDate === todayIso;

            const morningFree = avail?.morning === "AVAILABLE";
            const afternoonFree = avail?.afternoon === "AVAILABLE";

            let seatClasses =
              "relative flex h-11 sm:h-12 flex-col items-center justify-center rounded-t-[10px] rounded-b-[6px] border text-xs transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-55 ";

            if (isSelected) {
              seatClasses +=
                "border-brand-55 bg-brand-55 text-white font-bold shadow-[0_6px_16px_rgba(107,142,90,0.32)] scale-[1.03]";
            } else if (seatState === "AVAILABLE_FULL") {
              seatClasses +=
                "border-dark-15 bg-dark-03 text-absolutewhite font-semibold hover:border-brand-55 hover:bg-brand-99";
            } else if (seatState === "AVAILABLE_HALF") {
              seatClasses +=
                "border-amber-400/80 bg-amber-50/80 text-absolutewhite font-semibold hover:border-brand-55";
            } else if (seatState === "FULL") {
              seatClasses +=
                "border-dark-12 bg-dark-12/80 text-grey-40 cursor-not-allowed";
            } else {
              // PAST or LOADING
              seatClasses +=
                "border-transparent bg-dark-06/70 text-grey-40/55 cursor-not-allowed";
            }

            const statusText =
              seatState === "FULL"
                ? "Đã kín lịch"
                : seatState === "AVAILABLE_HALF"
                  ? "Còn 1 buổi trống"
                  : seatState === "AVAILABLE_FULL"
                    ? "Còn trống cả ngày"
                    : seatState === "PAST"
                      ? "Ngày đã qua"
                      : "Đang tải";

            return (
              <button
                key={cellDate}
                type="button"
                disabled={!selectable}
                aria-pressed={isSelected}
                aria-label={`Ngày ${formatSelectedDateLabel(cellDate)} — ${statusText}`}
                title={
                  seatState === "FULL"
                    ? `${formatSelectedDateLabel(cellDate)}: Đã kín lịch`
                    : seatState === "AVAILABLE_HALF"
                      ? `${formatSelectedDateLabel(cellDate)}: Còn trống ${morningFree ? "Buổi sáng" : "Buổi chiều"}`
                      : undefined
                }
                onClick={() => onSelectDate(cellDate)}
                className={seatClasses}
              >
                <span className={seatState === "FULL" ? "leading-none line-through" : "leading-none"}>
                  {dayNum}
                </span>

                {isToday && !isSelected && seatState !== "PAST" && (
                  <span
                    aria-hidden="true"
                    className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-brand-55"
                  />
                )}

                {seatState === "FULL" ? (
                  <span
                    aria-hidden="true"
                    className="mt-1 text-[9px] font-bold leading-none text-grey-40"
                  >
                    ✕
                  </span>
                ) : seatState === "AVAILABLE_FULL" || seatState === "AVAILABLE_HALF" ? (
                  <span aria-hidden="true" className="mt-1.5 flex items-center gap-0.5">
                    <span
                      className={`h-1 w-2.5 rounded-full ${
                        isSelected
                          ? morningFree
                            ? "bg-white"
                            : "bg-white/35"
                          : morningFree
                            ? "bg-brand-55/80"
                            : "bg-dark-20"
                      }`}
                    />
                    <span
                      className={`h-1 w-2.5 rounded-full ${
                        isSelected
                          ? afternoonFree
                            ? "bg-white"
                            : "bg-white/35"
                          : afternoonFree
                            ? "bg-brand-55/80"
                            : "bg-dark-20"
                      }`}
                    />
                  </span>
                ) : (
                  <span aria-hidden="true" className="mt-1.5 h-1" />
                )}
              </button>
            );
          })}
        </div>

        {/* Cinema seat legend */}
        <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-dark-12 pt-3 text-[11px] text-grey-70">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-t-[4px] rounded-b-[2px] border border-dark-15 bg-dark-03" />
            Còn trống
          </span>
          {!isFullDay && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-t-[4px] rounded-b-[2px] border border-amber-400/80 bg-amber-50/80" />
              Còn 1 buổi
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-t-[4px] rounded-b-[2px] bg-brand-55" />
            Đang chọn
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-t-[4px] rounded-b-[2px] bg-dark-12 text-[8px] font-bold text-grey-40">
              ✕
            </span>
            Đã kín
          </span>
        </div>
      </div>

      {staleDateNotice && (
        <p role="status" className="rounded-[10px] bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
          {staleDateNotice}
        </p>
      )}

      {/* Showtime ("Suất chụp") selector */}
      <div>
        <span className="mb-1.5 block font-medium text-xs uppercase tracking-[0.12em] text-grey-50">
          Suất chụp {selectedDate ? `· ${formatSelectedDateLabel(selectedDate)}` : ""}
        </span>
        {!selectedDate ? (
          <p className="rounded-[10px] bg-dark-08 px-4 py-3 text-sm text-grey-50">
            Chọn một ngày còn trống trên sơ đồ phía trên để chọn suất chụp.
          </p>
        ) : isFullDay ? (
          <div className="flex items-center justify-between rounded-[10px] bg-brand-55/15 px-4 py-3 text-sm">
            <span className="font-medium text-absolutewhite">
              Suất cả ngày (Buổi sáng + Buổi chiều)
            </span>
            <span className="rounded-full bg-brand-55 px-2.5 py-0.5 text-[11px] font-semibold text-white">
              Còn trống
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {(["MORNING", "AFTERNOON"] as Slot[]).map((s) => {
              const taken = selectedAvail
                ? (s === "MORNING" ? selectedAvail.morning : selectedAvail.afternoon) !== "AVAILABLE"
                : false;
              const isChosen = !taken && selectedSlot === s;
              return (
                <button
                  key={s}
                  type="button"
                  disabled={taken}
                  onClick={() => onSelectSlot(s)}
                  aria-pressed={isChosen}
                  className={`flex items-center justify-between rounded-[10px] px-4 py-3 text-sm transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-55 ${
                    taken
                      ? "cursor-not-allowed bg-dark-12/80 text-grey-40"
                      : isChosen
                        ? "bg-brand-55 font-semibold text-white shadow-[0_6px_16px_rgba(107,142,90,0.25)]"
                        : "border border-dark-15 bg-dark-03 font-medium text-absolutewhite hover:border-brand-55 hover:bg-brand-99"
                  }`}
                >
                  <span className={taken ? "line-through" : ""}>{slotLabel[s]}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                      taken
                        ? "bg-dark-08 text-grey-40"
                        : isChosen
                          ? "bg-white/20 text-white"
                          : "bg-brand-97 text-brand-90"
                    }`}
                  >
                    {taken ? "Đã kín" : isChosen ? "Đang chọn" : "Trống"}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
