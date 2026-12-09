import type { CSSProperties } from 'react';

export type HoursSegment = { key: string; label: string; hours: number; color: string; over?: boolean };

// One horizontal bar showing hours booked against capacity, split into
// coloured pieces (one per task on My week, one per person on the Dashboard).
export default function HoursBar({
  used,
  capacity,
  caption,
  segments,
  maxLegend = 5,
  note,
}: {
  used: number;
  capacity: number;
  caption: string;
  segments: HoursSegment[];
  maxLegend?: number;
  note?: string;
}) {
  const scale = Math.max(capacity, used, 1); // if over capacity, the bar fills and shows the overflow
  const free = Math.max(0, capacity - used);
  const over = used > capacity;
  const shown = segments.filter((s) => s.hours > 0);
  const legend = shown.slice(0, maxLegend);
  const hidden = shown.length - legend.length;

  return (
    <div className={`hb ${over ? 'is-over' : ''}`}>
      <div className="hb-head">
        <strong>{used}</strong>
        <span className="hb-of">/ {capacity}h</span>
      </div>
      <div className="hb-caption">{caption}</div>

      <div className="hb-bar" role="img" aria-label={`${used} of ${capacity} hours booked`}>
        {shown.map((s) => (
          <span
            key={s.key}
            className={`hb-seg ${s.over ? 'is-over' : ''}`}
            style={{ width: `${(s.hours / scale) * 100}%`, '--c': s.color } as CSSProperties}
            title={`${s.label}: ${s.hours}h`}
          />
        ))}
        {over && capacity > 0 && <i className="hb-cap" style={{ left: `${(capacity / scale) * 100}%` }} title={`Capacity: ${capacity}h`} />}
      </div>

      <ul className="hb-legend">
        {legend.map((s) => (
          <li key={s.key} className={s.over ? 'is-over' : ''}>
            <i style={{ background: s.color }} />
            <span className="hb-name">{s.label}</span>
            <b>{s.hours}h</b>
          </li>
        ))}
        {hidden > 0 && <li className="hb-more">+{hidden} more</li>}
        {free > 0 && (
          <li className="hb-free">
            <i />
            <span className="hb-name">free</span>
            <b>{free}h</b>
          </li>
        )}
        {over && <li className="hb-overflow">{used - capacity}h over</li>}
      </ul>
      {note && <p className="hb-note">{note}</p>}
    </div>
  );
}
