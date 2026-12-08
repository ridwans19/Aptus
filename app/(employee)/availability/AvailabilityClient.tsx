'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { addMyDaysOff, removeMyDaysOff } from './actions';
import {
  REASONS,
  addDays,
  daysBetween,
  dowShort,
  fmtDay,
  isWeekend,
  isoToDate,
  monthName,
  reasonIcon,
  shortMonth,
  taskDays,
} from '@/lib/employee-view';

type Props = {
  absences: { date: string; note: string | null }[];
  tasks: { name: string; startDay: string | null; duration: number }[];
  today: string;
};

type Block = { from: string; to: string; days: string[]; note: string | null };

// Monday-first cells for one month (null = empty slot before the 1st).
function monthCells(y: number, m: number) {
  const first = `${y}-${String(m + 1).padStart(2, '0')}-01`;
  const lead = (isoToDate(first).getUTCDay() + 6) % 7;
  const count = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => addDays(first, i))] as (string | null)[];
}

// Group single days off into blocks (a week of leave shows as one item).
function toBlocks(list: { date: string; note: string | null }[]): Block[] {
  const blocks: Block[] = [];
  for (const a of list) {
    const last = blocks[blocks.length - 1];
    let gapOnlyWeekend = false;
    if (last) {
      gapOnlyWeekend = true;
      for (let d = addDays(last.to, 1); d < a.date; d = addDays(d, 1)) if (!isWeekend(d)) gapOnlyWeekend = false;
    }
    if (last && gapOnlyWeekend && (last.note ?? '') === (a.note ?? '')) {
      last.to = a.date;
      last.days.push(a.date);
    } else blocks.push({ from: a.date, to: a.date, days: [a.date], note: a.note });
  }
  return blocks;
}

