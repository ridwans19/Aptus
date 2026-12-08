// Small display helpers for the employee side. No database access here, so
// these work in both server and client components.

export type Progress = 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';

export type MyRequirement = {
  skill: string;
  level: number; // level the task needs
  mandatory: boolean;
  myLevel: number | null; // the employee's own self-reported level, if any
};

export type MyTask = {
  id: string;
  name: string;
  projectName: string | null;
  clientName: string | null;
  hours: number;
  deadline: string | null; // YYYY-MM-DD (task deadline, else project deadline)
  startDay: string | null; // YYYY-MM-DD, first scheduled day
  duration: number; // number of days it spans
  progress: Progress;
  progressPercent: number;
  requirements: MyRequirement[];
};

export const PROGRESS_LABEL: Record<Progress, string> = {
  NOT_STARTED: 'Not started',
  IN_PROGRESS: 'In progress',
  DONE: 'Done',
};

export const LEVEL_NAMES: Record<number, string> = {
  1: 'Beginner',
  2: 'Developing',
  3: 'Competent',
  4: 'Advanced',
  5: 'Expert',
};

export const LEVEL_HINTS: Record<number, string> = {
  1: 'Learning the basics, needs guidance',
  2: 'Can do simple work with some help',
  3: 'Works on their own on typical tasks',
  4: 'Handles hard problems, helps others',
  5: 'Go-to person, could teach it',
};

const DAY = 86400000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Treat YYYY-MM-DD as a calendar date (UTC midnight) so time zones never shift it.
export function isoToDate(iso: string) {
  return new Date(iso + 'T00:00:00.000Z');
}

export function dateToIso(d: Date) {
  return d.toISOString().slice(0, 10);
}

export function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDays(iso: string, n: number) {
  return dateToIso(new Date(isoToDate(iso).getTime() + n * DAY));
}

export function daysBetween(fromIso: string, toIso: string) {
  return Math.round((isoToDate(toIso).getTime() - isoToDate(fromIso).getTime()) / DAY);
}

export function weekdayOf(iso: string) {
  return isoToDate(iso).getUTCDay(); // 0 = Sunday
}

export function isWeekend(iso: string) {
  const d = weekdayOf(iso);
  return d === 0 || d === 6;
}

// Monday of the week containing `iso`.
export function mondayOfIso(iso: string) {
  const d = weekdayOf(iso);
  return addDays(iso, d === 0 ? -6 : 1 - d);
}

export function workWeek(iso: string) {
  const mon = mondayOfIso(iso);
  return [0, 1, 2, 3, 4].map((i) => addDays(mon, i));
}

// "Mon 14 Dec"
export function fmtDay(iso: string) {
  const d = isoToDate(iso);
  return `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

// "14 Dec 2026"
export function fmtLong(iso: string) {
  const d = isoToDate(iso);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function dowShort(iso: string) {
  return DOW[weekdayOf(iso)];
}

export function monthName(monthIndex: number) {
  return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][monthIndex];
}

// Every day a task covers, starting from its scheduled day.
export function taskDays(task: Pick<MyTask, 'startDay' | 'duration'>) {
  if (!task.startDay) return [];
  return Array.from({ length: Math.max(1, task.duration) }, (_, i) => addDays(task.startDay as string, i));
}

// When the task is scheduled, in words: "Mon 14 Dec" or "Mon 14 – Wed 16 Dec".
export function scheduleLabel(task: Pick<MyTask, 'startDay' | 'duration'>) {
  const days = taskDays(task);
  if (!days.length) return 'Not scheduled yet';
  if (days.length === 1) return fmtDay(days[0]);
  return `${fmtDay(days[0])} – ${fmtDay(days[days.length - 1])}`;
}

export type DeadlineTone = 'overdue' | 'soon' | 'ok' | 'none';

export function deadlineInfo(deadline: string | null, progress: Progress, today = todayIso()) {
  if (!deadline) return { tone: 'none' as DeadlineTone, text: 'No deadline' };
  if (progress === 'DONE') return { tone: 'ok' as DeadlineTone, text: `Due ${fmtLong(deadline)}` };
  const n = daysBetween(today, deadline);
  if (n < 0) return { tone: 'overdue' as DeadlineTone, text: `Overdue by ${-n} day${n === -1 ? '' : 's'}` };
  if (n === 0) return { tone: 'soon' as DeadlineTone, text: 'Due today' };
  if (n === 1) return { tone: 'soon' as DeadlineTone, text: 'Due tomorrow' };
  if (n <= 3) return { tone: 'soon' as DeadlineTone, text: `Due in ${n} days` };
  return { tone: 'ok' as DeadlineTone, text: `Due ${fmtLong(deadline)}` };
}

// Order open work by urgency: overdue first, then nearest deadline, then schedule.
export function byUrgency(a: MyTask, b: MyTask) {
  const ka = a.deadline ?? '9999-12-31';
  const kb = b.deadline ?? '9999-12-31';
  if (ka !== kb) return ka < kb ? -1 : 1;
  return (a.startDay ?? '9999') < (b.startDay ?? '9999') ? -1 : 1;
}

export function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export function firstName(name: string) {
  return name.trim().split(/\s+/)[0] || name;
}

export function initials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
}

// A stable colour per project, so the same project always looks the same.
const PROJECT_COLORS = ['#2F6F63', '#C98A3E', '#3E7C9B', '#8C6FB5', '#C1554B', '#4C8B4C', '#B5677D', '#5B6B8C'];
export function projectColor(name: string | null) {
  if (!name) return '#8A9199';
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return PROJECT_COLORS[h % PROJECT_COLORS.length];
}

export type TaskGroup = 'overdue' | 'week' | 'later' | 'nodate' | 'done';
export const GROUP_TITLES: Record<TaskGroup, string> = {
  overdue: 'Running late',
  week: 'This week',
  later: 'Coming up',
  nodate: 'Whenever you can',
  done: 'Finished',
};

// Which heading a task sits under on My tasks.
export function taskGroup(task: MyTask, today: string): TaskGroup {
  if (task.progress === 'DONE') return 'done';
  if (task.deadline && task.deadline < today) return 'overdue';
  const friday = addDays(mondayOfIso(today), 4);
  const soonest = [task.deadline, task.startDay].filter(Boolean).sort()[0] as string | undefined;
  if (!soonest) return 'nodate';
  return soonest <= friday ? 'week' : 'later';
}

export function shortMonth(iso: string) {
  return MONTHS[isoToDate(iso).getUTCMonth()];
}

export const REASONS = [
  { label: 'Annual leave', icon: '🌴' },
  { label: 'Sick leave', icon: '🤒' },
  { label: 'Training', icon: '📚' },
  { label: 'Personal', icon: '🏠' },
  { label: 'Public holiday', icon: '🎉' },
];
export function reasonIcon(note: string | null) {
  const n = (note ?? '').toLowerCase();
  const hit = REASONS.find((r) => n.startsWith(r.label.toLowerCase()) || n.includes(r.label.split(' ')[0].toLowerCase()));
  return hit ? hit.icon : '🗓️';
}

// Short text under a date on a ticket stub: "late", "today", "in 3 days"…
export function stubLabel(deadline: string | null, progress: Progress, today = todayIso()) {
  if (!deadline) return 'no deadline';
  if (progress === 'DONE') return 'done';
  const n = daysBetween(today, deadline);
  if (n < 0) return `${-n} day${n === -1 ? '' : 's'} late`;
  if (n === 0) return 'due today';
  if (n === 1) return 'tomorrow';
  return `in ${n} days`;
}
