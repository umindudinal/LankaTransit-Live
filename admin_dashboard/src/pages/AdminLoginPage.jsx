import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  Mail,
  RefreshCw,
  Shield,
  User,
  UserPlus,
} from 'lucide-react';
import {
  fetchAdminAuthStatus,
  loginAdmin,
  registerFirstAdmin,
} from '../services/adminApi';

export default function AdminLoginPage({
  externalErrorMsg,
  onAuthenticated,
}) {
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [hasAdmin, setHasAdmin] = useState(true);
  const [statusError, setStatusError] = useState('');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [statusReloadTick, setStatusReloadTick] = useState(0);

  const loadAuthStatus = useCallback(() => {
    setCheckingStatus(true);
    setStatusError('');
    setStatusReloadTick((tick) => tick + 1);
  }, []);

  useEffect(() => {
    let active = true;
    fetchAdminAuthStatus()
      .then((res) => {
        if (!active) return;
        setHasAdmin(Boolean(res?.hasAdmin));
        setStatusError('');
      })
      .catch((err) => {
        if (!active) return;
        setStatusError(err.response?.data?.error || err.message);
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });

    return () => {
      active = false;
    };
  }, [statusReloadTick]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const data = await loginAdmin({ email, password });
      onAuthenticated({ token: data.token, admin: data.admin });
      setPassword('');
    } catch (err) {
      setFormError(err.response?.data?.error || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (password.length < 6) {
      setFormError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const data = await registerFirstAdmin({ fullName, email, password });
      onAuthenticated({ token: data.token, admin: data.admin });
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      const errData = err.response?.data;
      if (errData?.code === 'ADMIN_ALREADY_EXISTS') {
        setHasAdmin(true);
      }
      setFormError(errData?.error || err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const visibleError = formError || externalErrorMsg || statusError;

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-white rounded-2xl border border-slate-200 shadow-sm p-6 flex flex-col gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base font-extrabold text-slate-900">
              LankaTransit Admin
            </h1>
            <p className="text-xs text-slate-500">
              {checkingStatus
                ? 'Checking admin setup...'
                : hasAdmin
                  ? 'Sign in with your admin email & password'
                  : 'Create the first administrator account'}
            </p>
          </div>
        </div>

        {checkingStatus ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
            <RefreshCw className="w-5 h-5 animate-spin text-slate-400" />
            <span>Connecting to authentication service...</span>
          </div>
        ) : statusError ? (
          <div className="flex flex-col gap-3">
            <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3 rounded-xl flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
              <span>{statusError}</span>
            </div>
            <button
              type="button"
              onClick={loadAuthStatus}
              className="w-full min-h-10 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl py-2.5 px-4 inline-flex items-center justify-center gap-1.5 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Retry Connection</span>
            </button>
          </div>
        ) : !hasAdmin ? (
          <form onSubmit={handleRegisterSubmit} className="flex flex-col gap-3">
            <div className="bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium px-3 py-2 rounded-xl">
              No admin account found in the database yet. Register below to become the primary admin.
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Full Name
              </label>
              <div className="relative flex items-center">
                <User className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Umindu Dinal"
                  className="w-full min-h-11 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Admin Email
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@lankatransit.lk"
                  className="w-full min-h-11 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Password
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full min-h-11 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-10 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Confirm Password
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full min-h-11 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-11 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl py-3 px-4 inline-flex items-center justify-center gap-2 transition disabled:opacity-60 mt-1"
            >
              <UserPlus className="w-4 h-4" />
              <span>{submitting ? 'Creating Account...' : 'Create Admin Account'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={handleLoginSubmit} className="flex flex-col gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Email Address
              </label>
              <div className="relative flex items-center">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@lankatransit.lk"
                  className="w-full min-h-11 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Password
              </label>
              <div className="relative flex items-center">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full min-h-11 bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-10 py-2 text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 text-slate-400 hover:text-slate-700"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-11 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl py-3 px-4 transition disabled:opacity-60 mt-1"
            >
              {submitting ? 'Signing In...' : 'Sign In to Admin Console'}
            </button>
          </form>
        )}

        {visibleError && !statusError && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3 rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{visibleError}</span>
          </div>
        )}
      </div>
    </div>
  );
}
