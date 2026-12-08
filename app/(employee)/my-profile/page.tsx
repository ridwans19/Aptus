import { requireEmployee } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { loadMySkills, loadMyTasks } from '@/lib/my-data';
import ProfileClient from './ProfileClient';

export default async function MyProfilePage() {
  const me = await requireEmployee();
  const skills = await loadMySkills(me.id);
  const [tasks, catalog] = await Promise.all([
    loadMyTasks(me.id, skills),
    prisma.skill.findMany({ orderBy: { name: 'asc' }, select: { name: true } }),
  ]);
  const done = tasks.filter((t) => t.progress === 'DONE');

  return (
    <ProfileClient
      me={{
        name: me.name,
        email: me.email,
        title: me.title,
        color: me.color,
        capacity: me.capacityHours,
        since: me.createdAt.toISOString().slice(0, 10),
        avatarUrl: me.avatarUrl,
      }}
      skills={skills}
      catalog={catalog.map((c) => c.name)}
      stats={{
        done: done.length,
        hoursDone: done.reduce((s, t) => s + t.hours, 0),
        active: tasks.length - done.length,
      }}
    />
  );
}
