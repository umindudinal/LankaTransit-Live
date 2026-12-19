import { BadgeCheck, Clock, Phone, ShieldOff, Trash2 } from 'lucide-react';
import {
  BUS_TYPE_LABELS,
  formatRelativeTime,
  getRouteColor,
} from '../utils/adminHelpers';

export default function BusCard({
  bus,
  nowTs,
  isBusy,
  confirmingDelete,
  onVerifyToggle,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}) {
  const routeCode = bus.routes?.route_code || 'BUS';

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col gap-3 shadow-xs">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span
              style={{ backgroundColor: getRouteColor(routeCode) }}
              className="px-2 py-0.5 rounded-md text-white text-xs font-extrabold"
            >
              {routeCode}
            </span>
            <span className="text-sm font-extrabold text-slate-900">
              {bus.vehicle_identifier}
            </span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
              {BUS_TYPE_LABELS[bus.bus_type] || bus.bus_type}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 mt-1">{bus.routes?.name}</p>
        </div>

        {bus.is_verified ? (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
            <BadgeCheck className="w-3.5 h-3.5" /> Verified
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
            Pending
          </span>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2">
        <span className="font-semibold text-slate-800">{bus.driver_name}</span>
        <div className="flex items-center gap-3">
          <a
            href={`tel:${bus.contact_phone}`}
            className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900"
          >
            <Phone className="w-3.5 h-3.5 text-slate-400" />
            <span>{bus.contact_phone}</span>
          </a>
          <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-slate-400">
            <Clock className="w-3 h-3" />
            {formatRelativeTime(bus.created_at, nowTs)}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onVerifyToggle(bus, !bus.is_verified)}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50 ${
            bus.is_verified
              ? 'bg-slate-100 hover:bg-slate-200 text-slate-800'
              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
          }`}
        >
          {bus.is_verified ? (
            <>
              <ShieldOff className="w-3.5 h-3.5" /> Revoke Verification
            </>
          ) : (
            <>
              <BadgeCheck className="w-3.5 h-3.5" /> Approve Bus
            </>
          )}
        </button>

        {confirmingDelete ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={isBusy}
              onClick={() => onConfirmDelete(bus)}
              className="py-2 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition"
            >
              Confirm Delete
            </button>
            <button
              type="button"
              onClick={onCancelDelete}
              className="py-2 px-2.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onRequestDelete(bus.id)}
            title="Delete bus"
            className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
