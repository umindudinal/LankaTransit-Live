import { Download } from 'lucide-react';

export default function PwaInstallBanner({
  t,
  canInstall,
  onInstall,
  showIosHint,
  onDismissIosHint,
}) {
  return (
    <>
      {canInstall && (
        <button
          type="button"
          onClick={onInstall}
          className="w-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold py-2.5 px-3 rounded-xl flex items-center justify-center gap-2 shadow-sm transition"
        >
          <Download className="w-4 h-4" />
          <span>{t.installFull}</span>
        </button>
      )}

      {showIosHint && (
        <div className="bg-white border border-slate-200 text-xs text-slate-700 px-3 py-2 rounded-xl flex items-center justify-between gap-2 shadow-xs">
          <span>{t.iosInstallHint}</span>
          <button
            type="button"
            onClick={onDismissIosHint}
            className="text-slate-400 hover:text-slate-700 font-bold px-1"
          >
            ✕
          </button>
        </div>
      )}
    </>
  );
}
