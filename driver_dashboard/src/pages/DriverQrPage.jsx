import QrStickerCard from '../components/QrStickerCard';

export default function DriverQrPage({ t, routeCode, plate, busType }) {
  return (
    <div className="flex flex-col gap-3.5">
      <QrStickerCard
        t={t}
        routeCode={routeCode}
        plate={plate}
        busType={busType}
      />
    </div>
  );
}
