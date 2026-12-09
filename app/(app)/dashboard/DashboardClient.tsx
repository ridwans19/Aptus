'use client';

import Link from 'next/link';
import { useState, type CSSProperties } from 'react';
import PersonModal from '@/components/PersonModal';
import { reqSummary, nextAbsence, assignedHoursInWeek } from '@/lib/scheduling';
import type { Employee, TaskLite as Assignment, UnassignedTaskLite as UnassignedTask } from '@/lib/scheduling';
import {
  dowShort,
  firstName,
  greeting,
  isoToDate,
  monthName,
  projectColor,
  reasonIcon,
  shortMonth,
  stubLabel,
  todayIso,
  workWeek,
} from '@/lib/employee-view';

type Props = {
  managerName: string;
  employees: Employee[];
  assignments: Assignment[];
  unassignedTasks: UnassignedTask[];
};

export default function DashboardClient({ managerName, employees, assignments, unassignedTasks }: Props) {
  const [search, setSearch] = useState('');
  const [listModal, setListModal] = useState<'team' | 'tasks' | null>(null);
  const [personId, setPersonId] = useState<string | null>(null);

  const today = todayIso();
  const week = workWeek(today);
  const weekHours = (id: string) => assignedHoursInWeek(assignments, id, (a) => a.empId, 0);

  // ---- headline numbers ----
  const overloaded = employees.filter((e) => weekHours(e.id) > e.capacity);
  const awayToday = employees.filter((e) => e.unavailableDates[today]);

  // ---- today ----
  const startingToday = assignments.filter((a) => a.day === today);
  const dueToday = assignments.filter((a) => a.deadline === today);
  const overdue = assignments.filter((a) => a.deadline && a.deadline < today);
  const empById = new Map(employees.map((e) => [e.id, e]));

  // ---- lists ----
  const byLoad = [...employees].sort((a, b) => weekHours(b.id) / b.capacity - weekHours(a.id) / a.capacity);
  const deadlines = assignments
    .filter((a) => a.deadline)
    .sort((a, b) => ((a.deadline as string) < (b.deadline as string) ? -1 : 1))
    .slice(0, 6);
  const awayThisWeek = employees
    .flatMap((e) => week.filter((d) => e.unavailableDates[d]).map((d) => ({ e, d, note: e.unavailableDates[d].note })))
    .sort((a, b) => (a.d < b.d ? -1 : 1));

  const searchMatches = search ? employees.filter((e) => e.name.toLowerCase().includes(search.toLowerCase())) : [];
  const t = isoToDate(today);

  function openPerson(id: string) {
    setListModal(null);
    setPersonId(id);
  }

  let lede: string;
  if (employees.length === 0) lede = 'Your team is empty. Invite people on the Team page to get started.';
  else
    lede =
      `${unassignedTasks.length ? `${unassignedTasks.length} task${unassignedTasks.length === 1 ? ' is' : 's are'} waiting for someone` : 'Every task has an owner'}` +
      `${overloaded.length ? `, and ${overloaded.length} ${overloaded.length === 1 ? 'person is' : 'people are'} over capacity this week.` : ', and nobody is overloaded.'}`;

  return (
    <div className="dw">
      {/* ================= Hero ================= */}
      <section className="dw-hero">
        <div className="dw-aura" aria-hidden="true" />
        <div className="dw-hero-copy">
          <div className="dw-kicker" suppressHydrationWarning>
            <span className="dw-kicker-dot" />
            {dowShort(today)} · {t.getUTCDate()} {monthName(t.getUTCMonth())} · Manager
          </div>
          <h1 className="dw-display" suppressHydrationWarning>
            {greeting(new Date().getHours())},<br />
            <em>{firstName(managerName)}.</em>
          </h1>
          <p className="dw-lede">{lede}</p>
          <div className="dw-actions">
            <Link href="/projects" className="dw-btn dw-btn-dark">Allocate work <span>→</span></Link>
            <Link href="/schedule" className="dw-btn dw-btn-soft">📅 Open schedule</Link>
          </div>
        </div>
        <aside className="today">
          <header className="today-head">
            <h2>Today</h2>
            <span>{dowShort(today)} {t.getUTCDate()} {shortMonth(today)}</span>
          </header>

          <div className="today-block">
            <div className="today-k">Away</div>
            {awayToday.length === 0 ? (
              <p className="today-calm">✅ Everyone is in</p>
            ) : (
              <>
                {awayToday.slice(0, 3).map((e) => (
                  <button key={e.id} className="today-row" onClick={() => openPerson(e.id)}>
                    <span className="today-ic">{reasonIcon(e.unavailableDates[today]?.note ?? null)}</span>
                    <span className="today-txt">
                      <strong>{e.name}</strong>
                      <small>{e.unavailableDates[today]?.note || 'Day off'}</small>
                    </span>
                  </button>
                ))}
                {awayToday.length > 3 && <p className="today-more">+{awayToday.length - 3} more off today</p>}
              </>
            )}
          </div>

          <div className="today-block">
            <div className="today-k">Starting today · {startingToday.length}</div>
            {startingToday.length === 0 ? (
              <p className="today-calm">Nothing new starts today</p>
            ) : (
              <>
                {startingToday.slice(0, 3).map((a) => {
                  const emp = empById.get(a.empId);
                  return (
                    <button key={a.id} className="today-row" onClick={() => openPerson(a.empId)}>
                      <span className="today-ic" style={{ background: `color-mix(in srgb, ${projectColor(a.client)} 16%, transparent)`, color: projectColor(a.client) }}>▶</span>
                      <span className="today-txt">
                        <strong>{a.name}</strong>
                        <small>{emp?.name ?? 'Unassigned'} · {a.hours}h</small>
                      </span>
                    </button>
                  );
                })}
                {startingToday.length > 3 && <p className="today-more">+{startingToday.length - 3} more starting</p>}
              </>
            )}
          </div>

          <div className="today-block">
            <div className="today-k">Due today · {dueToday.length}</div>
            {dueToday.length === 0 ? (
              <p className="today-calm">Nothing due today 🎉</p>
            ) : (
              dueToday.slice(0, 3).map((a) => (
                <button key={a.id} className="today-row" onClick={() => openPerson(a.empId)}>
                  <span className="today-ic due">⏰</span>
                  <span className="today-txt">
                    <strong>{a.name}</strong>
                    <small>{empById.get(a.empId)?.name ?? 'Unassigned'}</small>
                  </span>
                </button>
              ))
            )}
            {overdue.length > 0 && (
              <p className="today-late">⚠ {overdue.length} task{overdue.length === 1 ? ' is' : 's are'} overdue, see Due soon below</p>
            )}
          </div>
        </aside>
      </section>

      {/* ================= Numbers ================= */}
      <section className="dm-numbers">
        <button onClick={() => setListModal('team')}>
          <strong>{employees.length}</strong>
          <span>team members <i>→</i></span>
        </button>
        <button onClick={() => setListModal('tasks')}>
          <strong style={{ color: unassignedTasks.length ? 'var(--brass)' : undefined }}>{unassignedTasks.length}</strong>
          <span>unassigned tasks <i>→</i></span>
        </button>
        <div>
          <strong style={{ color: overloaded.length ? 'var(--rust)' : 'var(--teal)' }}>{overloaded.length}</strong>
          <span>{overloaded.length ? 'overloaded this week' : 'overloaded, all good'}</span>
        </div>
        <div>
          <strong>{awayToday.length}</strong>
          <span>away today</span>
        </div>
      </section>

      {/* ================= Workload ================= */}
      <section className="dw-board">
        <header className="dw-board-head">
          <div>
            <h2 className="dw-h2">Who’s carrying <em className="dm-em">what</em></h2>
            <div className="dw-sub">Hours booked this week · busiest first · click a person for detail</div>
          </div>
          <div className="dm-find">
            <input type="text" placeholder="Find a person…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Find a person" />
            {search && (
              <div className="dm-find-results">
                {searchMatches.length ? (
                  searchMatches.map((e) => (
                    <button key={e.id} onClick={() => { setSearch(''); openPerson(e.id); }}>
                      <span className="avatar" style={{ background: e.color, width: 26, height: 26, fontSize: '0.6562rem' }}>{e.init}</span>
                      {e.name}
                    </button>
                  ))
                ) : (
                  <div className="dm-find-empty">No one by that name</div>
                )}
              </div>
            )}
          </div>
        </header>

        {employees.length === 0 ? (
          <p className="dw-quiet">No one on the team yet.</p>
        ) : (
          <div className="dm-load">
            {byLoad.map((e) => {
              const used = weekHours(e.id);
              const ratio = e.capacity ? used / e.capacity : 0;
              const tone = used > e.capacity ? 'over' : ratio > 0.85 ? 'busy' : 'ok';
              const off = week.filter((d) => e.unavailableDates[d]).length;
              return (
                <button key={e.id} className={`dm-person tone-${tone}`} onClick={() => openPerson(e.id)}>
                  <span className="avatar" style={{ background: e.color, width: 38, height: 38 }}>{e.init}</span>
                  <span className="dm-person-id">
                    <strong>{e.name}</strong>
                    <small>{e.title}{off ? ` · ${off} day${off === 1 ? '' : 's'} off` : ''}</small>
                  </span>
                  <span className="dm-track" style={{ '--w': `${Math.min(100, ratio * 100)}%` } as CSSProperties}>
                    <span className="dm-fill" />
                  </span>
                  <span className="dm-hours">
                    <b>{used}</b>/{e.capacity}h
                  </span>
                  <span className="dm-badge">{tone === 'over' ? 'Over' : tone === 'busy' ? 'Busy' : 'Room'}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* ================= Deadlines + side column ================= */}
      <section className="dw-split">
        <div>
          <header className="dw-row-head">
            <h2 className="dw-h2">Due soon</h2>
            <Link href="/projects" className="dw-more">All projects →</Link>
          </header>
          {deadlines.length === 0 ? (
            <p className="dw-quiet">No deadlines on the calendar. ☕</p>
          ) : (
            <div className="dw-tickets">
              {deadlines.map((a) => {
                const emp = employees.find((e) => e.id === a.empId);
                const label = stubLabel(a.deadline, 'NOT_STARTED', today);
                const tone = (a.deadline as string) < today ? 'overdue' : label === 'due today' || label === 'tomorrow' ? 'soon' : 'ok';
                return (
                  <button key={a.id} className="tk dm-tk" style={{ '--pc': projectColor(a.client) } as CSSProperties} onClick={() => openPerson(a.empId)}>
                    <div className="tk-main">
                      <span className="tk-project"><i />{a.client ?? 'No project'}</span>
                      <span className="tk-name">{a.name}</span>
                      <span className="tk-meta">
                        {emp ? <><span className="avatar dm-mini" style={{ background: emp.color }}>{emp.init}</span>{emp.name}</> : 'Unassigned'} · {a.hours}h
                      </span>
                    </div>
                    <div className={`tk-stub tone-${tone}`}>
                      <span className="tk-mon">{shortMonth(a.deadline as string)}</span>
                      <span className="tk-day">{isoToDate(a.deadline as string).getUTCDate()}</span>
                      <span className="tk-when">{label}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <aside className="dm-side">
          <div>
            <header className="dw-row-head">
              <h2 className="dw-h2">Needs an owner</h2>
            </header>
            {unassignedTasks.length === 0 ? (
              <p className="dm-note">Everything is assigned. 🎉</p>
            ) : (
              <div className="dm-wait">
                {unassignedTasks.slice(0, 5).map((u) => (
                  <Link key={u.id} href={`/projects/allocate/${u.id}`} className="dm-wait-item" style={{ '--pc': projectColor(u.client) } as CSSProperties}>
                    <span className="dm-wait-text">
                      <strong>{u.name}</strong>
                      <small>{u.client ?? 'No project'} · {u.hours}h</small>
                    </span>
                    <span className="dm-wait-go">Allocate →</span>
                  </Link>
                ))}
                {unassignedTasks.length > 5 && (
                  <button className="dw-more dm-more-btn" onClick={() => setListModal('tasks')}>+ {unassignedTasks.length - 5} more</button>
                )}
              </div>
            )}
          </div>

          <div>
            <header className="dw-row-head">
              <h2 className="dw-h2">Away this week</h2>
            </header>
            {awayThisWeek.length === 0 ? (
              <p className="dm-note">Everyone’s in all week.</p>
            ) : (
              <div className="dm-away">
                {awayThisWeek.slice(0, 6).map(({ e, d, note }) => (
                  <button key={e.id + d} className="dm-away-item" onClick={() => openPerson(e.id)}>
                    <span className="dm-away-icon">{reasonIcon(note)}</span>
                    <span>
                      <strong>{e.name}</strong>
                      <small>{d === today ? 'Today' : `${dowShort(d)} ${isoToDate(d).getUTCDate()}`} · {note || 'Day off'}</small>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </aside>
      </section>

      {/* ================= Modals ================= */}
      {listModal === 'team' && (
        <div className="modal-backdrop blurred" onClick={() => setListModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <button className="modal-back" onClick={() => setListModal(null)}>← Close</button>
              <h3>Team members</h3>
            </div>
            <div className="modal-body">
              {employees.map((e) => (
                <div key={e.id} className="modal-task-card" style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }} onClick={() => openPerson(e.id)}>
                  <div className="avatar" style={{ background: e.color, width: 34, height: 34 }}>{e.init}</div>
                  <div>
                    <div className="modal-task-name">{e.name}</div>
                    <div className="modal-task-meta" style={{ marginTop: 2 }}>{e.title}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {listModal === 'tasks' && (
        <div className="modal-backdrop blurred" onClick={() => setListModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <button className="modal-back" onClick={() => setListModal(null)}>← Close</button>
              <h3>Unassigned tasks</h3>
            </div>
            <div className="modal-body">
              {unassignedTasks.length === 0 && <div className="empty-note" style={{ padding: 0 }}>Every task has an owner.</div>}
              {unassignedTasks.map((u) => (
                <Link key={u.id} href={`/projects/allocate/${u.id}`} className="modal-task-card" style={{ display: 'block', textDecoration: 'none' }}>
                  <div className="modal-task-top">
                    <div className="modal-task-name">{u.name}</div>
                    <span className="dw-more">Allocate →</span>
                  </div>
                  <div className="modal-task-meta">Needs {reqSummary(u.requirements) || 'no specific skills'} · {u.hours}h estimated</div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {personId &&
        (() => {
          const emp = employees.find((e) => e.id === personId);
          if (!emp) return null;
          return (
            <PersonModal
              emp={emp}
              weekHoursUsed={weekHours(personId)}
              currentTasks={assignments.filter((a) => a.empId === personId)}
              absence={nextAbsence(emp.unavailableDates)}
              onClose={() => setPersonId(null)}
            />
          );
        })()}
    </div>
  );
}
