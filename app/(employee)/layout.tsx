import Sidebar from '../../components/Sidebar';
import { requireEmployee } from '@/lib/auth';
import './employee.css';

// The employee side: same shell as the manager side, with employee navigation.
// Managers are sent to /dashboard by requireEmployee().
export default async function EmployeeLayout({ children }: { children: React.ReactNode }) {
  const employee = await requireEmployee();

  return (
    <div className="app">
      <Sidebar name={employee.name} subtitle={employee.title} variant="employee" />
      <main className="main">
        <div className="content emp-content">{children}</div>
      </main>
    </div>
  );
}
