import { useEffect, useRef, useState } from 'react';
import { Link2, Loader2, Menu, Moon, Search, Sun } from 'lucide-react';

interface TopBarProps {
  query: string;
  onQueryChange: (value: string) => void;
  onQuickAdd: (input: string) => void;
  quickAddBusy: boolean;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onOpenMenu: () => void;
}

export function TopBar({
  query,
  onQueryChange,
  onQuickAdd,
  quickAddBusy,
  theme,
  onToggleTheme,
  onOpenMenu,
}: TopBarProps) {
  const [quickAdd, setQuickAdd] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);
  const quickRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target?.isContentEditable;
      if (event.key === '/' && !typing) {
        event.preventDefault();
        searchRef.current?.focus();
      }
      if (event.key === 'n' && !typing && !event.metaKey && !event.ctrlKey) {
        event.preventDefault();
        quickRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center gap-2 border-b border-line bg-paper/90 px-3 backdrop-blur-md sm:px-5">
      <button
        className="btn btn-ghost p-2 lg:hidden"
        onClick={onOpenMenu}
        aria-label="Open navigation"
      >
        <Menu size={17} />
      </button>

      <div className="relative min-w-0 flex-[1.4] sm:max-w-xl">
        <Search
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
        />
        <input
          ref={searchRef}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search titles, authors, topics, quotes…"
          className="input h-9 pl-9 pr-12"
          aria-label="Global search"
        />
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-raised px-1.5 py-0.5 text-2xs text-faint sm:block">
          /
        </kbd>
      </div>

      <form
        className="relative hidden min-w-0 flex-1 items-center md:flex lg:max-w-sm"
        onSubmit={(event) => {
          event.preventDefault();
          if (!quickAdd.trim() || quickAddBusy) return;
          onQuickAdd(quickAdd.trim());
        }}
      >
        <Link2
          size={15}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint"
        />
        <input
          ref={quickRef}
          value={quickAdd}
          onChange={(event) => setQuickAdd(event.target.value)}
          placeholder="Paste paper URL or DOI…"
          className="input h-9 pl-9 pr-20"
          aria-label="Quick add paper by URL or DOI"
        />
        <button
          type="submit"
          disabled={!quickAdd.trim() || quickAddBusy}
          className="btn btn-primary btn-sm absolute right-1 top-1/2 h-7 -translate-y-1/2"
        >
          {quickAddBusy ? <Loader2 size={12} className="animate-spin" /> : null}
          Fetch
        </button>
      </form>

      <button
        className="btn btn-ghost ml-auto p-2"
        onClick={onToggleTheme}
        title="Toggle light / dark theme"
        aria-label="Toggle theme"
      >
        {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
      </button>
    </header>
  );
}
