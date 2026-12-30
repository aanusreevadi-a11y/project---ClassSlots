import { useMemo, useState } from 'react';
import {
  Check,
  X,
  Search,
  RefreshCw,
  Clock,
  CheckCircle2,
  XCircle,
  Ban,
  CalendarCheck2,
  MessageSquare,
} from 'lucide-react';
import { STATUS_LABELS, type BookingRecord, type BookingStatus } from '../types';

interface AdminBookingManagementProps {
  bookings: BookingRecord[];
  onReviewBooking: (bookingId: number, action: 'approve' | 'reject', note: string) => Promise<void>;
  onCancelBooking: (bookingId: number) => Promise<void>;
  onRefresh: () => void;
  lastUpdated: Date | null;
  onOpenCalendar?: (date: string) => void;
}

function inferRequesterRole(booking: BookingRecord): 'student' | 'staff' | 'admin' {
  if (booking.requestedByRole === 'admin' || booking.requestedByRole === 'staff' || booking.requestedByRole === 'student') {
    return booking.requestedByRole;
  }
  const name = booking.requestedByName.toLowerCase();
  if (name.startsWith('dr.') || name.startsWith('prof.') || name.startsWith('dean ')) {
    return 'staff';
  }
  return 'student';
}

function StatusLabel({ status }: { status: BookingStatus }) {
  if (status === 'approved') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'booked') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 whitespace-nowrap">
        <CalendarCheck2 className="w-3.5 h-3.5 shrink-0" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'pending') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 whitespace-nowrap">
        <Clock className="w-3.5 h-3.5 shrink-0" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'rejected') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 whitespace-nowrap">
      <Ban className="w-3.5 h-3.5 shrink-0" />
      {STATUS_LABELS[status]}
    </span>
  );
}

const STATUS_TABS: { id: string; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'booked', label: 'Booked' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'cancelled', label: 'Cancelled' },
];

