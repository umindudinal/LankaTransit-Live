import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, Bus, Eye, EyeOff, KeyRound } from 'lucide-react';
import PwaInstallBanner from '../components/PwaInstallBanner';
import { loginDriverBus } from '../services/driverApi';
import { translateDriverError } from '../utils/driverSession';

export default function DriverLoginPage({
  t,
  lang,
  onToggleLanguage,
  allowSelfRegister,
  initialErrorMsg,
  canInstall,
  onInstall,
  showIosHint,
  onDismissIosHint,
  onAuthenticated,
}) {
  const navigate = useNavigate();
  const [plateInput, setPlateInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setLoading(true);
    try {
      const data = await loginDriverBus({
        vehicleIdentifier: plateInput,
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
      {/* Top Bar */}
      <div className="max-w-md w-full mx-auto flex items-center justify-between gap-2 pt-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-white border border-slate-200 text-slate-600 shadow-xs">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
          LankaTransit • Crew
        </span>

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

      {/* Main Centered Auth Card */}
      <div className="max-w-md w-full mx-auto my-auto py-5 flex flex-col gap-3.5">
        <div className="flex flex-col items-center text-center mb-1">
          <div className="w-13 h-13 rounded-2xl bg-slate-900 text-white flex items-center justify-center shadow-sm mb-3">
            <Bus className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
            {t.driverLoginPageTitle}
          </h1>
          <p className="text-xs text-slate-500 mt-1 max-w-xs leading-relaxed">
            {t.driverLoginPageSub}
          </p>
        </div>

        <PwaInstallBanner
          t={t}
          canInstall={canInstall}
          onInstall={onInstall}
          showIosHint={showIosHint}
          onDismissIosHint={onDismissIosHint}
        />

        {!allowSelfRegister && (
          <div className="bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium px-3.5 py-2.5 rounded-2xl">
            {t.driverSelfRegisterDisabled}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm flex flex-col gap-4"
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
                className="w-full min-h-12 bg-slate-50 text-slate-900 text-base sm:text-sm font-bold uppercase rounded-2xl pl-10 pr-3.5 py-2.5 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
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
                className="w-full min-h-12 bg-slate-50 text-slate-900 text-base sm:text-sm font-bold tracking-widest rounded-2xl pl-10 pr-11 py-2.5 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                className="absolute right-3.5 text-slate-400 hover:text-slate-700 p-1"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-12.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold rounded-2xl py-3 px-4 flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60 mt-1"
          >
            <span>{loading ? '...' : t.driverLoginCta}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        {visibleError && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3.5 rounded-2xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{visibleError}</span>
          </div>
        )}

        {allowSelfRegister && (
          <Link
            to="/register"
            className="bg-white hover:bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3.5 flex items-center justify-between gap-2 text-xs shadow-xs transition"
          >
            <span className="text-slate-600 font-medium">{t.driverNoAccountPrompt}</span>
            <span className="font-extrabold text-slate-900 inline-flex items-center gap-1 shrink-0">
              <span>{t.driverGoToRegister}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        )}
      </div>

      <div className="text-center text-[11px] text-slate-400 pb-1">
        {t.brandName} • {t.brandTagline}
      </div>
    </div>
  );
}
