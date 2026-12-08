'use client';

import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import {
  type MyTask,
  PROGRESS_LABEL,
  addDays,
  byUrgency,
  daysBetween,
  deadlineInfo,
  dowShort,
  firstName,
  fmtDay,
  greeting,
  isWeekend,
  isoToDate,
  monthName,
  projectColor,
  reasonIcon,
  shortMonth,
  stubLabel,
  taskDays,
  workWeek,
} from '@/lib/employee-view';

type Props = {
  me: { name: string; title: string; capacity: number };
  tasks: MyTask[];
  absences: { date: string; note: string | null }[];
  today: string;
};

type Ring = { label: string; value: string; pct: number; color: string };

// Three concentric rings, in the spirit of Apple's activity rings.
function Rings({ rings }: { rings: Ring[] }) {
  const size = 188;
  const stroke = 13;
  return (
    <div className="dw-rings">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
        {rings.map((r, i) => {
          const radius = size / 2 - stroke / 2 - i * (stroke + 5);
          const c = 2 * Math.PI * radius;
          return (
            <g key={r.label} transform={`rotate(-90 ${size / 2} ${size / 2})`}>
              <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={r.color} strokeOpacity="0.16" strokeWidth={stroke} />
              <circle
                cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={r.color} strokeWidth={stroke} strokeLinecap="round"
                strokeDasharray={`${Math.max(0.001, Math.min(1, r.pct)) * c} ${c}`}
                className="dw-ring-arc"
              />
            </g>
          );
        })}
      </svg>
      <ul className="dw-ring-legend">
        {rings.map((r) => (
          <li key={r.label}>
            <i style={{ background: r.color }} />
            <span>
              <strong>{r.value}</strong>
              {r.label}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// Put overlapping tasks on separate rows ("lanes") of the week timeline.
function packLanes(items: { start: number; end: number }[]) {
  const ends: number[] = [];
  return items.map((it) => {
    let lane = ends.findIndex((e) => e < it.start);
    if (lane === -1) {
      lane = ends.length;
      ends.push(it.end);
    } else ends[lane] = it.end;
    return lane;
  });
}

export default function MyWeekClient({ me, tasks, absences, today }: Props) {
  const [weekOffset, setWeekOffset] = useState(0);
  const days = workWeek(addDays(today, weekOffset * 7));
  const absenceByDay = new Map(absences.map((a) => [a.date, a.note]));

  // ---- this week's numbers ----
  const weekTasks = tasks.filter((t) => taskDays(t).some((d) => days.includes(d)));
  const hours = tasks.filter((t) => t.startDay && days.includes(t.startDay)).reduce((s, t) => s + t.hours, 0);
  const offDays = days.filter((d) => absenceByDay.has(d)).length;
  const capacity = Math.round(me.capacity * ((5 - offDays) / 5));
  const avgProgress = weekTasks.length ? weekTasks.reduce((s, t) => s + t.progressPercent, 0) / weekTasks.length : 0;

  const rings: Ring[] = [
    { label: `booked of ${capacity}h`, value: `${hours}h`, pct: capacity ? hours / capacity : 0, color: hours > capacity ? '#C1554B' : '#C98A3E' },
    { label: 'of this week’s work done', value: `${Math.round(avgProgress)}%`, pct: avgProgress / 100, color: '#2F6F63' },
    { label: 'days available', value: `${5 - offDays}/5`, pct: (5 - offDays) / 5, color: '#3E7C9B' },
  ];

  // ---- timeline layout ----
  const bars = weekTasks
    .map((t) => {
      const covered = taskDays(t).map((d) => days.indexOf(d)).filter((i) => i >= 0);
      return { t, start: Math.min(...covered), end: Math.max(...covered) };
    })
    .sort((a, b) => a.start - b.start || b.end - a.end);
  const lanes = packLanes(bars);
  const laneCount = Math.max(3, lanes.length ? Math.max(...lanes) + 1 : 0);

  // ---- lists ----
  const open = tasks.filter((t) => t.progress !== 'DONE').sort(byUrgency);
  const urgent = open.filter((t) => ['overdue', 'soon'].includes(deadlineInfo(t.deadline, t.progress, today).tone));
  const nextOff = absences.find((a) => a.date >= today);
  // How many working days in a row the next break lasts (weekends skipped).
  let offRun = 0;
  if (nextOff) {
    for (let d = nextOff.date; offRun < 60; d = addDays(d, 1)) {
      if (isWeekend(d)) continue;
      if (!absenceByDay.has(d)) break;
      offRun++;
    }
  }
  const toGo = nextOff ? daysBetween(today, nextOff.date) : 0;

  const todayDate = isoToDate(today);
  const weekTitle = weekOffset === 0 ? 'This week' : weekOffset === 1 ? 'Next week' : weekOffset === -1 ? 'Last week' : `Week of ${fmtDay(days[0])}`;

  let lede: string;
  if (tasks.length === 0) lede = 'Your slate is clean. New work will land here the moment it’s assigned to you.';
  else if (open.length === 0) lede = 'Everything on your list is done. Take a breath, you’ve earned it.';
  else
    lede =
      `${open.length} task${open.length === 1 ? '' : 's'} on your plate` +
      (urgent.length ? `, and ${urgent.length} of them need${urgent.length === 1 ? 's' : ''} you soon.` : ', and nothing is pressing.');

  return (
    <div className="dw">
      {/* ================= Hero ================= */}
      <section className="dw-hero">
        <div className="dw-aura" aria-hidden="true" />
        <div className="dw-hero-copy">
          <div className="dw-kicker" suppressHydrationWarning>
            <span className="dw-kicker-dot" />
            {dowShort(today)} · {todayDate.getUTCDate()} {monthName(todayDate.getUTCMonth())}
          </div>
          <h1 className="dw-display" suppressHydrationWarning>
            {greeting(new Date().getHours())},<br />
            <em>{firstName(me.name)}.</em>
          </h1>
          <p className="dw-lede">{lede}</p>
          <div className="dw-actions">
            <Link href="/my-tasks" className="dw-btn dw-btn-dark">See my tasks <span>→</span></Link>
            <Link href="/availability" className="dw-btn dw-btn-soft">🌴 Book time off</Link>
          </div>
        </div>
        <Rings rings={rings} />
      </section>

      {/* ================= Week timeline ================= */}
      <section className="dw-board">
        <header className="dw-board-head">
          <div>
            <h2 className="dw-h2">{weekTitle}</h2>
            <div className="dw-sub">{fmtDay(days[0])} – {fmtDay(days[4])}</div>
          </div>
          <div className="dw-pager">
            <button aria-label="Previous week" onClick={() => setWeekOffset((w) => w - 1)}>←</button>
            {weekOffset !== 0 && <button className="wide" onClick={() => setWeekOffset(0)}>Today</button>}
            <button aria-label="Next week" onClick={() => setWeekOffset((w) => w + 1)}>→</button>
          </div>
        </header>

        <div className="dw-tl" style={{ gridTemplateRows: `auto repeat(${laneCount}, 50px)` }}>
          {days.map((d, i) => (
            <div key={d} className={`dw-tl-day ${d === today ? 'is-today' : ''}`} style={{ gridColumn: i + 1, gridRow: 1 }}>
              <span>{d === today ? 'Today' : dowShort(d)}</span>
              <strong>{isoToDate(d).getUTCDate()}</strong>
            </div>
          ))}

          {days.map((d, i) =>
            absenceByDay.has(d) ? (
              <div key={'off' + d} className="dw-tl-off" style={{ gridColumn: i + 1, gridRow: `2 / ${laneCount + 2}` }}>
                <span>{reasonIcon(absenceByDay.get(d) ?? null)}</span>
                {absenceByDay.get(d) || 'Day off'}
              </div>
            ) : d === today ? (
              <div key="now" className="dw-tl-now" style={{ gridColumn: i + 1, gridRow: `2 / ${laneCount + 2}` }} />
            ) : null
          )}

          {bars.map(({ t, start, end }, i) => (
            <Link
              key={t.id}
              href={`/my-tasks#${t.id}`}
              className={`dw-bar ${t.progress === 'DONE' ? 'is-done' : ''}`}
              style={{ gridColumn: `${start + 1} / ${end + 2}`, gridRow: lanes[i] + 2, '--pc': projectColor(t.projectName), '--pct': `${t.progressPercent}%` } as CSSProperties}
              title={`${t.name} · ${t.hours}h · ${PROGRESS_LABEL[t.progress]}`}
            >
              <span className="dw-bar-name">{t.progress === 'DONE' ? '✓ ' : ''}{t.name}</span>
              <span className="dw-bar-meta">{t.hours}h</span>
            </Link>
          ))}

          {bars.length === 0 && (
            <div className="dw-tl-empty" style={{ gridColumn: '1 / -1', gridRow: `2 / ${laneCount + 2}` }}>
              <span>✦</span> A clear week. Nothing scheduled yet.
            </div>
          )}
        </div>
      </section>

      {/* ================= Up next + next day off ================= */}
      <section className="dw-split">
        <div>
          <header className="dw-row-head">
            <h2 className="dw-h2">Up next</h2>
            <Link href="/my-tasks" className="dw-more">All tasks →</Link>
          </header>
          {open.length === 0 ? (
            <p className="dw-quiet">Nothing waiting for you. ☕</p>
          ) : (
            <div className="dw-tickets">
              {open.slice(0, 4).map((t) => {
                const dl = deadlineInfo(t.deadline, t.progress, today);
                const when = t.deadline ?? t.startDay;
                return (
                  <Link key={t.id} href={`/my-tasks#${t.id}`} className="tk" style={{ '--pc': projectColor(t.projectName) } as CSSProperties}>
                    <div className="tk-main">
                      <span className="tk-project"><i />{t.projectName ?? 'No project'}</span>
                      <span className="tk-name">{t.name}</span>
                      <span className="tk-meta">
                        {t.hours}h · {PROGRESS_LABEL[t.progress]}
                        {t.progress === 'IN_PROGRESS' ? ` ${t.progressPercent}%` : ''}
                      </span>
                      <span className="tk-line"><b style={{ width: `${t.progressPercent}%` }} /></span>
                    </div>
                    <div className={`tk-stub tone-${dl.tone}`}>
                      {when ? (
                        <>
                          <span className="tk-mon">{shortMonth(when)}</span>
                          <span className="tk-day">{isoToDate(when).getUTCDate()}</span>
                          <span className="tk-when">{t.deadline ? stubLabel(t.deadline, t.progress, today) : 'starts'}</span>
                        </>
                      ) : (
                        <span className="tk-when">no date</span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </div>

        <aside>
          <header className="dw-row-head">
            <h2 className="dw-h2">Next breather</h2>
          </header>
          {nextOff ? (
            <Link href="/availability" className="stamp">
              <span className="stamp-icon">{reasonIcon(nextOff.note)}</span>
              <span className="stamp-count">
                {toGo === 0 ? 'Today' : toGo}
                {toGo > 0 && <small>{toGo === 1 ? 'day to go' : 'days to go'}</small>}
              </span>
              <span className="stamp-date">
                {fmtDay(nextOff.date)}
                {offRun > 1 ? ` · ${offRun} days off` : ''}
              </span>
              <span className="stamp-note">{nextOff.note || 'Day off'}</span>
            </Link>
          ) : (
            <Link href="/availability" className="stamp is-empty">
              <span className="stamp-icon">🌤️</span>
              <span className="stamp-note">No time off booked yet.</span>
              <span className="stamp-cta">Plan a day off →</span>
            </Link>
          )}
        </aside>
      </section>
    </div>
  );
}
