'use client';

import { useRef, useState, useTransition, type CSSProperties } from 'react';
import { useRouter } from 'next/navigation';
import { removeMySkill, setMySkill, updateMyAvatar, updateMyDetails } from './actions';
import { LEVEL_HINTS, LEVEL_NAMES, fmtLong, initials } from '@/lib/employee-view';

type Props = {
  me: { name: string; email: string; title: string; color: string; capacity: number; since: string; avatarUrl: string | null };
  skills: { skill: string; level: number }[];
  catalog: string[];
  stats: { done: number; hoursDone: number; active: number };
};

// Crop the picked image to a centred square and shrink it to 320x320 JPEG,
// so the upload is small (roughly 20-40 KB) whatever the original size.
async function toAvatarDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('unreadable'));
      el.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 320;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas');
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, 320, 320);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Spider chart of the employee's self-rated skills.
function Radar({ skills }: { skills: { skill: string; level: number }[] }) {
  const size = 320;
  const c = size / 2;
  const R = 108;
  const n = skills.length;
  const point = (i: number, r: number) => {
    const a = (-90 + (i * 360) / n) * (Math.PI / 180);
    return [c + r * Math.cos(a), c + r * Math.sin(a)] as const;
  };
  const ring = (lvl: number) => skills.map((_, i) => point(i, (R * lvl) / 5).join(',')).join(' ');
  const shape = skills.map((s, i) => point(i, (R * s.level) / 5).join(',')).join(' ');

  return (
    <svg className="dp-radar" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Chart of your skill levels">
      <defs>
        <radialGradient id="radarFill" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#C98A3E" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#2F6F63" stopOpacity="0.35" />
        </radialGradient>
      </defs>
      {[1, 2, 3, 4, 5].map((l) => (
        <polygon key={l} points={ring(l)} className={`dp-radar-ring ${l === 5 ? 'outer' : ''}`} />
      ))}
      {skills.map((_, i) => {
        const [x, y] = point(i, R);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} className="dp-radar-spoke" />;
      })}
      <polygon points={shape} fill="url(#radarFill)" className="dp-radar-shape" />
      {skills.map((s, i) => {
        const [x, y] = point(i, (R * s.level) / 5);
        return <circle key={s.skill} cx={x} cy={y} r="4.5" className="dp-radar-dot" />;
      })}
      {skills.map((s, i) => {
        const [x, y] = point(i, R + 24);
        const anchor = Math.abs(x - c) < 8 ? 'middle' : x > c ? 'start' : 'end';
        return (
          <text key={s.skill} x={x} y={y} textAnchor={anchor} dominantBaseline="middle" className="dp-radar-label">
            {s.skill}
            <tspan className="dp-radar-lvl"> L{s.level}</tspan>
          </text>
        );
      })}
    </svg>
  );
}

function LevelPicker({ value, onPick, disabled }: { value: number; onPick: (n: number) => void; disabled?: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value;
  return (
    <div className="dp-picker" onMouseLeave={() => setHover(null)} style={{ '--lvl': shown } as CSSProperties}>
      <span className="dp-picker-track"><span className="dp-picker-fill" /></span>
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
        />
      ))}
      <span className="dp-picker-name">{LEVEL_NAMES[shown]}</span>
    </div>
  );
}

