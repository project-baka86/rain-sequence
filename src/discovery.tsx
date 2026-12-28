import { preferred, chartLink } from "./ChartPlayer";
import {
  useMemo,
  useEffect,
  useState,
  createContext,
  useContext,
  useRef,
} from "react";
import {
  Heart,
  Search,
  X,
  ArrowUpRight,
  CornerDownLeft,
  SearchX,
} from "lucide-react";
import { Cover, Modal } from "./ui";
import type { Inspect } from "./ui";
import { normalize } from "../shared/model";
import type { Song, Profile } from "../shared/model";

export const SavedContext = createContext<{
  saved: number[];
  toggle: (id: number) => void;
}>({ saved: [], toggle: () => {} });
export function SaveSong({ song }: { song: Song }) {
  const { saved, toggle } = useContext(SavedContext);
  const active = saved.includes(song.id);
  return (
    <button
      className={"saveSong iconBtn" + (active ? " liked" : "")}
      aria-pressed={active}
      aria-label={(active ? "取消收藏 " : "收藏 ") + song.title}
      title={active ? "取消收藏" : "收藏曲目"}
      onClick={() => toggle(song.id)}
    >
      <Heart
        key={Number(active)}
        size={19}
        fill={active ? "currentColor" : "none"}
      />
    </button>
  );
}
const index = new WeakMap<Song, string[]>();
export function matchesSongId(id: number, dx: boolean, term: string) {
  return (
    String(id) === term || (dx && id < 10000 && id + 10000 === Number(term))
  );
}
function matchScore(s: Song, q: string) {
  if (!q) return 1;
  if (matchesSongId(s.id, s.difficulties.dx.length > 0, q)) return 6;
  if (!index.has(s))
    index.set(s, [s.title, ...(s.aliases || []), s.artist].map(normalize));
  const names = index.get(s)!;
  if (names[0] === q) return 5;
  if (names.includes(q)) return 4;
  if (names[0].startsWith(q)) return 3;
  if (names[0].includes(q)) return 2;
  return names.some((n) => n.includes(q)) ? 1 : 0;
}
export function searchSongs(catalog: Song[], input: string) {
  const term = normalize(input);
  if (!term) return catalog;
  return catalog
    .map((s) => ({ s, rank: matchScore(s, term) }))
    .filter((r) => r.rank)
    .sort((a, b) => b.rank - a.rank)
    .map((r) => r.s);
}

export function SearchInput({
  value,
  change,
  label,
  placeholder,
}: {
  value: string;
  change: (q: string) => void;
  label: string;
  placeholder: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="searchField">
      <Search size={19} />
      <input
        ref={ref}
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onKeyDown={(e) => {
          if (e.key === "Escape" && value && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.stopPropagation();
            change("");
          }
        }}
        onChange={(e) => change(e.target.value)}
      />
      {value && (
        <button
          className="clearSearch iconBtn"
          onClick={() => {
            change("");
            ref.current?.focus();
          }}
          aria-label="清除搜索"
        >
          <X />
        </button>
      )}
    </div>
  );
}

export function QuickSearch({
  catalogStatus,
  catalog,
  profile,
  inspect,
  onClose,
  playing,
}: {
  catalogStatus: React.ReactNode;
  playing: boolean;
  catalog: Song[];
  profile: Profile;
  inspect: Inspect;
  onClose: () => void;
}) {
  const [q, set] = useState(""),
    [i, focus] = useState(0);
  const { saved } = useContext(SavedContext);
  const entry = useRef<HTMLInputElement>(null);
  useEffect(() => {
    entry.current?.focus();
  }, []);
  const pool = useMemo(
    () => (playing ? catalog.filter((s) => preferred(s)) : catalog),
    [catalog, playing],
  );
  const results = useMemo(() => {
    if (q.trim()) return searchSongs(pool, q).slice(0, 7);
    const suggested = [
      ...new Set([
        ...saved,
        ...profile.recent.map((x) => x.id),
        ...profile.scores.slice(0, 6).map((x) => x.id),
      ]),
    ].slice(0, 6);

    const suggestions = suggested
      .map((id) => pool.find((s) => s.id === id))
      .filter((s): s is Song => !!s);
    return (suggestions.length ? suggestions : pool).slice(0, 7);
  }, [q, pool, saved, profile]);
  const submit = (song?: Song) => {
    if (song) {
      onClose();
      const chart = preferred(song);
      if (playing && chart) {
        location.hash = chartLink(chart);
      } else inspect({ song });
    }
  };
  return (
    <Modal
      title={playing ? "切换预览曲目" : "快速搜索"}
      onClose={onClose}
      variant="quickSearch"
    >
      <div className="searchField">
        <Search size={22} />
        <input
          role="combobox"
          aria-controls="results"
          aria-expanded={true}
          aria-autocomplete="list"
          aria-activedescendant={results[i] ? "hit" + i : undefined}
          aria-label="快速搜索"
          ref={entry}
          placeholder="曲名、别名、曲师或 ID"
          value={q}
          onChange={(e) => {
            set(e.target.value);
            focus(0);
          }}
          onKeyDown={(e) => {
            if (!results.length || e.nativeEvent.isComposing) return;
            if (e.key === "Enter") {
              e.preventDefault();
              submit(results[i]);
            }
            if (["ArrowDown", "ArrowUp"].includes(e.key)) {
              e.preventDefault();
              const n =
                (i + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
                results.length;
              focus(n);
              document
                .getElementById("hit" + n)
                ?.scrollIntoView({ block: "nearest" });
            }
          }}
        />
        {q && (
          <button
            className="iconBtn clearSearch"
            onClick={() => {
              set("");
              focus(0);
              entry.current?.focus();
            }}
            aria-label="清除搜索"
          >
            <X />
          </button>
        )}
      </div>
      <div className="suggestions">
        {q ? "搜索结果" : saved.length ? "收藏与近期曲目" : "近期曲目"}
      </div>
      <div role="listbox" id="results">
        {results.map((song, n) => (
          <button
            key={song.id}
            id={"hit" + n}
            role="option"
            aria-selected={i === n}
            className={"hit " + (i === n ? "highlight" : "")}
            onPointerMove={() => focus(n)}
            onClick={() => submit(song)}
          >
            <Cover id={song.id} title={song.title} />
            <span>
              <b>{song.title}</b>
              <small>{song.artist}</small>
            </span>
            <small>#{song.id}</small>
            {i === n ? (
              <CornerDownLeft size={16} />
            ) : (
              <ArrowUpRight size={16} />
            )}
          </button>
        ))}
      </div>
      {catalogStatus ||
        (!results.length && (
          <div className="empty">
            <SearchX />
            没有找到曲目，试试别名或 ID
          </div>
        ))}
    </Modal>
  );
}
