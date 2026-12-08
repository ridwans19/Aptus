import { prisma } from '@/lib/prisma';
import type { MyTask, Progress } from '@/lib/employee-view';

// Everything the employee pages need about the signed-in person, read straight
// from the database. The id always comes from the verified session
// (requireEmployee), never from the browser.

export async function loadMySkills(employeeId: string) {
  const rows = await prisma.employeeSkill.findMany({
    where: { employeeId },
    include: { skill: true },
    orderBy: { skill: { name: 'asc' } },
  });
  return rows.map((r) => ({ skill: r.skill.name, level: r.level }));
}

export async function loadMyTasks(employeeId: string, mySkills?: { skill: string; level: number }[]): Promise<MyTask[]> {
  const skills = mySkills ?? (await loadMySkills(employeeId));
  const levelOf = new Map(skills.map((s) => [s.skill, s.level]));

  const rows = await prisma.task.findMany({
    where: { employeeId },
    include: { project: true, requirements: { include: { skill: true } } },
    orderBy: [{ scheduledDate: 'asc' }, { createdAt: 'asc' }],
  });

  return rows.map((t) => ({
    id: t.id,
    name: t.name,
    projectName: t.project?.name ?? null,
    clientName: t.project?.clientName ?? null,
    hours: t.estimatedHours,
    deadline: (t.deadline ?? t.project?.deadline)?.toISOString().slice(0, 10) ?? null,
    startDay: t.scheduledDate ? t.scheduledDate.toISOString().slice(0, 10) : null,
    duration: t.duration,
    progress: t.progress as Progress,
    progressPercent: t.progressPercent,
    requirements: t.requirements.map((r) => ({
      skill: r.skill.name,
      level: r.level,
      mandatory: r.mandatory,
      myLevel: levelOf.get(r.skill.name) ?? null,
    })),
  }));
}

export async function loadMyAbsences(employeeId: string) {
  const rows = await prisma.absence.findMany({ where: { employeeId }, orderBy: { date: 'asc' } });
  return rows.map((a) => ({ date: a.date.toISOString().slice(0, 10), note: a.note }));
}