export default function ProfileClient({ me, skills, catalog, stats }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  const [avatar, setAvatar] = useState<string | null>(me.avatarUrl);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState('');

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(me.name);
  const [title, setTitle] = useState(me.title === 'New team member' ? '' : me.title);
  const [detailsError, setDetailsError] = useState('');

  const [newSkill, setNewSkill] = useState('');
  const [newLevel, setNewLevel] = useState(3);
  const [skillMsg, setSkillMsg] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const mine = new Set(skills.map((s) => s.skill));
  const remaining = catalog.filter((c) => !mine.has(c));
  const sorted = [...skills].sort((a, b) => b.level - a.level || a.skill.localeCompare(b.skill));
  const strongest = sorted[0];

  async function onFile(file: File | undefined) {
    if (!file) return;
    setAvatarError('');
    if (!file.type.startsWith('image/')) return setAvatarError('Please choose an image file.');
    if (file.size > 15 * 1024 * 1024) return setAvatarError('That image is over 15 MB. Try a smaller one.');
    setAvatarBusy(true);
    try {
      const dataUrl = await toAvatarDataUrl(file);
      const before = avatar;
      setAvatar(dataUrl); // show it straight away
      const res = await updateMyAvatar(dataUrl);
      if (!res.ok) {
        setAvatar(before);
        setAvatarError(res.error);
      } else router.refresh();
    } catch {
      setAvatarError('We couldn’t read that image. Try a JPG or PNG.');
    } finally {
      setAvatarBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function removeAvatar() {
    const before = avatar;
    setAvatar(null);
    startTransition(async () => {
      const res = await updateMyAvatar(null);
      if (!res.ok) {
        setAvatar(before);
        setAvatarError(res.error);
      } else router.refresh();
    });
  }

  function saveDetails() {
    setDetailsError('');
    startTransition(async () => {
      const res = await updateMyDetails({ name, title });
      if (!res.ok) {
        setDetailsError(res.error);
        return;
      }
      setEditing(false);
      router.refresh();
    });
  }

  function runSkill(fn: () => Promise<{ ok: boolean; error?: string }>, okText: string) {
    setSkillMsg(null);
    startTransition(async () => {
      const res = await fn();
      if (!res.ok) {
        setSkillMsg({ tone: 'err', text: res.error ?? 'Could not save.' });
        return;
      }
      setSkillMsg({ tone: 'ok', text: okText });
      router.refresh();
    });
  }

  function addSkill() {
    if (!newSkill) {
      setSkillMsg({ tone: 'err', text: 'Choose a skill first.' });
      return;
    }
    const s = newSkill;
    runSkill(() => setMySkill(s, newLevel), `${s} added. Nice!`);
    setNewSkill('');
    setNewLevel(3);
  }

  return (
    <div className="dp">
      {/* ================= Cover + identity ================= */}
      <section className="dp-top">
        <div className="dp-cover" style={{ '--me': me.color } as CSSProperties} aria-hidden="true">
          <span className="dp-cover-word">{me.title === 'New team member' ? 'Hello' : me.title}</span>
        </div>

        <div className="dp-id">
          <div className={`dp-avatar ${avatarBusy ? 'is-busy' : ''}`} style={{ '--me': me.color } as CSSProperties}>
            <button type="button" className="dp-avatar-btn" onClick={() => fileRef.current?.click()} disabled={avatarBusy} aria-label="Upload a profile photo">
              {avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatar} alt={`${me.name}’s profile photo`} />
              ) : (
                <span className="dp-avatar-initials">{initials(me.name)}</span>
              )}
              <span className="dp-avatar-overlay">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                  <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h2l1.5-2h6l1.5 2h2A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9z" />
                  <circle cx="12" cy="13" r="3.5" />
                </svg>
                {avatarBusy ? 'Uploading…' : avatar ? 'Change' : 'Add photo'}
              </span>
            </button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
          </div>

          <div className="dp-id-text">
            {editing ? (
              <div className="dp-form">
                <label>
                  <span>Name</span>
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <label>
                  <span>Job title</span>
                  <input type="text" placeholder="e.g. Frontend Developer" value={title} onChange={(e) => setTitle(e.target.value)} />
                </label>
                {detailsError && <p className="dp-err">{detailsError}</p>}
                <div className="dp-form-actions">
                  <button className="dw-btn dw-btn-dark dw-btn-sm" onClick={saveDetails} disabled={isPending}>
                    {isPending ? 'Saving…' : 'Save changes'}
                  </button>
                  <button
                    className="dw-btn dw-btn-ghost dw-btn-sm"
                    onClick={() => {
                      setEditing(false);
                      setName(me.name);
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h1 className="dp-name">{me.name}</h1>
                <div className="dp-title">
                  {me.title === 'New team member' ? (
                    <button className="dp-link" onClick={() => setEditing(true)}>+ Add your job title</button>
                  ) : (
                    me.title
                  )}
                </div>
                <div className="dp-facts">
                  <span>✉️ {me.email}</span>
                  <span>⏱ {me.capacity}h working week</span>
                  <span>🗓️ Joined {fmtLong(me.since)}</span>
                </div>
              </>
            )}
            {avatarError && <p className="dp-err">{avatarError}</p>}
          </div>

          {!editing && (
            <div className="dp-id-actions">
              <button className="dw-btn dw-btn-soft dw-btn-sm" onClick={() => setEditing(true)}>✎ Edit details</button>
              {avatar && (
                <button className="dw-btn dw-btn-ghost dw-btn-sm" onClick={removeAvatar} disabled={isPending}>
                  Remove photo
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* ================= Numbers ================= */}
      <section className="dp-numbers">
        <div><strong>{stats.done}</strong><span>task{stats.done === 1 ? '' : 's'} completed</span></div>
        <div><strong>{stats.hoursDone}<small>h</small></strong><span>of work delivered</span></div>
        <div><strong>{stats.active}</strong><span>in your queue</span></div>
        <div><strong>{skills.length}</strong><span>skill{skills.length === 1 ? '' : 's'} on your profile</span></div>
      </section>

      {/* ================= Skills ================= */}
      <section className="dp-skills">
        <div className="dp-skills-visual">
          <h2 className="dw-h2">Your <em>skill shape</em></h2>
          <p className="dp-hint">
            {skills.length === 0
              ? 'Add a few skills and your shape will appear here.'
              : strongest
                ? `Strongest at ${strongest.skill}. This is how Aptus sees you when it matches tasks.`
                : ''}
          </p>
          {skills.length >= 3 ? (
            <div className="dp-radar-wrap"><Radar skills={sorted.slice(0, 8)} /></div>
          ) : (
            <div className="dp-radar-empty">
              <span>✦</span>
              {skills.length === 0 ? 'Nothing to draw yet' : `Add ${3 - skills.length} more to see your chart`}
            </div>
          )}
        </div>

        <div className="dp-skills-list">
          <p className="dp-note">
            <b>You rate yourself.</b> Aptus uses these levels to match you to tasks, so be honest. Rating too high can land you work you
            aren’t ready for yet.
          </p>

          {sorted.map((s) => (
            <div key={s.skill} className="dp-skill">
              <span className="dp-skill-name">{s.skill}</span>
              <LevelPicker
                value={s.level}
                disabled={isPending}
                onPick={(lvl) => lvl !== s.level && runSkill(() => setMySkill(s.skill, lvl), `${s.skill} set to ${LEVEL_NAMES[lvl]}.`)}
              />
              <button
                className="dp-skill-x"
                aria-label={`Remove ${s.skill}`}
                title="Remove"
                disabled={isPending}
                onClick={() => runSkill(() => removeMySkill(s.skill), `${s.skill} removed.`)}
              >
                ×
              </button>
            </div>
          ))}

          {remaining.length === 0 ? (
            <p className="dp-hint" style={{ marginTop: 16 }}>
              {catalog.length === 0
                ? 'Your manager hasn’t added any skills to the catalog yet.'
                : 'You’ve added every skill in the catalog. Ask your manager if one is missing.'}
            </p>
          ) : (
            <div className="dp-add">
              <span className="dp-add-plus">+</span>
              <select value={newSkill} onChange={(e) => setNewSkill(e.target.value)} aria-label="Skill to add">
                <option value="">Add a skill…</option>
                {remaining.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select value={newLevel} onChange={(e) => setNewLevel(Number(e.target.value))} aria-label="Your level">
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>L{n} · {LEVEL_NAMES[n]}</option>
                ))}
              </select>
              <button className="dw-btn dw-btn-dark dw-btn-sm" onClick={addSkill} disabled={isPending}>Add</button>
            </div>
          )}
          {skillMsg && <p className={`dp-msg ${skillMsg.tone}`}>{skillMsg.text}</p>}
        </div>
      </section>

      {/* ================= Level scale ================= */}
      <section className="dp-scale">
        <h2 className="dw-h2">What the levels mean</h2>
        <ol>
          {[1, 2, 3, 4, 5].map((n) => (
            <li key={n}>
              <b>{n}</b>
              <strong>{LEVEL_NAMES[n]}</strong>
              <span>{LEVEL_HINTS[n]}</span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
