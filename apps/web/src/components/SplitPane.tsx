'use client';

import { useCallback, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { cx } from './ui';

const WIDE_QUERY = '(min-width: 1024px)'; // Tailwind `lg`

function useIsWide() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(WIDE_QUERY);
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true,
  );
}

const MIN = 0.12;
const MAX = 0.88;
const DEFAULT = 0.5;
const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v));

/** Split ratios live in localStorage; this event tells subscribers a value changed. */
const EVENT = 'split-pane-change';
const memory = new Map<string, number>(); // fallback when storage is unavailable

function readStored(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    if (raw !== null) {
      const v = Number(raw);
      if (v > 0 && v < 1) return clamp(v);
    }
  } catch {}
  return memory.get(key) ?? DEFAULT;
}

function writeStored(key: string, v: number) {
  memory.set(key, v);
  try {
    localStorage.setItem(key, String(v));
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}

function useStoredRatio(key: string): number {
  return useSyncExternalStore(
    (cb) => {
      window.addEventListener(EVENT, cb);
      return () => window.removeEventListener(EVENT, cb);
    },
    () => readStored(key),
    () => DEFAULT,
  );
}

interface Props {
  first: ReactNode;
  second: ReactNode;
  /** localStorage key prefix; each orientation remembers its own size. */
  storageKey: string;
  firstClassName?: string;
  secondClassName?: string;
}

/**
 * Two panes with a draggable divider: side by side on wide screens, stacked on narrow ones.
 * Drag to resize, double-click the divider to toggle between maximised and even split,
 * or use the arrow keys / Home / End when it has focus.
 */
export default function SplitPane({ first, second, storageKey, firstClassName, secondClassName }: Props) {
  const wide = useIsWide();
  const key = `${storageKey}:${wide ? 'h' : 'v'}`;
  const containerRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);
  const ratio = useStoredRatio(key);
  const update = useCallback((v: number) => writeStored(key, clamp(v)), [key]);

  const ratioFromPointer = (e: React.PointerEvent) => {
    const rect = containerRef.current!.getBoundingClientRect();
    return wide ? (e.clientX - rect.left) / rect.width : (e.clientY - rect.top) / rect.height;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.03;
    const back = wide ? 'ArrowLeft' : 'ArrowUp';
    const fwd = wide ? 'ArrowRight' : 'ArrowDown';
    if (e.key === back) update(ratio - step);
    else if (e.key === fwd) update(ratio + step);
    else if (e.key === 'Home') update(MIN);
    else if (e.key === 'End') update(MAX);
    else return;
    e.preventDefault();
  };

  // double-click: even split -> maximise the second pane -> maximise the first -> even split
  const onDoubleClick = () => {
    if (Math.abs(ratio - DEFAULT) < 0.02) update(MIN);
    else if (ratio <= MIN + 0.01) update(MAX);
    else update(DEFAULT);
  };

  return (
    <div ref={containerRef} className={cx('flex min-h-0 flex-1', wide ? 'flex-row' : 'flex-col', dragging && 'select-none')}>
      <div className={cx('min-h-0 min-w-0 overflow-hidden', firstClassName)} style={{ flex: `0 0 ${ratio * 100}%` }}>
        {first}
      </div>

      <div
        role="separator"
        aria-orientation={wide ? 'vertical' : 'horizontal'}
        aria-valuemin={Math.round(MIN * 100)}
        aria-valuemax={Math.round(MAX * 100)}
        aria-valuenow={Math.round(ratio * 100)}
        aria-label="Redimensionar editor e painéis"
        title="Arraste para redimensionar · duplo clique para maximizar/restaurar"
        tabIndex={0}
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
        }}
        onPointerMove={(e) => dragging && update(ratioFromPointer(e))}
        onPointerUp={(e) => {
          e.currentTarget.releasePointerCapture(e.pointerId);
          setDragging(false);
        }}
        onDoubleClick={onDoubleClick}
        onKeyDown={onKeyDown}
        className={cx(
          'group relative z-10 flex shrink-0 touch-none items-center justify-center bg-line outline-none transition-colors',
          'hover:bg-accent/60 focus-visible:bg-accent',
          dragging && 'bg-accent',
          wide ? 'w-1.5 cursor-col-resize' : 'h-1.5 cursor-row-resize',
        )}
      >
        {/* larger invisible hit area */}
        <span className={cx('absolute', wide ? '-inset-x-1.5 inset-y-0' : '-inset-y-1.5 inset-x-0')} />
        {/* grip */}
        <span
          className={cx(
            'rounded-full bg-subtle/70 transition-colors group-hover:bg-white',
            dragging && 'bg-white',
            wide ? 'h-8 w-0.5' : 'h-0.5 w-8',
          )}
        />
      </div>

      <div className={cx('min-h-0 min-w-0 flex-1', secondClassName)}>{second}</div>

      {/* while dragging, keep iframes (PDF preview) from swallowing pointer events */}
      {dragging && <div className={cx('fixed inset-0 z-50', wide ? 'cursor-col-resize' : 'cursor-row-resize')} />}
    </div>
  );
}
