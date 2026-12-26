import { useState, useEffect } from "react";
import { grade, difficulties, displayCombo, type Score } from "../shared/model";
import { request, showcase, Cover } from "./ui";
type Shared = {
  name: string;
  bio: string;
  shared: boolean;
  rating?: number;
  scores?: Pick<
    Score,
    | "id"
    | "index"
    | "type"
    | "achievement"
    | "ra"
    | "level"
    | "title"
    | "fc"
    | "fs"
  >[];
};
export function Space({ token }: { token: string }) {
  return <PublicProfile key={token} token={token} />;
}
function PublicProfile({ token }: { token: string }) {
  const [space, set] = useState<Shared>(),
    [error, fail] = useState(""),
    [q, search] = useState(""),
    [limit, more] = useState(30);
  useEffect(() => {
    if (showcase) {
      fail("静态预览无法打开站内分享，请使用完整服务。");
      return;
    }
    let live = true;
    request<Shared>("space", { token })
      .then((data) => {
        if (live) set(data);
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [token]);
  const rows = (space?.scores || []).filter(
    (s) =>
      s.title.toLowerCase().includes(q.trim().toLowerCase()) ||
      String(s.id) === q.trim(),
  );
  return (
    <main
      className="plus"
      style={{ maxWidth: 780, margin: "24px auto", padding: "0 14px" }}
    >
      <a href="#overview">返回 maiPulse</a>
      {error ? (
        <p role="alert">{error}</p>
      ) : !space ? (
        <p role="status">正在打开个人空间…</p>
      ) : (
        <>
          <section className="card">
            <small>maiPulse　/　个人空间</small>
            <h1 style={{ color: "var(--ink)", lineHeight: 1.3 }}>
              {space.name}
            </h1>
            {space.bio && <p>{space.bio}</p>}
            {space.shared && space.rating != null && (
              <h2>DX Rating　{space.rating}</h2>
            )}
            <p>
              {space.shared
                ? "本人上传的本地档案 · " +
                  (space.scores?.length || 0) +
                  " 张谱面"
                : "仅分享个人简介"}
            </p>
          </section>
          {space.shared && space.scores?.length ? (
            <>
              <input
                aria-label="搜索分享成绩"
                placeholder="输入曲名或 ID"
                value={q}
                onChange={(e) => {
                  search(e.target.value);
                  more(30);
                }}
              />
              {rows.slice(0, limit).map((s) => (
                <div
                  key={[s.id, s.type, s.index].join("/")}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "44px minmax(0,1fr) auto",
                    alignItems: "center",
                    gap: 12,
                    borderBottom: "1px solid var(--line)",
                    padding: "14px 0",
                  }}
                >
                  <Cover id={s.id} title={s.title} />
                  <div>
                    <strong>{s.title}</strong>
                    <small>
                      {s.type === "dx" ? "DX" : "SD"} · {difficulties[s.index]}{" "}
                      {s.level}
                    </small>
                    <small>
                      {displayCombo(s.fc)} {displayCombo(s.fs)}
                    </small>
                  </div>
                  <div
                    style={{
                      textAlign: "right",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    <strong>{s.achievement.toFixed(4)}%</strong>
                    <small>
                      {grade(s.achievement)} · {s.ra} RA
                    </small>
                  </div>
                </div>
              ))}
              {!rows.length && <p>没有匹配的成绩。</p>}
              {rows.length > limit && (
                <button onClick={() => more(limit + 30)}>查看更多</button>
              )}
            </>
          ) : null}
        </>
      )}
    </main>
  );
}
