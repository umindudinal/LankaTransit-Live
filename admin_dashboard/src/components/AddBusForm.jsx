import { useState } from 'react';
import { BadgeCheck } from 'lucide-react';
import {
  BUS_TYPE_LABELS,
  BUS_TYPE_OPTIONS,
  generateStrongPin,
} from '../utils/adminHelpers';

export default function AddBusForm({ routesList, creatingBus, onCreateBus }) {
  const [newPlate, setNewPlate] = useState('');
  const [newRouteId, setNewRouteId] = useState('');
  const [newBusType, setNewBusType] = useState('NORMAL');
  const [newDriverName, setNewDriverName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPin, setNewPin] = useState('');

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
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-xs font-extrabold text-slate-900">
          Add & Verify New Bus Directly
        </h2>
        <span className="text-[11px] text-emerald-700 font-semibold">
          Immediately Verified
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
            className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold uppercase text-slate-900"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Route
          </label>
          <select
            value={effectiveNewRouteId}
            onChange={(e) => setNewRouteId(e.target.value)}
            className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
          >
            {routesList.map((r) => (
              <option key={r.id} value={r.id}>
                {r.route_code} — {r.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
            Bus Service Type
          </label>
          <select
            value={newBusType}
            onChange={(e) => setNewBusType(e.target.value)}
            className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
          >
            {BUS_TYPE_OPTIONS.map((bt) => (
              <option key={bt} value={bt}>
                {BUS_TYPE_LABELS[bt]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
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
            className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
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
            className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900"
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
              className="text-[10px] font-bold text-slate-700 hover:text-slate-900 underline"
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
            className="w-full min-h-10 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold tracking-widest text-slate-900"
          />
        </div>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={creatingBus}
          className="min-h-10 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition disabled:opacity-60"
        >
          <BadgeCheck className="w-4 h-4" />
          <span>{creatingBus ? 'Adding...' : 'Save & Verify Bus'}</span>
        </button>
      </div>
    </form>
  );
}
