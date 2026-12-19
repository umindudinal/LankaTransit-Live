import { Bus, Home, QrCode } from 'lucide-react';
import { NavLink } from 'react-router-dom';

export default function DriverBottomNav({ t, isSharingShift }) {
  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-md mx-auto grid grid-cols-3 px-2 py-1.5 gap-1">
        <NavLink
          to="/home"
          className={({ isActive }) =>
            `py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition ${
              isActive
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/70'
            }`
          }
        >
          {({ isActive }) => (
            <>
              <div className="relative">
                <Home className="w-4.5 h-4.5" />
                {isSharingShift && (
                  <span
                    className={`w-2 h-2 rounded-full bg-emerald-500 absolute -top-0.5 -right-1 animate-pulse ${
                      isActive ? 'ring-2 ring-slate-900' : 'ring-2 ring-white'
                    }`}
                  />
                )}
              </div>
              <span>{t.navHome}</span>
            </>
          )}
        </NavLink>

        <NavLink
          to="/qr"
          className={({ isActive }) =>
            `py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition ${
              isActive
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/70'
            }`
          }
        >
          <QrCode className="w-4.5 h-4.5" />
          <span>{t.navQr}</span>
        </NavLink>

        <NavLink
          to="/profile"
          className={({ isActive }) =>
            `py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold transition ${
              isActive
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-500 hover:text-slate-800 hover:bg-slate-100/70'
            }`
          }
        >
          <Bus className="w-4.5 h-4.5" />
          <span>{t.navProfile}</span>
        </NavLink>
      </div>
    </nav>
  );
}
