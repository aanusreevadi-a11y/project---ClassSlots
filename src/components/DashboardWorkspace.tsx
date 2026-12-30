import { useMemo, useState } from 'react';
import {
  LayoutDashboard,
  CalendarDays,
  Building2,
  ClipboardList,
  Users,
  Plus,
  LogOut,
  Check,
  X,
  Trash2,
  Wrench,
  Menu,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { AvailabilityCalendar } from './AvailabilityCalendar';
import { ClassroomDirectory } from './ClassroomDirectory';
import { AdminBookingManagement } from './AdminBookingManagement';
import {
  ROOM_TYPE_LABELS,
  STATUS_LABELS,
  type BookingRecord,
  type BookingStatus,
  type CampusStats,
  type Classroom,
  type RoomType,
  type TimeSlot,
  type UserProfile,
  type UserRole,
} from '../types';

type WorkspaceTab = 'overview' | 'calendar' | 'classrooms' | 'requests' | 'manage-rooms' | 'users';

interface DashboardWorkspaceProps {
  currentUser: UserProfile;
  classrooms: Classroom[];
  timeSlots: TimeSlot[];
  scheduleBookings: BookingRecord[];
  myBookings: BookingRecord[];
  allBookings: BookingRecord[];
  users: UserProfile[];
  stats: CampusStats | null;
  selectedDate: string;
  onDateChange: (date: string) => void;
  onOpenBookingModal: (classroomId?: number, date?: string, startTime?: string, endTime?: string) => void;
  onCancelBooking: (bookingId: number) => Promise<void>;
  onReviewBooking: (bookingId: number, action: 'approve' | 'reject', note: string) => Promise<void>;
  onCreateClassroom: (input: {
    code: string;
    name: string;
    building: string;
    floor: number;
    capacity: number;
    roomType: RoomType;
    equipment: string;
    description: string;
  }) => Promise<void>;
  onToggleClassroomStatus: (room: Classroom) => Promise<void>;
  onDeleteClassroom: (id: number) => Promise<void>;
  onUpdateUserRole: (userId: number, role: UserRole, department: string) => Promise<void>;
  onSignOut: () => void;
  onRefresh: () => void;
  lastUpdated: Date | null;
  onRequestAdminAccept: (booking: BookingRecord) => void;
  onOpenProfile: () => void;
}

const IMAGE_TYPES: RoomType[] = [
  'lecture_hall',
  'seminar_room',
  'computer_lab',
  'auditorium',
  'design_studio',
  'science_lab',
];

function StatusText({ status }: { status: BookingStatus }) {
  const color =
    status === 'booked'
      ? 'text-slate-900'
      : status === 'approved'
        ? 'text-blue-700'
        : status === 'pending'
          ? 'text-amber-700'
          : status === 'rejected'
            ? 'text-red-700'
            : 'text-slate-500';
  return <span className={`text-xs font-semibold ${color}`}>{STATUS_LABELS[status]}</span>;
}

export function DashboardWorkspace({
  currentUser,
  classrooms,
  timeSlots,
  scheduleBookings,
  myBookings,
  allBookings,
  users,
  stats,
  selectedDate,
  onDateChange,
  onOpenBookingModal,
  onCancelBooking,
  onReviewBooking,
  onCreateClassroom,
  onToggleClassroomStatus,
  onDeleteClassroom,
  onUpdateUserRole,
  onSignOut,
  onRefresh,
  lastUpdated,
  onRequestAdminAccept,
  onOpenProfile,
}: DashboardWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  // Verified Admins may preview Student/Staff views without altering real server-side RBAC
  const [previewRole, setPreviewRole] = useState<UserRole>(currentUser.role);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const effectiveRole: UserRole = currentUser.role === 'admin' ? previewRole : currentUser.role;
  const canReviewAsAdmin = currentUser.role === 'admin' && effectiveRole === 'admin';

  // Bookings filter state
  const [requestFilter, setRequestFilter] = useState<string>(effectiveRole === 'student' ? 'all' : 'pending');
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const [actionBusyId, setActionBusyId] = useState<number | null>(null);

  // Add Classroom form state
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [newRoom, setNewRoom] = useState({
    code: '',
    name: '',
    building: 'Main Atrium',
    floor: 1,
    capacity: 36,
    roomType: 'seminar_room' as RoomType,
    equipment: '4K Smart Display, Whiteboard, USB-C Hub',
    description: '',
  });
  const [roomSaving, setRoomSaving] = useState(false);

  const pendingBookings = useMemo(
    () => allBookings.filter((b) => b.status === 'pending'),
    [allBookings],
  );

  const myPendingCount = useMemo(
    () => myBookings.filter((b) => b.status === 'pending').length,
    [myBookings],
  );

  const myApprovedCount = useMemo(
    () => myBookings.filter((b) => b.status === 'approved').length,
    [myBookings],
  );

  const visibleRequests = useMemo(() => {
    const source = effectiveRole === 'student' ? myBookings : allBookings;
    if (requestFilter === 'all') return source;
    return source.filter((b) => b.status === requestFilter);
  }, [effectiveRole, myBookings, allBookings, requestFilter]);

  const todaySchedule = useMemo(
    () =>
      scheduleBookings
        .filter((b) => b.bookingDate === selectedDate && (b.status === 'approved' || b.status === 'booked'))
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [scheduleBookings, selectedDate],
  );

  const navItems: { id: WorkspaceTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
    { id: 'classrooms', label: 'Classrooms', icon: Building2 },
    {
      id: 'requests',
      label:
        effectiveRole === 'admin'
          ? 'Booking Management'
          : effectiveRole === 'student'
            ? 'My Bookings'
            : 'Booking Requests',
      icon: ClipboardList,
      badge: effectiveRole === 'student' ? myPendingCount : pendingBookings.length,
    },
  ];

  if (effectiveRole === 'admin') {
    navItems.push(
      { id: 'manage-rooms', label: 'Manage Rooms', icon: Wrench },
      { id: 'users', label: 'User Access', icon: Users },
    );
  }

  const activeNavLabel = navItems.find((n) => n.id === activeTab)?.label ?? 'Overview';

  const handleReview = async (id: number, action: 'approve' | 'reject') => {
    setActionBusyId(id);
    try {
      await onReviewBooking(id, action, reviewNotes[id] ?? '');
      setReviewNotes((prev) => ({ ...prev, [id]: '' }));
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCancel = async (id: number) => {
    setActionBusyId(id);
    try {
      await onCancelBooking(id);
    } finally {
      setActionBusyId(null);
    }
  };

  const handleAddRoomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoomSaving(true);
    try {
      await onCreateClassroom(newRoom);
      setNewRoom({
        code: '',
        name: '',
        building: 'Main Atrium',
        floor: 1,
        capacity: 36,
        roomType: 'seminar_room',
        equipment: '4K Smart Display, Whiteboard, USB-C Hub',
        description: '',
      });
      setShowAddRoom(false);
    } finally {
      setRoomSaving(false);
    }
  };

  const switchRolePreview = (role: UserRole) => {
    setPreviewRole(role);
    setRequestFilter(role === 'student' ? 'all' : 'pending');
    if (role !== 'admin' && (activeTab === 'manage-rooms' || activeTab === 'users')) {
      setActiveTab('overview');
    }
  };

  const roleTitle =
    effectiveRole === 'admin'
      ? 'Admin Dashboard'
      : effectiveRole === 'staff'
        ? 'Staff Dashboard'
        : 'Student Dashboard';

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      {/* Left Sidebar (256px) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileNavOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-6 flex items-center justify-between border-b border-slate-200 shrink-0">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap">
            ClassSlot
          </span>
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="p-1.5 text-slate-500 hover:text-slate-900 lg:hidden"
            aria-label="Close navigation menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Admin-only dashboard view previewer */}
        {currentUser.role === 'admin' && (
          <div className="px-4 py-3 border-t border-slate-100">
            <div className="text-[11px] font-medium text-slate-500 mb-2 px-1">
              Dashboard View
            </div>
            <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
              {(['student', 'staff', 'admin'] as UserRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => switchRolePreview(r)}
                  className={`py-1.5 text-[11px] font-medium rounded-md capitalize transition-colors ${
                    effectiveRole === r
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* User profile & sign out */}
        <div className="p-4 border-t border-slate-200 shrink-0">
          <div className="px-2 mb-3">
            <div className="text-sm font-semibold text-slate-900 truncate">{currentUser.name}</div>
            <div className="text-xs text-slate-500 truncate">{currentUser.email}</div>
            <div className="text-[11px] text-blue-700 font-medium mt-1">
              {currentUser.role === 'staff' ? 'Faculty' : currentUser.role === 'admin' ? 'Admin' : 'Student'}
              {' · '}
              {currentUser.department}
            </div>
            {currentUser.identifier && (
              <div className="font-mono text-[11px] text-slate-600 mt-0.5 tabular-nums">
                {currentUser.role === 'student' ? 'Reg No: ' : 'Staff ID: '}
                {currentUser.identifier}
              </div>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenProfile}
              className="flex-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              Edit Profile
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Out
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar with Breadcrumbs + 1 Primary Action */}
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="p-2 -ml-2 text-slate-600 hover:text-slate-900 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-500 hidden sm:inline whitespace-nowrap">{roleTitle}</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-semibold text-slate-900 truncate">{activeNavLabel}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenBookingModal(undefined, selectedDate)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            {effectiveRole === 'student' ? 'Request Room' : 'New Booking'}
          </button>
        </header>

        <main className="flex-1 max-w-[1280px] w-full mx-auto px-6 py-8 space-y-8">
          {/* OVERVIEW */}
          {activeTab === 'overview' && (
            <>
              <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    {roleTitle}
                  </h1>
                  <p className="text-sm text-slate-600 mt-1">
                    {effectiveRole === 'student'
                      ? 'Browse open classrooms, submit slot requests, and track approval status.'
                      : effectiveRole === 'staff'
                        ? 'Request available classrooms for lectures or workshops and monitor campus schedules.'
                        : 'Review live availability, approve or reject requests directly, and manage rooms and roles.'}
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  Viewing date: {selectedDate}
                </span>
              </div>

              {/* Role-tailored KPI strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Active Classrooms</div>
                  <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
                    {stats?.activeRooms ?? classrooms.filter((r) => r.status === 'active').length}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">Open Slots ({selectedDate})</div>
                  <div className="font-mono text-2xl font-semibold text-emerald-700 tabular-nums mt-2">
                    {stats?.openSlotsToday ?? 0}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">
                    {effectiveRole === 'student' ? 'My Pending Requests' : 'Pending Approvals'}
                  </div>
                  <div className="font-mono text-2xl font-semibold text-amber-700 tabular-nums mt-2">
                    {effectiveRole === 'student' ? myPendingCount : pendingBookings.length}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">
                    {effectiveRole === 'student'
                      ? 'My Confirmed Bookings'
                      : effectiveRole === 'admin'
                        ? 'Approved / Booked Today'
                        : 'Confirmed Today'}
                  </div>
                  <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-2">
                    {effectiveRole === 'student'
                      ? myApprovedCount
                      : todaySchedule.length}
                  </div>
                </div>
              </div>

              {/* Live Availability Matrix right on Overview */}
              <section className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <h2 className="text-base font-semibold text-slate-900">
                    Live Classroom Availability Matrix
                  </h2>
                  <span className="text-xs text-slate-500">
                    {canReviewAsAdmin
                      ? 'Click green slots to book or amber slots to approve/reject'
                      : 'Click any green Available slot to submit a request'}
                  </span>
                </div>
                <AvailabilityCalendar
                  classrooms={classrooms}
                  timeSlots={timeSlots}
                  bookings={scheduleBookings}
                  selectedDate={selectedDate}
                  onDateChange={onDateChange}
                  canBook={true}
                  isAdmin={canReviewAsAdmin}
                  currentUserEmail={currentUser.email}
                  onReviewBooking={canReviewAsAdmin ? onReviewBooking : undefined}
                  onCancelBooking={onCancelBooking}
                  onRefresh={onRefresh}
                  lastUpdated={lastUpdated}
                  onSelectOpenSlot={(classroomId, date, startTime, endTime) =>
                    onOpenBookingModal(classroomId, date, startTime, endTime)
                  }
                />
              </section>

              {/* Admin Approval Queue Snapshot */}
              {canReviewAsAdmin && (
                <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        Pending Booking Requests
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Approve or reject incoming Student and Staff requests.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRequestFilter('pending');
                        setActiveTab('requests');
                      }}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
                    >
                      View all ({pendingBookings.length})
                    </button>
                  </div>

                  {pendingBookings.length === 0 ? (
                    <div className="px-6 py-10 text-center text-sm text-slate-500">
                      All booking requests have been reviewed.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-slate-100 text-xs text-slate-500 bg-slate-50/70">
                            <th className="text-left font-medium px-5 py-3">Session</th>
                            <th className="text-left font-medium px-4 py-3">Room</th>
                            <th className="text-left font-medium px-4 py-3">Date & Slot</th>
                            <th className="text-left font-medium px-4 py-3">Requester</th>
                            <th className="text-right font-medium px-5 py-3">Decision</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pendingBookings.slice(0, 6).map((b) => (
                            <tr key={b.id} className="border-b border-slate-100 last:border-b-0 hover:bg-slate-50/60">
                              <td className="px-5 py-3.5">
                                <div className="font-medium text-slate-900">{b.title}</div>
                                <div className="text-xs text-slate-500 truncate max-w-[260px]">{b.purpose}</div>
                              </td>
                              <td className="px-4 py-3.5 font-mono text-xs text-slate-700 whitespace-nowrap">
                                {b.classroomCode}
                              </td>
                              <td className="px-4 py-3.5 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                                {b.bookingDate} · {b.startTime}–{b.endTime}
                              </td>
                              <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                                <div className="font-semibold text-slate-900">{b.requestedByName}</div>
                                <div className="text-[11px] font-medium text-blue-700 mt-0.5">
                                  {b.requestedByRole === 'staff' ? 'Faculty' : b.requestedByRole === 'admin' ? 'Admin' : 'Student'}
                                  <span className="text-slate-500 font-normal">
                                    {' · '}
                                    {b.requestedByDepartment || 'Department pending'}
                                  </span>
                                </div>
                                <div className="font-mono text-[11px] text-slate-600 tabular-nums mt-0.5">
                                  {b.requestedByRole === 'student' ? 'Reg No: ' : 'Staff ID: '}
                                  {b.requestedByIdentifier || 'Not provided'}
                                </div>
                              </td>
                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={actionBusyId === b.id}
                                    onClick={() => handleReview(b.id, 'approve')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-md transition-colors"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Approve
                                  </button>
                                  <button
                                    type="button"
                                    disabled={actionBusyId === b.id}
                                    onClick={() => handleReview(b.id, 'reject')}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 rounded-md transition-colors"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    Reject
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {/* Today's Confirmed Schedule */}
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Confirmed Schedule for {selectedDate}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Active lectures, labs, and approved bookings across all buildings.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('calendar')}
                    className="text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
                  >
                    Open full calendar
                  </button>
                </div>

                {todaySchedule.length === 0 ? (
                  <div className="px-6 py-10 text-center text-sm text-slate-500">
                    No confirmed sessions scheduled for {selectedDate}. All classrooms are open.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 text-xs text-slate-500 bg-slate-50/70">
                          <th className="text-left font-medium px-5 py-3">Time</th>
                          <th className="text-left font-medium px-4 py-3">Room</th>
                          <th className="text-left font-medium px-4 py-3">Session</th>
                          <th className="text-left font-medium px-4 py-3">Booked By (Role · ID · Dept)</th>
                          <th className="text-right font-medium px-5 py-3">Attendees</th>
                        </tr>
                      </thead>
                      <tbody>
                        {todaySchedule.map((b) => (
                          <tr key={b.id} className="border-b border-slate-100 last:border-b-0">
                            <td className="px-5 py-3 font-mono text-xs font-medium text-slate-800 tabular-nums whitespace-nowrap">
                              {b.startTime}–{b.endTime}
                            </td>
                            <td className="px-4 py-3 text-xs text-slate-700 whitespace-nowrap">
                              <span className="font-mono font-medium text-slate-900">{b.classroomCode}</span>
                              <span className="text-slate-400"> · </span>
                              {b.building}
                            </td>
                            <td className="px-4 py-3 font-medium text-slate-900">{b.title}</td>
                            <td className="px-4 py-3 text-xs whitespace-nowrap">
                              <div className="font-semibold text-slate-900">{b.requestedByName}</div>
                              <div className="text-[11px] font-medium text-blue-700">
                                {b.requestedByRole === 'staff' ? 'Faculty' : b.requestedByRole === 'admin' ? 'Admin' : 'Student'}
                                <span className="text-slate-500 font-normal">
                                  {' · '}
                                  {b.requestedByDepartment || 'Department pending'}
                                </span>
                              </div>
                              <div className="font-mono text-[11px] text-slate-600 tabular-nums">
                                {b.requestedByRole === 'student' ? 'Reg No: ' : 'Staff ID: '}
                                {b.requestedByIdentifier || 'Not provided'}
                              </div>
                            </td>
                            <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                              {b.attendees} / {b.capacity}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}

          {/* CALENDAR */}
          {activeTab === 'calendar' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Interactive Availability Calendar
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Click any open time slot to reserve it immediately, or inspect confirmed bookings.
                </p>
              </div>
              <AvailabilityCalendar
                classrooms={classrooms}
                timeSlots={timeSlots}
                bookings={scheduleBookings}
                selectedDate={selectedDate}
                onDateChange={onDateChange}
                canBook={true}
                isAdmin={canReviewAsAdmin}
                currentUserEmail={currentUser.email}
                onReviewBooking={canReviewAsAdmin ? onReviewBooking : undefined}
                onCancelBooking={onCancelBooking}
                onRefresh={onRefresh}
                lastUpdated={lastUpdated}
                onSelectOpenSlot={(classroomId, date, startTime, endTime) =>
                  onOpenBookingModal(classroomId, date, startTime, endTime)
                }
              />
            </div>
          )}

          {/* CLASSROOMS SEARCH */}
          {activeTab === 'classrooms' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                  Classroom Search & Directory
                </h1>
                <p className="text-sm text-slate-600 mt-1">
                  Filter rooms by building, room type, seating capacity, and installed equipment.
                </p>
              </div>
              <ClassroomDirectory
                classrooms={classrooms}
                timeSlots={timeSlots}
                bookings={scheduleBookings}
                selectedDate={selectedDate}
                canBook={true}
                onBookSlot={(classroomId, date, startTime, endTime) =>
                  onOpenBookingModal(classroomId, date, startTime, endTime)
                }
              />
            </div>
          )}

          {/* BOOKINGS & ADMIN BOOKING MANAGEMENT */}
          {activeTab === 'requests' && canReviewAsAdmin && (
            <AdminBookingManagement
              bookings={allBookings}
              onReviewBooking={onReviewBooking}
              onCancelBooking={onCancelBooking}
              onRefresh={onRefresh}
              lastUpdated={lastUpdated}
              onOpenCalendar={(date) => {
                onDateChange(date);
                setActiveTab('calendar');
              }}
            />
          )}

          {activeTab === 'requests' && !canReviewAsAdmin && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                    {effectiveRole === 'student' ? 'My Bookings' : 'Booking Requests'}
                  </h1>
                  <p className="text-sm text-slate-600 mt-1">
                    {effectiveRole === 'student'
                      ? 'Status updates automatically as soon as an Admin approves or rejects your request.'
                      : 'Track submitted room requests and upcoming campus bookings.'}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5 self-start">
                  <button
                    type="button"
                    onClick={onRefresh}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {lastUpdated
                      ? `Synced ${lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                      : 'Refresh'}
                  </button>

                  <div className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
                    {['all', 'pending', 'approved', 'booked', 'rejected', 'cancelled'].map((status) => (
                      <button
                        key={status}
                        type="button"
                        onClick={() => setRequestFilter(status)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                          requestFilter === status
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                {visibleRequests.length === 0 ? (
                  <div className="px-6 py-14 text-center">
                    <h3 className="text-base font-semibold text-slate-900">No bookings match this filter</h3>
                    <p className="text-sm text-slate-500 mt-1">
                      Submit a new classroom request or choose a different status tab.
                    </p>
                    <button
                      type="button"
                      onClick={() => onOpenBookingModal(undefined, selectedDate)}
                      className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                    >
                      Request Classroom Slot
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
                          <th className="text-left font-medium px-5 py-3">Session & Purpose</th>
                          <th className="text-left font-medium px-4 py-3">Classroom</th>
                          <th className="text-left font-medium px-4 py-3">Schedule</th>
                          <th className="text-left font-medium px-4 py-3">Requester</th>
                          <th className="text-left font-medium px-4 py-3">Status</th>
                          <th className="text-right font-medium px-5 py-3">Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {visibleRequests.map((b) => {
                          const canReview = canReviewAsAdmin && b.status === 'pending';
                          const canCancel =
                            (b.status === 'pending' || b.status === 'approved' || b.status === 'booked') &&
                            (canReviewAsAdmin || b.requestedByEmail === currentUser.email);

                          return (
                            <tr key={b.id} className="border-b border-slate-100 last:border-b-0 align-top">
                              <td className="px-5 py-4 min-w-[230px]">
                                <div className="font-semibold text-slate-900">{b.title}</div>
                                <div className="text-xs text-slate-600 mt-0.5 max-w-xs leading-relaxed">
                                  {b.purpose}
                                </div>
                                {b.reviewNote && (
                                  <div className="text-[11px] text-slate-500 mt-1.5">
                                    Note: {b.reviewNote}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-4 whitespace-nowrap">
                                <div className="font-mono text-xs font-semibold text-slate-900">
                                  {b.classroomCode}
                                </div>
                                <div className="text-xs text-slate-500">{b.building}</div>
                              </td>
                              <td className="px-4 py-4 whitespace-nowrap font-mono text-xs text-slate-700 tabular-nums">
                                <div>{b.bookingDate}</div>
                                <div className="text-slate-500 mt-0.5">
                                  {b.startTime}–{b.endTime} · {b.attendees} seats
                                </div>
                              </td>
                              <td className="px-4 py-4 whitespace-nowrap">
                                <div className="text-xs font-medium text-slate-900">{b.requestedByName}</div>
                                <div className="text-[11px] font-medium text-blue-700 mt-0.5">
                                  {b.requestedByRole === 'staff' ? 'Faculty' : b.requestedByRole === 'admin' ? 'Admin' : 'Student'}
                                  {b.requestedByDepartment ? (
                                    <span className="text-slate-500 font-normal"> · {b.requestedByDepartment}</span>
                                  ) : null}
                                </div>
                                {b.requestedByIdentifier && (
                                  <div className="font-mono text-[11px] text-slate-600 mt-0.5 tabular-nums">
                                    {b.requestedByRole === 'student' ? 'Reg No: ' : 'Staff ID: '}
                                    {b.requestedByIdentifier}
                                  </div>
                                )}
                                <div className="text-[11px] text-slate-500 mt-0.5">{b.requestedByEmail}</div>
                              </td>
                              <td className="px-4 py-4 whitespace-nowrap">
                                <StatusText status={b.status} />
                                {b.status === 'pending' && (
                                  <div className="flex items-center gap-1 text-[11px] text-slate-500 mt-1">
                                    <ShieldCheck className="w-3 h-3 text-amber-600 shrink-0" />
                                    <span>Awaiting Admin</span>
                                  </div>
                                )}
                                {b.status === 'approved' && (
                                  <div className="text-[11px] text-blue-700/80 mt-1">
                                    Accepted by Admin
                                  </div>
                                )}
                                {b.status === 'booked' && (
                                  <div className="text-[11px] text-slate-500 mt-1">
                                    Confirmed by Admin
                                  </div>
                                )}
                                {b.status === 'rejected' && (
                                  <div className="text-[11px] text-red-700/80 mt-1">
                                    Rejected by Admin
                                  </div>
                                )}
                                {b.reviewerName && b.status !== 'pending' && b.status !== 'cancelled' && (
                                  <div className="text-[10px] text-slate-400 mt-0.5">
                                    {b.reviewerName}
                                  </div>
                                )}
                              </td>
                              <td className="px-5 py-4 text-right whitespace-nowrap">
                                <div className="flex flex-col items-end gap-2">
                                  {b.status === 'pending' && !canReview && (
                                    <div className="inline-flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={actionBusyId === b.id}
                                        onClick={() => onRequestAdminAccept(b)}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-blue-800 bg-blue-50 hover:bg-blue-100 border border-blue-200 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
                                        title="Requires Admin passcode or Admin Google account"
                                      >
                                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                        Accept by Admin
                                      </button>
                                      {canCancel && (
                                        <button
                                          type="button"
                                          disabled={actionBusyId === b.id}
                                          onClick={() => handleCancel(b.id)}
                                          className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 rounded-md transition-colors"
                                        >
                                          Cancel
                                        </button>
                                      )}
                                    </div>
                                  )}
                                  {canReview && (
                                    <>
                                      <input
                                        type="text"
                                        value={reviewNotes[b.id] ?? ''}
                                        onChange={(e) =>
                                          setReviewNotes((prev) => ({
                                            ...prev,
                                            [b.id]: e.target.value,
                                          }))
                                        }
                                        placeholder="Optional reviewer note..."
                                        className="w-48 px-2.5 py-1 text-xs rounded-md border border-slate-200 focus:border-blue-600 focus:outline-none"
                                      />
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          disabled={actionBusyId === b.id}
                                          onClick={() => handleReview(b.id, 'approve')}
                                          className="px-2.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-md"
                                        >
                                          Approve
                                        </button>
                                        <button
                                          type="button"
                                          disabled={actionBusyId === b.id}
                                          onClick={() => handleReview(b.id, 'reject')}
                                          className="px-2.5 py-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 disabled:opacity-50 rounded-md"
                                        >
                                          Reject
                                        </button>
                                      </div>
                                    </>
                                  )}
                                  {canCancel && !canReview && b.status !== 'pending' && (
                                    <button
                                      type="button"
                                      disabled={actionBusyId === b.id}
                                      onClick={() => handleCancel(b.id)}
                                      className="px-2.5 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 rounded-md transition-colors"
                                    >
                                      Cancel
                                    </button>
                                  )}
                                </div>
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
          )}

          {/* ADMIN: MANAGE CLASSROOMS */}
          {activeTab === 'manage-rooms' && effectiveRole === 'admin' && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-slate-900">Manage Classrooms</h1>
                  <p className="text-sm text-slate-600 mt-1">
                    Add new campus rooms, update maintenance availability, or remove retired spaces.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddRoom((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors self-start"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {showAddRoom ? 'Close Form' : 'Add Classroom'}
                </button>
              </div>

              {showAddRoom && (
                <form
                  onSubmit={handleAddRoomSubmit}
                  className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
                >
                  <h2 className="text-base font-semibold text-slate-900">New Classroom Details</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Room Code</label>
                      <input
                        type="text"
                        required
                        value={newRoom.code}
                        onChange={(e) => setNewRoom({ ...newRoom, code: e.target.value })}
                        placeholder="e.g., NH-308"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">Room Name</label>
                      <input
                        type="text"
                        required
                        value={newRoom.name}
                        onChange={(e) => setNewRoom({ ...newRoom, name: e.target.value })}
                        placeholder="e.g., Digital Media Seminar Room"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Building</label>
                      <input
                        type="text"
                        required
                        value={newRoom.building}
                        onChange={(e) => setNewRoom({ ...newRoom, building: e.target.value })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Room Type</label>
                      <select
                        value={newRoom.roomType}
                        onChange={(e) => setNewRoom({ ...newRoom, roomType: e.target.value as RoomType })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white"
                      >
                        {IMAGE_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {ROOM_TYPE_LABELS[t]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Floor</label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        required
                        value={newRoom.floor}
                        onChange={(e) => setNewRoom({ ...newRoom, floor: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Capacity</label>
                      <input
                        type="number"
                        min={4}
                        max={800}
                        required
                        value={newRoom.capacity}
                        onChange={(e) => setNewRoom({ ...newRoom, capacity: Number(e.target.value) })}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Equipment</label>
                      <input
                        type="text"
                        value={newRoom.equipment}
                        onChange={(e) => setNewRoom({ ...newRoom, equipment: e.target.value })}
                        placeholder="Projector, Whiteboard..."
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
                    <input
                      type="text"
                      value={newRoom.description}
                      onChange={(e) => setNewRoom({ ...newRoom, description: e.target.value })}
                      placeholder="Short note about acoustics, seating layout, or ideal classes"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAddRoom(false)}
                      className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={roomSaving}
                      className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg"
                    >
                      {roomSaving ? 'Saving...' : 'Save Classroom'}
                    </button>
                  </div>
                </form>
              )}

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
                        <th className="text-left font-medium px-5 py-3">Code</th>
                        <th className="text-left font-medium px-4 py-3">Classroom</th>
                        <th className="text-left font-medium px-4 py-3">Type</th>
                        <th className="text-right font-medium px-4 py-3">Seats</th>
                        <th className="text-left font-medium px-4 py-3">Status</th>
                        <th className="text-right font-medium px-5 py-3">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {classrooms.map((room) => (
                        <tr key={room.id} className="border-b border-slate-100 last:border-b-0">
                          <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">
                            {room.code}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="font-medium text-slate-900">{room.name}</div>
                            <div className="text-xs text-slate-500">
                              {room.building} · Floor {room.floor}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-xs text-slate-600">
                            {ROOM_TYPE_LABELS[room.roomType as RoomType] || room.roomType}
                          </td>
                          <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 tabular-nums">
                            {room.capacity}
                          </td>
                          <td className="px-4 py-3.5 text-xs font-semibold">
                            <span
                              className={
                                room.status === 'active' ? 'text-emerald-700' : 'text-amber-700'
                              }
                            >
                              {room.status === 'active' ? 'Active' : 'Maintenance'}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onToggleClassroomStatus(room)}
                                className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                              >
                                {room.status === 'active' ? 'Set Maintenance' : 'Restore Active'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteClassroom(room.id)}
                                aria-label={`Delete ${room.code}`}
                                className="p-1.5 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ADMIN: USER ROLE MANAGEMENT */}
          {activeTab === 'users' && effectiveRole === 'admin' && (
            <div className="space-y-5">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-slate-900">User Access & Roles</h1>
                <p className="text-sm text-slate-600 mt-1">
                  Assign Student, Staff, or Admin permissions. Role updates take effect immediately on the server.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs text-slate-500 bg-slate-50">
                        <th className="text-left font-medium px-5 py-3">User</th>
                        <th className="text-left font-medium px-4 py-3">Register No. / Staff ID</th>
                        <th className="text-left font-medium px-4 py-3">Department</th>
                        <th className="text-left font-medium px-4 py-3">Role</th>
                        <th className="text-right font-medium px-5 py-3">Joined</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map((u) => {
                        const isSelf = u.id === currentUser.id;
                        return (
                          <tr key={u.id} className="border-b border-slate-100 last:border-b-0">
                            <td className="px-5 py-3.5">
                              <div className="font-medium text-slate-900">
                                {u.name} {isSelf && <span className="text-xs text-slate-400">(You)</span>}
                              </div>
                              <div className="text-xs text-slate-500">{u.email}</div>
                            </td>
                            <td className="px-4 py-3.5 font-mono text-xs text-slate-700 tabular-nums">
                              {u.identifier || '—'}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-slate-700">{u.department}</td>
                            <td className="px-4 py-3.5">
                              <select
                                value={u.role}
                                disabled={isSelf}
                                onChange={(e) =>
                                  onUpdateUserRole(u.id, e.target.value as UserRole, u.department)
                                }
                                aria-label={`Role for ${u.email}`}
                                className="px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-300 bg-white text-slate-800 disabled:opacity-60 focus:border-blue-600 focus:outline-none"
                              >
                                <option value="student">Student</option>
                                <option value="staff">Faculty</option>
                                <option value="admin">Admin</option>
                              </select>
                            </td>
                            <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-500 tabular-nums">
                              {u.createdAt.slice(0, 10)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
