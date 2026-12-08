'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  type MyTask,
  LEVEL_NAMES,
  PROGRESS_LABEL,
  addDays,
  byUrgency,
  deadlineInfo,
  dowShort,
  firstName,
  fmtDay,
  greeting,
  isoToDate,
  monthName,
  taskDays,
  workWeek,
} from '@/lib/employee-view';

type Props = {
  me: { name: string; title: string; capacity: number };
  tasks: MyTask[];
  absences: { date: string; note: string | null }[];
  skills: { skill: string; level: number }[];
  today: string;
};

function CapacityRing({ used, capacity }: { used: number; capacity: number }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  const pct = capacity ? Math.min(1, used / capacity) : 0;
  const over = used > capacity;
  const color = over ? 'var(--rust)' : pct > 0.85 ? 'var(--brass)' : 'var(--teal)';
  return (
    <div className="emp-ring">
      <svg viewBox="0 0 110 110" width="118" height="118" aria-hidden="true">
        <circle cx="55" cy="55" r={r} fill="none" stroke="var(--surface-alt)" strokeWidth="9" />
        <circle
          cx="55" cy="55" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`} transform="rotate(-90 55 55)"
          style={{ transition: 'stroke-dasharray .6s ease' }}
        />
      </svg>
      <div className="emp-ring-label">
        <div className="emp-ring-num">{used}<span>/{capacity}h</span></div>
        <div className="emp-ring-sub">{over ? 'over capacity' : 'booked'}</div>
      </div>
    </div>
  );
}

const PROGRESS_CLASS = { NOT_STARTED: 'p-todo', IN_PROGRESS: 'p-doing', DONE: 'p-done' } as const;

export default function MyWeekClient({ me, tasks, absences, skills, today }: Props) {
  const [weekOffset, setWeekOffset] = useState(0);
  const days = workWeek(addDays(today, weekOffset * 7));
  const absenceByDay = new Map(absences.map((a) => [a.date, a.note]));

  const tasksInWeek = tasks.filter((t) => taskDays(t).some((d) => days.includes(d)));
  const hoursThisWeek = tasks.filter((t) => t.startDay && days.includes(t.startDay)).reduce((s, t) => s + t.hours, 0);
  const daysOffThisWeek = days.filter((d) => absenceByDay.has(d)).length;
  const capacity = Math.round(me.capacity * ((5 - daysOffThisWeek) / 5));

  const open = tasks.filter((t) => t.progress !== 'DONE').sort(byUrgency);
  const urgent = open.filter((t) => ['overdue', 'soon'].includes(deadlineInfo(t.deadline, t.progress, today).tone));
  const doneCount = tasks.filter((t) => t.progress === 'DONE').length;
  const upcomingOff = absences.filter((a) => a.date >= today).slice(0, 3);

  const now = new Date();
  const todayDate = isoToDate(today);
  const weekLabel =
    weekOffset === 0 ? 'This week' : weekOffset === 1 ? 'Next week' : weekOffset === -1 ? 'Last week' : `Week of ${fmtDay(days[0])}`;

  const checklist = [
    { done: skills.length > 0, label: 'Add your skills', hint: 'So you’re matched to the right tasks', href: '/my-profile' },
    { done: me.title !== 'New team member', label: 'Set your job title', hint: 'So the team knows what you do', href: '/my-profile' },
    { done: absences.length > 0, label: 'Mark any days off', hint: 'You won’t be given work on those days', href: '/availability' },
  ];
  const showChecklist = checklist.some((c) => !c.done);

  let summary: string;
  if (tasks.length === 0) summary = 'Nothing is assigned to you yet. New work will appear here as soon as it’s given to you.';
  else if (open.length === 0) summary = 'You’re all caught up. Every task you have is done.';
  else
    summary =
      `You have ${open.length} open task${open.length === 1 ? '' : 's'}` +
      (urgent.length ? `, and ${urgent.length} need${urgent.length === 1 ? 's' : ''} attention soon.` : '. Nothing is urgent.');

  return (
    <div className="emp-page">
      {/* ---------- Welcome ---------- */}
      <section className="emp-hero">
        <div className="emp-hero-text">
          <div className="emp-eyebrow" suppressHydrationWarning>
            {dowShort(today)} {todayDate.getUTCDate()} {monthName(todayDate.getUTCMonth())}
          </div>
          <h1 className="emp-hero-title" suppressHydrationWarning>
            {greeting(now.getHours())}, {firstName(me.name)}
          </h1>
          <p className="emp-hero-sub">{summary}</p>
          <div className="emp-hero-actions">
            <Link href="/my-tasks" className="btn btn-primary btn-sm">Open my tasks</Link>
            <Link href="/availability" className="btn btn-outline btn-sm">Book a day off</Link>
          </div>
        </div>
        <CapacityRing used={hoursThisWeek} capacity={capacity} />
      </section>

      {/* ---------- Quick numbers ---------- */}
      <section className="emp-stats">
        <div className="emp-stat">
          <div className="emp-stat-num">{open.length}</div>
          <div className="emp-stat-label">Open tasks</div>
        </div>
        <div className="emp-stat">
          <div className="emp-stat-num" style={{ color: urgent.length ? 'var(--brass)' : undefined }}>{urgent.length}</div>
          <div className="emp-stat-label">Due in 3 days or late</div>
        </div>
        <div className="emp-stat">
          <div className="emp-stat-num" style={{ color: 'var(--teal)' }}>{doneCount}</div>
          <div className="emp-stat-label">Completed</div>
        </div>
        <div className="emp-stat">
          <div className="emp-stat-num">{upcomingOff.length ? fmtDay(upcomingOff[0].date).split(' ').slice(1).join(' ') : '—'}</div>
          <div className="emp-stat-label">Next day off</div>
        </div>
      </section>

      {/* ---------- Getting started ---------- */}
      {showChecklist && (
        <section className="emp-card emp-start">
          <div className="emp-card-head">
            <h3>Getting started</h3>
            <span className="pill">{checklist.filter((c) => c.done).length}/{checklist.length} done</span>
          </div>
          <div className="emp-start-list">
            {checklist.map((c) => (
              <Link key={c.label} href={c.href} className={`emp-start-item ${c.done ? 'done' : ''}`}>
                <span className="emp-check">{c.done ? '✓' : ''}</span>
                <span>
                  <span className="emp-start-label">{c.label}</span>
                  <span className="emp-start-hint">{c.hint}</span>
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ---------- Week strip ---------- */}
      <section className="emp-card">
        <div className="emp-card-head">
          <h3>{weekLabel}</h3>
          <div className="week-nav">
            <button aria-label="Previous week" onClick={() => setWeekOffset((w) => w - 1)}>‹</button>
            <span className="week-label">{fmtDay(days[0])} – {fmtDay(days[4])}</span>
            <button aria-label="Next week" onClick={() => setWeekOffset((w) => w + 1)}>›</button>
            {weekOffset !== 0 && (
              <button style={{ width: 'auto', padding: '0 10px', fontSize: '0.75rem' }} onClick={() => setWeekOffset(0)}>Today</button>
            )}
          </div>
        </div>

        <div className="emp-week">
          {days.map((d) => {
            const off = absenceByDay.has(d);
            const dayTasks = tasksInWeek.filter((t) => taskDays(t).includes(d));
            return (
              <div key={d} className={`emp-day ${d === today ? 'today' : ''} ${off ? 'off' : ''}`}>
                <div className="emp-day-head">
                  <span className="emp-day-name">{dowShort(d)}</span>
                  <span className="emp-day-num">{isoToDate(d).getUTCDate()}</span>
                </div>
                {off ? (
                  <div className="emp-day-off">
                    <strong>Day off</strong>
                    {absenceByDay.get(d) && <span>{absenceByDay.get(d)}</span>}
                  </div>
                ) : dayTasks.length ? (
                  dayTasks.map((t) => (
                    <Link key={t.id} href={`/my-tasks#${t.id}`} className={`emp-chip ${PROGRESS_CLASS[t.progress]}`}>
                      <span className="emp-chip-name">{t.name}</span>
                      <span className="emp-chip-meta">{t.hours}h · {PROGRESS_LABEL[t.progress]}</span>
                    </Link>
                  ))
                ) : (
                  <div className="emp-day-free">Free</div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <div className="emp-two-col">
        {/* ---------- Up next ---------- */}
        <section className="emp-card">
          <div className="emp-card-head">
            <h3>Up next</h3>
            <Link href="/my-tasks" className="emp-link">All tasks →</Link>
          </div>
          {open.length === 0 ? (
            <div className="emp-empty">
              <div className="emp-empty-icon">☀</div>
              {tasks.length ? 'Nothing left to do. Nice work.' : 'No tasks yet. Enjoy the calm.'}
            </div>
          ) : (
            open.slice(0, 4).map((t) => {
              const dl = deadlineInfo(t.deadline, t.progress, today);
              return (
                <Link key={t.id} href={`/my-tasks#${t.id}`} className="emp-row">
                  <span className={`emp-dot ${PROGRESS_CLASS[t.progress]}`} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="emp-row-title">{t.name}</span>
                    <span className="emp-row-meta">
                      {t.projectName ?? 'No project'} · {t.hours}h
                      {t.progress === 'IN_PROGRESS' ? ` · ${t.progressPercent}% done` : ''}
                    </span>
                  </span>
                  <span className={`emp-due ${dl.tone}`}>{dl.text}</span>
                </Link>
              );
            })
          )}
        </section>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* ---------- Days off ---------- */}
          <section className="emp-card">
            <div className="emp-card-head">
              <h3>Days off</h3>
              <Link href="/availability" className="emp-link">Manage →</Link>
            </div>
            {upcomingOff.length === 0 ? (
              <div className="emp-empty small">No days off booked.</div>
            ) : (
              upcomingOff.map((a) => (
                <div key={a.date} className="emp-row static">
                  <span className="emp-date-badge">
                    <span>{dowShort(a.date)}</span>
                    <strong>{isoToDate(a.date).getUTCDate()}</strong>
                  </span>
                  <span style={{ flex: 1 }}>
                    <span className="emp-row-title">{fmtDay(a.date)}</span>
                    <span className="emp-row-meta">{a.note || 'Unavailable'}</span>
                  </span>
                </div>
              ))
            )}
          </section>

          {/* ---------- Skills ---------- */}
          <section className="emp-card">
            <div className="emp-card-head">
              <h3>Your skills</h3>
              <Link href="/my-profile" className="emp-link">Update →</Link>
            </div>
            {skills.length === 0 ? (
              <div className="emp-empty small">
                You haven’t added any skills yet. <Link href="/my-profile" className="emp-link">Add them</Link> so you’re matched to the right work.
              </div>
            ) : (
              <div style={{ padding: '6px 18px 16px' }}>
                {[...skills].sort((a, b) => b.level - a.level).slice(0, 5).map((s) => (
                  <div key={s.skill} className="emp-skill-mini">
                    <span className="emp-skill-mini-name">{s.skill}</span>
                    <span className="emp-level-dots" title={LEVEL_NAMES[s.level]}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <i key={n} className={n <= s.level ? 'on' : ''} />
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
