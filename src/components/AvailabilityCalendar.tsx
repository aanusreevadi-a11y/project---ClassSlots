import { useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  X,
  Check,
  RefreshCw,
} from 'lucide-react';
import type { BookingRecord, Classroom, TimeSlot } from '../types';

interface AvailabilityCalendarProps {
  classrooms: Classroom[];
  timeSlots: TimeSlot[];
  bookings: BookingRecord[];
  selectedDate: string;
  onDateChange: (date: string) => void;
  onSelectOpenSlot: (classroomId: number, date: string, startTime: string, endTime: string) => void;
  canBook: boolean;
  onRequireSignIn?: () => void;
  isAdmin?: boolean;
  currentUserEmail?: string;
  onReviewBooking?: (bookingId: number, action: 'approve' | 'reject', note: string) => Promise<void>;
  onCancelBooking?: (bookingId: number) => Promise<void>;
  onRefresh?: () => void;
  lastUpdated?: Date | null;
}

type CalendarViewMode = 'day' | 'dates' | 'week';

function addDays(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10);
}

function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatFullDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function getStatusClasses(status: string) {
  if (status === 'booked') {
    return {
      cell: 'bg-slate-800 hover:bg-slate-700 border border-slate-900 text-white',
      mini: 'bg-slate-800 text-white hover:bg-slate-700',
      sub: 'text-slate-300',
      label: 'Booked',
      text: 'text-slate-800',
      swatch: 'bg-slate-800',
    };
  }
  if (status === 'approved') {
    return {
      cell: 'bg-blue-700 hover:bg-blue-800 border border-blue-800 text-white',
      mini: 'bg-blue-700 text-white hover:bg-blue-800',
      sub: 'text-blue-100',
      label: 'Booked · Approved',
      text: 'text-blue-700',
      swatch: 'bg-blue-700',
    };
  }
  return {
    cell: 'bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950',
    mini: 'bg-amber-100 border border-amber-300 text-amber-950 hover:bg-amber-200',
    sub: 'text-amber-800',
    label: 'Pending',
    text: 'text-amber-700',
    swatch: 'bg-amber-400',
  };
}

