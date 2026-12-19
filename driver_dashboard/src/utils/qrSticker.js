import QRCode from 'qrcode';

export async function generateQrDataUrl(deepLink) {
  if (!deepLink) return '';
  return QRCode.toDataURL(deepLink, {
    width: 320,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

export async function buildStickerCanvasDataUrl({
  qrDataUrl,
  routeCode,
  plate,
  busTypeLabel,
  scanHint,
}) {
  if (!qrDataUrl) return '';
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 820;
  const ctx = canvas.getContext('2d');
  if (!ctx) return qrDataUrl;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, 150);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LankaTransit', canvas.width / 2, 66);

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 22px system-ui, -apple-system, sans-serif';
  ctx.fillText(`Route ${routeCode}  •  ${plate}`, canvas.width / 2, 114);

  const qrImg = new Image();
  await new Promise((resolve, reject) => {
    qrImg.onload = resolve;
    qrImg.onerror = reject;
    qrImg.src = qrDataUrl;
  });
  ctx.drawImage(qrImg, 120, 195, 400, 400);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
  ctx.fillText(scanHint, canvas.width / 2, 660);

  ctx.fillStyle = '#64748b';
  ctx.font = '18px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${busTypeLabel}  •  Verified Bus`, canvas.width / 2, 710);

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4;
  ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

  return canvas.toDataURL('image/png');
}

export async function downloadStickerPng(params) {
  const pngUrl = await buildStickerCanvasDataUrl(params);
  if (!pngUrl) return;
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = `lankatransit-qr-${params.plate.replace(/\s+/g, '-')}.png`;
  link.click();
}

export async function printSticker(params) {
  const pngUrl = await buildStickerCanvasDataUrl(params);
  if (!pngUrl) return;
  const printWin = window.open('', '_blank', 'width=520,height=720');
  if (!printWin) {
    await downloadStickerPng(params);
    return;
  }
  printWin.document.write(
    `<!doctype html><html><head><title>QR Sticker - ${params.plate}</title><style>body{margin:0;display:flex;justify-content:center;align-items:center;min-height:100vh;background:#fff;}img{max-width:380px;height:auto;}</style></head><body><img src="${pngUrl}" onload="window.print()" /></body></html>`
  );
  printWin.document.close();
}
