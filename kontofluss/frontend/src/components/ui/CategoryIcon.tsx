import { CATEGORIES } from '../../lib/categories';
import type { CategoryId } from '../../lib/types';

/** Kategorie als kleine farbige Kachel mit Symbol */
export function CategoryIcon({ id, size = 36, className = '' }: { id: CategoryId; size?: number; className?: string }) {
  const c = CATEGORIES[id];
  const Icon = c.icon;
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-[30%] ${className}`}
      style={{ width: size, height: size, background: `color-mix(in oklab, ${c.color} 18%, transparent)`, color: c.color }}
      aria-hidden="true"
    >
      <Icon size={size * 0.5} strokeWidth={2.1} />
    </span>
  );
}

/** Farbpunkt + Name, z. B. in Listen */
export function CategoryDot({ id, className = '' }: { id: CategoryId; className?: string }) {
  return (
    <span
      className={`inline-block size-2 shrink-0 rounded-full ${className}`}
      style={{ background: CATEGORIES[id].color }}
      aria-hidden="true"
    />
  );
}
