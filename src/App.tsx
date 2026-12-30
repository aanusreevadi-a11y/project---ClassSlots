import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase';
import { LandingPortal } from './components/LandingPortal';
import { DashboardWorkspace } from './components/DashboardWorkspace';
import { BookingModal } from './components/BookingModal';
import { AdminAcceptModal } from './components/AdminAcceptModal';
import { RegistrationModal } from './components/RegistrationModal';
import type {
  BookingRecord,
  CampusStats,
  Classroom,
  RoomType,
  TimeSlot,
  UserProfile,
  UserRole,
} from './types';

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

export default function App() {
  const [selectedDate, setSelectedDate] = useState<string>(getTodayIso);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [timeSlots, setTimeSlots] = useState<TimeSlot[]>([]);
  const [scheduleBookings, setScheduleBookings] = useState<BookingRecord[]>([]);
  const [stats, setStats] = useState<CampusStats | null>(null);
  const [publicLoading, setPublicLoading] = useState<boolean>(true);

  const [authReady, setAuthReady] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [myBookings, setMyBookings] = useState<BookingRecord[]>([]);
  const [allBookings, setAllBookings] = useState<BookingRecord[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);

  const [signingIn, setSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [adminAcceptTarget, setAdminAcceptTarget] = useState<BookingRecord | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState<boolean>(false);

  const [bookingModal, setBookingModal] = useState<{
    isOpen: boolean;
    classroomId?: number;
    date?: string;
    startTime?: string;
    endTime?: string;
  }>({ isOpen: false });

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    window.setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const loadPublicData = useCallback(async (dateForStats: string) => {
    try {
      const [roomsRes, slotsRes, availRes, statsRes] = await Promise.all([
        fetch('/api/classrooms'),
        fetch('/api/time-slots'),
        fetch('/api/availability'),
        fetch(`/api/stats?date=${encodeURIComponent(dateForStats)}`),
      ]);
      if (roomsRes.ok) {
        const data = await roomsRes.json();
        setClassrooms(data.classrooms ?? []);
      }
      if (slotsRes.ok) {
        const data = await slotsRes.json();
        setTimeSlots(data.timeSlots ?? []);
      }
      if (availRes.ok) {
        const data = await availRes.json();
        setScheduleBookings(data.bookings ?? []);
      }
      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data.stats ?? null);
      }
      setLastUpdated(new Date());
    } catch (error) {
      console.error('Failed to load campus data:', error);
      showToast('error', 'Unable to reach the classroom scheduling server.');
    } finally {
      setPublicLoading(false);
    }
  }, [showToast]);

  const loadPrivateData = useCallback(async (profile: UserProfile) => {
    try {
      const mineRes = await authFetch('/api/bookings?mine=true');
      if (mineRes.ok) {
        const data = await mineRes.json();
        setMyBookings(data.bookings ?? []);
      }

      if (profile.role === 'staff' || profile.role === 'admin') {
        const allRes = await authFetch('/api/bookings');
        if (allRes.ok) {
          const data = await allRes.json();
          setAllBookings(data.bookings ?? []);
        }
      } else {
        setAllBookings([]);
      }

      if (profile.role === 'admin') {
        const usersRes = await authFetch('/api/users');
        if (usersRes.ok) {
          const data = await usersRes.json();
          setUsers(data.users ?? []);
        }
      } else {
        setUsers([]);
      }
    } catch (error) {
      console.error('Failed to load authenticated data:', error);
    }
  }, []);

  const refreshAll = useCallback(async (profile: UserProfile | null, date: string) => {
    await loadPublicData(date);
    if (profile) {
      await loadPrivateData(profile);
    }
  }, [loadPublicData, loadPrivateData]);

  useEffect(() => {
    loadPublicData(selectedDate);
  }, [selectedDate, loadPublicData]);

  // Automatic availability & booking status refresh every 10s and on tab focus
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshAll(currentUser, selectedDate);
      }
    };
    const interval = window.setInterval(handleVisibility, 10000);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [currentUser, selectedDate, refreshAll]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setCurrentUser(null);
        setMyBookings([]);
        setAllBookings([]);
        setUsers([]);
        setAuthReady(true);
        return;
      }

      try {
        const res = await authFetch('/api/me');
        if (!res.ok) {
          throw new Error('Could not verify your campus profile.');
        }
        const data = await res.json();
        const profile: UserProfile = data.user;
        setCurrentUser(profile);
        setAuthError(null);
        await loadPrivateData(profile);
      } catch (err) {
        console.error('Profile sync failed:', err);
        setCurrentUser(null);
        setAuthError('Unable to sign you in right now. Please try again.');
      } finally {
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [loadPrivateData]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code !== 'auth/popup-closed-by-user') {
        setAuthError('Google sign-in was interrupted. Please allow popups and try again.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await logOut();
    showToast('success', 'You have been signed out.');
  };

  const handleCreateBooking = async (payload: {
    classroomId: number;
    title: string;
    purpose: string;
    bookingDate: string;
    startTime: string;
    endTime: string;
    attendees: number;
    autoApprove: boolean;
  }) => {
    const res = await authFetch('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Unable to submit booking.');
    }
    showToast(
      'success',
      payload.autoApprove
        ? 'Classroom booking confirmed.'
        : 'Booking request submitted for staff approval.',
    );
    await refreshAll(currentUser, selectedDate);
  };

  const handleCancelBooking = async (bookingId: number) => {
    const res = await authFetch(`/api/bookings/${bookingId}/cancel`, {
      method: 'PATCH',
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Unable to cancel booking.');
      return;
    }
    showToast('success', 'Booking cancelled.');
    await refreshAll(currentUser, selectedDate);
  };

  const handleReviewBooking = async (bookingId: number, action: 'approve' | 'reject', note: string) => {
    const res = await authFetch(`/api/bookings/${bookingId}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ action, note }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Unable to update booking status.');
      return;
    }
    showToast(
      'success',
      action === 'approve'
        ? 'Request approved — calendar slot is now marked as Booked.'
        : 'Request rejected — calendar slot is now Available.',
    );
    await refreshAll(currentUser, selectedDate);
  };

  const handleCreateClassroom = async (input: {
    code: string;
    name: string;
    building: string;
    floor: number;
    capacity: number;
    roomType: RoomType;
    equipment: string;
    description: string;
  }) => {
    const res = await authFetch('/api/classrooms', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Unable to add classroom.');
      throw new Error(data.error || 'Unable to add classroom.');
    }
    showToast('success', `${input.code.toUpperCase()} added to the campus directory.`);
    await refreshAll(currentUser, selectedDate);
  };

  const handleToggleClassroomStatus = async (room: Classroom) => {
    const nextStatus = room.status === 'active' ? 'maintenance' : 'active';
    const res = await authFetch(`/api/classrooms/${room.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Unable to update room status.');
      return;
    }
    showToast('success', `${room.code} marked as ${nextStatus === 'active' ? 'Active' : 'Maintenance'}.`);
    await refreshAll(currentUser, selectedDate);
  };

  const handleDeleteClassroom = async (id: number) => {
    const res = await authFetch(`/api/classrooms/${id}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Unable to delete classroom.');
      return;
    }
    showToast('success', 'Classroom removed.');
    await refreshAll(currentUser, selectedDate);
  };

  const handleUpdateUserRole = async (userId: number, role: UserRole, department: string) => {
    const res = await authFetch(`/api/users/${userId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role, department }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast('error', data.error || 'Unable to update user role.');
      return;
    }
    showToast('success', `Updated user role to ${role === 'staff' ? 'Faculty' : role}.`);
    await refreshAll(currentUser, selectedDate);
  };

  const handleSaveRegistration = async (payload: {
    role: 'student' | 'staff';
    name: string;
    department: string;
    identifier: string;
  }) => {
    const res = await authFetch('/api/me/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Unable to save profile details.');
    }
    const updatedUser: UserProfile = data.user;
    setCurrentUser(updatedUser);
    setProfileModalOpen(false);
    showToast('success', 'Your campus profile has been saved.');
    await loadPrivateData(updatedUser);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F8FA] flex items-center justify-center">
        <div className="text-sm font-medium text-slate-500">Loading ClassSlot...</div>
      </div>
    );
  }

  // Require newly registered Student/Faculty users to provide Role, ID, Department, and Name
  if (currentUser && !currentUser.profileCompleted && currentUser.role !== 'admin') {
    return (
      <RegistrationModal
        user={currentUser}
        onSubmit={handleSaveRegistration}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <>
      {currentUser ? (
        <DashboardWorkspace
          currentUser={currentUser}
          classrooms={classrooms}
          timeSlots={timeSlots}
          scheduleBookings={scheduleBookings}
          myBookings={myBookings}
          allBookings={allBookings}
          users={users}
          stats={stats}
          selectedDate={selectedDate}
          onDateChange={setSelectedDate}
          onOpenBookingModal={(classroomId, date, startTime, endTime) =>
            setBookingModal({ isOpen: true, classroomId, date, startTime, endTime })
          }
          onCancelBooking={handleCancelBooking}
          onReviewBooking={handleReviewBooking}
          onCreateClassroom={handleCreateClassroom}
          onToggleClassroomStatus={handleToggleClassroomStatus}
          onDeleteClassroom={handleDeleteClassroom}
          onUpdateUserRole={handleUpdateUserRole}
          onSignOut={handleSignOut}
          onRefresh={() => refreshAll(currentUser, selectedDate)}
          lastUpdated={lastUpdated}
          onRequestAdminAccept={(booking) => setAdminAcceptTarget(booking)}
          onOpenProfile={() => setProfileModalOpen(true)}
        />
      ) : (
        <LandingPortal
          classrooms={classrooms}
          timeSlots={timeSlots}
          bookings={scheduleBookings}
          stats={stats}
          selectedDate={selectedDate}
          onDateChange={setSelectedDate}
          onSignIn={handleSignIn}
          signingIn={signingIn}
          authError={authError}
          loading={publicLoading}
          onRefresh={() => refreshAll(null, selectedDate)}
          lastUpdated={lastUpdated}
        />
      )}

      {currentUser && profileModalOpen && (
        <RegistrationModal
          user={currentUser}
          isModal={true}
          onCancel={() => setProfileModalOpen(false)}
          onSubmit={handleSaveRegistration}
        />
      )}

      {currentUser && (
        <BookingModal
          isOpen={bookingModal.isOpen}
          onClose={() => setBookingModal({ isOpen: false })}
          classrooms={classrooms}
          timeSlots={timeSlots}
          userRole={currentUser.role}
          initialClassroomId={bookingModal.classroomId}
          initialDate={bookingModal.date || selectedDate}
          initialStartTime={bookingModal.startTime}
          initialEndTime={bookingModal.endTime}
          onSubmit={handleCreateBooking}
        />
      )}

      {currentUser && (
        <AdminAcceptModal
          booking={adminAcceptTarget}
          onClose={() => setAdminAcceptTarget(null)}
          onSuccess={async (action) => {
            showToast(
              'success',
              action === 'approve'
                ? 'Accepted by Admin — calendar slot is now marked as Booked.'
                : 'Rejected by Admin — calendar slot is now Available.',
            );
            await refreshAll(currentUser, selectedDate);
          }}
          onSwitchToAdminAccount={() => {
            setAdminAcceptTarget(null);
            handleSignIn();
          }}
        />
      )}

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-2.5 px-4 py-3 rounded-lg border shadow-lg text-sm font-medium max-w-sm ${
            toast.type === 'success'
              ? 'bg-white border-emerald-200 text-emerald-900'
              : 'bg-white border-red-200 text-red-900'
          }`}
          role="status"
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span className="flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-700"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
