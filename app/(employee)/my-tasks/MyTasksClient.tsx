'use client';

import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { updateMyTaskProgress } from './actions';
import {
  type MyTask,
  type Progress,
  LEVEL_NAMES,
  PROGRESS_LABEL,
  byUrgency,
  deadlineInfo,
  scheduleLabel,
} from '@/lib/employee-view';

const PROGRESS_CLASS = { NOT_STARTED: 'p-todo', IN_PROGRESS: 'p-doing', DONE: 'p-done' } as const;

function TaskCard({ task, today, highlighted }: { task: MyTask; today: string; highlighted: boolean }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [progress, setProgress] = useState<Progress>(task.progress);
  const [percent, setPercent] = useState(task.progressPercent);
  const [error, setError] = useState('');

  function save(nextProgress: Progress, nextPercent: number) {
    const finalPercent = nextProgress === 'DONE' ? 100 : nextProgress === 'NOT_STARTED' ? 0 : nextPercent;
    const before = { progress, percent };
    setProgress(nextProgress);
    setPercent(finalPercent);
    setError('');
    startTransition(async () => {
      try {
        await updateMyTaskProgress(task.id, nextProgress, finalPercent);
        router.refresh();
      } catch {
        setProgress(before.progress);
        setPercent(before.percent);
        setError('Could not save. Please try again.');
      }
    });
  }

  const dl = deadlineInfo(task.deadline, progress, today);

  return (
    <article id={task.id} className={`emp-task ${PROGRESS_CLASS[progress]} ${highlighted ? 'flash' : ''}`}>
      <div className="emp-task-top">
        <div style={{ minWidth: 0 }}>
          <h3 className="emp-task-name">{task.name}</h3>
          <div className="emp-task-project">
            {task.projectName ?? 'No project'}
            {task.clientName ? <span> · for {task.clientName}</span> : null}
          </div>
        </div>
        <span className={`emp-status ${PROGRESS_CLASS[progress]}`}>
          {PROGRESS_LABEL[progress]}
          {progress === 'IN_PROGRESS' ? ` · ${percent}%` : ''}
        </span>
      </div>

      <div className="emp-task-meta">
        <span className="emp-meta-item">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
          {scheduleLabel(task)}
        </span>
        <span className="emp-meta-item">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>
          {task.hours}h estimated
        </span>
        <span className={`emp-due ${dl.tone}`}>{dl.text}</span>
      </div>

      {task.requirements.length > 0 && (
        <div className="emp-task-skills">
          <div className="emp-mini-label">Skills this task needs</div>
          <div className="skill-tag-row">
            {task.requirements.map((r) => {
              const fit = r.myLevel == null ? 'none' : r.myLevel >= r.level ? 'meets' : 'below';
              return (
                <span
                  key={r.skill}
                  className={`emp-req ${fit}`}
                  title={`Needs ${LEVEL_NAMES[r.level]} (L${r.level}). ${r.myLevel ? `You: ${LEVEL_NAMES[r.myLevel]} (L${r.myLevel})` : 'Not on your profile'}`}
                >
                  {r.skill} L{r.level}
                  <em>{fit === 'meets' ? `you L${r.myLevel} ✓` : fit === 'below' ? `you L${r.myLevel}` : 'not on profile'}</em>
                </span>
              );
            })}
          </div>
        </div>
      )}

      <div className="emp-progress">
        <div className="emp-progress-track">
          <div className="emp-progress-fill" style={{ width: `${percent}%` }} />
        </div>
        <div className="emp-progress-row">
          <div className="emp-seg" role="group" aria-label="Task status">
            {(['NOT_STARTED', 'IN_PROGRESS', 'DONE'] as const).map((opt) => (
              <button
                key={opt}
                className={progress === opt ? `active ${PROGRESS_CLASS[opt]}` : ''}
                disabled={isPending}
                onClick={() => progress !== opt && save(opt, opt === 'IN_PROGRESS' ? (percent === 0 ? 10 : Math.min(99, percent)) : percent)}
              >
                {opt === 'DONE' ? '✓ ' : ''}
                {PROGRESS_LABEL[opt]}
              </button>
            ))}
          </div>
          {isPending && <span className="field-hint" style={{ margin: 0 }}>Saving…</span>}
        </div>

        {progress === 'IN_PROGRESS' && (
          <div className="emp-slider">
            <input
              type="range"
              min={0}
              max={99}
              value={percent}
              disabled={isPending}
              aria-label="Percent complete"
              onChange={(e) => setPercent(parseInt(e.target.value))}
              onMouseUp={() => save('IN_PROGRESS', percent)}
              onTouchEnd={() => save('IN_PROGRESS', percent)}
              onKeyUp={() => save('IN_PROGRESS', percent)}
            />
            <span className="mono">{percent}%</span>
          </div>
        )}
        {error && <div className="field-hint" style={{ color: 'var(--rust)' }}>{error}</div>}
      </div>
    </article>
  );
}