export function AvailabilityCalendar({
  classrooms,
  timeSlots,
  bookings,
  selectedDate,
  onDateChange,
  onSelectOpenSlot,
  canBook,
  onRequireSignIn,
  isAdmin = false,
  currentUserEmail,
  onReviewBooking,
  onCancelBooking,
  onRefresh,
  lastUpdated,
}: AvailabilityCalendarProps) {
  const [mode, setMode] = useState<CalendarViewMode>('day');
  const [buildingFilter, setBuildingFilter] = useState<string>('all');
  const [weekRoomId, setWeekRoomId] = useState<number>(classrooms[0]?.id ?? 0);
  const [inspectedBooking, setInspectedBooking] = useState<BookingRecord | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [busy, setBusy] = useState(false);

  const buildings = useMemo(
    () => Array.from(new Set(classrooms.map((r) => r.building))).sort(),
    [classrooms],
  );

  const visibleRooms = useMemo(() => {
    if (buildingFilter === 'all') return classrooms;
    return classrooms.filter((r) => r.building === buildingFilter);
  }, [classrooms, buildingFilter]);

  const effectiveWeekRoom =
    classrooms.find((r) => r.id === weekRoomId) || visibleRooms[0] || classrooms[0];

  const multiDates = useMemo(() => {
    return Array.from({ length: 5 }, (_, i) => addDays(selectedDate, i));
  }, [selectedDate]);

  const lookupBooking = (classroomId: number, date: string, startTime: string, endTime: string) => {
    // Prioritize confirmed booked/approved over pending if multiple exist in same slot
    const matches = bookings.filter(
      (b) =>
        b.classroomId === classroomId &&
        b.bookingDate === date &&
        (b.status === 'booked' || b.status === 'approved' || b.status === 'pending') &&
        b.startTime < endTime &&
        b.endTime > startTime,
    );
    return (
      matches.find((b) => b.status === 'booked') ||
      matches.find((b) => b.status === 'approved') ||
      matches[0] ||
      null
    );
  };

  // Live slot counts for the visible Day or Dates matrix
  const counts = useMemo(() => {
    let available = 0;
    let pending = 0;
    let approved = 0;
    let booked = 0;
    let maintenance = 0;

    const targetDates = mode === 'dates' ? multiDates : [selectedDate];
    const targetRooms = mode === 'week' && effectiveWeekRoom ? [effectiveWeekRoom] : visibleRooms;

    for (const room of targetRooms) {
      for (const date of targetDates) {
        for (const slot of timeSlots) {
          if (room.status === 'maintenance') {
            maintenance += 1;
            continue;
          }
          const b = lookupBooking(room.id, date, slot.startTime, slot.endTime);
          if (!b) {
            available += 1;
          } else if (b.status === 'pending') {
            pending += 1;
          } else if (b.status === 'approved') {
            approved += 1;
          } else if (b.status === 'booked') {
            booked += 1;
          }
        }
      }
    }

    return { available, pending, approved, booked, maintenance };
  }, [mode, multiDates, selectedDate, visibleRooms, effectiveWeekRoom, timeSlots, bookings]);

  const handleEmptyClick = (room: Classroom, date: string, slot: TimeSlot) => {
    if (room.status !== 'active') return;
    if (!canBook) {
      onRequireSignIn?.();
      return;
    }
    onSelectOpenSlot(room.id, date, slot.startTime, slot.endTime);
  };

  const handleOpenBooking = (booking: BookingRecord) => {
    setInspectedBooking(booking);
    setReviewNote('');
  };

  const handleReviewAction = async (action: 'approve' | 'reject') => {
    if (!inspectedBooking || !onReviewBooking) return;
    setBusy(true);
    try {
      await onReviewBooking(inspectedBooking.id, action, reviewNote);
      setInspectedBooking(null);
      setReviewNote('');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelAction = async () => {
    if (!inspectedBooking || !onCancelBooking) return;
    setBusy(true);
    try {
      await onCancelBooking(inspectedBooking.id);
      setInspectedBooking(null);
    } finally {
      setBusy(false);
    }
  };

  const todayIso = new Date().toISOString().slice(0, 10);
  const formattedUpdated = lastUpdated
    ? lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      {/* Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 px-5 py-4 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setMode('day')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'day'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Day · Time Slots
            </button>
            <button
              type="button"
              onClick={() => setMode('dates')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'dates'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Dates · Overview
            </button>
            <button
              type="button"
              onClick={() => setMode('week')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                mode === 'week'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Room · Week
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onDateChange(addDays(selectedDate, mode === 'day' ? -1 : -5))}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              aria-label="Previous date"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onDateChange(todayIso)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => onDateChange(addDays(selectedDate, mode === 'day' ? 1 : 5))}
              className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
              aria-label="Next date"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-slate-400" />
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => e.target.value && onDateChange(e.target.value)}
              aria-label="Jump to date"
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-800 tabular-nums focus:border-blue-600 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {mode !== 'week' ? (
            <select
              value={buildingFilter}
              onChange={(e) => setBuildingFilter(e.target.value)}
              aria-label="Filter by building"
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">All Buildings</option>
              {buildings.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={effectiveWeekRoom?.id ?? ''}
              onChange={(e) => setWeekRoomId(Number(e.target.value))}
              aria-label="Select classroom for weekly schedule"
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              {classrooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.name}
                </option>
              ))}
            </select>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 hover:bg-slate-50 hover:text-slate-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
              title="Refresh availability"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {formattedUpdated ? `Updated ${formattedUpdated}` : 'Refresh'}
            </button>
          )}
        </div>
      </div>

      {/* Color-Coded Legend & Live Slot Breakdown */}
      <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
        <span className="font-medium text-slate-800">
          {mode === 'day'
            ? formatFullDate(selectedDate)
            : mode === 'dates'
              ? `${formatShortDate(multiDates[0])} – ${formatShortDate(multiDates[multiDates.length - 1])}`
              : effectiveWeekRoom
                ? `${effectiveWeekRoom.code} · ${effectiveWeekRoom.name} (${effectiveWeekRoom.building})`
                : 'Weekly Room Schedule'}
        </span>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-slate-700 tabular-nums">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-emerald-100 border border-emerald-400" />
            Available <strong className="font-mono text-[11px]">{counts.available}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-amber-100 border border-amber-400" />
            Pending <strong className="font-mono text-[11px]">{counts.pending}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-blue-700" />
            Approved <strong className="font-mono text-[11px]">{counts.approved}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-3 rounded-[3px] bg-slate-800" />
            Booked <strong className="font-mono text-[11px]">{counts.booked}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-500">
            <span className="w-3 h-3 rounded-[3px] bg-slate-200 border border-slate-300" />
            Maintenance
          </span>
        </div>
      </div>

      {/* Matrix Grid */}
      <div className="overflow-x-auto clean-scroll">
        {mode === 'day' && (
          <table className="w-full min-w-[980px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-white">
                <th className="sticky left-0 z-10 bg-white text-left px-5 py-3 text-xs font-semibold text-slate-700 border-r border-slate-200 w-[235px]">
                  Classroom
                </th>
                {timeSlots.map((slot) => (
                  <th
                    key={slot.id}
                    className="px-3 py-3 text-left text-xs font-medium text-slate-600 font-mono tabular-nums border-r border-slate-100 last:border-r-0"
                  >
                    {slot.slotLabel}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRooms.map((room) => (
                <tr key={room.id} className="border-b border-slate-100 last:border-b-0">
                  <td className="sticky left-0 z-10 bg-white px-5 py-3 border-r border-slate-200 align-top">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {room.code}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">{room.capacity} seats</span>
                    </div>
                    <div className="text-sm font-medium text-slate-900 truncate max-w-[195px] mt-0.5">
                      {room.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {room.building} · Floor {room.floor}
                    </div>
                  </td>

                  {timeSlots.map((slot) => {
                    if (room.status === 'maintenance') {
                      return (
                        <td
                          key={slot.id}
                          className="p-2 border-r border-slate-100 last:border-r-0 bg-slate-50/60 align-top"
                        >
                          <div className="h-[72px] rounded-md bg-slate-100 border border-slate-200 px-2.5 py-2 flex flex-col justify-center">
                            <span className="text-[11px] font-semibold text-slate-500">Maintenance</span>
                            <span className="text-[11px] text-slate-400">Unavailable</span>
                          </div>
                        </td>
                      );
                    }

                    const booking = lookupBooking(room.id, selectedDate, slot.startTime, slot.endTime);

                    if (booking) {
                      const style = getStatusClasses(booking.status);
                      return (
                        <td key={slot.id} className="p-2 border-r border-slate-100 last:border-r-0 align-top">
                          <button
                            type="button"
                            onClick={() => handleOpenBooking(booking)}
                            className={`w-full h-[72px] text-left rounded-md px-2.5 py-2 transition-colors flex flex-col justify-between ${style.cell}`}
                          >
                            <div>
                              <div className={`text-[10px] font-semibold uppercase tracking-wide ${style.sub}`}>
                                {style.label}
                                {booking.status === 'pending' && isAdmin ? ' · Review' : ''}
                              </div>
                              <div className="text-xs font-semibold truncate mt-0.5">
                                {booking.title}
                              </div>
                            </div>
                            <div className={`text-[11px] truncate ${style.sub}`}>
                              {booking.requestedByRole === 'staff'
                                ? 'Faculty'
                                : booking.requestedByRole === 'admin'
                                  ? 'Admin'
                                  : 'Student'}
                              {' · '}
                              {booking.requestedByName}
                            </div>
                          </button>
                        </td>
                      );
                    }

                    return (
                      <td key={slot.id} className="p-2 border-r border-slate-100 last:border-r-0 align-top">
                        <button
                          type="button"
                          onClick={() => handleEmptyClick(room, selectedDate, slot)}
                          className="w-full h-[72px] rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 hover:border-emerald-400 text-emerald-800 transition-colors flex flex-col items-center justify-center px-2"
                        >
                          <span className="text-xs font-semibold">Available</span>
                          <span className="text-[11px] text-emerald-700/80 mt-0.5">
                            {canBook ? 'Click to request' : 'Sign in to book'}
                          </span>
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {mode === 'dates' && (
          <table className="w-full min-w-[980px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-white">
                <th className="sticky left-0 z-10 bg-white text-left px-5 py-3 text-xs font-semibold text-slate-700 border-r border-slate-200 w-[235px]">
                  Classroom
                </th>
                {multiDates.map((d) => (
                  <th
                    key={d}
                    className={`px-3 py-3 text-left border-r border-slate-100 last:border-r-0 ${
                      d === selectedDate ? 'bg-blue-50/50' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onDateChange(d);
                        setMode('day');
                      }}
                      className="text-left group"
                    >
                      <div className="text-xs font-semibold text-slate-900 group-hover:text-blue-700 tabular-nums">
                        {formatShortDate(d)}
                      </div>
                      <div className="text-[11px] font-normal text-slate-500">
                        Open day view
                      </div>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRooms.map((room) => (
                <tr key={room.id} className="border-b border-slate-100 last:border-b-0">
                  <td className="sticky left-0 z-10 bg-white px-5 py-3 border-r border-slate-200 align-top">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                        {room.code}
                      </span>
                      <span className="text-xs text-slate-500 tabular-nums">{room.capacity} seats</span>
                    </div>
                    <div className="text-sm font-medium text-slate-900 truncate max-w-[195px] mt-0.5">
                      {room.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {room.building} · Floor {room.floor}
                    </div>
                  </td>

                  {multiDates.map((d) => {
                    if (room.status === 'maintenance') {
                      return (
                        <td
                          key={d}
                          className="p-2.5 border-r border-slate-100 last:border-r-0 bg-slate-50/60 align-top"
                        >
                          <div className="h-[88px] rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-medium text-slate-500">
                            Maintenance
                          </div>
                        </td>
                      );
                    }

                    return (
                      <td
                        key={d}
                        className={`p-2 border-r border-slate-100 last:border-r-0 align-top ${
                          d === selectedDate ? 'bg-blue-50/25' : ''
                        }`}
                      >
                        <div className="grid grid-cols-2 gap-1">
                          {timeSlots.map((slot) => {
                            const b = lookupBooking(room.id, d, slot.startTime, slot.endTime);
                            if (!b) {
                              return (
                                <button
                                  key={slot.id}
                                  type="button"
                                  onClick={() => handleEmptyClick(room, d, slot)}
                                  title={`${room.code} ${d} ${slot.slotLabel} — Available`}
                                  className="px-1.5 py-1 rounded text-[10px] font-mono tabular-nums font-medium bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 hover:border-emerald-400 transition-colors truncate"
                                >
                                  {slot.startTime}
                                </button>
                              );
                            }
                            const style = getStatusClasses(b.status);
                            return (
                              <button
                                key={slot.id}
                                type="button"
                                onClick={() => handleOpenBooking(b)}
                                title={`${room.code} ${d} ${slot.slotLabel} — ${style.label}: ${b.title}`}
                                className={`px-1.5 py-1 rounded text-[10px] font-mono tabular-nums font-medium transition-colors truncate ${style.mini}`}
                              >
                                {slot.startTime}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {mode === 'week' && (
          <table className="w-full min-w-[860px] border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-white">
                <th className="sticky left-0 z-10 bg-white text-left px-5 py-3 text-xs font-semibold text-slate-700 border-r border-slate-200 w-[160px]">
                  Time Slot
                </th>
                {multiDates.map((d) => (
                  <th
                    key={d}
                    className={`px-3 py-3 text-left text-xs font-medium border-r border-slate-100 last:border-r-0 tabular-nums ${
                      d === selectedDate ? 'bg-blue-50/60 text-blue-900 font-semibold' : 'text-slate-600'
                    }`}
                  >
                    {formatShortDate(d)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {timeSlots.map((slot) => (
                <tr key={slot.id} className="border-b border-slate-100 last:border-b-0">
                  <td className="sticky left-0 z-10 bg-white px-5 py-3 font-mono text-xs font-medium text-slate-700 tabular-nums border-r border-slate-200">
                    {slot.slotLabel}
                  </td>
                  {multiDates.map((d) => {
                    if (!effectiveWeekRoom || effectiveWeekRoom.status === 'maintenance') {
                      return (
                        <td key={d} className="p-2 border-r border-slate-100 last:border-r-0 bg-slate-50/60">
                          <div className="h-[68px] rounded-md bg-slate-100 border border-slate-200 flex items-center justify-center text-xs font-medium text-slate-500">
                            Maintenance
                          </div>
                        </td>
                      );
                    }
                    const booking = lookupBooking(effectiveWeekRoom.id, d, slot.startTime, slot.endTime);
                    if (booking) {
                      const style = getStatusClasses(booking.status);
                      return (
                        <td key={d} className="p-2 border-r border-slate-100 last:border-r-0">
                          <button
                            type="button"
                            onClick={() => handleOpenBooking(booking)}
                            className={`w-full h-[68px] text-left rounded-md px-2.5 py-2 transition-colors flex flex-col justify-between ${style.cell}`}
                          >
                            <div className={`text-[10px] font-semibold uppercase tracking-wide ${style.sub}`}>
                              {style.label}
                            </div>
                            <div className="text-xs font-semibold truncate">{booking.title}</div>
                          </button>
                        </td>
                      );
                    }
                    return (
                      <td key={d} className="p-2 border-r border-slate-100 last:border-r-0">
                        <button
                          type="button"
                          onClick={() => handleEmptyClick(effectiveWeekRoom, d, slot)}
                          className="w-full h-[68px] rounded-md bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 hover:border-emerald-400 text-emerald-800 transition-colors flex flex-col items-center justify-center text-xs font-semibold"
                        >
                          Available
                        </button>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Slot inspection & direct Admin Approve / Reject dialog */}
      {inspectedBooking && (() => {
        const style = getStatusClasses(inspectedBooking.status);
        const canAdminReview = isAdmin && inspectedBooking.status === 'pending' && Boolean(onReviewBooking);
        const canCancel =
          Boolean(onCancelBooking) &&
          (isAdmin ||
            (currentUserEmail && inspectedBooking.requestedByEmail === currentUserEmail)) &&
          (inspectedBooking.status === 'pending' ||
            inspectedBooking.status === 'approved' ||
            inspectedBooking.status === 'booked');

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
            role="dialog"
            aria-modal="true"
          >
            <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-slate-500">
                    {inspectedBooking.classroomCode} · {inspectedBooking.building} ·{' '}
                    <span className={`font-semibold ${style.text}`}>{style.label}</span>
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 mt-1">
                    {inspectedBooking.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectedBooking(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
                  aria-label="Close booking details"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Date & Time</span>
                  <span className="font-mono text-xs font-medium text-slate-900 tabular-nums">
                    {inspectedBooking.bookingDate} · {inspectedBooking.startTime}–{inspectedBooking.endTime}
                  </span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Requested By</span>
                  <div className="text-right">
                    <div className="text-slate-900 font-medium">{inspectedBooking.requestedByName}</div>
                    <div className="text-[11px] text-slate-500">
                      {inspectedBooking.requestedByRole === 'staff'
                        ? 'Faculty'
                        : inspectedBooking.requestedByRole === 'admin'
                          ? 'Admin'
                          : 'Student'}
                      {inspectedBooking.requestedByDepartment
                        ? ` · ${inspectedBooking.requestedByDepartment}`
                        : ''}
                    </div>
                    {inspectedBooking.requestedByIdentifier && (
                      <div className="font-mono text-[11px] text-slate-700 tabular-nums">
                        {inspectedBooking.requestedByRole === 'student' ? 'Reg No: ' : 'Staff ID: '}
                        {inspectedBooking.requestedByIdentifier}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-slate-500">Attendees</span>
                  <span className="text-slate-900 tabular-nums">
                    {inspectedBooking.attendees} / {inspectedBooking.capacity}
                  </span>
                </div>
                <div className="pt-2">
                  <span className="text-xs font-medium text-slate-500 block mb-1">Purpose</span>
                  <p className="text-sm text-slate-700 leading-relaxed">{inspectedBooking.purpose}</p>
                </div>
                {inspectedBooking.reviewNote && (
                  <div className="pt-1">
                    <span className="text-xs font-medium text-slate-500 block mb-0.5">Note</span>
                    <p className="text-xs text-slate-600">{inspectedBooking.reviewNote}</p>
                  </div>
                )}
              </div>

              {canAdminReview && (
                <div className="mt-5 pt-4 border-t border-slate-100 space-y-3">
                  <div>
                    <label
                      htmlFor="calendar-review-note"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Admin decision note (optional)
                    </label>
                    <input
                      id="calendar-review-note"
                      type="text"
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="e.g., Confirmed — AV setup ready"
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReviewAction('reject')}
                      className="px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 disabled:opacity-50 rounded-lg transition-colors"
                    >
                      Reject Request
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleReviewAction('approve')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Approve Request
                    </button>
                  </div>
                </div>
              )}

              {!canAdminReview && (
                <div className="mt-5 flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                  {canCancel ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleCancelAction}
                      className="px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 rounded-lg transition-colors"
                    >
                      Cancel Booking
                    </button>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    onClick={() => setInspectedBooking(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    Close
                  </button>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </div>
  );
}
