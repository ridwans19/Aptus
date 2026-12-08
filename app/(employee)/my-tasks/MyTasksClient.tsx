'use client';

import { useEffect, useRef, useState, useTransition, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { updateMyTaskProgress } from './actions';
import {
  type MyTask,
  type Progress,
  type TaskGroup,
  GROUP_TITLES,
  LEVEL_NAMES,
  PROGRESS_LABEL,
  byUrgency,
  isoToDate,
  projectColor,
  scheduleLabel,
  shortMonth,
  stubLabel,
  taskGroup,
} from '@/lib/employee-view';

const STEPS: Progress[] = ['NOT_STARTED', 'IN_PROGRESS', 'DONE'];

function TaskTicket({ task, today, highlighted }: { task: MyTask; today: string; highlighted: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [progress, setProgress] = useState<Progress>(task.progress);
  const [percent, setPercent] = useState(task.progressPercent);
  const [error, setError] = useState('');

  function save(next: Progress, nextPercent: number) {
    const finalPercent = next === 'DONE' ? 100 : next === 'NOT_STARTED' ? 0 : Math.min(99, Math.max(1, nextPercent));
    const before = { progress, percent };
    setProgress(next);
    setPercent(finalPercent);
    setError('');
    startTransition(async () => {
      try {
        await updateMyTaskProgress(task.id, next, finalPercent);
        router.refresh();
      } catch {
        setProgress(before.progress);
        setPercent(before.percent);
        setError('Could not save. Please try again.');
      }
    });
  }

  const step = STEPS.indexOf(progress);
  const tone = progress === 'DONE' ? 'done' : task.deadline && task.deadline < today ? 'late' : '';

  return (
    <article
      id={task.id}
      className={`dt-ticket ${progress === 'DONE' ? 'is-done' : ''} ${highlighted ? 'is-flash' : ''}`}
      style={{ '--pc': projectColor(task.projectName) } as CSSProperties}
    >
      <div className="dt-main">
        <div className="dt-info">
        <div className="dt-kicker">
          <i />
          {task.projectName ?? 'No project'}
          {task.clientName && <span>for {task.clientName}</span>}
        </div>
        <h3 className="dt-name">{task.name}</h3>

        <div className="dt-facts">
          <span>📅 {scheduleLabel(task)}</span>
          <span>⏱ {task.hours}h estimated</span>
        </div>

        {task.requirements.length > 0 && (
          <div className="dt-skills">
            {task.requirements.map((r) => {
              const fit = r.myLevel == null ? 'none' : r.myLevel >= r.level ? 'meets' : 'below';
              return (
                <span
                  key={r.skill}
                  className={`dt-skill ${fit}`}
                  title={`Needs ${LEVEL_NAMES[r.level]} (L${r.level}). ${r.myLevel ? `You rated yourself ${LEVEL_NAMES[r.myLevel]} (L${r.myLevel}).` : 'Not on your profile yet.'}`}
                >
                  <b>{fit === 'meets' ? '✓' : fit === 'below' ? '↑' : '?'}</b>
                  {r.skill} <em>L{r.level}</em>
                </span>
              );
            })}
          </div>
        )}

        </div>

        <div className="dt-ctrl">
        {/* status stepper */}
        <div className="dt-steps" style={{ '--step': step } as CSSProperties} role="group" aria-label="Task status">
          <span className="dt-steps-track"><span className="dt-steps-fill" /></span>
          {STEPS.map((s, i) => (
            <button
              key={s}
              className={`dt-step ${i <= step ? 'on' : ''} ${i === step ? 'current' : ''}`}
              disabled={isPending}
              onClick={() => s !== progress && save(s, s === 'IN_PROGRESS' ? (percent === 0 || percent === 100 ? 10 : percent) : percent)}
            >
              <span className="dt-step-dot">{i < step || s === 'DONE' && i === step ? '✓' : ''}</span>
              <span className="dt-step-label">{PROGRESS_LABEL[s]}</span>
            </button>
          ))}
        </div>

        {progress === 'IN_PROGRESS' && (
          <div className="dt-slider">
            <input
              type="range"
              min={1}
              max={99}
              value={percent}
              disabled={isPending}
              aria-label="Percent complete"
              style={{ '--v': `${percent}%` } as CSSProperties}
              onChange={(e) => setPercent(parseInt(e.target.value))}
              onMouseUp={() => save('IN_PROGRESS', percent)}
              onTouchEnd={() => save('IN_PROGRESS', percent)}
              onKeyUp={() => save('IN_PROGRESS', percent)}
            />
            <span>{percent}%</span>
          </div>
        )}
        {(isPending || error) && <div className={`dt-saving ${error ? 'err' : ''}`}>{error || 'Saving…'}</div>}
        </div>
      </div>

      <div className={`dt-stub ${tone}`}>
        {task.deadline ? (
          <>
            <span className="dt-stub-k">due</span>
            <span className="dt-stub-mon">{shortMonth(task.deadline)}</span>
            <span className="dt-stub-day">{isoToDate(task.deadline).getUTCDate()}</span>
            <span className="dt-stub-when">{stubLabel(task.deadline, progress, today)}</span>
          </>
        ) : (
          <>
            <span className="dt-stub-day">∞</span>
            <span className="dt-stub-when">no deadline</span>
          </>
        )}
        <span className="dt-stub-hours">{task.hours}h</span>
      </div>
    </article>
  );
}

type Filter = 'active' | 'done' | 'all';
const ORDER: TaskGroup[] = ['overdue', 'week', 'later', 'nodate', 'done'];

export default function MyTasksClient({ tasks, today }: { tasks: MyTask[]; today: string }) {
  const [filter, setFilter] = useState<Filter>('active');
  const [highlight, setHighlight] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  const active = tasks.filter((t) => t.progress !== 'DONE');
  const done = tasks.filter((t) => t.progress === 'DONE');
  const hoursLeft = active.reduce((s, t) => s + t.hours, 0);

  // Search matches the task name, project, client or any required skill.
  const q = query.trim().toLowerCase();
  const matches = (t: MyTask) =>
    !q || [t.name, t.projectName ?? '', t.clientName ?? '', ...t.requirements.map((r) => r.skill)].some((f) => f.toLowerCase().includes(q));
  const inTab = filter === 'active' ? active : filter === 'done' ? done : tasks;
  const shown = inTab.filter(matches).sort(byUrgency);
  const elsewhere = q && filter !== 'all' ? tasks.filter(matches).length - shown.length : 0;

  const groups = ORDER.map((g) => ({ g, items: shown.filter((t) => taskGroup(t, today) === g) })).filter((x) => x.items.length);

  // "/" jumps to the search box, like on GitHub or YouTube.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement)?.closest('input, textarea, select');
      if (e.key === '/' && !typing) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Arriving from My week with #taskId: show it and briefly highlight it.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    const t = id && tasks.find((x) => x.id === id);
    if (!t) return;
    if (t.progress === 'DONE') setFilter('all');
    setHighlight(id);
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    const timer = setTimeout(() => setHighlight(null), 2400);
    return () => clearTimeout(timer);
  }, [tasks]);

  const TABS: { key: Filter; label: string; count: number }[] = [
    { key: 'active', label: 'To do', count: active.length },
    { key: 'done', label: 'Done', count: done.length },
    { key: 'all', label: 'All', count: tasks.length },
  ];

  return (
    <div className="dt">
      <header className="dt-head">
        <div>
          <h1 className="dt-title">My <em>tasks</em></h1>
          <p className="dt-sub">
            {tasks.length === 0
              ? 'Work your manager gives you will show up here.'
              : `${active.length} to do · about ${hoursLeft} hours of work left · ${done.length} finished`}
          </p>
        </div>
        <div className="dt-tabs" role="tablist" style={{ '--i': TABS.findIndex((t) => t.key === filter) } as CSSProperties}>
          <span className="dt-tabs-thumb" />
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={filter === t.key} className={filter === t.key ? 'on' : ''} onClick={() => setFilter(t.key)}>
              {t.label} <span>{t.count}</span>
            </button>
          ))}
        </div>
      </header>

      {tasks.length > 0 && (
        <div className="dt-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" />
          </svg>
          <input
            ref={searchRef}
            type="text"
            placeholder="Search tasks, projects, clients or skills"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setQuery('')}
            aria-label="Search my tasks"
          />
          {query ? (
            <button className="dt-search-x" onClick={() => setQuery('')} aria-label="Clear search">×</button>
          ) : (
            <kbd>/</kbd>
          )}
        </div>
      )}

      {q && (
        <p className="dt-result">
          {shown.length} result{shown.length === 1 ? '' : 's'} for “{query.trim()}”
          {elsewhere > 0 && (
            <>
              {' '}· {elsewhere} more in other tabs{' '}
              <button onClick={() => setFilter('all')}>Show all</button>
            </>
          )}
        </p>
      )}

      {shown.length === 0 ? (
        <div className="dt-empty">
          <span>{q ? '🔍' : filter === 'done' ? '🌱' : '☀️'}</span>
          {q
            ? `Nothing matches “${query.trim()}”.`
            : tasks.length === 0
              ? 'No tasks yet. Enjoy the calm.'
              : filter === 'done'
                ? 'Nothing finished yet. It’ll collect here.'
                : 'All done. Nothing left on your list.'}
        </div>
      ) : (
        groups.map(({ g, items }) => (
          <section key={g} className={`dt-group g-${g}`}>
            <h2 className="dt-group-title">
              {GROUP_TITLES[g]} <span>{items.length}</span>
            </h2>
            <div className="dt-list">
              {items.map((t) => (
                <TaskTicket key={t.id} task={t} today={today} highlighted={highlight === t.id} />
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
