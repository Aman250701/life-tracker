import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';

interface ConfirmDeleteButtonProps {
  onConfirm: () => void | Promise<void>;
  label?: string;
  compact?: boolean;
  disabled?: boolean;
  ariaLabel?: string;
}

/**
 * Two-tap inline delete guard preventing accidental destructive clicks without
 * ugly native browser confirm() dialogs.
 */
export function ConfirmDeleteButton({
  onConfirm,
  label = 'Delete',
  compact = false,
  disabled = false,
  ariaLabel = 'Delete item',
}: ConfirmDeleteButtonProps) {
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const timer = window.setTimeout(() => setArmed(false), 3000);
    return () => window.clearTimeout(timer);
  }, [armed]);

  if (compact) {
    return (
      <button
        type="button"
        disabled={disabled}
        aria-label={armed ? 'Click again to confirm delete' : ariaLabel}
        onClick={() => {
          if (armed) {
            setArmed(false);
            void onConfirm();
          } else {
            setArmed(true);
          }
        }}
        className={
          armed
            ? 'inline-flex items-center gap-1 rounded-md border border-rose-400/50 bg-rose-500/20 px-2 py-1 text-[11px] font-medium text-rose-200 transition'
            : 'rounded-md p-1.5 text-zinc-500 transition hover:bg-rose-500/10 hover:text-rose-300'
        }
      >
        <Trash2 className="h-3.5 w-3.5" />
        {armed && <span>Confirm</span>}
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => {
        if (armed) {
          setArmed(false);
          void onConfirm();
        } else {
          setArmed(true);
        }
      }}
      className={
        armed
          ? 'inline-flex items-center gap-1.5 rounded-lg border border-rose-400/60 bg-rose-500/25 px-3 py-1.5 text-xs font-semibold text-rose-100 transition'
          : 'btn-danger'
      }
    >
      <Trash2 className="h-3.5 w-3.5" />
      {armed ? 'Click to confirm' : label}
    </button>
  );
}
