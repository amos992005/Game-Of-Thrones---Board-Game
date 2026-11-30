import { useState } from "react";
import { create } from "zustand";
import {
  Castle,
  Compass,
  Flag,
  Crown,
  Shield,
  Swords,
  Anchor,
} from "lucide-react";
import { mapData } from "../data/mapData";
import { housesData } from "../data/housesData";
import { createGame } from "../engine/setup";
const useGame = create(() => ({ game: createGame() }));
const labels = ["Iron Throne", "Fiefdoms", "King’s Court"];
export function Atlas() {
  const [id, select] = useState("stark"),
    [tab, setTab] = useState("Deployment");
  const house = housesData.find((h) => h.id === id)!;
  const state = useGame((s) => s.game);
  const home = mapData.find((r) => r.houseHome === id)!;
  return (
    <>
      <header>
        <span>
          <Castle /> WESTEROS
        </span>
        <small>CAMPAIGN ARCHIVE</small>
      </header>
      <main>
        <p className="eyebrow">FIELD GUIDE &nbsp; / &nbsp; VOLUME I</p>
        <h1>The Campaign Atlas</h1>
        <p className="subtitle">
          A reference to the realms, forces, and influence of the six Great
          Houses.
        </p>
        <div className="layout">
          <section className="map">
            <div className="bar">
              <span>
                <Compass /> Map of Westeros
              </span>
              <small>PLATE 01</small>
            </div>
            <img
              src="/atlas.svg"
              alt="Reference map of the base board, with home areas marked in rust"
            />
            <footer>38 land areas · 12 seas · 8 ports</footer>
          </section>
          <section>
            <div className="bar">
              <span>
                <Flag /> Great Houses
              </span>
              <small>SELECT A HOUSE</small>
            </div>
            <div className="houses">
              {housesData.map((h) => (
                <button
                  aria-pressed={h.id === id}
                  key={h.id}
                  onClick={() => select(h.id)}
                >
                  <i style={{ background: h.color }} />
                  {h.name}
                </button>
              ))}
            </div>
            <div className="dossier">
              <p className="eyebrow">HOUSE DOSSIER</p>
              <h2>House {house.name}</h2>
              <p>
                <Castle size={16} /> {home.name} &nbsp; · &nbsp; {house.sigil}
              </p>
            </div>
            <nav>
              {["Deployment", "Influence", "House cards"].map((t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => setTab(t)}
                >
                  {t}
                </button>
              ))}
            </nav>
            <article>
              {tab === "Deployment" ? (
                <>
                  <h3>Starting forces</h3>
                  {house.units.map((u) => (
                    <div className="row" key={u.area + u.type}>
                      <span>
                        {u.type === "ship" ? <Anchor /> : <Swords />}
                        {mapData.find((r) => r.id === u.area)?.name}
                      </span>
                      <b>
                        {u.count} {u.type}
                        {u.count > 1 ? "s" : ""}
                      </b>
                    </div>
                  ))}
                  <p className="note">
                    Available power: {state.houses[house.id].power} &nbsp; ·
                    &nbsp; Supply: {house.supply}
                  </p>
                </>
              ) : tab === "Influence" ? (
                <>
                  <h3>Starting positions</h3>
                  {Object.values(house.tracks).map((v, i) => (
                    <div key={i} className="row">
                      <span>
                        <Crown />
                        {labels[i]}
                      </span>
                      <b>{v} / 6</b>
                    </div>
                  ))}
                </>
              ) : (
                <>
                  <h3>House hand</h3>
                  {house.cards.map((c) => (
                    <details key={c.id}>
                      <summary>
                        {c.name}
                        <b>{c.combatStrength}</b>
                      </summary>
                      <p>
                        {c.textAbility ||
                          `${c.swords} sword · ${c.fortifications} fortification`}
                      </p>
                    </details>
                  ))}
                </>
              )}
            </article>
          </section>
        </div>
        <footer>
          <Shield size={14} /> A Game of Thrones: The Board Game &nbsp; / &nbsp;
          Second Edition
        </footer>
      </main>
    </>
  );
}
