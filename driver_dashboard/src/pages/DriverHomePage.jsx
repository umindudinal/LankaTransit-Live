import { AlertCircle, CheckCircle2 } from 'lucide-react';
import BusSummaryCard from '../components/BusSummaryCard';
import ShiftControlCard from '../components/ShiftControlCard';

export default function DriverHomePage({
  t,
  bus,
  routeObj,
  routeCode,
  refreshingStatus,
  onRefreshStatus,
  shift,
}) {
  return (
    <div className="flex flex-col gap-3.5">
      <BusSummaryCard
        t={t}
        bus={bus}
        routeObj={routeObj}
        routeCode={routeCode}
        refreshing={refreshingStatus}
        onRefreshStatus={onRefreshStatus}
      />

      <ShiftControlCard
        t={t}
        routeObj={routeObj}
        isVerified={bus.is_verified}
        direction={shift.direction}
        onChangeDirection={shift.setDirection}
        isSharingShift={shift.isSharingShift}
        isStartingShift={shift.isStartingShift}
        onStartShift={shift.startShift}
        onEndShift={shift.endShift}
        wakeLockActive={shift.wakeLockActive}
        currentSpeed={shift.currentSpeed}
        elapsedSeconds={shift.elapsedSeconds}
        activeIncident={shift.activeIncident}
        isReportingIncident={shift.isReportingIncident}
        onReportIncident={shift.reportIncident}
      />

      {shift.noticeMsg && (
        <div className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 rounded-2xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          <span>{shift.noticeMsg}</span>
        </div>
      )}

      {shift.errorMsg && (
        <div className="bg-red-50 border border-red-200 text-red-800 text-xs p-3.5 rounded-2xl flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
          <span>{shift.errorMsg}</span>
        </div>
      )}
    </div>
  );
}
