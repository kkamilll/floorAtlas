import { Search, X } from 'lucide-react';
import { useState, type ReactNode } from 'react';

interface SearchResult {
  id: string;
  title: string;
  subtitle: string;
  badge?: string;
  icon?: ReactNode;
}

interface SearchBoxProps {
  query: string;
  onQueryChange: (query: string) => void;
  /** `null` oznacza trwające wyszukiwanie. */
  results: SearchResult[] | null;
  minLength?: number;
  onSelect: (id: string) => void;
}

export function SearchBox({ query, onQueryChange, results, minLength = 1, onSelect }: SearchBoxProps) {
  const [focused, setFocused] = useState(false);
  const [active, setActive] = useState(0);
  const open = focused && query.trim().length >= minLength;

  const select = (id: string) => {
    onQueryChange('');
    onSelect(id);
  };

  return (
    <div className="search">
      <Search size={16} className="search-icon" />
      <input
        type="text"
        role="searchbox"
        aria-label="Szukaj sprzętu"
        placeholder="Szukaj: pracownik, stanowisko, IP, S/N"
        value={query}
        onChange={(e) => {
          onQueryChange(e.target.value);
          setActive(0);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          const count = results?.length ?? 0;
          if (e.key === 'Escape') e.currentTarget.blur();
          else if (e.key === 'ArrowDown' && count) setActive((i) => (i + 1) % count);
          else if (e.key === 'ArrowUp' && count) setActive((i) => (i - 1 + count) % count);
          else if (e.key === 'Enter' && open && results?.[active]) {
            select(results[active].id);
            e.currentTarget.blur();
          } else return;
          e.preventDefault();
        }}
      />
      {query && (
        <button type="button" className="search-clear" onClick={() => onQueryChange('')} aria-label="Wyczyść">
          <X size={14} />
        </button>
      )}
      {open && (
        // mousedown nie może zabrać fokusu polu, bo lista zniknęłaby przed kliknięciem
        <div className="search-results" onMouseDown={(e) => e.preventDefault()}>
          {results === null && <div className="search-empty">Szukanie…</div>}
          {results?.length === 0 && <div className="search-empty">Brak wyników</div>}
          {results?.map((r, i) => (
            <button
              type="button"
              key={r.id}
              className={`search-result${i === active ? ' active' : ''}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => select(r.id)}
            >
              {r.icon}
              <span className="search-result-text">
                <strong>{r.title}</strong>
                <small>{r.subtitle}</small>
              </span>
              {r.badge && <code>{r.badge}</code>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
