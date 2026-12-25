import { useEffect, useId, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  maxWidthClass?: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * Accessible dark editorial dialog with Escape-key dismissal, backdrop click,
 * body scroll lock, and subtle entrance animation.
 */
export function ModalDialog({
  title,
  subtitle,
  icon,
  maxWidthClass = 'max-w-md',
  onClose,
  children,
}: ModalDialogProps) {
  const titleId = useId();

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className={`surface-modal animate-modal-in flex max-h-[90vh] w-full ${maxWidthClass} flex-col rounded-2xl border border-white/10 shadow-2xl shadow-black/60`}
      >
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-white/[0.07] px-6 py-4">
          <div className="space-y-0.5">
            <h2
              id={titleId}
              className="inline-flex items-center gap-2 text-base font-semibold tracking-tight text-zinc-50"
            >
              {icon}
              {title}
            </h2>
            {subtitle && <p className="text-xs text-zinc-400">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1.5 text-zinc-400 transition hover:bg-white/[0.08] hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 pt-5 pb-7">{children}</div>
      </div>
    </div>
  );
}
