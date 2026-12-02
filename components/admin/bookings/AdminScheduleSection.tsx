"use client";

import { useEffect, useState } from "react";
import {
  blockSlot,
  blockSlotsBatch,
  getBlockedSlots,
  unblockSlot,
  unblockSlotsBatch,
  type BlockedSlot,
} from "@/lib/api/bookings";
import { getAvailability } from "@/lib/api/availability";
import { ApiError } from "@/lib/api/client";
import { useAdmin } from "@/lib/auth/useAdmin";
import {
  WEEKDAY_LABELS_VI,
  buildMonthGrid,
  getMonthRange,
  getTodayIsoVi,
  parseYearMonth,
  shiftMonth,
} from "@/lib/calendar";
import type { AvailabilityResponse, SlotAvailabilityStatus } from "@/types/availability";
import type { Slot } from "@/types/booking";
import { Btn, Card, Spinner } from "@/components/admin/ui";

function slotKey(date: string, slot: Slot): string {
  return `${date}:${slot}`;
}

function formatErrorVi(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.errorCode === "SLOT_OCCUPIED") {
      return "Buổi chụp này đang có khách đặt qua web — không thể khóa đè.";
    }
    if (err.errorCode === "ALREADY_BLOCKED") {
      return "Buổi chụp này đã được khóa trước đó.";
    }
    return err.message;
  }
  return err instanceof Error ? err.message : "Thao tác thất bại — vui lòng thử lại.";
}

