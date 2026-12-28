import { useEffect, useRef, useState, type ReactNode } from 'react';

interface MenuProps {
  label: ReactNode;
  /** Nazwa dla czytników ekranu i podpowiedź, gdy przycisk ma samą ikonę. */
  title: string;
  buttonClass?: string;
  /** Nie zamykaj po wyborze pozycji — dla list przełączników. */
  keepOpen?: boolean;
  children: ReactNode;
}

export function Menu({ label, title, buttonClass = 'btn', keepOpen = false, children }: MenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div className="menu" ref={ref}>
      <button
        type="button"
        className={buttonClass}
        title={title}
        aria-label={title}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
      </button>
      {open && (
        <div className="menu-list" onClick={() => !keepOpen && setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

interface MenuItemProps {
  icon?: ReactNode;
  hint?: string;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}

export function MenuItem({ icon, hint, danger, onClick, children }: MenuItemProps) {
  return (
    <button type="button" className={`menu-item${danger ? ' danger' : ''}`} onClick={onClick}>
      {icon}
      <span>{children}</span>
      {hint && <kbd>{hint}</kbd>}
    </button>
  );
}
