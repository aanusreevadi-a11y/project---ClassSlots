import { ArrowRight, CalendarCheck2, ShieldCheck, Users } from 'lucide-react';
import { ClassroomImage } from './ClassroomImage';
import { ClassroomDirectory } from './ClassroomDirectory';
import { AvailabilityCalendar } from './AvailabilityCalendar';
import type { BookingRecord, CampusStats, Classroom, TimeSlot } from '../types';

interface LandingPortalProps {
  classrooms: Classroom[];
  timeSlots: TimeSlot[];
  bookings: BookingRecord[];
  stats: CampusStats | null;
  selectedDate: string;
  onDateChange: (date: string) => void;
  onSignIn: () => void;
  signingIn: boolean;
  authError: string | null;
  loading: boolean;
  onRefresh: () => void;
  lastUpdated: Date | null;
}

export function LandingPortal({
  classrooms,
  timeSlots,
  bookings,
  stats,
  selectedDate,
  onDateChange,
  onSignIn,
  signingIn,
  authError,
  loading,
  onRefresh,
  lastUpdated,
}: LandingPortalProps) {
  return (
    <div className="min-h-screen bg-[#F7F8FA] text-slate-900 flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-[1280px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            ClassSlot
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#directory" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Directory
            </a>
            <a href="#calendar" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Calendar
            </a>
            <a href="#access" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Dashboards
            </a>
          </nav>

          <button
            type="button"
            onClick={onSignIn}
            disabled={signingIn}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {signingIn ? 'Signing in...' : 'Sign In with Google'}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="bg-white border-b border-slate-200">
          <div className="max-w-[1280px] mx-auto px-6 py-12 lg:py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-center">
                <p className="text-xs font-medium text-blue-700 tracking-wide">
                  Campus Scheduling & Room Reservations
                </p>
                <h1 className="text-[clamp(2.25rem,3.6vw,3.25rem)] font-bold leading-[1.08] tracking-tight text-slate-900 mt-3 text-balance">
                  Find and reserve the right classroom in seconds.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed mt-5 max-w-md">
                  Live classroom availability, conflict-free time slot booking, and streamlined approval workflows across Student, Staff, and Admin dashboards.
                </p>

                {authError && (
                  <p className="mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                    {authError}
                  </p>
                )}

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={onSignIn}
                    disabled={signingIn}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    {signingIn ? 'Connecting...' : 'Open Dashboard'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <a
                    href="#calendar"
                    className="inline-flex items-center px-5 py-2.5 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    Browse Live Schedule
                  </a>
                </div>
              </div>

              <div className="lg:col-span-7">
                <div className="relative h-full min-h-[300px] lg:min-h-[420px] rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
                  <ClassroomImage
                    src="/src/assets/images/hero_campus_hall_1798612874757.jpg"
                    alt="Sunlit Glass Atrium Lecture Hall on campus"
                    fallbackLabel="ClassSlot Main Atrium"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-900/65 via-slate-900/10 to-transparent" />
                  <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-4 text-white">
                    <div>
                      <div className="text-xs text-slate-200">Main Atrium · Level 1</div>
                      <div className="text-lg font-semibold mt-0.5">Glass Atrium Lecture Hall (AT-101)</div>
                    </div>
                    <div className="font-mono text-xs text-slate-100 tabular-nums">
                      90 seats · 4K Laser · Lecture Capture
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-width 4-column campus metrics strip below hero split */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 mt-12 pt-8 border-t border-slate-200">
              <div>
                <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {loading ? '—' : (stats?.activeRooms ?? classrooms.length)}
                </div>
                <div className="text-xs text-slate-500 mt-1">Active classrooms across campus</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {loading ? '—' : (stats?.totalSeats ?? 0).toLocaleString()}
                </div>
                <div className="text-xs text-slate-500 mt-1">Total bookable seating capacity</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {loading ? '—' : (stats?.openSlotsToday ?? 0)}
                </div>
                <div className="text-xs text-slate-500 mt-1">Open time slots remaining today</div>
              </div>
              <div>
                <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                  {loading ? '—' : (stats?.buildingCount ?? 0)}
                </div>
                <div className="text-xs text-slate-500 mt-1">Campus buildings connected</div>
              </div>
            </div>
          </div>
        </section>

        {/* Classroom Directory Section */}
        <section id="directory" className="max-w-[1280px] mx-auto px-6 py-16">
          <div className="mb-8">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Campus Classroom Directory
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Search lecture halls, labs, seminar rooms, and studios by building, seating capacity, or room equipment.
            </p>
          </div>

          <ClassroomDirectory
            classrooms={classrooms}
            timeSlots={timeSlots}
            bookings={bookings}
            selectedDate={selectedDate}
            onBookSlot={onSignIn}
            canBook={false}
            onRequireSignIn={onSignIn}
          />
        </section>

        {/* Interactive Calendar Preview */}
        <section id="calendar" className="max-w-[1280px] mx-auto px-6 pb-16">
          <div className="mb-8">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900">
              Live Availability Calendar
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Switch between the daily room matrix and weekly view to spot open blocks immediately.
            </p>
          </div>

          <AvailabilityCalendar
            classrooms={classrooms}
            timeSlots={timeSlots}
            bookings={bookings}
            selectedDate={selectedDate}
            onDateChange={onDateChange}
            onSelectOpenSlot={onSignIn}
            canBook={false}
            onRequireSignIn={onSignIn}
            onRefresh={onRefresh}
            lastUpdated={lastUpdated}
          />
        </section>

        {/* Role-Based Dashboards Overview */}
        <section id="access" className="bg-white border-t border-slate-200">
          <div className="max-w-[1280px] mx-auto px-6 py-16">
            <div className="max-w-xl mb-10">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Built for every campus role
              </h2>
              <p className="text-sm text-slate-600 mt-1.5">
                Sign in with your Google account to unlock role-specific workflows backed by server-verified permissions.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="pt-5 border-t border-slate-200">
                <Users className="w-5 h-5 text-blue-700 mb-3" />
                <h3 className="text-base font-semibold text-slate-900">Student Dashboard</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Browse open rooms for study groups and club events, submit slot requests with automatic conflict checks, and track approval status.
                </p>
              </div>
              <div className="pt-5 border-t border-slate-200">
                <CalendarCheck2 className="w-5 h-5 text-blue-700 mb-3" />
                <h3 className="text-base font-semibold text-slate-900">Staff Dashboard</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Review and approve pending student requests with reviewer notes, and schedule confirmed lectures or workshops immediately.
                </p>
              </div>
              <div className="pt-5 border-t border-slate-200">
                <ShieldCheck className="w-5 h-5 text-blue-700 mb-3" />
                <h3 className="text-base font-semibold text-slate-900">Admin Dashboard</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Add or update classrooms, toggle maintenance windows, audit bookings across buildings, and assign Student, Staff, or Admin roles.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-[#F7F8FA]">
        <div className="max-w-[1280px] mx-auto px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>ClassSlot — Smart Classroom Availability & Booking</span>
          <span>Student · Staff · Admin Campus Scheduling</span>
        </div>
      </footer>
    </div>
  );
}
