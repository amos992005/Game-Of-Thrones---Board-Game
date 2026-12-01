import { useMemo, useState } from "react";
import { Crown, Flame, Minus, Plus, ShieldCheck, X } from "lucide-react";
import type { GameState, HouseId, Track } from "../types/game";
import { order, Sigil, useText } from "./shared";

const tracks: Track[] = ["ironThrone", "fiefdoms", "kingsCourt"];
const trackName: Record<Track, [string, string]> = {
  ironThrone: ["Iron Throne", "כס הברזל"],
  fiefdoms: ["Fiefdoms · Valyrian Steel Blade", "הנחלות · להב הפלדה הוולריאנית"],
  kingsCourt: ["King’s Court · Messenger Raven", "חצר המלך · עורב השליח"],
};
export type BiddingResult = {
  bids: Partial<Record<HouseId, number>>;
  clashBids: Partial<Record<Track, Partial<Record<HouseId, number>>>>;
  tieOrders: Partial<Record<Track, HouseId[]>>;
};

export function BiddingModal({
  g,
  needsClash,
  needsWildling,
  botClashBids,
  botWildlingBids,
  wildlingTitle,
  wildlingStake,
  onResolve,
  onClose,
}: {
  g: GameState;
  needsClash: boolean;
  needsWildling: boolean;
  botClashBids: Partial<Record<HouseId, Partial<Record<Track, number>>>>;
  botWildlingBids: Partial<Record<HouseId, number>>;
  wildlingTitle: string;
  wildlingStake: string;
  onResolve: (result: BiddingResult) => void;
  onClose: () => void;
}) {
  const { t, w } = useText();
  const sequence = useMemo(() => [
    ...(needsClash ? tracks.map((track) => ({ kind: "clash" as const, track })) : []),
    ...(needsWildling ? [{ kind: "wildling" as const }] : []),
  ], [needsClash, needsWildling]);
  const [step, setStep] = useState(0);
  const [amount, setAmount] = useState(0);
  const [clashBids, setClashBids] = useState<Partial<Record<Track, Partial<Record<HouseId, number>>>>>({});
  const [humanWildlingBid, setHumanWildlingBid] = useState(0);
  const [locked, setLocked] = useState(false);
  const [tieOrders, setTieOrders] = useState<Partial<Record<Track, HouseId[]>>>({});
  const current = sequence[step];
  const isWildling = current?.kind === "wildling";
  const currentTrack = current?.kind === "clash" ? current.track : undefined;
  const trackIndex = currentTrack ? g.tracks[currentTrack].indexOf(g.player) + 1 : 0;
  const alreadyCommitted = currentTrack
    ? tracks.slice(0, tracks.indexOf(currentTrack)).reduce((sum, track) => sum + (clashBids[track]?.[g.player] ?? 0), 0)
    : isWildling ? tracks.reduce((sum, track) => sum + (clashBids[track]?.[g.player] ?? 0), 0) : 0;
  const max = Math.max(0, g.houses[g.player].power - alreadyCommitted);
  const saveBid = () => {
    if (currentTrack) setClashBids((value) => ({ ...value, [currentTrack]: { ...value[currentTrack], [g.player]: amount } }));
    if (isWildling) setHumanWildlingBid(amount);
    setAmount(0);
    if (step + 1 < sequence.length) setStep(step + 1);
    else setLocked(true);
  };
  const allClash: Partial<Record<Track, Partial<Record<HouseId, number>>>> = {};
  for (const track of tracks) {
    const row: Partial<Record<HouseId, number>> = { ...clashBids[track] };
    for (const house of order) if (house !== g.player) row[house] = Math.max(0, Math.min(g.houses[house].power, botClashBids[house]?.[track] ?? 0));
    allClash[track] = row;
  }
  const tiedByTrack = tracks.flatMap((track) => {
    if (!needsClash) return [];
    const bids = allClash[track] ?? {};
    const highest = Math.max(...order.map((house) => bids[house] ?? 0));
    const tied = order.filter((house) => (bids[house] ?? 0) === highest).sort((a, b) => g.tracks.ironThrone.indexOf(a) - g.tracks.ironThrone.indexOf(b));
    return highest > 0 && tied.length > 1 ? [{ track, tied }] : [];
  });
  const renderedWildlingBids = order.map((house) => [house, house === g.player ? humanWildlingBid : Math.max(0, Math.min(g.houses[house].power, botWildlingBids[house] ?? 0))] as const);
  const reorder = (track: Track, house: HouseId, direction: -1 | 1) => {
    const row = [...(tieOrders[track] ?? g.tracks.ironThrone)];
    const index = row.indexOf(house), next = index + direction;
    if (next < 0 || next >= row.length) return;
    [row[index], row[next]] = [row[next], row[index]];
    setTieOrders((current) => ({ ...current, [track]: row }));
  };
  const finish = () => onResolve({ bids: Object.fromEntries(renderedWildlingBids) as Partial<Record<HouseId, number>>, clashBids: allClash, tieOrders });
  return <div className="bidShade" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="biddingModal" role="dialog" aria-modal="true" aria-labelledby="bidTitle" dir="auto">
      <header><div><small>{t("WESTEROS · SECRET POWER BIDS", "וסטרוז · הצעות כוח סודיות")}</small><h2 id="bidTitle">{t("The bidding chamber", "חדר ההצעות")}</h2></div><button onClick={onClose} aria-label={t("Close", "סגירה")}><X size={19}/></button></header>
      {!locked && current ? <>
        <div className="bidContext">
          {isWildling ? <><Flame/><div><b>{t("Wildling Attack", "מתקפת הפראים")}</b><p>{t(`Threat ${g.wildlingThreat}/12 · ${wildlingTitle}`, `איום ${g.wildlingThreat}/12 · ${wildlingTitle}`)}</p><small>{wildlingStake}</small></div></> : <><ShieldCheck/><div><b>{t(trackName[currentTrack!][0], trackName[currentTrack!][1])}</b><p>{t(`Current position: ${trackIndex} · ${w(g.tracks[currentTrack!][0])} leads`, `מיקום נוכחי: ${trackIndex} · ${w(g.tracks[currentTrack!][0])} מוביל`)}</p></div></>}
        </div>
        <div className="bidPower"><span><Crown size={18}/>{t("Available Power", "כוח זמין")}</span><strong>{g.houses[g.player].power}</strong></div>
        <div className="bidSlider"><button onClick={() => setAmount((n) => Math.max(0, n - 1))} aria-label={t("Decrease bid", "הפחתת הצעה")}><Minus/></button><output>{amount}</output><button onClick={() => setAmount((n) => Math.min(max, n + 1))} aria-label={t("Increase bid", "הגדלת הצעה")}><Plus/></button></div>
        <input aria-label={t("Bid amount", "סכום ההצעה")} type="range" min="0" max={max} value={amount} onChange={(event) => setAmount(Number(event.target.value))}/>
        <div className="bidQuick"><button onClick={() => setAmount(0)}>0</button><button onClick={() => setAmount(Math.min(1, max))}>1</button><button onClick={() => setAmount(max)}>{t("Max", "מקסימום")} · {max}</button></div>
        <footer><span>{step + 1} / {sequence.length}</span><button className="gold" onClick={saveBid}>{t("Confirm bid", "אשרו הצעה")}</button></footer>
      </> : <>
        <div className="bidReveal"><h3>{t("Bids locked · reveal summary", "ההצעות ננעלו · סיכום חשיפה")}</h3>
          {needsClash && tracks.map((track)=><div className="bidRevealTrack" key={track}><b>{t(trackName[track][0],trackName[track][1])}</b>{order.map((house)=><span key={house}><Sigil id={house} size={17}/>{w(house)} <strong>{allClash[track]?.[house] ?? 0}</strong></span>)}</div>)}
          {needsWildling && <div className="bidRevealTrack"><b>{t("Wildling · ", "הפראים · ")}{wildlingTitle}</b>{renderedWildlingBids.map(([house,bid])=><span key={house}><Sigil id={house} size={17}/>{w(house)} <strong>{bid}</strong></span>)}</div>}
          {needsClash && g.tracks.ironThrone[0] === g.player && tiedByTrack.length > 0 && <section className="tiePicker"><b>{t("You hold the Iron Throne. Set the tie order for tied bids:", "אתם מחזיקים בכס הברזל. קבעו סדר הכרעה להצעות שוות:")}</b>{tiedByTrack.map(({track,tied})=><div key={track}><label>{t(trackName[track][0],trackName[track][1])}</label>{tied.map((house)=><span key={house}><Sigil id={house} size={16}/>{w(house)}<button disabled={(tieOrders[track] ?? g.tracks.ironThrone).indexOf(house)===0} onClick={()=>reorder(track,house,-1)}>↑</button><button disabled={(tieOrders[track] ?? g.tracks.ironThrone).indexOf(house)===order.length-1} onClick={()=>reorder(track,house,1)}>↓</button></span>)}</div>)}</section>}
        </div>
        <footer><button onClick={() => { setLocked(false); setStep(0); setAmount(0); }}>{t("Review bids", "חזרה להצעות")}</button><button className="gold" onClick={finish}><ShieldCheck size={16}/>{t("Resolve events", "פתרו אירועים")}</button></footer>
      </>}
    </section>
  </div>;
}
