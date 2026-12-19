import { useEffect, useState } from 'react';
import { BadgeCheck, Download, Printer, QrCode } from 'lucide-react';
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
    <div className="flex flex-col gap-3.5">
      {/* Boarding Sticker Pass Card */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
        <div
          style={{ backgroundColor: routeBadgeColor }}
          className="px-5 py-4 text-white flex items-center justify-between gap-2"
        >
          <div>
            <div className="text-[11px] font-bold text-white/80 uppercase tracking-wider">
              LankaTransit
            </div>
            <div className="text-base font-extrabold tracking-tight mt-0.5">
              Route {routeCode} • {plate}
            </div>
          </div>
          <QrCode className="w-6 h-6 text-white/90 shrink-0" />
        </div>

        <div className="p-5 flex flex-col items-center text-center gap-3">
          {effectiveQrUrl ? (
            <div className="bg-slate-50 border border-slate-200 rounded-3xl p-4 shadow-inner">
              <img
                src={effectiveQrUrl}
                alt={`QR code for ${plate}`}
                className="w-48 h-48 rounded-2xl bg-white p-2 border border-slate-200"
              />
            </div>
          ) : (
            <div className="w-48 h-48 rounded-3xl bg-slate-100 flex items-center justify-center text-xs text-slate-400">
              Generating QR...
            </div>
          )}

          <div>
            <div className="text-sm font-extrabold text-slate-900">
              {t.driverQrScanHint}
            </div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 mt-1">
              <span>{getBusTypeLabel(busType, t)}</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                <BadgeCheck className="w-3.5 h-3.5" />
                {t.verifiedBusBadge}
              </span>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-relaxed max-w-xs">
            {t.driverQrSub}
          </p>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={!effectiveQrUrl}
          onClick={() => downloadStickerPng(stickerParams)}
          className="min-h-12 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-2xl py-3 px-4 flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-50"
        >
          <Download className="w-4 h-4" />
          <span>{t.driverDownloadPng}</span>
        </button>
        <button
          type="button"
          disabled={!effectiveQrUrl}
          onClick={() => printSticker(stickerParams)}
          className="min-h-12 bg-white hover:bg-slate-50 text-slate-900 border border-slate-200 text-xs font-bold rounded-2xl py-3 px-4 flex items-center justify-center gap-2 shadow-xs transition disabled:opacity-50"
        >
          <Printer className="w-4 h-4" />
          <span>{t.driverPrintQr}</span>
        </button>
      </div>
    </div>
  );
}
