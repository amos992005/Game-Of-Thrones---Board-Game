import { useState } from "react";
import { Barrel, Castle, Crown, Flag, ScrollText, X } from "lucide-react";
import { order, palette, Sigil, useText, victory } from "./shared";
import type { GameState, HouseId, Track } from "../types/game";

export type FeedEntry = { id: string; en: string; he: string };

export function SideHud({
  g,
  feed,
  inspect,
}: {
  g: GameState;
  feed: FeedEntry[];
  inspect: (house: HouseId) => void;
}) {
  const { t, w } = useText();
  const [open, setOpen] = useState<"roster" | "realm" | null>(null);
  const active = activeHouse(g);
  const tracks: Track[] = ["ironThrone", "fiefdoms", "kingsCourt"];
  const labels: Record<Track, [string, string]> = {
    ironThrone: ["Iron Throne", "כס הברזל"],
    fiefdoms: ["Fiefdoms · Blade", "הנחלות · הלהב"],
    kingsCourt: ["King’s Court · Raven", "חצר המלך · העורב"],
  };
  const sidebar = (side: "roster" | "realm") => (
    <aside className={`sideHud sideHud-${side}`} aria-label={side === "roster" ? t("House roster", "סרגל הבתים") : t("Influence tracks and live action feed", "מסלולי השפעה ויומן פעולות חי")}>
      <div className="sideHudTitle">
        <strong>{side === "roster" ? t("Great Houses", "הבתים הגדולים") : t("Realm & recent actions", "הממלכה · פעולות אחרונות")}</strong>
        <button className="sideHudClose" onClick={() => setOpen(null)} aria-label={t("Close panel", "סגירת החלונית")}><X size={15}/></button>
      </div>
      {side === "roster" ? (
        <div className="sideRoster">
          {order.map((house) => {
            const castles = victory(g, house);
            const isActive = active === house;
            return <button key={house} className={`sideHouse ${isActive ? "isActive" : ""}`} style={{ "--house": palette[house] } as React.CSSProperties} onClick={() => inspect(house)} aria-label={t(`Open ${w(house)} House cards`, `פתיחת קלפי בית ${w(house)}`)}>
              <span className="sideHouseSigil"><Sigil id={house} size={24}/></span>
              <span className="sideHouseName">{w(house)}{isActive && <small className="turnBadge">{t("CURRENT TURN", "תור נוכחי")} ◄</small>}</span>
              <span className="sideHouseStats"><i title={t("Castles and strongholds", "טירות ומבצרים")}><Castle size={12}/>{castles}</i><i title={t("Supply", "אספקה")}><Barrel size={12}/>{g.houses[house].supply}</i><i title={t("Available Power", "כוח זמין")}><Crown size={12}/>{g.houses[house].power}</i></span>
            </button>;
          })}
        </div>
      ) : <>
        <section className="miniTracks" aria-label={t("Influence tracks", "מסלולי השפעה")}>
          {tracks.map((track) => <div className="miniTrack" key={track}>
            <label><Flag size={13}/>{t(labels[track][0], labels[track][1])}</label>
            <div className="trackSeats">{g.tracks[track].map((house, index) => <button key={house} title={`${index + 1}. ${w(house)}`} onClick={() => inspect(house)} className={house === g.player ? "isPlayer" : ""}><b>{index + 1}</b><Sigil id={house} size={16}/></button>)}</div>
          </div>)}
          <div className="threatTrack"><label>{t("Wildling threat", "איום הפראים")} <strong>{g.wildlingThreat}/12</strong></label><div>{Array.from({length:7},(_,i)=>i*2).map((n)=><i key={n} className={g.wildlingThreat >= n ? "lit" : ""}/>)}</div></div>
        </section>
        <section className="liveFeed"><h3><ScrollText size={14}/>{t("Live action feed", "יומן פעולות חי")}</h3>{feed.length ? feed.slice(0,6).map((entry)=><article key={entry.id}>{t(entry.en,entry.he)}</article>) : <p>{t("The campaign is waiting for its first action.", "המערכה ממתינה לפעולה הראשונה.")}</p>}</section>
      </>}
    </aside>
  );
  return <>
    <div className="sideHudToggles"><button onClick={() => setOpen(open === "roster" ? null : "roster")}><Castle size={15}/>{t("Houses", "בתים")}</button><button onClick={() => setOpen(open === "realm" ? null : "realm")}><Flag size={15}/>{t("Tracks & log", "מסלולים ויומן")}</button></div>
    <div className="sideHudDesktop">{sidebar("roster")}{sidebar("realm")}</div>
    {open && <div className="sideHudMobileShade" onClick={() => setOpen(null)}><div onClick={(event)=>event.stopPropagation()}>{sidebar(open)}</div></div>}
  </>;
}

function activeHouse(g: GameState): HouseId {
  if (g.phase === "combat" && g.combat) return g.combat.attacker;
  const phaseKind = g.phase === "raids" ? "raid" : g.phase === "marches" ? "march" : g.phase === "power" ? "powerOrder" : undefined;
  if (phaseKind) {
    const resolved = phaseKind === "raid" ? g.turn?.resolvedRaids : phaseKind === "march" ? g.turn?.resolvedMarches : g.turn?.resolvedPower;
    const pending = Object.entries(g.orders).filter(([area,id]) => !resolved?.includes(area) && id && g.orderOwners?.[area]).sort((a,b)=>g.tracks.ironThrone.indexOf(g.orderOwners![a[0]])-g.tracks.ironThrone.indexOf(g.orderOwners![b[0]]));
    if (pending[0]) return g.orderOwners![pending[0][0]];
  }
  if (g.phase === "raven") return g.raven?.holder ?? g.player;
  return g.player;
}
