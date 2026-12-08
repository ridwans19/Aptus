'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { removeMySkill, setMySkill, updateMyDetails } from './actions';
import { LEVEL_HINTS, LEVEL_NAMES, fmtLong, initials } from '@/lib/employee-view';

type Props = {
  me: { name: string; email: string; title: string; color: string; capacity: number; since: string };
  skills: { skill: string; level: number }[];
  catalog: string[];
  stats: { done: number; hoursDone: number; active: number };
};

function LevelPicker({ value, onPick, disabled }: { value: number; onPick: (n: number) => void; disabled?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value;
  return (
    <div className="emp-level-picker" onMouseLeave={() => setHover(null)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          className={n <= shown ? 'on' : ''}
          disabled={disabled}
          onMouseEnter={() => setHover(n)}
          onClick={() => onPick(n)}
          aria-label={`Level ${n}: ${LEVEL_NAMES[n]}`}
          title={`L${n} · ${LEVEL_NAMES[n]}: ${LEVEL_HINTS[n]}`}
        >
          {n}
        </button>
      ))}
      <span className="emp-level-name">{LEVEL_NAMES[shown]}</span>
    </div>
  );
}

export default function ProfileClient({ me, skills, catalog, stats }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(me.name);
  const [title, setTitle] = useState(me.title === 'New team member' ? '' : me.title);
  const [detailsError, setDetailsError] = useState('');

  const [newSkill, setNewSkill] = useState('');
  const [newLevel, setNewLevel] = useState(3);
  const [skillError, setSkillError] = useState('');
  const [savedNote, setSavedNote] = useState('');

  const mine = new Set(skills.map((s) => s.skill));
  const remaining = catalog.filter((c) => !mine.has(c));

  function saveDetails() {
    setDetailsError('');
    startTransition(async () => {
      const res = await updateMyDetails({ name, title });
      if (!res.ok) return setDetailsError(res.error);
      setEditing(false);
      router.refresh();
    });
  }

  function runSkill(fn: () => Promise<{ ok: boolean; error?: string }>, note: string) {
    setSkillError('');
    setSavedNote('');
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) return setSkillError(res.error ?? 'Could not save.');
      setSavedNote(note);
      router.refresh();
    });
  }

  function addSkill() {
    if (!newSkill) return setSkillError('Choose a skill first.');
    const s = newSkill;
    runSkill(() => setMySkill(s, newLevel), `Added ${s}.`);
    setNewSkill('');
    setNewLevel(3);
  }

  return (
    <div className="emp-page">
      <header className="emp-page-head">
        <div>
          <h1 className="page-title">My profile</h1>
          <p className="page-sub">How you appear to your team, and the skills you’re matched on.</p>
        </div>
      </header>

      {/* ---------- Identity ---------- */}
      <section className="emp-card emp-profile">
        <div className="emp-avatar-lg" style={{ background: me.color }}>{initials(me.name)}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          {editing ? (
            <div className="emp-profile-form">
              <div className="field-group">
                <label className="field-label" htmlFor="pname">Name</label>
                <input id="pname" type="text" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="field-group">
                <label className="field-label" htmlFor="ptitle">Job title</label>
                <input id="ptitle" type="text" placeholder="e.g. Frontend Developer" value={title} onChange={(e) => setTitle(e.target.value)} />
              </div>
              {detailsError && <div className="field-hint" style={{ color: 'var(--rust)' }}>{detailsError}</div>}
              <div style={{ display: 'flex', gap: 8 }}>
                <button className="btn btn-primary btn-sm" onClick={saveDetails} disabled={isPending}>{isPending ? 'Saving…' : 'Save'}</button>
                <button className="btn btn-ghost btn-sm" onClick={() => { setEditing(false); setName(me.name); }}>Cancel</button>
              </div>
            </div>
          ) : (
            <>
              <div className="emp-profile-name">{me.name}</div>
              <div className="emp-profile-title">
                {me.title === 'New team member' ? <span style={{ color: 'var(--brass)' }}>Add your job title</span> : me.title}
              </div>
              <div className="emp-profile-facts">
                <span>{me.email}</span>
                <span>{me.capacity}h working week</span>
                <span>Joined {fmtLong(me.since)}</span>
              </div>
            </>
          )}
        </div>
        {!editing && <button className="btn btn-outline btn-sm" onClick={() => setEditing(true)}>Edit details</button>}
      </section>

      <section className="emp-stats">
        <div className="emp-stat"><div className="emp-stat-num" style={{ color: 'var(--teal)' }}>{stats.done}</div><div className="emp-stat-label">Tasks completed</div></div>
        <div className="emp-stat"><div className="emp-stat-num">{stats.hoursDone}h</div><div className="emp-stat-label">Work delivered</div></div>
        <div className="emp-stat"><div className="emp-stat-num">{stats.active}</div><div className="emp-stat-label">In your queue</div></div>
        <div className="emp-stat"><div className="emp-stat-num">{skills.length}</div><div className="emp-stat-label">Skills listed</div></div>
      </section>

      <div className="emp-profile-layout">
        {/* ---------- Skills ---------- */}
        <section className="emp-card">
          <div className="emp-card-head">
            <h3>My skills</h3>
            <span className="pill">{skills.length} listed</span>
          </div>
          <div className="emp-note">
            You rate yourself here. Aptus uses these levels to match you to tasks, so be honest: rating too high can land you work you aren’t ready for yet.
          </div>

          {skills.length === 0 && <div className="emp-empty small">No skills yet. Add your first one below.</div>}

          {skills.map((s) => (
            <div key={s.skill} className="emp-skill-row">
              <div className="emp-skill-name">{s.skill}</div>
              <LevelPicker
                value={s.level}
                disabled={isPending}
                onPick={(n) => n !== s.level && runSkill(() => setMySkill(s.skill, n), `${s.skill} set to ${LEVEL_NAMES[n]}.`)}
              />
              <button
                className="rm-btn"
                aria-label={`Remove ${s.skill}`}
                title="Remove skill"
                disabled={isPending}
                onClick={() => runSkill(() => removeMySkill(s.skill), `Removed ${s.skill}.`)}
              >
                ×
              </button>
            </div>
          ))}

          <div className="emp-skill-add">
            {remaining.length === 0 ? (
              <div className="field-hint" style={{ margin: 0 }}>
                {catalog.length === 0
                  ? 'Your manager hasn’t added any skills to the catalog yet.'
                  : 'You’ve added every skill in the catalog. Ask your manager if one is missing.'}
              </div>
            ) : (
              <>
                <select value={newSkill} onChange={(e) => setNewSkill(e.target.value)} aria-label="Skill to add">
                  <option value="">Add a skill…</option>
                  {remaining.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <select value={newLevel} onChange={(e) => setNewLevel(Number(e.target.value))} aria-label="Your level" style={{ maxWidth: 170 }}>
                  {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>L{n} · {LEVEL_NAMES[n]}</option>)}
                </select>
                <button className="btn btn-primary btn-sm" onClick={addSkill} disabled={isPending}>Add</button>
              </>
            )}
          </div>
          {(skillError || savedNote) && (
            <div className="field-hint" style={{ padding: '0 18px 14px', margin: 0, color: skillError ? 'var(--rust)' : 'var(--teal)' }}>
              {skillError || savedNote}
            </div>
          )}
        </section>

        {/* ---------- Level guide ---------- */}
        <section className="emp-card">
          <div className="emp-card-head"><h3>What the levels mean</h3></div>
          <div style={{ padding: '4px 18px 16px' }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="emp-guide-row">
                <span className="emp-guide-badge">L{n}</span>
                <span>
                  <strong>{LEVEL_NAMES[n]}</strong>
                  <span className="emp-row-meta">{LEVEL_HINTS[n]}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