type Filter = 'active' | 'done' | 'all';

export default function MyTasksClient({ tasks, today }: { tasks: MyTask[]; today: string }) {
  const [filter, setFilter] = useState<Filter>('active');
  const [highlight, setHighlight] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  const active = tasks.filter((t) => t.progress !== 'DONE').sort(byUrgency);
  const done = tasks.filter((t) => t.progress === 'DONE');
  const hours = active.reduce((s, t) => s + t.hours, 0);

  // Search matches the task name, project, client or any required skill.
  const q = query.trim().toLowerCase();
  const matches = (t: MyTask) =>
    !q ||
    [t.name, t.projectName ?? '', t.clientName ?? '', ...t.requirements.map((r) => r.skill)].some((f) =>
      f.toLowerCase().includes(q)
    );
  const inTab = filter === 'active' ? active : filter === 'done' ? done : [...active, ...done];
  const shown = inTab.filter(matches);
  const elsewhere = q && filter !== 'all' ? tasks.filter(matches).length - shown.length : 0;

  // Arriving from My Week with #taskId: show it and briefly highlight it.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    if (t.progress === 'DONE') setFilter('all');
    setHighlight(id);
    setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
    const timer = setTimeout(() => setHighlight(null), 2200);
    return () => clearTimeout(timer);
  }, [tasks]);

  const TABS: { key: Filter; label: string; count: number }[] = [
    { key: 'active', label: 'To do', count: active.length },
    { key: 'done', label: 'Done', count: done.length },
    { key: 'all', label: 'All', count: tasks.length },
  ];

  return (
    <div className="emp-page">
      <header className="emp-page-head">
        <div>
          <h1 className="page-title">My tasks</h1>
          <p className="page-sub">
            {tasks.length === 0
              ? 'Work your manager gives you will show up here.'
              : `${active.length} to do · about ${hours}h of work left · ${done.length} done`}
          </p>
        </div>
        <div className="emp-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.key} role="tab" aria-selected={filter === t.key} className={filter === t.key ? 'active' : ''} onClick={() => setFilter(t.key)}>
              {t.label} <span>{t.count}</span>
            </button>
          ))}
        </div>
      </header>

      {tasks.length > 0 && (
        <div className="emp-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="M16 16l4.5 4.5" />
          </svg>
          <input
            type="text"
            placeholder="Search by task, project, client or skill…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search my tasks"
          />
          {query && (
            <button className="emp-search-clear" onClick={() => setQuery('')} aria-label="Clear search">×</button>
          )}
        </div>
      )}

      {q && (
        <p className="emp-tip">
          {shown.length} result{shown.length === 1 ? '' : 's'} for “{query.trim()}”
          {elsewhere > 0 && (
            <>
              {' '}· {elsewhere} more in other tabs.{' '}
              <button className="emp-inline-btn" onClick={() => setFilter('all')}>Show all</button>
            </>
          )}
        </p>
      )}

      {shown.length === 0 && q ? (
        <div className="emp-empty big">No tasks match “{query.trim()}”.</div>
      ) : shown.length === 0 ? (
        <div className="emp-empty big">
          <div className="emp-empty-icon">{filter === 'done' ? '○' : '☀'}</div>
          {tasks.length === 0
            ? 'No tasks yet. When your manager assigns you something, it’ll appear here.'
            : filter === 'done'
              ? 'Nothing finished yet. Completed tasks will collect here.'
              : 'All done. Nothing left on your list.'}
        </div>
      ) : (
        <div className="emp-task-list">
          {shown.map((t) => (
            <TaskCard key={t.id} task={t} today={today} highlighted={highlight === t.id} />
          ))}
        </div>
      )}
    </div>
  );
}
