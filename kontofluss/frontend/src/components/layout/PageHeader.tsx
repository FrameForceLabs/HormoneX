import { Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** Großer Seitentitel wie bei iOS, rechts optionale Aktionen */
export function PageHeader({
  title,
  subtitle,
  actions,
  hideSettings
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  hideSettings?: boolean;
}) {
  return (
    <header className="flex items-end justify-between gap-3 pt-4 pb-4 lg:pt-8">
      <div className="min-w-0">
        {subtitle && <p className="text-sm font-medium text-muted">{subtitle}</p>}
        <h1 className="text-[1.85rem] leading-tight font-bold tracking-tight">{title}</h1>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {actions}
        {!hideSettings && <SettingsButton />}
      </div>
    </header>
  );
}

export function SettingsButton() {
  return (
    <Link
      to="/einstellungen"
      aria-label="Einstellungen"
      className="glass grid size-10 place-items-center rounded-full text-muted transition-colors hover:text-fg lg:hidden"
    >
      <Settings size={19} />
    </Link>
  );
}

/** Abschnittsüberschrift innerhalb einer Seite */
export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between px-1">
      <h2 className="text-[15px] font-semibold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}
