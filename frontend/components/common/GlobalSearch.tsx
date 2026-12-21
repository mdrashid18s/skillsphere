"use client";

import { Fragment, useEffect, useId, useMemo, useRef, useState, type FormEvent } from "react";
import { useRouter } from "@/hooks/useNavRouter";
import { ArrowRight, Clock, Loader2, Search, X, type LucideIcon } from "lucide-react";
import {
  filterPageEntries,
  iconForSearchGroup,
  searchPlaceholderFor,
  suggestedSearchEntries,
} from "@/config/searchConfig";
import { useAuth } from "@/contexts/AuthContext";
import { useHeaderSearchBox } from "@/contexts/PageSearchContext";
import { useSite } from "@/contexts/SiteContext";
import { http } from "@/services/http";
import { cn } from "@/utils/cn";
import { DEMO_MODE } from "@/utils/config";

interface ApiSearchItem {
  group: string;
  title: string;
  subtitle: string;
  badge?: string;
  url: string;
}

interface SearchResultItem extends ApiSearchItem {
  id: string;
  icon: LucideIcon;
}

const MAX_RECENT = 5;
const recentKey = (userId: string) => `ss_recent_search_${userId}`;

function readRecent(userId?: string): string[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(recentKey(userId));
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string" && x.trim().length >= 2).slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

function saveRecent(userId: string | undefined, q: string): string[] {
  const clean = q.trim();
  if (!userId || clean.length < 2) return readRecent(userId);
  const next = [clean, ...readRecent(userId).filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, MAX_RECENT);
  try {
    localStorage.setItem(recentKey(userId), JSON.stringify(next));
  } catch {
    /* ignore storage quota or private mode */
  }
  return next;
}

function HighlightMatch({ text, query }: { text: string; query: string }) {
  const tokens = Array.from(new Set(query.trim().toLowerCase().split(/\s+/).filter((t) => t.length >= 2)));
  if (!tokens.length || !text) return <>{text}</>;
  const escaped = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  const parts = text.split(re);
  return (
    <>
      {parts.map((part, i) =>
        tokens.some((t) => part.toLowerCase() === t) ? (
          <mark key={i} className="rounded-[3px] bg-accent-100/90 px-0.5 font-semibold text-navy-950">
            {part}
          </mark>
        ) : (
          <Fragment key={i}>{part}</Fragment>
        ),
      )}
    </>
  );
}

/**
 * Unified Global Search in the portal TopBar:
 * - Dynamic role & permission-aware placeholder and live suggestions.
 * - Filters active tables when a page registers PageSearchContext, while showing quick-jump results below.
 * - Supports Ctrl/Cmd+K, ArrowUp/ArrowDown, Enter, Escape, recent searches & keyword highlighting.
 */
export function TopBarSearch() {
  const router = useRouter();
  const { href, area } = useSite();
  const { user, status } = useAuth();
  const pageSearch = useHeaderSearchBox();
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [localQ, setLocalQ] = useState("");
  const [apiItems, setApiItems] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  const query = pageSearch ? pageSearch.query : localQ;
  const setQuery = pageSearch ? pageSearch.setQuery : setLocalQ;
  const effectiveArea: "student" | "admin" = area === "student" ? "student" : "admin";
  const userId = user?.id ? String(user.id) : undefined;
  const placeholder = pageSearch?.placeholder ?? searchPlaceholderFor(user, effectiveArea);

  useEffect(() => {
    setRecent(readRecent(userId));
  }, [userId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        setDropdownOpen(true);
      } else if (e.key === "Escape") {
        setDropdownOpen(false);
        inputRef.current?.blur();
      }
    };
    const onOutside = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setDropdownOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onOutside);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onOutside);
    };
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2 || DEMO_MODE || status !== "authenticated") {
      setApiItems([]);
      setApiError(false);
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    setApiError(false);
    const t = setTimeout(() => {
      http
        .get<{ items: ApiSearchItem[] }>(`/search`, {
          query: {
            q: trimmed,
            ...(effectiveArea === "student" ? { scope: "student" } : {}),
          },
        })
        .then((res) => {
          if (!alive) return;
          setApiItems(
            (res.items ?? []).map((it, idx) => ({
              ...it,
              id: `api-${idx}-${it.url}`,
              icon: iconForSearchGroup(it.group),
            })),
          );
        })
        .catch(() => {
          if (!alive) return;
          setApiItems([]);
          setApiError(true);
        })
        .finally(() => alive && setLoading(false));
    }, 220);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query, status, effectiveArea]);

  const pageMatches = useMemo<SearchResultItem[]>(() => {
    return filterPageEntries(query, user, effectiveArea, 5).map((p) => ({
      id: `page-${p.url}-${p.title}`,
      group: "Pages",
      title: p.title,
      subtitle: p.subtitle,
      badge: p.badge,
      url: p.url,
      icon: p.icon,
    }));
  }, [query, user, effectiveArea]);

  const quickShortcuts = useMemo<SearchResultItem[]>(() => {
    return suggestedSearchEntries(user, effectiveArea, 4).map((p) => ({
      id: `quick-${p.url}-${p.title}`,
      group: "Suggested",
      title: p.title,
      subtitle: p.subtitle,
      badge: p.badge,
      url: p.url,
      icon: p.icon,
    }));
  }, [user, effectiveArea]);

  const grouped = useMemo(() => {
    const all = [...pageMatches, ...apiItems];
    const map = new Map<string, SearchResultItem[]>();
    for (const item of all) {
      map.set(item.group, [...(map.get(item.group) ?? []), item]);
    }
    return [...map.entries()];
  }, [pageMatches, apiItems]);

  const trimmed = query.trim();
  const hasQuery = trimmed.length >= 2;
  const flatResults = useMemo(() => (hasQuery ? grouped.flatMap(([, items]) => items) : quickShortcuts), [hasQuery, grouped, quickShortcuts]);
  const showDropdown = dropdownOpen && (hasQuery || recent.length > 0 || quickShortcuts.length > 0);

  useEffect(() => {
    setActiveIdx(-1);
  }, [query, dropdownOpen]);

  const navigate = (url: string, rememberTerm?: string) => {
    if (rememberTerm) setRecent(saveRecent(userId, rememberTerm));
    setDropdownOpen(false);
    inputRef.current?.blur();
    router.push(url.startsWith("/dashboard") ? url : href(url));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const target = activeIdx >= 0 ? flatResults[activeIdx] : !pageSearch && hasQuery ? flatResults[0] : undefined;
    if (target) {
      navigate(target.url, trimmed);
      return;
    }
    if (trimmed.length >= 2) setRecent(saveRecent(userId, trimmed));
    setDropdownOpen(false);
    inputRef.current?.blur();
  };

  const clearRecent = () => {
    setRecent([]);
    if (userId) {
      try {
        localStorage.removeItem(recentKey(userId));
      } catch {}
    }
  };

  return (
    <div ref={wrapRef} className="relative flex min-w-0 flex-1 items-center justify-end">
      <form onSubmit={handleSubmit} role="search" className="relative w-full md:max-w-xl lg:max-w-2xl">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-navy-400 sm:left-3.5" aria-hidden />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-activedescendant={activeIdx >= 0 && flatResults[activeIdx] ? flatResults[activeIdx].id : undefined}
          aria-autocomplete="list"
          enterKeyHint="search"
          value={query}
          onFocus={() => setDropdownOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setDropdownOpen(true);
          }}
          onKeyDown={(e) => {
            if (!flatResults.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setDropdownOpen(true);
              setActiveIdx((i) => Math.min(flatResults.length - 1, i + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveIdx((i) => Math.max(-1, i - 1));
            }
          }}
          placeholder={placeholder}
          aria-label={placeholder}
          className={cn(
            "h-9 w-full rounded-xl border border-navy-200 bg-surface/90 pl-8 text-[13px] text-navy-900 placeholder:text-navy-400 shadow-[0_1px_2px_rgba(16,24,40,0.04)] transition hover:border-navy-300 hover:bg-white focus:border-royal-400 focus:bg-white focus:outline-none focus:ring-4 focus:ring-royal-500/15 sm:h-[40px] sm:pl-10 sm:text-[13.5px] [&::-webkit-search-cancel-button]:hidden",
            query ? "pr-8" : "pr-2.5 lg:pr-14",
          )}
        />
        {query ? (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-navy-400 hover:bg-navy-100 hover:text-navy-700 sm:right-2.5"
          >
            <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </button>
        ) : (
          <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded-md border border-navy-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-navy-400 lg:inline-block">
            Ctrl K
          </kbd>
        )}
      </form>

      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          className={cn(
            "z-50 overflow-y-auto rounded-2xl border border-navy-100 bg-white p-2 shadow-lift",
            "fixed inset-x-2.5 top-[3.75rem] max-h-[65vh] sm:top-[4rem] md:absolute md:inset-x-auto md:right-0 md:top-full md:mt-2 md:w-full md:min-w-[380px] md:max-h-[68vh]",
          )}
        >
          {hasQuery ? (
            <>
              {pageSearch?.placeholder && (
                <p className="mb-1.5 rounded-lg bg-royal-50/70 px-2.5 py-1 text-[11px] font-medium text-royal-800">
                  Filtering current page live · global matches below
                </p>
              )}
              {apiError && (
                <p className="mb-1.5 rounded-lg bg-warning-50 px-2.5 py-1 text-[11px] font-medium text-warning-800">
                  Couldn&apos;t load live records — showing matching pages.
                </p>
              )}
              {loading && grouped.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-5 text-xs text-navy-500">
                  <Loader2 className="h-4 w-4 animate-spin text-royal-600" /> Searching…
                </div>
              ) : grouped.length === 0 ? (
                <div className="px-3 py-5 text-center">
                  <p className="text-xs font-semibold text-navy-800">No results for &ldquo;{trimmed}&rdquo;</p>
                  <p className="mt-0.5 text-[11px] text-navy-400">Try a different keyword, ID, or page name.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {grouped.map(([group, list]) => (
                    <div key={group}>
                      <p className="px-2 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-navy-400">{group}</p>
                      <ul className="space-y-0.5">
                        {list.map((it) => {
                          const active = flatResults[activeIdx]?.id === it.id;
                          return (
                            <li key={it.id} id={it.id} role="option" aria-selected={active}>
                              <button
                                type="button"
                                onClick={() => navigate(it.url, trimmed)}
                                className={cn(
                                  "group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition",
                                  active ? "bg-royal-50/90" : "hover:bg-navy-50",
                                )}
                              >
                                <span
                                  className={cn(
                                    "grid h-7 w-7 shrink-0 place-items-center rounded-lg",
                                    active ? "bg-royal-100 text-royal-700" : "bg-surface text-navy-600 group-hover:bg-royal-50 group-hover:text-royal-700",
                                  )}
                                >
                                  <it.icon className="h-3.5 w-3.5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-xs font-semibold text-navy-900">
                                    <HighlightMatch text={it.title} query={trimmed} />
                                  </span>
                                  <span className="block truncate text-[11px] text-navy-500">
                                    <HighlightMatch text={it.subtitle} query={trimmed} />
                                  </span>
                                </span>
                                {it.badge && (
                                  <span className="shrink-0 rounded-md bg-navy-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-navy-600">
                                    {it.badge}
                                  </span>
                                )}
                                <ArrowRight className={cn("h-3.5 w-3.5 shrink-0", active ? "text-royal-600" : "text-navy-300 group-hover:text-royal-600")} />
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                  {loading && (
                    <div className="flex items-center justify-center gap-1.5 py-1 text-[11px] text-navy-400">
                      <Loader2 className="h-3 w-3 animate-spin" /> Loading more…
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="space-y-2.5">
              {recent.length > 0 && (
                <div>
                  <div className="flex items-center justify-between px-2 pb-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-navy-400">Recent searches</span>
                    <button type="button" onClick={clearRecent} className="text-[10.5px] font-semibold text-navy-400 hover:text-navy-700">
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-2">
                    {recent.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => {
                          setQuery(r);
                          inputRef.current?.focus();
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-navy-200 bg-surface px-2 py-1 text-[11.5px] font-medium text-navy-700 transition hover:border-navy-300 hover:bg-white"
                      >
                        <Clock className="h-3 w-3 text-navy-400" />
                        {r}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {quickShortcuts.length > 0 && (
                <div>
                  <p className="px-2 pb-0.5 text-[10px] font-bold uppercase tracking-wider text-navy-400">Quick navigation</p>
                  <ul className="space-y-0.5">
                    {quickShortcuts.map((it) => {
                      const active = flatResults[activeIdx]?.id === it.id;
                      return (
                        <li key={it.id} id={it.id} role="option" aria-selected={active}>
                          <button
                            type="button"
                            onClick={() => navigate(it.url)}
                            className={cn(
                              "group flex w-full items-center gap-2.5 rounded-xl px-2.5 py-1.5 text-left transition",
                              active ? "bg-royal-50/90" : "hover:bg-navy-50",
                            )}
                          >
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-surface text-navy-600 group-hover:bg-royal-50 group-hover:text-royal-700">
                              <it.icon className="h-3.5 w-3.5" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-xs font-semibold text-navy-900">{it.title}</span>
                              <span className="block truncate text-[11px] text-navy-500">{it.subtitle}</span>
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-navy-300 group-hover:text-royal-600" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