export function AdminBookingManagement({
  bookings,
  onReviewBooking,
  onCancelBooking,
  onRefresh,
  lastUpdated,
  onOpenCalendar,
}: AdminBookingManagementProps) {
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [openNoteRow, setOpenNoteRow] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const summary = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let booked = 0;
    let rejected = 0;
    for (const b of bookings) {
      if (b.status === 'pending') pending += 1;
      else if (b.status === 'approved') approved += 1;
      else if (b.status === 'booked') booked += 1;
      else if (b.status === 'rejected') rejected += 1;
    }
    return {
      total: bookings.length,
      pending,
      approved,
      booked,
      rejected,
    };
  }, [bookings]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bookings
      .filter((b) => {
        if (statusFilter !== 'all' && b.status !== statusFilter) return false;
        const role = inferRequesterRole(b);
        if (roleFilter !== 'all' && role !== roleFilter) return false;
        if (dateFilter && b.bookingDate !== dateFilter) return false;
        if (q.length > 0) {
          const hay = `${b.title} ${b.purpose} ${b.classroomCode} ${b.classroomName} ${b.building} ${b.requestedByName} ${b.requestedByEmail} ${b.requestedByIdentifier ?? ''} ${b.requestedByDepartment ?? ''} ${b.bookingDate}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        // Keep Pending requests prioritized at top when viewing All
        if (statusFilter === 'all') {
          if (a.status === 'pending' && b.status !== 'pending') return -1;
          if (b.status === 'pending' && a.status !== 'pending') return 1;
        }
        if (a.bookingDate !== b.bookingDate) return a.bookingDate.localeCompare(b.bookingDate);
        return a.startTime.localeCompare(b.startTime);
      });
  }, [bookings, statusFilter, roleFilter, dateFilter, search]);

  const handleReview = async (id: number, action: 'approve' | 'reject') => {
    setBusyId(id);
    try {
      await onReviewBooking(id, action, notes[id] ?? '');
      setNotes((prev) => ({ ...prev, [id]: '' }));
      setOpenNoteRow((curr) => (curr === id ? null : curr));
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (id: number) => {
    setBusyId(id);
    try {
      await onCancelBooking(id);
    } finally {
      setBusyId(null);
    }
  };

  const clearFilters = () => {
    setStatusFilter('all');
    setRoleFilter('all');
    setDateFilter('');
    setSearch('');
  };

  const updatedLabel = lastUpdated
    ? lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Admin Booking Management
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Review every student and staff booking request. Approving sets the slot to Booked on the calendar; rejecting frees the slot as Available.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          {updatedLabel ? `Synced ${updatedLabel}` : 'Refresh Requests'}
        </button>
      </div>

      {/* 4-column Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`text-left bg-white border rounded-xl p-5 transition-colors ${
            statusFilter === 'all' ? 'border-blue-600' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs text-slate-500">Total Requests</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
            {summary.total}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('pending')}
          className={`text-left bg-white border rounded-xl p-5 transition-colors ${
            statusFilter === 'pending' ? 'border-amber-500' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs text-slate-500">Pending Review</div>
          <div className="font-mono text-2xl font-semibold text-amber-700 tabular-nums mt-2">
            {summary.pending}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('approved')}
          className={`text-left bg-white border rounded-xl p-5 transition-colors ${
            statusFilter === 'approved' ? 'border-blue-600' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs text-slate-500">Approved (Booked)</div>
          <div className="font-mono text-2xl font-semibold text-blue-700 tabular-nums mt-2">
            {summary.approved}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('rejected')}
          className={`text-left bg-white border rounded-xl p-5 transition-colors ${
            statusFilter === 'rejected' ? 'border-red-500' : 'border-slate-200 hover:border-slate-300'
          }`}
        >
          <div className="text-xs text-slate-500">Rejected (Available)</div>
          <div className="font-mono text-2xl font-semibold text-red-700 tabular-nums mt-2">
            {summary.rejected}
          </div>
        </button>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-4">
        <div className="flex flex-col lg:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, Register No. / Staff ID, department, room code, or title..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              aria-label="Filter by requester role"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-700 focus:border-blue-600 focus:outline-none"
            >
              <option value="all">All Requesters</option>
              <option value="student">Students</option>
              <option value="staff">Faculty</option>
              <option value="admin">Admins</option>
            </select>

            <input
              type="date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              aria-label="Filter by date"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 bg-white text-slate-700 tabular-nums focus:border-blue-600 focus:outline-none"
            />

            {(statusFilter !== 'all' || roleFilter !== 'all' || dateFilter || search) && (
              <button
                type="button"
                onClick={clearFilters}
                className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto max-w-full">
            {STATUS_TABS.map((tab) => {
              const count =
                tab.id === 'all'
                  ? summary.total
                  : tab.id === 'pending'
                    ? summary.pending
                    : tab.id === 'approved'
                      ? summary.approved
                      : tab.id === 'booked'
                        ? summary.booked
                        : tab.id === 'rejected'
                          ? summary.rejected
                          : bookings.filter((b) => b.status === 'cancelled').length;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label} <span className="text-slate-400 ml-0.5">{count}</span>
                </button>
              );
            })}
          </div>

          <span className="text-xs text-slate-500 whitespace-nowrap tabular-nums">
            Showing {filtered.length} of {bookings.length} requests
          </span>
        </div>
      </div>

      {/* Bookings Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <h3 className="text-base font-semibold text-slate-900">No booking requests found</h3>
            <p className="text-sm text-slate-500 mt-1">
              Try adjusting your search or filter selections to see more requests.
            </p>
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto clean-scroll">
            <table className="w-full min-w-[1000px] text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  <th className="text-left font-semibold px-5 py-3.5">Booking Details</th>
                  <th className="text-left font-semibold px-4 py-3.5">Requester</th>
                  <th className="text-left font-semibold px-4 py-3.5">Classroom</th>
                  <th className="text-left font-semibold px-4 py-3.5">Date & Time</th>
                  <th className="text-left font-semibold px-4 py-3.5">Status</th>
                  <th className="text-right font-semibold px-5 py-3.5">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((b) => {
                  const requesterRole = inferRequesterRole(b);
                  const isPending = b.status === 'pending';
                  const isBusy = busyId === b.id;
                  const showNoteInput = openNoteRow === b.id;

                  return (
                    <tr
                      key={b.id}
                      className={`border-b border-slate-100 last:border-b-0 align-top transition-colors ${
                        isPending ? 'bg-amber-50/20 hover:bg-amber-50/40' : 'hover:bg-slate-50/60'
                      }`}
                    >
                      <td className="px-5 py-4 max-w-[290px]">
                        <div className="font-semibold text-slate-900">{b.title}</div>
                        <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{b.purpose}</p>
                        <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                          ID #{b.id} · {b.attendees} / {b.capacity} attendees
                        </div>
                        {b.reviewNote && (
                          <div className="text-[11px] text-slate-600 mt-1.5">
                            Admin note: {b.reviewNote}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="text-xs font-semibold text-slate-900">{b.requestedByName}</div>
                        <div className="text-[11px] font-medium text-blue-700 mt-0.5">
                          {requesterRole === 'staff' ? 'Faculty' : requesterRole === 'admin' ? 'Admin' : 'Student'}
                          <span className="text-slate-500 font-normal">
                            {' · '}
                            {b.requestedByDepartment || 'Department pending'}
                          </span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-700 mt-0.5 tabular-nums">
                          {requesterRole === 'student' ? 'Reg No: ' : 'Staff ID: '}
                          {b.requestedByIdentifier || 'Not provided'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">{b.requestedByEmail}</div>
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-semibold text-slate-900">
                          {b.classroomCode}
                        </div>
                        <div className="text-xs text-slate-700 mt-0.5">{b.classroomName}</div>
                        <div className="text-[11px] text-slate-500">{b.building}</div>
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onOpenCalendar?.(b.bookingDate)}
                          className="text-left group"
                          title="Jump to this date on the availability calendar"
                        >
                          <div className="font-mono text-xs font-semibold text-slate-900 tabular-nums group-hover:text-blue-700">
                            {b.bookingDate}
                          </div>
                          <div className="font-mono text-xs text-slate-500 tabular-nums mt-0.5">
                            {b.startTime}–{b.endTime}
                          </div>
                        </button>
                      </td>

                      <td className="px-4 py-4 whitespace-nowrap">
                        <StatusLabel status={b.status} />
                        {b.status === 'approved' && (
                          <div className="text-[11px] text-slate-500 mt-1">Calendar: Booked</div>
                        )}
                        {b.status === 'rejected' && (
                          <div className="text-[11px] text-slate-500 mt-1">Calendar: Available</div>
                        )}
                        {b.reviewerName && b.status !== 'pending' && (
                          <div className="text-[11px] text-slate-400 mt-0.5">
                            By {b.reviewerName}
                          </div>
                        )}
                      </td>

                      <td className="px-5 py-4 text-right whitespace-nowrap">
                        {isPending ? (
                          <div className="flex flex-col items-end gap-2">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleReview(b.id, 'approve')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleReview(b.id, 'reject')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                                Reject
                              </button>
                            </div>

                            {showNoteInput ? (
                              <input
                                type="text"
                                value={notes[b.id] ?? ''}
                                onChange={(e) =>
                                  setNotes((prev) => ({ ...prev, [b.id]: e.target.value }))
                                }
                                placeholder="Add optional note before decision..."
                                className="w-56 px-2.5 py-1.5 text-xs rounded-md border border-slate-300 bg-white focus:border-blue-600 focus:outline-none"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => setOpenNoteRow(b.id)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 transition-colors"
                              >
                                <MessageSquare className="w-3 h-3" />
                                Add decision note
                              </button>
                            )}
                          </div>
                        ) : b.status === 'approved' || b.status === 'booked' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleCancel(b.id)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 rounded-md transition-colors"
                          >
                            Cancel Slot
                          </button>
                        ) : (
                          <span className="text-xs text-slate-400">No actions</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
