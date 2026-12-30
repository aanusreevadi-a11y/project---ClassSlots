import { useEffect, useState } from 'react';
import { X, AlertCircle, CalendarDays, Clock, Users } from 'lucide-react';
import type { Classroom, TimeSlot, UserRole } from '../types';

interface BookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  classrooms: Classroom[];
  timeSlots: TimeSlot[];
  userRole: UserRole;
  initialClassroomId?: number | null;
  initialDate?: string;
  initialStartTime?: string;
  initialEndTime?: string;
  onSubmit: (payload: {
    classroomId: number;
    title: string;
    purpose: string;
    bookingDate: string;
    startTime: string;
    endTime: string;
    attendees: number;
    autoApprove: boolean;
  }) => Promise<void>;
}

export function BookingModal({
  isOpen,
  onClose,
  classrooms,
  timeSlots,
  userRole,
  initialClassroomId,
  initialDate,
  initialStartTime,
  initialEndTime,
  onSubmit,
}: BookingModalProps) {
  const activeRooms = classrooms.filter((r) => r.status === 'active');

  const [classroomId, setClassroomId] = useState<number>(initialClassroomId || activeRooms[0]?.id || 0);
  const [bookingDate, setBookingDate] = useState<string>(initialDate || new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState<string>(initialStartTime || timeSlots[0]?.startTime || '09:45');
  const [endTime, setEndTime] = useState<string>(initialEndTime || timeSlots[0]?.endTime || '11:15');
  const [title, setTitle] = useState('');
  const [purpose, setPurpose] = useState('');
  const [attendees, setAttendees] = useState<number>(20);
  const [autoApprove, setAutoApprove] = useState<boolean>(userRole === 'admin');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const nextRoom =
        activeRooms.find((r) => r.id === initialClassroomId) || activeRooms[0] || classrooms[0];
      setClassroomId(nextRoom?.id || 0);
      setBookingDate(initialDate || new Date().toISOString().slice(0, 10));
      setStartTime(initialStartTime || timeSlots[0]?.startTime || '09:45');
      setEndTime(initialEndTime || timeSlots[0]?.endTime || '11:15');
      setTitle('');
      setPurpose('');
      setAttendees(Math.min(20, nextRoom?.capacity || 20));
      setAutoApprove(userRole === 'admin');
      setError(null);
    }
  }, [isOpen, initialClassroomId, initialDate, initialStartTime, initialEndTime, userRole]);

  if (!isOpen) return null;

  const selectedRoom = activeRooms.find((r) => r.id === classroomId);
  const canDirectBook = userRole === 'admin';

  const handleSlotChange = (value: string) => {
    const slot = timeSlots.find((s) => `${s.startTime}-${s.endTime}` === value);
    if (slot) {
      setStartTime(slot.startTime);
      setEndTime(slot.endTime);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!classroomId) {
      setError('Please select a classroom.');
      return;
    }
    if (title.trim().length < 3) {
      setError('Please enter a short event or class title.');
      return;
    }
    if (purpose.trim().length < 5) {
      setError('Please provide a brief description of the session purpose.');
      return;
    }
    if (startTime >= endTime) {
      setError('End time must be later than start time.');
      return;
    }
    if (selectedRoom && attendees > selectedRoom.capacity) {
      setError(`This room seats up to ${selectedRoom.capacity} people.`);
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        classroomId,
        title: title.trim(),
        purpose: purpose.trim(),
        bookingDate,
        startTime,
        endTime,
        attendees,
        autoApprove: canDirectBook && autoApprove,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit booking request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 id="booking-modal-title" className="text-lg font-semibold text-slate-900">
              {canDirectBook ? 'Book Classroom Slot' : 'Request Classroom Slot'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {canDirectBook
                ? 'Confirm directly as Booked or leave pending for review.'
                : 'Your request will appear as Pending until an Admin approves it.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="modal-room" className="block text-xs font-medium text-slate-700 mb-1.5">
              Classroom
            </label>
            <select
              id="modal-room"
              value={classroomId}
              onChange={(e) => {
                const id = Number(e.target.value);
                setClassroomId(id);
                const r = activeRooms.find((item) => item.id === id);
                if (r && attendees > r.capacity) {
                  setAttendees(r.capacity);
                }
              }}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {activeRooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.code} — {room.name} ({room.capacity} seats · {room.building})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="modal-date" className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1.5">
                <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                Date
              </label>
              <input
                id="modal-date"
                type="date"
                value={bookingDate}
                onChange={(e) => setBookingDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="modal-slot" className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                Standard Time Slot
              </label>
              <select
                id="modal-slot"
                value={`${startTime}-${endTime}`}
                onChange={(e) => handleSlotChange(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              >
                {timeSlots.map((slot) => (
                  <option key={slot.id} value={`${slot.startTime}-${slot.endTime}`}>
                    {slot.slotLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="modal-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                Session Title
              </label>
              <input
                id="modal-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., CS301 Study Group or Guest Lecture"
                required
                maxLength={120}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="modal-attendees" className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1.5">
                <Users className="w-3.5 h-3.5 text-slate-400" />
                Attendees
              </label>
              <input
                id="modal-attendees"
                type="number"
                min={1}
                max={selectedRoom?.capacity || 500}
                value={attendees}
                onChange={(e) => setAttendees(Number(e.target.value))}
                required
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="modal-purpose" className="block text-xs font-medium text-slate-700 mb-1.5">
              Purpose & Notes
            </label>
            <textarea
              id="modal-purpose"
              rows={3}
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Briefly describe the class, workshop, or meeting and any equipment needs."
              required
              maxLength={500}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none resize-none"
            />
          </div>

          {canDirectBook && (
            <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={autoApprove}
                onChange={(e) => setAutoApprove(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Reserve immediately as Booked (skip approval queue)</span>
            </label>
          )}

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || activeRooms.length === 0}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? 'Submitting...' : canDirectBook && autoApprove ? 'Book Slot' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