export default function AvailabilityClient({ absences, tasks, today }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const t = isoToDate(today);
  const [view, setView] = useState({ y: t.getUTCFullYear(), m: t.getUTCMonth() });
  const [start, setStart] = useState<string | null>(null);
  const [end, setEnd] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [toast, setToast] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const offMap = useMemo(() => new Map(absences.map((a) => [a.date, a.note])), [absences]);
  const taskByDay = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const task of tasks) for (const d of taskDays(task)) m.set(d, [...(m.get(d) ?? []), task.name]);
    return m;
  }, [tasks]);

  const months = [0, 1].map((k) => {
    const d = new Date(Date.UTC(view.y, view.m + k, 1));
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
  });

  // The range being chosen (with a live preview while hovering for the end day).
  const rangeEnd = end ?? (start && hover && hover > start ? hover : start);
  const inRange = (d: string) => !!start && !!rangeEnd && d >= start && d <= rangeEnd;
  const pickedDays =
    start && rangeEnd
      ? Array.from({ length: daysBetween(start, rangeEnd) + 1 }, (_, i) => addDays(start, i)).filter((d) => !isWeekend(d))
      : [];
  const editingExisting = !!start && start === rangeEnd && offMap.has(start);
  const clashes = [...new Set(pickedDays.flatMap((d) => taskByDay.get(d) ?? []))];

  function shift(delta: number) {
    const d = new Date(Date.UTC(view.y, view.m + delta, 1));
    setView({ y: d.getUTCFullYear(), m: d.getUTCMonth() });
  }

  function clear() {
    setStart(null);
    setEnd(null);
    setNote('');
  }

  function pick(d: string) {
    setToast(null);
    if (offMap.has(d) && (!start || end)) {
      // Clicking a booked day opens it for editing.
      setStart(d);
      setEnd(d);
      setNote(offMap.get(d) ?? '');
      return;
    }
    if (!start || end) {
      setStart(d);
      setEnd(null);
      return;
    }
    if (d < start) setStart(d);
    else setEnd(d);
  }

  function save() {
    if (!start) return;
    const from = start;
    const to = rangeEnd ?? start;
    startTransition(async () => {
      const res = await addMyDaysOff({ from, to, note });
      if (!res.ok) {
        setToast({ tone: 'err', text: res.error });
        return;
      }
      setToast({ tone: 'ok', text: res.added === 1 ? `${fmtDay(from)} is booked off. Enjoy!` : `${res.added} working days booked off. Enjoy!` });
      clear();
      router.refresh();
    });
  }

  function cancel(days: string[], label: string) {
    startTransition(async () => {
      const res = await removeMyDaysOff(days);
      if (!res.ok) {
        setToast({ tone: 'err', text: res.error ?? 'Could not cancel it.' });
        return;
      }
      setToast({ tone: 'ok', text: `${label} is back to a working day.` });
      clear();
      router.refresh();
    });
  }

  const upcoming = toBlocks(absences.filter((a) => a.date >= today));
  const thisYear = absences.filter((a) => a.date.slice(0, 4) === today.slice(0, 4));
  const byReason = REASONS.map((r) => ({ ...r, n: thisYear.filter((a) => reasonIcon(a.note) === r.icon).length })).filter((r) => r.n);
  const other = thisYear.length - byReason.reduce((s, r) => s + r.n, 0);

  return (
    <div className="da">
      <header className="dt-head">
        <div>
          <h1 className="dt-title">Time <em>away</em></h1>
          <p className="dt-sub">Pick the days you can’t work. Nobody can schedule you on them.</p>
        </div>
        <div className="da-year">
          <strong>{thisYear.length}</strong>
          <span>
            day{thisYear.length === 1 ? '' : 's'} off
            <br />
            booked in {today.slice(0, 4)}
          </span>
          {(byReason.length > 0 || other > 0) && (
            <div className="da-year-tags">
              {byReason.map((r) => (
                <i key={r.label} title={r.label}>{r.icon} {r.n}</i>
              ))}
              {other > 0 && <i title="Other">🗓️ {other}</i>}
            </div>
          )}
        </div>
      </header>

      {toast && <div className={`da-toast ${toast.tone}`}><b>{toast.tone === 'ok' ? '✓' : '!'}</b>{toast.text}</div>}

      <div className="da-layout">
        {/* ---------- two-month calendar ---------- */}
        <section className="dw-board da-cal" onMouseLeave={() => setHover(null)}>
          <div className="dw-pager da-cal-nav">
            <button aria-label="Previous month" onClick={() => shift(-1)}>←</button>
            <button aria-label="Next month" onClick={() => shift(1)}>→</button>
          </div>
          <div className="da-months">
            {months.map(({ y, m }) => {
              const cells = monthCells(y, m);
              return (
                <div key={`${y}-${m}`} className="da-month">
                  <h2 className="da-month-title">{monthName(m)} <span>{y}</span></h2>
                  <div className="da-grid">
                    {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                      <div key={i} className="da-dow">{d}</div>
                    ))}
                    {cells.map((d, i) => {
                      if (!d) return <div key={'b' + i} />;
                      const col = i % 7;
                      const weekend = isWeekend(d);
                      const past = d < today;
                      const off = offMap.has(d);
                      const sel = inRange(d);
                      const cls = [
                        'da-day',
                        weekend && 'is-weekend',
                        past && 'is-past',
                        d === today && 'is-today',
                        off && 'is-off',
                        off && col > 0 && offMap.has(addDays(d, -1)) && 'off-l',
                        off && col < 6 && offMap.has(addDays(d, 1)) && 'off-r',
                        sel && 'in-range',
                        sel && d === start && 'r-start',
                        sel && d === rangeEnd && 'r-end',
                      ]
                        .filter(Boolean)
                        .join(' ');
                      return (
                        <button
                          key={d}
                          className={cls}
                          disabled={weekend || (past && !off)}
                          onClick={() => pick(d)}
                          onMouseEnter={() => setHover(d)}
                          title={off ? offMap.get(d) || 'Day off' : taskByDay.has(d) ? `Work: ${taskByDay.get(d)!.join(', ')}` : undefined}
                        >
                          <span>{isoToDate(d).getUTCDate()}</span>
                          {taskByDay.has(d) && !off && <i />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="da-legend">
            <span><b className="lg-off" />Day off</span>
            <span><b className="lg-work" />You have work</span>
            <span><b className="lg-today" />Today</span>
          </div>
        </section>

        {/* ---------- booking panel ---------- */}
        <aside className="da-book">
          {!start ? (
            <div className="da-book-empty">
              <span>🗓️</span>
              <p>Pick your first day on the calendar.</p>
              <small>Then pick a last day for a longer break. Weekends are skipped for you.</small>
            </div>
          ) : (
            <>
              <div className="da-book-k">
                {editingExisting ? 'Booked day off' : end || hover ? 'Your time off' : 'Pick a last day, or book just this one'}
              </div>
              <div className="da-book-dates">
                <div>
                  <span>{dowShort(start)}</span>
                  <strong>{isoToDate(start).getUTCDate()}</strong>
                  <em>{shortMonth(start)}</em>
                </div>
                {rangeEnd && rangeEnd !== start && (
                  <>
                    <i>→</i>
                    <div>
                      <span>{dowShort(rangeEnd)}</span>
                      <strong>{isoToDate(rangeEnd).getUTCDate()}</strong>
                      <em>{shortMonth(rangeEnd)}</em>
                    </div>
                  </>
                )}
              </div>
              <div className="da-book-count">
                {pickedDays.length} working day{pickedDays.length === 1 ? '' : 's'}
              </div>

              <div className="da-reasons">
                {REASONS.map((r) => (
                  <button key={r.label} className={note === r.label ? 'on' : ''} onClick={() => setNote(r.label)}>
                    <span>{r.icon}</span>
                    {r.label}
                  </button>
                ))}
              </div>
              <input
                className="da-note"
                type="text"
                placeholder="Or write your own reason"
                value={note}
                maxLength={120}
                onChange={(e) => setNote(e.target.value)}
              />

              {clashes.length > 0 && (
                <p className="da-clash">
                  Heads up: you have <strong>{clashes.join(', ')}</strong> on {pickedDays.length > 1 ? 'these days' : 'this day'}. Your manager
                  will see it and can move the work.
                </p>
              )}

              <button className="dw-btn dw-btn-dark da-save" onClick={save} disabled={isPending || start < today}>
                {isPending ? 'Saving…' : editingExisting ? 'Update reason' : 'Book it'} {!isPending && <span>→</span>}
              </button>
              <div className="da-book-foot">
                {editingExisting && (
                  <button className="dw-btn dw-btn-danger dw-btn-sm" onClick={() => cancel([start], fmtDay(start))} disabled={isPending}>
                    Cancel this day off
                  </button>
                )}
                <button className="dw-btn dw-btn-ghost dw-btn-sm" onClick={clear}>Clear</button>
              </div>
            </>
          )}
        </aside>
      </div>

      {/* ---------- upcoming time off as stamps ---------- */}
      <section>
        <header className="dw-row-head">
          <h2 className="dw-h2">Coming up</h2>
        </header>
        {upcoming.length === 0 ? (
          <p className="dw-quiet">No time off booked yet. Everyone needs a break now and then. 🌤️</p>
        ) : (
          <div className="da-stamps">
            {upcoming.map((b) => {
              const label = b.from === b.to ? fmtDay(b.from) : `${fmtDay(b.from)} – ${fmtDay(b.to)}`;
              const inDays = daysBetween(today, b.from);
              return (
                <div key={b.from} className="stamp da-stamp">
                  <button className="da-stamp-x" onClick={() => cancel(b.days, label)} disabled={isPending} aria-label={`Cancel ${label}`} title="Cancel this time off">×</button>
                  <span className="stamp-icon">{reasonIcon(b.note)}</span>
                  <span className="da-stamp-days">
                    {isoToDate(b.from).getUTCDate()}
                    {b.from !== b.to && <>–{isoToDate(b.to).getUTCDate()}</>}
                  </span>
                  <span className="da-stamp-mon">
                    {shortMonth(b.from)}
                    {shortMonth(b.to) !== shortMonth(b.from) ? ` – ${shortMonth(b.to)}` : ''}
                  </span>
                  <span className="stamp-note">{b.note || 'Day off'}</span>
                  <span className="da-stamp-len">
                    {b.days.length} day{b.days.length === 1 ? '' : 's'} · {inDays === 0 ? 'today' : `in ${inDays}d`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
