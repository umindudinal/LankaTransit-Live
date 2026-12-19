import { BadgeCheck, Phone, ShieldOff, Trash2 } from 'lucide-react';
import {
  BUS_TYPE_LABELS,
  formatRelativeTime,
  getRouteColor,
} from '../utils/adminHelpers';

export default function BusTable({
  buses,
  nowTs,
  busyId,
  confirmDeleteId,
  onVerifyToggle,
  onRequestDelete,
  onCancelDelete,
  onConfirmDelete,
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
              <th className="py-2.5 px-4">Bus & Type</th>
              <th className="py-2.5 px-4">Route</th>
              <th className="py-2.5 px-4">Driver</th>
              <th className="py-2.5 px-4">Status</th>
              <th className="py-2.5 px-4">Added</th>
              <th className="py-2.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {buses.map((bus) => {
              const isBusy = busyId === bus.id;
              const confirmingDelete = confirmDeleteId === bus.id;
              const routeCode = bus.routes?.route_code || 'BUS';
              return (
                <tr key={bus.id} className="hover:bg-slate-50/70 transition">
                  <td className="py-3 px-4">
                    <div className="font-extrabold text-slate-900">
                      {bus.vehicle_identifier}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {BUS_TYPE_LABELS[bus.bus_type] || bus.bus_type}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <span
                        style={{ backgroundColor: getRouteColor(routeCode) }}
                        className="px-2 py-0.5 rounded-md text-white text-[11px] font-extrabold shrink-0"
                      >
                        {routeCode}
                      </span>
                      <span className="text-slate-600 font-medium truncate max-w-44">
                        {bus.routes?.name}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-800">
                      {bus.driver_name}
                    </div>
                    <a
                      href={`tel:${bus.contact_phone}`}
                      className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 mt-0.5"
                    >
                      <Phone className="w-3 h-3" />
                      <span>{bus.contact_phone}</span>
                    </a>
                  </td>
                  <td className="py-3 px-4">
                    {bus.is_verified ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <BadgeCheck className="w-3 h-3" /> Verified
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        Pending
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-[11px] text-slate-500 whitespace-nowrap">
                    {formatRelativeTime(bus.created_at, nowTs)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onVerifyToggle(bus, !bus.is_verified)}
                        className={`py-1.5 px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 transition disabled:opacity-50 ${
                          bus.is_verified
                            ? 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {bus.is_verified ? (
                          <>
                            <ShieldOff className="w-3 h-3" /> Revoke
                          </>
                        ) : (
                          <>
                            <BadgeCheck className="w-3 h-3" /> Approve
                          </>
                        )}
                      </button>

                      {confirmingDelete ? (
                        <>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => onConfirmDelete(bus)}
                            className="py-1.5 px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={onCancelDelete}
                            className="py-1.5 px-2 rounded-lg bg-slate-100 text-slate-600 text-[11px] font-bold"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => onRequestDelete(bus.id)}
                          title="Delete bus"
                          className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
