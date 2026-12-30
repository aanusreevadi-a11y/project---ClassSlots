import { useState } from 'react';
import { GraduationCap, Briefcase, AlertCircle, X } from 'lucide-react';
import { CAMPUS_DEPARTMENTS, type UserProfile } from '../types';

interface RegistrationModalProps {
  user: UserProfile;
  isModal?: boolean;
  onCancel?: () => void;
  onSignOut?: () => void;
  onSubmit: (payload: {
    role: 'student' | 'staff';
    name: string;
    department: string;
    identifier: string;
  }) => Promise<void>;
}

export function RegistrationModal({
  user,
  isModal = false,
  onCancel,
  onSignOut,
  onSubmit,
}: RegistrationModalProps) {
  const initialRole: 'student' | 'staff' = user.role === 'staff' ? 'staff' : 'student';
  const isCustomInitialDept =
    Boolean(user.department) &&
    user.department !== 'General' &&
    user.department !== 'General Studies' &&
    user.department !== 'Administration' &&
    !CAMPUS_DEPARTMENTS.includes(user.department);

  const [role, setRole] = useState<'student' | 'staff'>(initialRole);
  const [name, setName] = useState(user.name || '');
  const [identifier, setIdentifier] = useState(user.identifier || '');
  const [deptOption, setDeptOption] = useState(
    isCustomInitialDept
      ? 'Other'
      : CAMPUS_DEPARTMENTS.includes(user.department)
        ? user.department
        : CAMPUS_DEPARTMENTS[0],
  );
  const [customDept, setCustomDept] = useState(isCustomInitialDept ? user.department : '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdminEditing = user.role === 'admin';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const finalDept = deptOption === 'Other' ? customDept.trim() : deptOption;
    if (name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (identifier.trim().length < 3) {
      setError(
        role === 'student'
          ? 'Please enter a valid Register Number (at least 3 characters).'
          : 'Please enter a valid Staff ID (at least 3 characters).',
      );
      return;
    }
    if (finalDept.length < 2) {
      setError('Please select or enter your department.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        role,
        name: name.trim(),
        department: finalDept,
        identifier: identifier.trim().toUpperCase(),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save registration details.');
    } finally {
      setSubmitting(false);
    }
  };

  const formCard = (
    <div className="w-full max-w-lg rounded-xl bg-white border border-slate-200 shadow-lg overflow-hidden">
      <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-200">
        <div>
          <p className="text-xs font-medium text-blue-700">
            {isModal ? 'Campus Profile' : 'ClassSlot Registration'}
          </p>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 mt-1">
            {isModal ? 'Update your details' : 'Complete your campus profile'}
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            These details appear on every classroom booking request so Admin can verify your identity quickly.
          </p>
        </div>
        {isModal && onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg"
            aria-label="Close profile dialog"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-6 space-y-5">
        {error && (
          <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Role Selector (Student or Faculty) */}
        {!isAdminEditing && (
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-2">I am registering as</span>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setRole('student')}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg border text-left transition-colors ${
                  role === 'student'
                    ? 'border-blue-700 bg-blue-50/70 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <GraduationCap
                  className={`w-5 h-5 shrink-0 ${
                    role === 'student' ? 'text-blue-700' : 'text-slate-400'
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold">Student</div>
                  <div className="text-[11px] text-slate-500">Uses Register No.</div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRole('staff')}
                className={`flex items-center gap-3 px-4 py-3 rounded-lg border text-left transition-colors ${
                  role === 'staff'
                    ? 'border-blue-700 bg-blue-50/70 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <Briefcase
                  className={`w-5 h-5 shrink-0 ${
                    role === 'staff' ? 'text-blue-700' : 'text-slate-400'
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold">Faculty</div>
                  <div className="text-[11px] text-slate-500">Uses Staff ID</div>
                </div>
              </button>
            </div>
          </div>
        )}

        <div>
          <label htmlFor="reg-name" className="block text-xs font-medium text-slate-700 mb-1.5">
            Full Name
          </label>
          <input
            id="reg-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={100}
            placeholder="Enter your full name"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reg-identifier" className="block text-xs font-medium text-slate-700 mb-1.5">
              {isAdminEditing ? 'Admin / Staff ID' : role === 'student' ? 'Register Number' : 'Staff ID'}
            </label>
            <input
              id="reg-identifier"
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
              maxLength={40}
              placeholder={
                isAdminEditing
                  ? 'e.g., ADM-001'
                  : role === 'student'
                    ? 'e.g., REG-2024-CS104'
                    : 'e.g., FAC-CS-042'
              }
              className="w-full px-3 py-2 text-sm font-mono uppercase rounded-lg border border-slate-300 text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="reg-dept" className="block text-xs font-medium text-slate-700 mb-1.5">
              Department
            </label>
            <select
              id="reg-dept"
              value={deptOption}
              onChange={(e) => setDeptOption(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:outline-none"
            >
              {CAMPUS_DEPARTMENTS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
              <option value="Other">Other department...</option>
            </select>
          </div>
        </div>

        {deptOption === 'Other' && (
          <div>
            <label htmlFor="reg-custom-dept" className="block text-xs font-medium text-slate-700 mb-1.5">
              Specify Department
            </label>
            <input
              id="reg-custom-dept"
              type="text"
              value={customDept}
              onChange={(e) => setCustomDept(e.target.value)}
              required
              maxLength={80}
              placeholder="e.g., Biotechnology"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>
        )}

        <div className="text-[11px] text-slate-500 pt-1">
          Signed in as <span className="font-medium text-slate-700">{user.email}</span>
        </div>

        <div className="flex items-center justify-between gap-3 pt-3 border-t border-slate-100">
          {isModal && onCancel ? (
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Cancel
            </button>
          ) : onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
            >
              Sign Out
            </button>
          ) : (
            <span />
          )}

          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {submitting
              ? 'Saving...'
              : isModal
                ? 'Save Profile'
                : 'Complete Registration'}
          </button>
        </div>
      </form>
    </div>
  );

  if (isModal) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4"
        role="dialog"
        aria-modal="true"
      >
        {formCard}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F8FA] flex flex-col items-center justify-center p-6">
      <div className="mb-6 text-center">
        <span className="text-xl font-bold tracking-tight text-slate-900">ClassSlot</span>
      </div>
      {formCard}
    </div>
  );
}
