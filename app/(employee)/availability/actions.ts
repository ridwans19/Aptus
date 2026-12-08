'use server';

import { prisma } from '@/lib/prisma';
import { assertEmployee } from '@/lib/auth';
import { revalidatePath } from 'next/cache';
import { addDays, isWeekend, todayIso } from '@/lib/employee-view';

type Result = { ok: true; added: number } | { ok: false; error: string };

const ISO = /^\d{4}-\d{2}-\d{2}$/;

function refresh() {
  for (const p of ['/availability', '/my-week', '/schedule', '/team', '/dashboard']) revalidatePath(p);
}

// Marks one day, or a range of days, as unavailable for the signed-in employee.
// Weekends are skipped (nobody is scheduled on them). Saving a day that is
// already off just updates its reason.
export async function addMyDaysOff(input: { from: string; to?: string; note: string }): Promise<Result> {
  const me = await assertEmployee();
  const from = input.from;
  const to = input.to || input.from;
  const note = input.note.trim().slice(0, 120) || null;

  if (!ISO.test(from) || !ISO.test(to)) return { ok: false, error: 'Pick a valid date.' };
  if (to < from) return { ok: false, error: 'The end date is before the start date.' };
  if (from < todayIso()) return { ok: false, error: 'You can’t book days off in the past.' };

  const days: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (!isWeekend(d)) days.push(d);
    if (days.length > 45) return { ok: false, error: 'That’s a very long range. Please book at most 45 working days at once.' };
  }
  if (days.length === 0) return { ok: false, error: 'Those dates are all weekend days.' };

  await prisma.$transaction(
    days.map((d) =>
      prisma.absence.upsert({
        where: { employeeId_date: { employeeId: me.id, date: new Date(d + 'T00:00:00.000Z') } },
        update: { note },
        create: { employeeId: me.id, date: new Date(d + 'T00:00:00.000Z'), note },
      })
    )
  );

  refresh();
  return { ok: true, added: days.length };
}

export async function removeMyDayOff(date: string): Promise<{ ok: boolean; error?: string }> {
  const me = await assertEmployee();
  if (!ISO.test(date)) return { ok: false, error: 'Invalid date.' };
  await prisma.absence.deleteMany({ where: { employeeId: me.id, date: new Date(date + 'T00:00:00.000Z') } });
  refresh();
  return { ok: true };
}

// Removes several days off at once (used to cancel a whole block of leave).
export async function removeMyDaysOff(dates: string[]): Promise<{ ok: boolean; error?: string }> {
  const me = await assertEmployee();
  const valid = dates.filter((d) => ISO.test(d)).slice(0, 60);
  if (!valid.length) return { ok: false, error: 'Nothing to remove.' };
  await prisma.absence.deleteMany({
    where: { employeeId: me.id, date: { in: valid.map((d) => new Date(d + 'T00:00:00.000Z')) } },
  });
  refresh();
  return { ok: true };
}
