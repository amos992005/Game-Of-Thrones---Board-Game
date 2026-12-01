import { useState } from "react";
import { housesData } from "../data/housesData";
import { diplomacyPersonalities, oathTitle, pactDescription, relation, respondToRaven, submitPactProposal } from "../engine/diplomacy";
import type { GameState, HouseId, PactType } from "../types/game";
import { Sigil, useText } from "./shared";

export function DiplomacyModal({ g, update }: { g: GameState; update: (state: GameState) => void }) {
  const { t, l, w } = useText();
  const [recipient, setRecipient] = useState<HouseId>(housesData.find((house) => house.id !== g.player)!.id);
  const [type, setType] = useState<PactType>("non_aggression");
  const [message, setMessage] = useState("");
  const bots = housesData.map(({ id }) => id).filter((id) => id !== g.player && g.bots[id]);
  const title = oathTitle(g.oathReputation);
  const offer = () => {
    try {
      const result = submitPactProposal(g, recipient, { type, combatArea: g.combat?.area });
      update({ ...result.state, decisionAnnouncement: result.response?.response ?? { en: `A Raven bearing your ${pactDescription(type).en} has been sent.`, he: `נשלח עורב ובו ${pactDescription(type).he}.` } });
      setMessage(result.response?.response[l] ?? t("Raven sent; awaiting a reply.", "העורב נשלח; ממתינים לתשובה."));
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to send Raven"); }
  };
  return <div className="diplomacyPanel">
    <section className="panel diplomacyStatus">
      <div><small>{t("OATH REPUTATION", "מוניטין שבועה")}</small><h3>{t(title.en, title.he)} · {g.oathReputation ?? 70}/100</h3></div>
      <p>{t("Promises are non-binding. Each House chooses whether to honor or betray at the moment of truth.", "הבטחות אינן מחייבות. כל בית בוחר אם לכבד או לבגוד ברגע האמת.")}</p>
    </section>
    {g.incomingRavens?.length ? <section className="panel">
      <div className="panelHead"><h2>{t("Incoming Ravens", "עורבים שהתקבלו")}</h2><small>{g.incomingRavens.length}</small></div>
      <div className="diplomacyRows">{g.incomingRavens.map((proposal) => <article className="diplomacyRow" key={proposal.id}>
        <span className="diplomacyHouse"><Sigil id={proposal.proposer} size={24}/>{w(proposal.proposer)}</span>
        <span>{t(pactDescription(proposal.type).en, pactDescription(proposal.type).he)}</span>
        <div className="diplomacyActions"><button className="gold" onClick={() => update(respondToRaven(g, proposal.id, true))}>{t("Accept", "קבלה")}</button><button onClick={() => update(respondToRaven(g, proposal.id, false))}>{t("Decline", "סירוב")}</button></div>
      </article>)}</div>
    </section> : <section className="panel emptyRaven"><h3>{t("No Ravens await your reply", "אין עורבים הממתינים לתשובתכם")}</h3><p>{t("Accepted pacts remain active through this round. Their promises are tested when relevant actions occur.", "הסכמים שהתקבלו יישארו פעילים עד סוף הסיבוב. ההבטחות ייבחנו כשהפעולות הרלוונטיות יתרחשו.")}</p></section>}
    <section className="panel">
      <div className="panelHead"><h2>{t("Send a Raven", "שליחת עורב")}</h2></div>
      <div className="diplomacyCompose">
        <label>{t("House", "בית")}<select value={recipient} onChange={(event) => setRecipient(event.target.value as HouseId)}>{bots.map((id) => <option value={id} key={id}>{w(id)}</option>)}</select></label>
        <label>{t("Proposal", "הצעה")}<select value={type} onChange={(event) => setType(event.target.value as PactType)}>
          <option value="non_aggression">{t("Non-Aggression Pact", "הסכם אי-תקיפה")}</option><option value="support_pledge">{t("Support Pledge", "הבטחת תמיכה")}</option><option value="joint_target">{t("Joint Target Pact", "אויב משותף")}</option>
        </select></label>
        <button className="gold" onClick={offer} disabled={!bots.length}>{t("Send Raven", "שליחת עורב")}</button>
      </div>{message && <p role="status" className="diplomacyMessage">{message}</p>}
    </section>
    <section className="panel">
      <div className="panelHead"><h2>{t("Relations", "יחסים")}</h2></div>
      <div className="diplomacyRows">{housesData.filter(({ id }) => id !== g.player).map(({ id }) => {
        const r = relation(g, g.player, id), received = relation(g, id, g.player);
        return <article className="diplomacyRow" key={id}><span className="diplomacyHouse"><Sigil id={id} size={24}/>{w(id)}{g.bots[id] ? <small>BOT</small> : null}</span><span>{t(diplomacyPersonalities[id].title.en, diplomacyPersonalities[id].title.he)}</span><span className="diplomacyMetric">{t("Trust", "אמון")} <b>{r.trust}</b></span><span className="diplomacyMetric">{t("Grudge", "טינה")} <b>{received.grudge}</b></span></article>;
      })}</div>
    </section>
    <section className="panel">
      <div className="panelHead"><h2>{t("Treaty Ledger", "יומן ההסכמים")}</h2><small>{g.diplomacyLog?.length ?? 0}</small></div>
      <div className="diplomacyLog">{g.diplomacyLog?.length ? [...g.diplomacyLog].reverse().slice(0, 20).map((entry) => <p key={entry.id} className={`diplomacyEvent ${entry.kind}`}>{entry.message[l]}</p>) : <p>{t("No diplomatic dealings recorded yet.", "עדיין לא נרשמו מהלכים דיפלומטיים.")}</p>}</div>
    </section>
  </div>;
}
