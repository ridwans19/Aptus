import { requireEmployee } from '@/lib/auth';
import { loadMyAbsences, loadMyTasks } from '@/lib/my-data';
import { todayIso } from '@/lib/employee-view';
import AvailabilityClient from './AvailabilityClient';

export default async function AvailabilityPage() {
  const me = await requireEmployee();
  const [absences, tasks] = await Promise.all([loadMyAbsences(me.id), loadMyTasks(me.id)]);
  return (
    <AvailabilityClient
      absences={absences}
      tasks={tasks.filter((t) => t.progress !== 'DONE').map((t) => ({ name: t.name, startDay: t.startDay, duration: t.duration }))}
      today={todayIso()}
    />
  );
}
