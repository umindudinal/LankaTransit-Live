import { useEffect, useState } from 'react';
import { Download, Printer, QrCode } from 'lucide-react';
import { COMMUTER_APP_URL } from '../config';
import { getRouteBadgeColor } from '../utils/driverSession';
import {
  downloadStickerPng,
  generateQrDataUrl,
  printSticker,
} from '../utils/qrSticker';
import { getBusTypeLabel } from '../utils/tripMeta';

export default function QrStickerCard({ t, routeCode, plate, busType }) {
  const [qrDataUrl, setQrDataUrl] = useState('');

  const qrDeepLink =
    plate && routeCode
      ? `${COMMUTER_APP_URL}/?route=${encodeURIComponent(
          routeCode
        )}&bus=${encodeURIComponent(plate)}`
      : '';

  useEffect(() => {
    if (!qrDeepLink) return undefined;
    let active = true;
    generateQrDataUrl(qrDeepLink)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [qrDeepLink]);

  const effectiveQrUrl = qrDeepLink ? qrDataUrl : '';
  const routeBadgeColor = getRouteBadgeColor(routeCode);

  const stickerParams = {
    qrDataUrl: effectiveQrUrl,
    routeCode,
    plate,
    busTypeLabel: getBusTypeLabel(busType, t),
    scanHint: t.driverQrScanHint,
  };

  return (
    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
          <QrCode className="w-4 h-4 text-slate-700" />
          <span>{t.driverQrTitle}</span>
        </div>
        {routeCode && (
          <span
            style={{ backgroundColor: routeBadgeColor }}
            className="px-2 py-0.5 rounded text-white text-[10px] font-extrabold"
          >
            {routeCode}
          </span>
        )}
      </div>

      <p className="text-[11px] text-slate-500 leading-relaxed">{t.driverQrSub}</p>

      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 flex flex-col items-center gap-2 text-center">
        {effectiveQrUrl ? (
          <img
            src={effectiveQrUrl}
            alt={`QR code for ${plate}`}
            className="w-44 h-44 rounded-lg border border-slate-200 bg-white p-2"
          />
        ) : (
          <div className="w-44 h-44 rounded-lg bg-slate-100 flex items-center justify-center text-xs text-slate-400">
            Generating QR...
          </div>
        )}
        <div className="text-xs font-extrabold text-slate-900">
          Route {routeCode} • {plate}
        </div>
        <div className="text-[11px] text-slate-500">{t.driverQrScanHint}</div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!effectiveQrUrl}
          onClick={() => downloadStickerPng(stickerParams)}
          className="h-10 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-lg px-3 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t.driverDownloadPng}</span>
        </button>
        <button
          type="button"
          disabled={!effectiveQrUrl}
          onClick={() => printSticker(stickerParams)}
          className="h-10 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-lg px-3 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>{t.driverPrintQr}</span>
        </button>
      </div>
    </div>
  );
}
