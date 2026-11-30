import { useEffect, useRef, useState, type ReactNode } from "react";
import { X, HardDrive, Cloud, FileJson, Plus } from "lucide-react";
import type { GameState, Bot, HouseId } from "../types/game";
import { order, useText, Sigil, units } from "./shared";
import { createGame } from "../engine/setup";
import { defaultBot } from "../engine/session";
import {
  saveLocal,
  loadLocal,
  saveCloud,
  loadCloud,
  cloud,
  exportJSON,
  importJSON,
} from "../services/supabase";
import { lore, cardName, ability } from "../i18n";
import { housesData } from "../data/housesData";
import { westerosDecks, wildlings } from "../data/westerosData";
export function Dialog({
  title,
  close,
  children,
  toggle,
}: {
  toggle: () => void;
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useText();
  useEffect(() => {
    const n = ref.current!;
    n.showModal();
    return () => n.close();
  }, []);
  return (
    <dialog
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="dialogbox">
        <div className="panelHead">
          <h2>{title}</h2>
          <button className="modalLang" dir="ltr" onClick={toggle}>
            עברית | EN
          </button>
          <button aria-label={t("Close", "סגירה")} onClick={close}>
            <X size={18} />
          </button>
        </div>
        <div className="dialogbody">{children}</div>
      </div>
    </dialog>
  );
}
export function Setup({ apply }: { apply: (g: GameState) => void }) {
  const { t, w } = useText(),
    [player, P] = useState<HouseId>("stark"),
    [bots, B] = useState<Partial<Record<HouseId, Bot>>>({});
  return (
    <>
      <h3>{t("Choose your house", "בחרו את הבית שלכם")}</h3>
      <div className="choices">
        {order.map((h) => (
          <button
            className={player === h ? "active" : ""}
            onClick={() => P(h)}
            key={h}
          >
            <Sigil id={h} />
            {w(h)}
          </button>
        ))}
      </div>
      <h3>{t("Configure your opponents", "הגדירו את היריבים")}</h3>
      {order
        .filter((h) => h !== player)
        .map((h) => {
          const b = bots[h] ?? defaultBot();
          return (
            <div className="bot" key={h}>
              <span>
                <Sigil size={20} id={h} />
                {w(h)}
              </span>
              {(["difficulty", "personality"] as const).map((k) => (
                <select
                  aria-label={`${w(h)}: ${k === "difficulty" ? t("Difficulty", "רמת קושי") : t("Personality", "אופי")}`}
                  key={k}
                  value={b[k]}
                  onChange={(e) =>
                    B({ ...bots, [h]: { ...b, [k]: e.target.value } })
                  }
                >
                  {(k === "difficulty"
                    ? (["easy", "medium", "hard"] as const)
                    : (["honor", "balanced", "opportunist", "random"] as const)
                  ).map((v) => (
                    <option key={v} value={v}>
                      {w(v)}
                    </option>
                  ))}
                </select>
              ))}
            </div>
          );
        })}
      <p className="muted">
        {t(
          "Starting a campaign replaces the current table, not your saved game.",
          "התחלת מערכה תחליף את הלוח הנוכחי, אך לא את המשחק השמור.",
        )}
      </p>
      <button
        className="gold"
        onClick={() =>
          apply(
            createGame(
              player,
              bots,
              crypto.getRandomValues(new Uint32Array(1))[0],
            ),
          )
        }
      >
        <Plus size={15} />
        {t("Begin campaign", "התחלת מערכה")}
      </button>
    </>
  );
}
export function Saves({
  g,
  apply,
}: {
  g: GameState;
  apply: (s: GameState) => void;
}) {
  const { t } = useText();
  const [msg, M] = useState<"ok" | "empty" | "error" | "auth" | "">(""),
    [busy, B] = useState(false),
    [email, E] = useState(""),
    [password, P] = useState("");
  const file = useRef<HTMLInputElement>(null);
  async function run(f: () => Promise<void> | void) {
    B(true);
    M("");
    try {
      await f();
    } catch {
      M("error");
    } finally {
      B(false);
    }
  }
  function load(s: GameState | null) {
    if (s) {
      apply(s);
      M("ok");
    } else M("empty");
  }
  async function remote(save: boolean) {
    if (!cloud) return;
    let {
      data: { session },
    } = await cloud.auth.getSession();
    if (!session) {
      if (!email || !password) {
        M("auth");
        return;
      }
      const result = await cloud.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      session = result.data.session;
      P("");
    }
    if (!session) {
      M("auth");
      return;
    }
    if (save) {
      await saveCloud(cloud, session.user.id, g);
      M("ok");
    } else load(await loadCloud(cloud, session.user.id));
  }
  return (
    <fieldset disabled={busy}>
      <h3>
        <HardDrive />
        {t("This device", "במכשיר זה")}
      </h3>
      <p>
        {t(
          "One local slot. Saving replaces the previous snapshot.",
          "משבצת שמירה מקומית אחת. שמירה חדשה תחליף את הקודמת.",
        )}
      </p>
      <div className="actions">
        <button
          onClick={() =>
            run(() => {
              saveLocal(g);
              M("ok");
            })
          }
        >
          {t("Save locally", "שמירה מקומית")}
        </button>
        <button onClick={() => run(() => load(loadLocal()))}>
          {t("Load locally", "טעינה מקומית")}
        </button>
      </div>
      <h3>
        <FileJson />
        {t("Portable file", "קובץ להעברה")}
      </h3>
      <div className="actions">
        <button
          onClick={() =>
            run(() => {
              const u = URL.createObjectURL(
                new Blob([exportJSON(g)], { type: "application/json" }),
              );
              const a = document.createElement("a");
              a.href = u;
              a.download = "agot-campaign.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(u), 1000);
              M("ok");
            })
          }
        >
          {t("Export JSON", "ייצוא JSON")}
        </button>
        <button onClick={() => file.current?.click()}>
          {t("Import JSON", "ייבוא JSON")}
        </button>
      </div>
      <input
        hidden
        type="file"
        accept=".json,application/json"
        ref={file}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f)
            run(async () => {
              if (f.size > 1024 * 1024) throw Error();
              load(importJSON(await f.text()));
            });
        }}
      />
      <h3>
        <Cloud />
        {t("Cloud slot", "משבצת ענן")}
      </h3>
      {cloud ? (
        <>
          <p>
            {t(
              "Use your existing account if not already signed in.",
              "אם טרם התחברתם, השתמשו בחשבון הקיים.",
            )}
          </p>
          <input
            type="email"
            aria-label={t("Email", "דוא״ל")}
            placeholder={t("Email", "דוא״ל")}
            value={email}
            onChange={(e) => E(e.target.value)}
          />
          <input
            type="password"
            aria-label={t("Password", "סיסמה")}
            placeholder={t("Password", "סיסמה")}
            value={password}
            onChange={(e) => P(e.target.value)}
          />
          <div className="actions">
            <button onClick={() => run(() => remote(true))}>
              {t("Save to cloud", "שמירה בענן")}
            </button>
            <button onClick={() => run(() => remote(false))}>
              {t("Load from cloud", "טעינה מהענן")}
            </button>
          </div>
        </>
      ) : (
        <p>
          {t(
            "Cloud is not configured. Local saves and files are always available.",
            "הענן אינו מוגדר. שמירה מקומית וקבצים זמינים תמיד.",
          )}
        </p>
      )}
      <output role="status">
        {msg === "ok"
          ? t("Completed successfully.", "הפעולה הושלמה.")
          : msg === "empty"
            ? t("No saved game in this slot.", "אין משחק שמור במשבצת זו.")
            : msg === "auth"
              ? t(
                  "Enter your account details first.",
                  "יש להזין תחילה פרטי חשבון.",
                )
              : msg === "error"
                ? t(
                    "Could not complete this operation. Check the file, account, or connection.",
                    "הפעולה נכשלה. בדקו את הקובץ, החשבון או החיבור.",
                  )
                : ""}
      </output>
    </fieldset>
  );
}
export function HouseBook({ g, initial }: { g: GameState; initial: HouseId }) {
  const { l, w, t } = useText(),
    [id, I] = useState(initial),
    h = housesData.find((h) => h.id === id)!,
    idx = l === "en" ? 0 : 1;
  return (
    <>
      <div className="choices">
        {order.map((k) => (
          <button
            key={k}
            onClick={() => I(k)}
            className={id === k ? "active" : ""}
          >
            <Sigil id={k} />
            {w(k)}
          </button>
        ))}
      </div>
      <h3>{lore[id][idx]}</h3>
      <p>{lore[id][idx + 2]}</p>
      {g.bots[id] && (
        <p>
          {t("AI opponent", "יריב ממוחשב")} · {w(g.bots[id]!.difficulty)} ·{" "}
          {w(g.bots[id]!.personality)}
        </p>
      )}
      <p>
        {t("Available power", "כוח זמין")}: {g.houses[id].power} ·{" "}
        {t("Supply", "אספקה")}: {g.houses[id].supply}
      </p>
      <h4>{t("Available unit pool", "עתודת יחידות זמינות")}</h4>
      <div className="actions">
        {units.map((u, i) => (
          <span key={u}>
            {w(u)}:{" "}
            {[10, 5, 6, 2][i] -
              Object.values(g.areas)
                .flatMap((a) => a.units)
                .filter((n) => n.house === id && n.type === u).length}
          </span>
        ))}
      </div>
      {(["hand", "discard"] as const).map((k) => (
        <div key={k}>
          <h3>
            {k === "hand"
              ? t("Active cards", "קלפים ביד")
              : t("Discarded cards", "קלפים מושלכים")}{" "}
            · {g.houses[id][k].length}
          </h3>
          {g.houses[id][k].map((cid) => {
            const c = h.cards.find((c) => c.id === cid)!;
            return (
              <details key={cid}>
                <summary>
                  {cardName(l, c)} <b>{c.combatStrength}</b>
                </summary>
                <p>
                  {ability(l, c) || t("No text ability.", "ללא יכולת טקסט.")} ·{" "}
                  {t("Swords", "חרבות")}: {c.swords} ·{" "}
                  {t("Fortifications", "ביצורים")}: {c.fortifications}
                </p>
              </details>
            );
          })}
        </div>
      ))}
    </>
  );
}
export function Library() {
  const { l, t } = useText();
  const [deck, D] = useState<"I" | "II" | "III" | "wildling">("I");
  return (
    <>
      <div className="actions">
        {(["I", "II", "III", "wildling"] as const).map((k) => (
          <button
            key={k}
            className={deck === k ? "active" : ""}
            onClick={() => D(k)}
          >
            {k === "wildling"
              ? t("Wildlings", "פראים")
              : t("Deck ", "חפיסה ") + k}
          </button>
        ))}
      </div>
      {deck === "wildling"
        ? wildlings.map((c) => (
            <details key={c.id}>
              <summary>{c.title[l]}</summary>
              {(["lowest", "others", "highest"] as const).map((k, i) => (
                <p key={k}>
                  <strong>
                    {
                      [
                        t("Lowest bidder", "ההצעה הנמוכה"),
                        t("Everyone else", "כל השאר"),
                        t("Highest bidder", "ההצעה הגבוהה"),
                      ][i]
                    }
                    :
                  </strong>{" "}
                  {c[k].text[l]}
                </p>
              ))}
            </details>
          ))
        : westerosDecks[deck].map((c) => (
            <details key={c.id}>
              <summary>
                {c.title[l]} <b>×{c.count}</b>
              </summary>
              <p>
                {c.description[l]} · {t("Wildling icons", "סמלי פראים")}:{" "}
                {c.wildlingIcons}
              </p>
            </details>
          ))}
    </>
  );
}
