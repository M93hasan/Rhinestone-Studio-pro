import type { LucideIcon } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';
export function ToolButton({
  icon: Icon,
  label,
  shortcut,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; shortcut?: string }) {
  return (
    <button type="button" title={shortcut ? label + ' (' + shortcut + ')' : label} aria-label={label} {...props}>
      <Icon aria-hidden="true" />
    </button>
  );
}
