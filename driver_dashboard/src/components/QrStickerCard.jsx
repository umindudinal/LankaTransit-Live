import { useEffect, useState } from 'react';
import { Download, Printer, QrCode } from 'lucide-react';
import { COMMUTER_APP_URL } from '../config';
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

  const stickerParams = {
    qrDataUrl: effectiveQrUrl,
    routeCode,
    plate,
    busTypeLabel: getBusTypeLabel(busType, t),
    scanHint: t.driverQrScanHint,
  };

  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col gap-3">
      <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
        <QrCode className="w-4 h-4 text-slate-700" />
        <span>{t.driverQrTitle}</span>
      </div>
      <p className="text-[11px] text-slate-500 leading-relaxed">{t.driverQrSub}</p>

      {effectiveQrUrl && (
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3 flex flex-col items-center gap-2 text-center">
          <img
            src={effectiveQrUrl}
            alt={`QR code for ${plate}`}
            className="w-40 h-40 rounded-xl border border-slate-200 bg-white p-1.5"
          />
          <div className="text-xs font-extrabold text-slate-900">
            Route {routeCode} • {plate}
          </div>
          <div className="text-[10px] text-slate-500">{t.driverQrScanHint}</div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={!effectiveQrUrl}
          onClick={() => downloadStickerPng(stickerParams)}
          className="min-h-10 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl py-2 px-3 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{t.driverDownloadPng}</span>
        </button>
        <button
          type="button"
          disabled={!effectiveQrUrl}
          onClick={() => printSticker(stickerParams)}
          className="min-h-10 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold rounded-xl py-2 px-3 flex items-center justify-center gap-1.5 transition disabled:opacity-50"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>{t.driverPrintQr}</span>
        </button>
      </div>
    </div>
  );
}
