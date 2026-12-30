import { useEffect, useState } from 'react';
import { ShieldCheck, Lock, X, AlertCircle, Check, KeyRound } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import type { BookingRecord } from '../types';

interface AdminAcceptModalProps {
  booking: BookingRecord | null;
  onClose: () => void;
  onSuccess: (action: 'approve' | 'reject') => Promise<void>;
  onSwitchToAdminAccount: () => void;
}

export function AdminAcceptModal({
  booking,
  onClose,
  onSuccess,
  onSwitchToAdminAccount,
}: AdminAcceptModalProps) {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [passcodeConfigured, setPasscodeConfigured] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [setupMessage, setSetupMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!booking) return;
    let active = true;
    setLoadingStatus(true);
    setPasscode('');
    setConfirmPasscode('');
    setNote('');
    setError(null);
    setSetupMessage(null);

    authFetch('/api/admin-security/status')
      .then(async (res) => {
        if (!res.ok) throw new Error('Unable to check admin verification status.');
        const data = await res.json();
        if (active) {
          setPasscodeConfigured(Boolean(data.passcodeConfigured));
        }
      })
      .catch(() => {
        if (active) {
          setError('Unable to reach admin verification service.');
        }
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });

    return () => {
      active = false;
    };
  }, [booking]);

  if (!booking) return null;

  const handleSetupPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (passcode.length < 6) {
      setError('Admin passcode must be at least 6 characters.');
      return;
    }
    if (passcode !== confirmPasscode) {
      setError('Passcodes do not match.');
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch('/api/admin-security/setup', {
        method: 'POST',
        body: JSON.stringify({ passcode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not save admin passcode.');
        return;
      }
      setPasscodeConfigured(true);
      setConfirmPasscode('');
      setSetupMessage('Admin passcode saved securely. Enter it below to approve or reject requests.');
    } catch {
      setError('Unable to save admin passcode.');
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (action: 'approve' | 'reject') => {
    setError(null);
    if (!passcode.trim()) {
      setError('Please enter the Admin passcode to verify this action.');
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch(`/api/bookings/${booking.id}/admin-accept`, {
        method: 'POST',
        body: JSON.stringify({
          passcode,
          action,
          note: note.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Admin verification failed.');
        return;
      }
      await onSuccess(action);
      onClose();
    } catch {
      setError('Unable to complete admin verification right now.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-accept-title"
    >
      <div className="w-full max-w-md rounded-xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-blue-700 shrink-0" />
            <div>
              <h2 id="admin-accept-title" className="text-base font-semibold text-slate-900">
                Admin Approval Required
              </h2>
              <p className="text-xs text-slate-500">
                Only authorized Admin verification can accept or reject requests.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {/* Request summary */}
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs space-y-1">
            <div className="font-semibold text-sm text-slate-900">{booking.title}</div>
            <div className="font-mono text-slate-700 tabular-nums">
              {booking.classroomCode} · {booking.bookingDate} · {booking.startTime}–{booking.endTime}
            </div>
            <div className="text-slate-600">
              {booking.requestedByName} ·{' '}
              <span className="font-medium text-blue-700">
                {booking.requestedByRole === 'staff'
                  ? 'Faculty'
                  : booking.requestedByRole === 'admin'
                    ? 'Admin'
                    : 'Student'}
              </span>
              {booking.requestedByDepartment ? ` · ${booking.requestedByDepartment}` : ''}
            </div>
            {booking.requestedByIdentifier && (
              <div className="font-mono text-slate-700 tabular-nums">
                {booking.requestedByRole === 'student' ? 'Reg No: ' : 'Staff ID: '}
                {booking.requestedByIdentifier}
              </div>
            )}
            <div className="text-slate-500">{booking.attendees} attendees requested</div>
          </div>

          {error && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {setupMessage && (
            <div className="px-3.5 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
              {setupMessage}
            </div>
          )}

          {loadingStatus ? (
            <div className="py-6 text-center text-xs text-slate-500">
              Checking admin verification status...
            </div>
          ) : !passcodeConfigured ? (
            <form onSubmit={handleSetupPasscode} className="space-y-3">
              <div className="flex items-start gap-2 text-xs text-slate-600 bg-blue-50/70 border border-blue-200 rounded-lg px-3.5 py-2.5">
                <KeyRound className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                <span>
                  First-time setup: create an Admin approval passcode (6+ characters). It is hashed securely on the server and locked once set.
                </span>
              </div>
              <div>
                <label htmlFor="setup-passcode" className="block text-xs font-medium text-slate-700 mb-1">
                  New Admin Passcode
                </label>
                <input
                  id="setup-passcode"
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Enter at least 6 characters"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="confirm-passcode" className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm Passcode
                </label>
                <input
                  id="confirm-passcode"
                  type="password"
                  value={confirmPasscode}
                  onChange={(e) => setConfirmPasscode(e.target.value)}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  placeholder="Re-enter passcode"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full px-4 py-2.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors"
              >
                {busy ? 'Saving Passcode...' : 'Set Admin Passcode'}
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              <div>
                <label htmlFor="verify-admin-passcode" className="flex items-center gap-1.5 text-xs font-medium text-slate-700 mb-1">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  Admin Passcode
                </label>
                <input
                  id="verify-admin-passcode"
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  autoComplete="current-password"
                  placeholder="Enter Admin approval passcode"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="admin-decision-note" className="block text-xs font-medium text-slate-700 mb-1">
                  Decision Note (optional)
                </label>
                <input
                  id="admin-decision-note"
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="e.g., Approved for student event"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision('reject')}
                  className="px-3.5 py-2 text-xs font-semibold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 disabled:opacity-50 rounded-lg transition-colors"
                >
                  Reject Request
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDecision('approve')}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 rounded-lg transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                  Accept & Book
                </button>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500">Or use an Admin Google account</span>
            <button
              type="button"
              onClick={onSwitchToAdminAccount}
              className="text-xs font-semibold text-blue-700 hover:text-blue-900 whitespace-nowrap shrink-0"
            >
              Switch Account
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
