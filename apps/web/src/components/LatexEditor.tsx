'use client';

import CodeMirror, { EditorView } from '@uiw/react-codemirror';
import { StreamLanguage } from '@codemirror/language';
import { stex } from '@codemirror/legacy-modes/mode/stex';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';

const latex = StreamLanguage.define(stex);

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** 1-based line to scroll to / highlight. Change `jumpKey` to re-trigger. */
  jumpTo?: { line: number; endLine?: number; key: number };
}

const DARK_QUERY = '(prefers-color-scheme: dark)';

function useDarkMode() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia(DARK_QUERY);
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia(DARK_QUERY).matches,
    () => false,
  );
}

export default function LatexEditor({ value, onChange, jumpTo }: Props) {
  const viewRef = useRef<EditorView | null>(null);
  const dark = useDarkMode();
  const extensions = useMemo(() => [latex, EditorView.lineWrapping], []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view || !jumpTo) return;
    const clamp = (n: number) => Math.min(Math.max(n, 1), view.state.doc.lines);
    const line = view.state.doc.line(clamp(jumpTo.line));
    const last = view.state.doc.line(clamp(jumpTo.endLine ?? jumpTo.line));
    view.dispatch({
      selection: { anchor: line.from, head: last.to },
      effects: EditorView.scrollIntoView(line.from, { y: 'center' }),
    });
    view.focus();
  }, [jumpTo]);

  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      extensions={extensions}
      theme={dark ? 'dark' : 'light'}
      height="100%"
      className="h-full text-[13px]"
      onCreateEditor={(view) => {
        viewRef.current = view;
      }}
      basicSetup={{ foldGutter: false, highlightActiveLine: true }}
    />
  );
}
