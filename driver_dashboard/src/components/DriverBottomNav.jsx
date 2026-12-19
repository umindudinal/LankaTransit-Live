import { Bus, Home, QrCode } from 'lucide-react';
import { NavLink } from 'react-router-dom';

export default function DriverBottomNav({ t, isSharingShift }) {
  const navClass = ({ isActive }) =>
    `py-2.5 flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition relative ${
      isActive ? 'text-slate-900' : 'text-slate-400 hover:text-slate-600'
    }`;

  return (
    <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-lg mx-auto grid grid-cols-3">
        <NavLink to="/home" className={navClass}>
          <div className="relative">
            <Home className="w-5 h-5" />
            {isSharingShift && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white absolute -top-0.5 -right-1 animate-pulse" />
            )}
          </div>
          <span>{t.navHome}</span>
        </NavLink>

        <NavLink to="/qr" className={navClass}>
          <QrCode className="w-5 h-5" />
          <span>{t.navQr}</span>
        </NavLink>

        <NavLink to="/profile" className={navClass}>
          <Bus className="w-5 h-5" />
          <span>{t.navProfile}</span>
        </NavLink>
      </div>
    </nav>
  );
}
