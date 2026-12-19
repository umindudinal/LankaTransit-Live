import { BadgeCheck, X } from 'lucide-react';
import { useState } from 'react';
import {
  BUS_TYPE_LABELS,
  BUS_TYPE_OPTIONS,
  generateStrongPin,
} from '../utils/adminHelpers';

export default function AddBusModal({
  isOpen,
  routesList,
  creatingBus,
  onClose,
  onCreateBus,
}) {
  const [newPlate, setNewPlate] = useState('');
  const [newRouteId, setNewRouteId] = useState('');
  const [newBusType, setNewBusType] = useState('NORMAL');
  const [newDriverName, setNewDriverName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPin, setNewPin] = useState('');

  if (!isOpen) return null;

  const effectiveNewRouteId =
    newRouteId && routesList.some((r) => r.id === newRouteId)
      ? newRouteId
      : routesList[0]?.id || '';

  const handleSubmit = async (e) => {
    e.preventDefault();
    const ok = await onCreateBus({
      vehicleIdentifier: newPlate,
      routeId: effectiveNewRouteId,
      busType: newBusType,
      driverName: newDriverName,
      contactPhone: newPhone,
      pin: newPin,
    });
    if (ok) {
      setNewPlate('');
      setNewDriverName('');
      setNewPhone('');
      setNewPin('');
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        onClick={onClose}
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
      />
      <div className="relative z-10 w-full max-w-xl bg-white rounded-3xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2 bg-slate-50/70">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Add & Verify New Bus Directly
            </h2>
            <p className="text-[11px] text-emerald-700 font-semibold">
              Pre-approved immediately • Ready for Driver PWA login
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white border border-slate-200 text-slate-500 hover:text-slate-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Plate Number
              </label>
              <input
                type="text"
                required
                value={newPlate}
                onChange={(e) => setNewPlate(e.target.value)}
                placeholder="WP NB-4521"
                className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Bus Service Type
              </label>
              <select
                value={newBusType}
                onChange={(e) => setNewBusType(e.target.value)}
                className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              >
                {BUS_TYPE_OPTIONS.map((bt) => (
                  <option key={bt} value={bt}>
                    {BUS_TYPE_LABELS[bt]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Assigned Route
            </label>
            <select
              value={effectiveNewRouteId}
              onChange={(e) => setNewRouteId(e.target.value)}
              className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              {routesList.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.route_code} — {r.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Driver Name
              </label>
              <input
                type="text"
                required
                value={newDriverName}
                onChange={(e) => setNewDriverName(e.target.value)}
                placeholder="Kamal Perera"
                className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                required
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="0771234567"
                className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-semibold text-slate-600">
                  4–6 Digit PIN
                </label>
                <button
                  type="button"
                  onClick={() => setNewPin(generateStrongPin())}
                  className="text-[10px] font-bold text-emerald-700 hover:text-emerald-900 underline"
                >
                  Generate PIN
                </button>
              </div>
              <input
                type="text"
                inputMode="numeric"
                required
                minLength={4}
                maxLength={6}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                placeholder="e.g. 8392"
                className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="min-h-10 px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={creatingBus}
              className="min-h-10 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-60"
            >
              <BadgeCheck className="w-4 h-4" />
              <span>{creatingBus ? 'Saving...' : 'Save & Verify Bus'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
