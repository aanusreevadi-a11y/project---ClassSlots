import { useMemo, useState } from 'react';
import { Search, SlidersHorizontal, ArrowUpRight } from 'lucide-react';
import { ClassroomImage } from './ClassroomImage';
import {
  ROOM_TYPE_LABELS,
  type BookingRecord,
  type Classroom,
  type RoomType,
  type TimeSlot,
} from '../types';

interface ClassroomDirectoryProps {
  classrooms: Classroom[];
  timeSlots: TimeSlot[];
  bookings: BookingRecord[];
  selectedDate: string;
  onBookSlot: (classroomId: number, date: string, startTime: string, endTime: string) => void;
  canBook: boolean;
  onRequireSignIn?: () => void;
}

const TYPE_FILTERS: { id: string; label: string }[] = [
  { id: 'all', label: 'All Rooms' },
  { id: 'lecture_hall', label: 'Lecture Halls' },
  { id: 'computer_lab', label: 'Computer Labs' },
  { id: 'seminar_room', label: 'Seminars' },
  { id: 'design_studio', label: 'Studios' },
  { id: 'science_lab', label: 'Science Labs' },
  { id: 'auditorium', label: 'Auditorium' },
];

export function ClassroomDirectory({
  classrooms,
  timeSlots,
  bookings,
  selectedDate,
  onBookSlot,
  canBook,
  onRequireSignIn,
}: ClassroomDirectoryProps) {
  const [search, setSearch] = useState('');
  const [building, setBuilding] = useState('all');
  const [roomType, setRoomType] = useState('all');
  const [minCapacity, setMinCapacity] = useState<number>(0);

  const buildings = useMemo(
    () => Array.from(new Set(classrooms.map((r) => r.building))).sort(),
    [classrooms],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classrooms.filter((room) => {
      if (building !== 'all' && room.building !== building) return false;
      if (roomType !== 'all' && room.roomType !== roomType) return false;
      if (minCapacity > 0 && room.capacity < minCapacity) return false;
      if (q.length > 0) {
        const hay = `${room.code} ${room.name} ${room.building} ${room.equipment} ${room.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [classrooms, search, building, roomType, minCapacity]);

  const getOpenSlotsForRoom = (roomId: number) => {
    const roomBookings = bookings.filter(
      (b) =>
        b.classroomId === roomId &&
        b.bookingDate === selectedDate &&
        (b.status === 'booked' || b.status === 'approved' || b.status === 'pending'),
    );
    return timeSlots.filter(
      (slot) => !roomBookings.some((b) => b.startTime < slot.endTime && b.endTime > slot.startTime),
    );
  };

  const resetFilters = () => {
    setSearch('');
    setBuilding('all');
    setRoomType('all');
    setMinCapacity(0);
  };

  return (
    <div className="space-y-6">
      {/* Search & Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by room code, building, name, or equipment (e.g., Projector, AT-101)..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-500 pl-1">
              <SlidersHorizontal className="w-3.5 h-3.5" />
            </div>
            <select
              value={building}
              onChange={(e) => setBuilding(e.target.value)}
              aria-label="Filter by building"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">All Buildings</option>
              {buildings.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
            <select
              value={minCapacity}
              onChange={(e) => setMinCapacity(Number(e.target.value))}
              aria-label="Minimum seating capacity"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-700 tabular-nums focus:border-blue-600 focus:outline-none"
            >
              <option value={0}>Any Capacity</option>
              <option value={15}>15+ Seats</option>
              <option value={25}>25+ Seats</option>
              <option value={40}>40+ Seats</option>
              <option value={80}>80+ Seats</option>
              <option value={150}>150+ Seats</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-100 overflow-x-auto clean-scroll">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg shrink-0">
            {TYPE_FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setRoomType(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  roomType === item.id
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <span className="text-xs text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
            Showing {filtered.length} of {classrooms.length} classrooms
          </span>
        </div>
      </div>

      {/* Classroom Cards Grid */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-14 text-center">
          <h3 className="text-base font-semibold text-slate-900">No matching classrooms found</h3>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Try clearing your search keyword or lowering the minimum capacity filter to see available spaces.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-4 px-4 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {filtered.map((room) => {
            const openSlots = room.status === 'active' ? getOpenSlotsForRoom(room.id) : [];
            const equipmentList = room.equipment
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
              .slice(0, 3);

            return (
              <article
                key={room.id}
                className="flex flex-col bg-white border border-slate-200 rounded-xl overflow-hidden transition-colors hover:border-slate-300"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                  <ClassroomImage
                    src={room.imageUrl}
                    alt={`${room.name} in ${room.building}`}
                    fallbackLabel={`${room.code} · ${room.name}`}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex flex-col flex-1 p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono font-medium text-slate-700 tabular-nums">
                      {room.code} · {ROOM_TYPE_LABELS[room.roomType as RoomType] || room.roomType}
                    </span>
                    <span
                      className={`font-medium ${
                        room.status === 'active' ? 'text-emerald-700' : 'text-slate-500'
                      }`}
                    >
                      {room.status === 'active' ? `${openSlots.length} open today` : 'Maintenance'}
                    </span>
                  </div>

                  <h3 className="text-lg font-semibold text-slate-900 mt-1.5">{room.name}</h3>

                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {room.building} · Floor {room.floor} · {room.capacity} seats
                  </p>

                  {equipmentList.length > 0 && (
                    <p className="text-xs text-slate-600 mt-3 leading-relaxed">
                      {equipmentList.join(' · ')}
                    </p>
                  )}

                  {/* Quick open slot selectors */}
                  <div className="mt-4 pt-4 border-t border-slate-100 flex-1 flex flex-col justify-end">
                    {room.status !== 'active' ? (
                      <div className="text-xs text-slate-500">
                        Temporarily unavailable for scheduled maintenance.
                      </div>
                    ) : openSlots.length === 0 ? (
                      <div className="text-xs text-slate-500">
                        All standard slots are reserved for {selectedDate}.
                      </div>
                    ) : (
                      <>
                        <div className="text-[11px] font-medium text-slate-500 mb-2">
                          Next available slots ({selectedDate})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {openSlots.slice(0, 3).map((slot) => (
                            <button
                              key={slot.id}
                              type="button"
                              onClick={() =>
                                canBook
                                  ? onBookSlot(room.id, selectedDate, slot.startTime, slot.endTime)
                                  : onRequireSignIn?.()
                              }
                              className="px-2.5 py-1.5 font-mono text-[11px] font-medium tabular-nums text-slate-700 bg-slate-50 hover:bg-blue-700 hover:text-white border border-slate-200 hover:border-blue-700 rounded-md transition-colors whitespace-nowrap shrink-0"
                            >
                              {slot.startTime}–{slot.endTime}
                            </button>
                          ))}
                        </div>
                      </>
                    )}

                    <div className="mt-4 flex items-center justify-between">
                      <button
                        type="button"
                        disabled={room.status !== 'active'}
                        onClick={() => {
                          if (!canBook) {
                            onRequireSignIn?.();
                            return;
                          }
                          const first = openSlots[0] || timeSlots[0];
                          if (first) {
                            onBookSlot(room.id, selectedDate, first.startTime, first.endTime);
                          }
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                      >
                        {room.status !== 'active' ? 'Unavailable' : canBook ? 'Book this room' : 'Sign in to book'}
                        {room.status === 'active' && <ArrowUpRight className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
