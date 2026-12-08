import { requireEmployee } from '@/lib/auth';
import { loadMyTasks } from '@/lib/my-data';
import { todayIso } from '@/lib/employee-view';
import MyTasksClient from './MyTasksClient';

export default async function MyTasksPage() {
  const me = await requireEmployee();
  const tasks = await loadMyTasks(me.id);
  return <MyTasksClient tasks={tasks} today={todayIso()} />;
}
