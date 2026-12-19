import { useState } from 'react';
import { AlertCircle, Bus } from 'lucide-react';
import { loginDriverBus, registerDriverBus } from '../services/driverApi';
import { translateDriverError } from '../utils/driverSession';
import { BUS_TYPE_OPTIONS, getBusTypeLabel } from '../utils/tripMeta';

export default function DriverAuthPage({
  t,
  routes,
  allowSelfRegister,
  initialErrorMsg,
  onAuthenticated,
}) {
  const [authTab, setAuthTab] = useState(allowSelfRegister ? 'register' : 'login');
  const [plateInput, setPlateInput] = useState('');
  const [routeId, setRouteId] = useState('');
  const [busType, setBusType] = useState('NORMAL');
  const [driverName, setDriverName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(initialErrorMsg || '');

  const effectiveAuthTab = allowSelfRegister ? authTab : 'login';
  const effectiveRouteId =
    routeId && routes.some((r) => r.id === routeId) ? routeId : routes[0]?.id || '';

  const handleRegister = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setAuthLoading(true);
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
    } catch (err) {
      setErrorMsg(translateDriverError(err, t));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setAuthLoading(true);
    try {
      const data = await loginDriverBus({
        vehicleIdentifier: plateInput,
        pin: pinInput,
      });
      onAuthenticated({ bus: data.bus, pin: pinInput.trim() });
      setPinInput('');
    } catch (err) {
      setErrorMsg(translateDriverError(err, t));
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <>
      {allowSelfRegister ? (
        <div className="grid grid-cols-2 gap-1 bg-slate-200/70 p-1 rounded-xl">
          <button
            type="button"
            onClick={() => {
              setAuthTab('register');
              setErrorMsg('');
            }}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition ${
              effectiveAuthTab === 'register'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.driverAuthRegisterTab}
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthTab('login');
              setErrorMsg('');
            }}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition ${
              effectiveAuthTab === 'login'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.driverAuthLoginTab}
          </button>
        </div>
      ) : (
        <div className="bg-slate-100 border border-slate-200 text-slate-700 text-xs font-medium px-3.5 py-2.5 rounded-xl">
          {t.driverSelfRegisterDisabled}
        </div>
      )}

      <form
        onSubmit={effectiveAuthTab === 'register' ? handleRegister : handleLogin}
        className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3"
      >
        <div>
          <h2 className="text-xs font-extrabold text-slate-900">
            {t.driverPortalTitle}
          </h2>
          <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
            {t.driverPortalSub}
          </p>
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
            className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-semibold uppercase rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
        </div>

        {effectiveAuthTab === 'register' && (
          <>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t.routeLabel}
              </label>
              <select
                value={effectiveRouteId}
                onChange={(e) => setRouteId(e.target.value)}
                className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-semibold rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.route_code} — {r.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                {t.busTypeLabel}
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {BUS_TYPE_OPTIONS.map((optType) => (
                  <button
                    key={optType}
                    type="button"
                    onClick={() => setBusType(optType)}
                    className={`min-h-10 px-2.5 py-2 rounded-xl border text-xs font-bold truncate transition ${
                      busType === optType
                        ? 'bg-slate-900 border-slate-900 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {getBusTypeLabel(optType, t)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.driverNameLabel}
                </label>
                <input
                  type="text"
                  required
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder={t.driverNamePlaceholder}
                  className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-medium rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {t.driverPhoneLabel}
                </label>
                <input
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder={t.driverPhonePlaceholder}
                  className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-medium rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>
            </div>
          </>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            {t.driverPinLabel}
          </label>
          <input
            type="password"
            inputMode="numeric"
            required
            minLength={4}
            maxLength={6}
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
            placeholder={t.driverPinPlaceholder}
            className="w-full min-h-11 bg-slate-50 text-slate-900 text-base sm:text-sm font-bold tracking-widest rounded-xl px-3 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
          />
          {effectiveAuthTab === 'register' && (
            <p className="text-[11px] text-slate-500 mt-1">{t.driverPinHint}</p>
          )}
        </div>

        <button
          type="submit"
          disabled={authLoading}
          className="w-full min-h-12 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl py-3 px-4 flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60"
        >
          <Bus className="w-4 h-4" />
          <span>
            {effectiveAuthTab === 'register' ? t.driverRegisterCta : t.driverLoginCta}
          </span>
        </button>
      </form>

      { (errorMsg || initialErrorMsg) && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3 rounded-xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{errorMsg || initialErrorMsg}</span>
        </div>
      )}
    </>
  );
}
