import { useEffect, useMemo, useRef, useState } from 'react';
import { MapPin, Search, X } from 'lucide-react';

export default function StopSearchBar({
  stations,
  selectedStop,
  onSelectStop,
  routeColors,
  t,
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return stations.slice(0, 40);
    return stations
      .filter(
        (st) =>
          st.name.toLowerCase().includes(q) ||
          String(st.routes?.route_code || '')
            .toLowerCase()
            .includes(q)
      )
      .slice(0, 40);
  }, [query, stations]);

  const displayValue = isOpen
    ? query
    : selectedStop !== 'ALL'
      ? selectedStop
      : '';

  const handlePick = (stopName, stationObj = null) => {
    setIsOpen(false);
    setQuery('');
    inputRef.current?.blur();
    onSelectStop(stopName, stationObj);
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
        <input
          ref={inputRef}
          type="text"
          value={displayValue}
          onFocus={() => {
            setIsOpen(true);
            setQuery('');
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setIsOpen(false);
              setQuery('');
              inputRef.current?.blur();
            } else if (e.key === 'Enter' && matches.length > 0 && query.trim()) {
              e.preventDefault();
              handlePick(matches[0].name, matches[0]);
            }
          }}
          placeholder={selectedStop !== 'ALL' ? selectedStop : t.searchStopPlaceholder}
          className={`w-full min-h-[42px] bg-slate-50 text-base lg:text-xs font-semibold rounded-xl pl-9 pr-8 py-2 border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 focus:bg-white ${
            selectedStop !== 'ALL' && !isOpen
              ? 'text-emerald-800 bg-emerald-50/70 border-emerald-300'
              : 'text-slate-900 placeholder:text-slate-400 placeholder:font-medium'
          }`}
        />

        {(selectedStop !== 'ALL' || query) && (
          <button
            type="button"
            aria-label="Clear stop"
            onClick={() => {
              setQuery('');
              setIsOpen(false);
              onSelectStop('ALL', null);
            }}
            className="absolute right-2 p-1 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-200/70"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-[700] bg-white rounded-2xl border border-slate-200 shadow-xl max-h-60 overflow-y-auto divide-y divide-slate-100">
          {!query.trim() && (
            <button
              type="button"
              onClick={() => handlePick('ALL', null)}
              className={`w-full text-left px-3 py-2.5 text-xs font-bold flex items-center gap-2 hover:bg-slate-50 ${
                selectedStop === 'ALL' ? 'text-blue-700 bg-blue-50/60' : 'text-slate-700'
              }`}
            >
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{t.allStops}</span>
            </button>
          )}

          {matches.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-slate-500">
              {t.noMatchingStops}
            </div>
          ) : (
            matches.map((st) => {
              const code = st.routes?.route_code;
              const badgeColor = routeColors[code] || routeColors.default;
              const isSelected = st.name === selectedStop;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handlePick(st.name, st)}
                  className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-slate-50 active:bg-slate-100 transition ${
                    isSelected ? 'bg-emerald-50/70' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      style={{ backgroundColor: badgeColor }}
                      className="text-[10px] font-extrabold px-1.5 py-0.5 rounded text-white shrink-0"
                    >
                      {code}
                    </span>
                    <span className="text-xs font-semibold text-slate-800 truncate">
                      {st.name}
                    </span>
                  </div>
                  <span className="text-[10px] font-medium text-slate-400 shrink-0">
                    #{st.sequence_order}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
