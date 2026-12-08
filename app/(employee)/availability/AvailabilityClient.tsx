'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { addMyDaysOff, removeMyDayOff } from './actions';
import {
  addDays,
  daysBetween,
  fmtDay,
  fmtLong,
  isWeekend,
  isoToDate,
  monthName,
  taskDays,
} from '@/lib/employee-view';

type Props = {
  absences: { date: string; note: string | null }[];
  tasks: { name: string; startDay: string | null; duration: number }[];
  today: string;
};

const REASONS = ['Annual leave', 'Sick leave', 'Training', 'Personal', 'Public holiday'];

export default function AvailabilityClient({ absences, tasks, today }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const t = isoToDate(today);
  const [month, setMonth] = useState({ y: t.getUTCFullYear(), m: t.getUTCMonth() });
  const [selected, setSelected] = useState<string | null>(null);
  const [until, setUntil] = useState('');
  const [note, setNote] = useState('');
  const [message, setMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const offMap = useMemo(() => new Map(absences.map((a) => [a.date, a.note])), [absences]);
  const taskByDay = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const task of tasks) for (const d of taskDays(task)) m.set(d, [...(m.get(d) ?? []), task.name]);
    return m;
  }, [tasks]);

  // Calendar cells for the visible month, Monday first.
  const first = `${month.y}-${String(month.m + 1).padStart(2, '0')}-01`;
  const lead = (isoToDate(first).getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(month.y, month.m + 1, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array(lead).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => addDays(first, i)),
  ];

  function shiftMonth(delta: number) {
    const d = new Date(Date.UTC(month.y, month.m + delta, 1));
    setMonth({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
  }

  function pick(day: string) {
    setMessage(null);
    setSelected(day);
    setUntil('');
    setNote(offMap.get(day) ?? '');
  }

  const rangeEnd = until && selected && until > selected ? until : selected;
  const rangeDays = selected && rangeEnd
    ? Array.from({ length: daysBetween(selected, rangeEnd) + 1 }, (_, i) => addDays(selected, i)).filter((d) => !isWeekend(d))
    : [];
  const clashes = [...new Set(rangeDays.flatMap((d) => taskByDay.get(d) ?? []))];
  const selectedIsOff = selected ? offMap.has(selected) : false;

  function save() {
    if (!selected) return;
    startTransition(async () => {
      const res = await addMyDaysOff({ from: selected, to: rangeEnd ?? selected, note });
      if (!res.ok) {
        setMessage({ tone: 'err', text: res.error });
        return;
      }
      setMessage({ tone: 'ok', text: res.added === 1 ? `Saved ${fmtDay(selected)} as a day off.` : `Saved ${res.added} working days off.` });
      setSelected(null);
      setUntil('');
      setNote('');
      router.refresh();
    });
  }

  function remove(day: string) {
    startTransition(async () => {
      const res = await removeMyDayOff(day);
      if (!res.ok) setMessage({ tone: 'err', text: res.error ?? 'Could not remove it.' });
      else {
        setMessage({ tone: 'ok', text: `${fmtDay(day)} is a working day again.` });
        if (selected === day) setSelected(null);
        router.refresh();
      }
    });
  }

  const upcoming = absences.filter((a) => a.date >= today);
  const pastCount = absences.length - upcoming.length;

  return (
    <div className="emp-page">
      <header className="emp-page-head">
        <div>
          <h1 className="page-title">Availability</h1>
          <p className="page-sub">Mark the days you can’t work. You won’t be given tasks on those days.</p>
        </div>
      </header>

      {message && <div className={`emp-banner ${message.tone}`}>{message.text}</div>}

      <div className="emp-avail-layout">
        {/* ---------- Calendar ---------- */}
        <section className="emp-card">
          <div className="emp-card-head">
            <h3>{monthName(month.m)} {month.y}</h3>
            <div className="week-nav">
              <button aria-label="Previous month" onClick={() => shiftMonth(-1)}>‹</button>
              <button aria-label="Next month" onClick={() => shiftMonth(1)}>›</button>
            </div>
          </div>
          <div className="emp-month">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d} className="emp-dow">{d}</div>
            ))}
            {cells.map((d, i) => {
              if (!d) return <div key={`b${i}`} />;
              const weekend = isWeekend(d);
              const past = d < today;
              const off = offMap.has(d);
              const busy = taskByDay.has(d);
              const inRange = rangeDays.includes(d);
              return (
                <button
                  key={d}
                  className={[
                    'emp-cal-day',
                    weekend && 'weekend',
                    past && 'past',
                    off && 'off',
                    d === today && 'today',
                    inRange && 'picked',
                  ].filter(Boolean).join(' ')}
                  disabled={weekend || (past && !off)}
                  onClick={() => pick(d)}
                  title={off ? `Day off${offMap.get(d) ? ': ' + offMap.get(d) : ''}` : busy ? `Tasks: ${taskByDay.get(d)!.join(', ')}` : undefined}
                >
                  <span>{isoToDate(d).getUTCDate()}</span>
                  {busy && !off && <i className="emp-cal-dot" />}
                </button>
              );
            })}
          </div>
          <div className="emp-legend">
            <span><i className="lg off" /> Day off</span>
            <span><i className="lg busy" /> You have work</span>
            <span><i className="lg today" /> Today</span>
          </div>
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* ---------- Editor ---------- */}
          <section className="emp-card">
            <div className="emp-card-head">
              <h3>{selected ? (selectedIsOff ? 'Edit day off' : 'Book time off') : 'Book time off'}</h3>
            </div>
            {!selected ? (
              <div className="emp-empty small">Pick a day on the calendar to get started.</div>
            ) : (
              <div style={{ padding: 18 }}>
                <div className="emp-editor-date">{fmtLong(selected)}</div>
                {selected < today ? (
                  <p className="field-hint">This day has already passed.</p>
                ) : (
                  <>
                    {!selectedIsOff && (
                      <div className="field-group">
                        <label className="field-label" htmlFor="until">Until (optional, for more than one day)</label>
                        <input id="until" type="date" min={selected} value={until} onChange={(e) => setUntil(e.target.value)} />
                        {rangeDays.length > 1 && <div className="field-hint">{rangeDays.length} working days, weekends skipped</div>}
                      </div>
                    )}
                    <div className="field-group">
                      <label className="field-label" htmlFor="reason">Reason</label>
                      <div className="emp-reason-chips">
                        {REASONS.map((r) => (
                          <button key={r} type="button" className={note === r ? 'active' : ''} onClick={() => setNote(r)}>{r}</button>
                        ))}
                      </div>
                      <input id="reason" type="text" placeholder="Or write your own" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
                    </div>
                    {clashes.length > 0 && (
                      <div className="emp-warn">
                        You already have work on {rangeDays.length > 1 ? 'these days' : 'this day'}: <strong>{clashes.join(', ')}</strong>. Your manager will see the clash and can move it.
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button className="btn btn-primary btn-sm" onClick={save} disabled={isPending}>
                        {isPending ? 'Saving…' : selectedIsOff ? 'Update reason' : 'Save day off'}
                      </button>
                      {selectedIsOff && (
                        <button className="btn btn-danger-ghost btn-sm" onClick={() => remove(selected)} disabled={isPending}>
                          Remove day off
                        </button>
                      )}
                      <button className="btn btn-ghost btn-sm" onClick={() => setSelected(null)}>Cancel</button>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* ---------- Booked list ---------- */}
          <section className="emp-card">
            <div className="emp-card-head">
              <h3>Booked days off</h3>
              <span className="pill">{upcoming.length} upcoming</span>
            </div>
            {upcoming.length === 0 ? (
              <div className="emp-empty small">Nothing booked yet.</div>
            ) : (
              upcoming.map((a) => (
                <div key={a.date} className="emp-row static">
                  <span className="emp-date-badge">
                    <span>{fmtDay(a.date).split(' ')[0]}</span>
                    <strong>{isoToDate(a.date).getUTCDate()}</strong>
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="emp-row-title">{fmtLong(a.date)}</span>
                    <span className="emp-row-meta">{a.note || 'No reason given'}</span>
                  </span>
                  <button className="btn btn-danger-ghost btn-sm" onClick={() => remove(a.date)} disabled={isPending}>Remove</button>
                </div>
              ))
            )}
            {pastCount > 0 && <div className="field-hint" style={{ padding: '0 18px 14px' }}>{pastCount} past day{pastCount === 1 ? '' : 's'} off not shown.</div>}
          </section>
        </div>
      </div>
    </div>
  );
}