export function AdminScheduleSection({ refreshKey = 0 }: { refreshKey?: number }) {
  const { token, ready, onApiError } = useAdmin();
  const todayIso = getTodayIsoVi();
  const todayYm = parseYearMonth(todayIso);

  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => todayYm);
  const [availabilityMap, setAvailabilityMap] = useState<Record<string, AvailabilityResponse>>({});
  const [blockedByKey, setBlockedByKey] = useState<Record<string, BlockedSlot>>({});
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [reloadSeq, setReloadSeq] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyKeys, setBusyKeys] = useState<Set<string>>(() => new Set());

  const activeFetchKey = `${viewMonth.year}-${viewMonth.month}-${reloadSeq}-${refreshKey}`;
  const loading = loadedKey !== activeFetchKey && !error;

  useEffect(() => {
    if (!ready || !token) return;
    let cancelled = false;
    const { start, end } = getMonthRange(viewMonth.year, viewMonth.month);
    const targetKey = `${viewMonth.year}-${viewMonth.month}-${reloadSeq}-${refreshKey}`;

    queueMicrotask(() => {
      Promise.all([getAvailability(start, end), getBlockedSlots(token, start, end)])
        .then(([availList, blockedList]) => {
          if (cancelled) return;
          setAvailabilityMap((prev) => {
            const next = { ...prev };
            for (const item of availList) {
              next[item.date] = item;
            }
            return next;
          });
          setBlockedByKey((prev) => {
            const next = { ...prev };
            for (const k of Object.keys(next)) {
              const datePart = k.slice(0, 10);
              if (datePart >= start && datePart <= end) {
                delete next[k];
              }
            }
            for (const b of blockedList) {
              next[slotKey(b.blockedDate, b.slot)] = b;
            }
            return next;
          });
          setError(null);
          setLoadedKey(targetKey);
        })
        .catch((err) => {
          if (cancelled) return;
          if (!onApiError(err)) {
            setError("Không tải được dữ liệu lịch trống tháng này.");
          }
        });
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, token, viewMonth.year, viewMonth.month, reloadSeq, refreshKey]);

  const setBusy = (key: string, busy: boolean) => {
    setBusyKeys((prev) => {
      const next = new Set(prev);
      if (busy) next.add(key);
      else next.delete(key);
      return next;
    });
  };

  const applySlotUpdate = (
    date: string,
    slot: Slot,
    status: SlotAvailabilityStatus,
    blocked: BlockedSlot | null,
  ) => {
    const key = slotKey(date, slot);
    setBlockedByKey((prev) => {
      const next = { ...prev };
      if (blocked) next[key] = blocked;
      else delete next[key];
      return next;
    });
    setAvailabilityMap((prev) => {
      const cur = prev[date] ?? {
        date,
        morning: "AVAILABLE",
        afternoon: "AVAILABLE",
        fullDayAvailable: true,
      };
      const morning = slot === "MORNING" ? status : cur.morning;
      const afternoon = slot === "AFTERNOON" ? status : cur.afternoon;
      return {
        ...prev,
        [date]: {
          date,
          morning,
          afternoon,
          fullDayAvailable: morning === "AVAILABLE" && afternoon === "AVAILABLE",
        },
      };
    });
  };

  const toggleSlot = async (date: string, slot: Slot) => {
    if (!token) return;
    const key = slotKey(date, slot);
    const fullKey = `${date}:FULL`;
    if (busyKeys.has(key) || busyKeys.has(fullKey)) return;

    const avail = availabilityMap[date];
    const currentStatus =
      slot === "MORNING" ? avail?.morning : avail?.afternoon;
    if (currentStatus === "BOOKED") return;

    const existing = blockedByKey[key];
    setActionError(null);
    setBusy(key, true);
    try {
      if (existing) {
        await unblockSlot(token, existing.id);
        applySlotUpdate(date, slot, "AVAILABLE", null);
      } else {
        const created = await blockSlot(token, { blockedDate: date, slot });
        applySlotUpdate(date, slot, "BLOCKED", created);
      }
    } catch (err) {
      if (!onApiError(err)) {
        setActionError(formatErrorVi(err));
      }
      setReloadSeq((s) => s + 1);
    } finally {
      setBusy(key, false);
    }
  };

  const toggleFullDay = async (date: string) => {
    if (!token) return;
    const fullKey = `${date}:FULL`;
    if (
      busyKeys.has(fullKey) ||
      busyKeys.has(slotKey(date, "MORNING")) ||
      busyKeys.has(slotKey(date, "AFTERNOON"))
    ) {
      return;
    }

    const avail = availabilityMap[date];
    const mStatus = avail?.morning ?? (blockedByKey[slotKey(date, "MORNING")] ? "BLOCKED" : "AVAILABLE");
    const aStatus = avail?.afternoon ?? (blockedByKey[slotKey(date, "AFTERNOON")] ? "BLOCKED" : "AVAILABLE");

    const nonWebSlots = (["MORNING", "AFTERNOON"] as Slot[]).filter(
      (s) => (s === "MORNING" ? mStatus : aStatus) !== "BOOKED",
    );
    if (nonWebSlots.length === 0) return;

    const freeSlots = nonWebSlots.filter(
      (s) => (s === "MORNING" ? mStatus : aStatus) === "AVAILABLE",
    );

    setActionError(null);
    setBusy(fullKey, true);
    try {
      if (freeSlots.length > 0) {
        const createdList = await blockSlotsBatch(token, {
          startDate: date,
          slots: freeSlots,
        });
        for (const item of createdList) {
          applySlotUpdate(date, item.slot, "BLOCKED", item);
        }
      } else {
        const ids = nonWebSlots
          .map((s) => blockedByKey[slotKey(date, s)]?.id)
          .filter((id): id is number => id != null);
        await unblockSlotsBatch(token, ids);
        for (const s of nonWebSlots) {
          applySlotUpdate(date, s, "AVAILABLE", null);
        }
      }
    } catch (err) {
      if (!onApiError(err)) {
        setActionError(formatErrorVi(err));
      }
      setReloadSeq((s) => s + 1);
    } finally {
      setBusy(fullKey, false);
    }
  };

  const cells = buildMonthGrid(viewMonth.year, viewMonth.month);
  const isCurrentMonth =
    viewMonth.year === todayYm.year && viewMonth.month === todayYm.month;

  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-gray-900">Đánh dấu lịch đã nhận</h2>
          <p className="mt-0.5 text-xs text-gray-500">
            Bấm trực tiếp vào <span className="font-semibold text-gray-700">Sáng</span>,{" "}
            <span className="font-semibold text-gray-700">Chiều</span> hoặc{" "}
            <span className="font-semibold text-gray-700">Cả ngày</span> để khóa / mở lịch ngay.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="mr-1 hidden items-center gap-3 text-[11px] text-gray-500 sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-gray-300 bg-white" />
              Trống
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded bg-[#6B8E5A]" />
              Đã khóa
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-3 w-3 rounded border border-blue-200 bg-blue-50" />
              Khách web
            </span>
          </div>

          {!isCurrentMonth && (
            <Btn
              variant="ghost"
              className="px-2.5 py-1.5 text-xs"
              onClick={() => {
                setError(null);
                setViewMonth(todayYm);
              }}
            >
              Hôm nay
            </Btn>
          )}
          <div className="inline-flex items-center gap-1 rounded-xl bg-gray-100 p-1">
            <button
              type="button"
              aria-label="Tháng trước"
              onClick={() => {
                setError(null);
                setViewMonth((m) => shiftMonth(m.year, m.month, -1));
              }}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white text-xs font-semibold text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
            >
              ←
            </button>
            <span className="min-w-[102px] px-2 text-center text-xs font-bold text-gray-800">
              Tháng {viewMonth.month}/{viewMonth.year}
            </span>
            <button
              type="button"
              aria-label="Tháng sau"
              onClick={() => {
                setError(null);
                setViewMonth((m) => shiftMonth(m.year, m.month, 1));
              }}
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-white text-xs font-semibold text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
            >
              →
            </button>
          </div>
        </div>
      </div>

      {/* Compact mobile legend */}
      <div className="mb-3 flex flex-wrap items-center gap-3 text-[11px] text-gray-500 sm:hidden">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded border border-gray-300 bg-white" />
          Trống
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded bg-[#6B8E5A]" />
          Đã khóa
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded border border-blue-200 bg-blue-50" />
          Khách web
        </span>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mb-3 flex items-center justify-between rounded-xl bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700"
        >
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="ml-3 text-xs font-bold opacity-70 hover:opacity-100"
          >
            ✕
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner />
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center">
          <p className="text-sm text-red-600">{error}</p>
          <Btn
            variant="ghost"
            className="px-3 py-1.5 text-xs"
            onClick={() => {
              setError(null);
              setReloadSeq((s) => s + 1);
            }}
          >
            Thử lại
          </Btn>
        </div>
      ) : (
        <div>
          <div className="mb-1.5 grid grid-cols-7 gap-1.5 text-center sm:gap-2">
            {WEEKDAY_LABELS_VI.map((day) => (
              <div
                key={day}
                className="py-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400"
              >
                {day}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {cells.map((cellDate, idx) => {
              if (!cellDate) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[68px] rounded-xl bg-gray-50/40"
                    aria-hidden="true"
                  />
                );
              }

              const avail = availabilityMap[cellDate];
              const mBlocked = blockedByKey[slotKey(cellDate, "MORNING")];
              const aBlocked = blockedByKey[slotKey(cellDate, "AFTERNOON")];
              const mStatus: SlotAvailabilityStatus =
                avail?.morning ?? (mBlocked ? "BLOCKED" : "AVAILABLE");
              const aStatus: SlotAvailabilityStatus =
                avail?.afternoon ?? (aBlocked ? "BLOCKED" : "AVAILABLE");

              const isPast = cellDate < todayIso;
              const isToday = cellDate === todayIso;
              const hasAnyBlock = Boolean(mBlocked || aBlocked);
              const dayBusy = busyKeys.has(`${cellDate}:FULL`);

              const nonWebSlots = (["MORNING", "AFTERNOON"] as Slot[]).filter(
                (s) => (s === "MORNING" ? mStatus : aStatus) !== "BOOKED",
              );
              const allNonWebBlocked =
                nonWebSlots.length > 0 &&
                nonWebSlots.every(
                  (s) => (s === "MORNING" ? mStatus : aStatus) === "BLOCKED",
                );

              const dayNum = Number(cellDate.slice(8, 10));

              return (
                <div
                  key={cellDate}
                  className={`flex min-h-[72px] flex-col justify-between rounded-xl border p-1.5 transition-colors sm:p-2 ${
                    isToday
                      ? "border-[#6B8E5A] bg-[#F4F7F2]/60"
                      : isPast
                        ? "border-gray-100 bg-gray-50/70 opacity-65"
                        : "border-gray-200 bg-white"
                  }`}
                >
                  {/* Day number + 1-click Full-day toggle */}
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs font-bold leading-none ${
                        isToday
                          ? "rounded-md bg-[#6B8E5A] px-1.5 py-0.5 text-white"
                          : isPast
                            ? "text-gray-400"
                            : "text-gray-800"
                      }`}
                    >
                      {dayNum}
                    </span>

                    {nonWebSlots.length > 0 && (!isPast || allNonWebBlocked) && (
                      <button
                        type="button"
                        disabled={dayBusy}
                        onClick={() => toggleFullDay(cellDate)}
                        title={
                          allNonWebBlocked
                            ? "Mở lại lịch cả ngày"
                            : "Khóa nhanh cả ngày"
                        }
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none transition-colors disabled:opacity-50 ${
                          allNonWebBlocked
                            ? "bg-[#EBF1E7] text-[#4E6B40] hover:bg-[#D5E2CE]"
                            : "bg-gray-100 text-gray-500 hover:bg-[#EBF1E7] hover:text-[#4E6B40]"
                        }`}
                      >
                        <span className="hidden sm:inline">
                          {allNonWebBlocked ? "Mở" : "Cả ngày"}
                        </span>
                        <span className="sm:hidden">
                          {allNonWebBlocked ? "Mở" : "Cả"}
                        </span>
                      </button>
                    )}
                  </div>

                  {/* Morning & Afternoon 1-click pills */}
                  <div className="mt-1.5 flex flex-col gap-1 sm:flex-row">
                    {(["MORNING", "AFTERNOON"] as Slot[]).map((s) => {
                      const status = s === "MORNING" ? mStatus : aStatus;
                      const key = slotKey(cellDate, s);
                      const slotBusy = dayBusy || busyKeys.has(key);
                      const shortText = s === "MORNING" ? "S" : "C";
                      const fullText = s === "MORNING" ? "Sáng" : "Chiều";

                      if (status === "BOOKED") {
                        return (
                          <button
                            key={s}
                            type="button"
                            disabled
                            title="Khách đặt qua web — xử lý ở bảng bên dưới"
                            className="flex-1 cursor-not-allowed rounded-lg border border-blue-200 bg-blue-50 py-1 text-center text-[10px] font-semibold text-blue-700"
                          >
                            <span className="sm:hidden">{shortText}·W</span>
                            <span className="hidden sm:inline">{fullText}</span>
                          </button>
                        );
                      }

                      const isBlocked = status === "BLOCKED";
                      const canClickPast = !isPast || (isBlocked && hasAnyBlock);

                      return (
                        <button
                          key={s}
                          type="button"
                          disabled={slotBusy || !canClickPast}
                          aria-pressed={isBlocked}
                          title={
                            !canClickPast
                              ? "Ngày đã qua"
                              : isBlocked
                                ? `Bấm để mở lại ${fullText.toLowerCase()}`
                                : `Bấm để khóa ${fullText.toLowerCase()}`
                          }
                          onClick={() => toggleSlot(cellDate, s)}
                          className={`flex-1 rounded-lg border py-1 text-center text-[10px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                            isBlocked
                              ? "border-[#6B8E5A] bg-[#6B8E5A] text-white hover:bg-[#5A7A4B]"
                              : "border-gray-200 bg-white text-gray-600 hover:border-[#6B8E5A] hover:text-[#4E6B40]"
                          }`}
                        >
                          <span className="sm:hidden">{shortText}</span>
                          <span className="hidden sm:inline">{fullText}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}
