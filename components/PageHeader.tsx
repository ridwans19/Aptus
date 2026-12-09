import type { ReactNode } from 'react';

// Big serif page title shared by every page: "Your <em>team</em>", with an
// optional small line above, a sentence below and buttons on the right.
export default function PageHeader({
  kicker,
  title,
  accent,
  sub,
  children,
}: {
  kicker?: ReactNode;
  title: string;
  accent?: string;
  sub?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="ph">
      <div className="ph-text">
        {kicker && <div className="ph-kicker">{kicker}</div>}
        <h1 className="ph-title">
          {title}
          {accent && <> <em>{accent}</em></>}
        </h1>
        {sub && <p className="ph-sub">{sub}</p>}
      </div>
      {children && <div className="ph-actions">{children}</div>}
    </header>
  );
}
