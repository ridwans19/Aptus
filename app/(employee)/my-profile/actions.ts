'use server';

import { prisma } from '@/lib/prisma';
import { assertEmployee } from '@/lib/auth';
import { revalidatePath } from 'next/cache';

type Result = { ok: true } | { ok: false; error: string };

function refresh() {
  for (const p of ['/my-profile', '/my-week', '/my-tasks', '/team', '/dashboard', '/projects', '/schedule']) revalidatePath(p);
}

// Employees may change how their own name and job title appear.
export async function updateMyDetails(input: { name: string; title: string }): Promise<Result> {
  const me = await assertEmployee();
  const name = input.name.trim().slice(0, 80);
  const title = input.title.trim().slice(0, 80);
  if (!name) return { ok: false, error: 'Your name can’t be empty.' };
  if (!title) return { ok: false, error: 'Your job title can’t be empty.' };
  await prisma.employee.update({ where: { id: me.id }, data: { name, title } });
  refresh();
  return { ok: true };
}

// Self-reported skills: the employee rates themselves from 1 to 5 on skills
// from the company catalog (the manager owns the catalog itself).
export async function setMySkill(skillName: string, level: number): Promise<Result> {
  const me = await assertEmployee();
  const lvl = Math.round(Number(level));
  if (!Number.isFinite(lvl) || lvl < 1 || lvl > 5) return { ok: false, error: 'Level must be between 1 and 5.' };

  const skill = await prisma.skill.findUnique({ where: { name: skillName } });
  if (!skill) return { ok: false, error: `"${skillName}" is no longer in the skill catalog.` };

  await prisma.employeeSkill.upsert({
    where: { employeeId_skillId: { employeeId: me.id, skillId: skill.id } },
    update: { level: lvl },
    create: { employeeId: me.id, skillId: skill.id, level: lvl },
  });
  refresh();
  return { ok: true };
}

export async function removeMySkill(skillName: string): Promise<Result> {
  const me = await assertEmployee();
  const skill = await prisma.skill.findUnique({ where: { name: skillName } });
  if (skill) await prisma.employeeSkill.deleteMany({ where: { employeeId: me.id, skillId: skill.id } });
  refresh();
  return { ok: true };
}

// Profile photo. The browser crops and shrinks the image to a 320x320 JPEG
// first, so what arrives here is a small data URL (or null to remove it).
const MAX_AVATAR_CHARS = 400_000; // about 300 KB, far above a 320px JPEG
export async function updateMyAvatar(dataUrl: string | null): Promise<Result> {
  const me = await assertEmployee();
  if (dataUrl !== null) {
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(dataUrl)) {
      return { ok: false, error: 'That file is not a supported image.' };
    }
    if (dataUrl.length > MAX_AVATAR_CHARS) return { ok: false, error: 'That image is too large.' };
  }
  await prisma.employee.update({ where: { id: me.id }, data: { avatarUrl: dataUrl } });
  refresh();
  return { ok: true };
}
