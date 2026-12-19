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
      <div className="max-w-sm w-full mx-auto flex items-center justify-between gap-2">
        <span className="text-xs font-extrabold text-slate-900">{t.brandName}</span>

        <div className="inline-flex bg-white p-0.5 rounded-lg border border-slate-200 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => onToggleLanguage('en')}
            className={`px-2 py-0.5 rounded-md transition ${
              lang === 'en' ? 'bg-slate-900 text-white' : 'text-slate-500'
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => onToggleLanguage('si')}
            className={`px-2 py-0.5 rounded-md transition ${
              lang === 'si' ? 'bg-slate-900 text-white' : 'text-slate-500'
            }`}
          >
            සිං
          </button>
        </div>
      </div>

      <div className="max-w-sm w-full mx-auto my-auto py-6 flex flex-col gap-3">
        <PwaInstallBanner
          t={t}
          canInstall={canInstall}
          onInstall={onInstall}
          showIosHint={showIosHint}
          onDismissIosHint={onDismissIosHint}
        />

        {!allowSelfRegister && (
          <div className="bg-white border border-slate-200 text-slate-700 text-xs px-3.5 py-2.5 rounded-xl">
            {t.driverSelfRegisterDisabled}
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs flex flex-col gap-3.5"
        >
          <div className="flex items-center gap-2.5 pb-1">
            <div className="w-9 h-9 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
              <Bus className="w-4 h-4" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold text-slate-900">
                {t.driverLoginPageTitle}
              </h1>
              <p className="text-[11px] text-slate-500 leading-snug">
                {t.driverLoginPageSub}
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {t.plateLabel}
            </label>
            <input
              type="text"
              required
              value={plateInput}
              onChange={(e) => setPlateInput(e.target.value)}
              placeholder={t.platePlaceholder}
              className="w-full h-10.5 bg-slate-50 text-slate-900 text-sm font-semibold uppercase rounded-lg px-3 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">
              {t.driverPinLabel}
            </label>
            <div className="relative flex items-center">
              <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
              <input
                type={showPin ? 'text' : 'password'}
                inputMode="numeric"
                required
                minLength={4}
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder={t.driverPinPlaceholder}
                className="w-full h-10.5 bg-slate-50 text-slate-900 text-sm font-bold tracking-widest rounded-lg pl-9 pr-10 border border-slate-200 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <button
                type="button"
                onClick={() => setShowPin((prev) => !prev)}
                className="absolute right-2.5 text-slate-400 hover:text-slate-700 p-1"
              >
                {showPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-11 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg px-4 flex items-center justify-center gap-2 transition disabled:opacity-60 mt-1"
          >
            <span>{loading ? '...' : t.driverLoginCta}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>

          {allowSelfRegister && (
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500">{t.driverNoAccountPrompt}</span>
              <Link
                to="/register"
                className="font-bold text-slate-900 hover:underline shrink-0"
              >
                {t.driverGoToRegister}
              </Link>
            </div>
          )}
        </form>

        {visibleError && (
          <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
            <span>{visibleError}</span>
          </div>
        )}
      </div>

      <div className="text-center text-[11px] text-slate-400">
        {t.brandName} • {t.brandTagline}
      </div>
    </div>
  );
}
