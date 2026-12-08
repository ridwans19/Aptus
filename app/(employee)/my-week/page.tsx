import { requireEmployee } from '@/lib/auth';
import { loadMyAbsences, loadMySkills, loadMyTasks } from '@/lib/my-data';
import { todayIso } from '@/lib/employee-view';
import MyWeekClient from './MyWeekClient';

// Employee home: a friendly overview of this week.
export default async function MyWeekPage() {
  const me = await requireEmployee();
  const skills = await loadMySkills(me.id);
  const [tasks, absences] = await Promise.all([loadMyTasks(me.id, skills), loadMyAbsences(me.id)]);

  return (
    <MyWeekClient
      me={{ name: me.name, title: me.title, capacity: me.capacityHours }}
      tasks={tasks}
      absences={absences}
      skills={skills}
      today={todayIso()}
    />
  );
}
