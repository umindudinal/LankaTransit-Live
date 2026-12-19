import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bus,
  Eye,
  EyeOff,
  KeyRound,
  Phone,
  User,
} from 'lucide-react';
import { registerDriverBus } from '../services/driverApi';
import { translateDriverError } from '../utils/driverSession';
import { BUS_TYPE_OPTIONS, getBusTypeLabel } from '../utils/tripMeta';

export default function DriverRegisterPage({
  t,
  lang,
  onToggleLanguage,
  routes,
  allowSelfRegister,
  initialErrorMsg,
  onAuthenticated,
}) {
  const navigate = useNavigate();
  const [plateInput, setPlateInput] = useState('');
  const [routeId, setRouteId] = useState('');
  const [busType, setBusType] = useState('NORMAL');
  const [driverName, setDriverName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!allowSelfRegister) {
    return <Navigate to="/login" replace />;
  }

  const effectiveRouteId =
    routeId && routes.some((r) => r.id === routeId) ? routeId : routes[0]?.id || '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const data = await registerDriverBus({
        vehicleIdentifier: plateInput,
        routeId: effectiveRouteId,
        busType,
        driverName,
        contactPhone,
        pin: pinInput,
      });
      onAuthenticated({ bus: data.bus, pin: pinInput.trim() });
      setPinInput('');
      navigate('/home', { replace: true });
    } catch (err) {
      setErrorMsg(translateDriverError(err, t));
    } finally {
      setLoading(false);
    }
  };

  const visibleError = errorMsg || initialErrorMsg;

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col justify-between p-4">
      <div className="max-w-md w-full mx-auto flex items-center justify-between gap-2 pt-1">
        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-bold bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-slate-700 hover:text-slate-900 shadow-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t.driverAuthLoginTab}</span>
        </Link>

        <div className="inline-flex bg-white p-0.5 rounded-xl border border-slate-200 text-[11px] font-bold shadow-xs">
          <button
            type="button"
            onClick={() => onToggleLanguage('en')}
            className={`px-2.5 py-1 rounded-lg transition ${
              lang === 'en' ? 'bg-slate-900 text-white' : 'text-slate-500'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => onToggleLanguage('si')}
            className={`px-2.5 py-1 rounded-lg transition ${
              lang === 'si' ? 'bg-slate-900 text-white' : 'text-slate-500'
            }`}
          >
            සිං
          </button>
        </div>
      </div>

      <div className="max-w-md w-full mx-auto my-auto py-4 flex flex-col gap-3.5">
        <div className="px-1">
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            {t.driverRegisterPageTitle}
          </h1>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {t.driverRegisterPageSub}
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm flex flex-col gap-3.5"
        >
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {t.plateLabel}
            </label>
            <div className="relative flex items-center">
              <Bus className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type="text"
                required
                value={plateInput}
                onChange={(e) => setPlateInput(e.target.value)}
                placeholder={t.platePlaceholder}
                className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-bold uppercase rounded-2xl pl-10 pr-3.5 py-2 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {t.routeLabel}
            </label>
            <select
              value={effectiveRouteId}
              onChange={(e) => setRouteId(e.target.value)}
              className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-semibold rounded-2xl px-3.5 py-2 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              {routes.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.route_code} — {r.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {t.busTypeLabel}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {BUS_TYPE_OPTIONS.map((optType) => (
                <button
                  key={optType}
                  type="button"
                  onClick={() => setBusType(optType)}
                  className={`min-h-10 px-3 py-2 rounded-2xl border text-xs font-bold truncate transition ${
                    busType === optType
                      ? 'bg-slate-900 border-slate-900 text-white shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {getBusTypeLabel(optType, t)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {t.driverNameLabel}
              </label>
              <div className="relative flex items-center">
                <User className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder={t.driverNamePlaceholder}
                  className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-medium rounded-2xl pl-9 pr-3 py-2 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {t.driverPhoneLabel}
              </label>
              <div className="relative flex items-center">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder={t.driverPhonePlaceholder}
                  className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-medium rounded-2xl pl-9 pr-3 py-2 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              {t.driverPinLabel}
            </label>
            <div className="relative flex items-center">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none" />
              <input
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                required
                minLength={4}
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder={t.driverPinPlaceholder}
                className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-bold tracking-widest rounded-2xl pl-10 pr-11 py-2 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                className="absolute right-3.5 text-slate-400 hover:text-slate-700 p-1"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">{t.driverPinHint}</p>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-12.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold rounded-2xl py-3 px-4 flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60 mt-1"
          >
            <span>{loading ? '...' : t.driverRegisterCta}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {visibleError && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3.5 rounded-2xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{visibleError}</span>
          </div>
        )}

        <Link
          to="/login"
          className="bg-white hover:bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-2 text-xs shadow-xs transition"
        >
          <span className="text-slate-600 font-medium">{t.driverHaveAccountPrompt}</span>
          <span className="font-extrabold text-slate-900 shrink-0">
            {t.driverGoToLogin}
          </span>
        </Link>
      </div>

      <div className="text-center text-[11px] text-slate-400 pb-1">
        {t.brandName} • {t.brandTagline}
      </div>
    </div>
  );
}
