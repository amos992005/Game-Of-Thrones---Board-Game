import { memo } from "react";
import {
  Flame,
  Footprints,
  Shield,
  Handshake,
  Crown,
  Anchor,
} from "lucide-react";
import { orderSet, type OrderId } from "../engine/planning";
import type { HouseId, Unit } from "../types/game";
import { publicAsset } from "../utils/publicAsset";
export const bannerColors: Record<HouseId, string> = {
  stark: "#7d97aa",
  baratheon: "#d3a63c",
  greyjoy: "#63666f",
  martell: "#cf7446",
  tyrell: "#69995e",
  lannister: "#bb5a52",
};
export function PieceDefs() {
  return (
    <defs>
      <linearGradient id="stone" x2="1" y2="1">
        <stop stopColor="#fff9df" />
        <stop offset=".52" stopColor="#e4d8bb" />
        <stop offset="1" stopColor="#878577" />
      </linearGradient>
      <linearGradient id="wood">
        <stop stopColor="#613917" />
        <stop offset=".42" stopColor="#e5a85d" />
        <stop offset="1" stopColor="#76401e" />
      </linearGradient>
      <linearGradient id="gilt" x2=".8" y2="1">
        <stop stopColor="#fff5b0" />
        <stop offset=".48" stopColor="#efc25c" />
        <stop offset="1" stopColor="#a36921" />
      </linearGradient>
      <symbol id="castle-piece" viewBox="0 0 32 34">
        <g
          stroke="#3d362b"
          strokeWidth="1.5"
          strokeLinejoin="round"
          fill="url(#stone)"
        >
          <path d="M8 5h4v4h3V5h4v4h3V5h4v9l-3 3 1 12 3 2H5l3-3 1-12-2-3Z" />
          <path d="M9 15h14M9 24h14m-12-5h4m3 2h5m-9-7v3" strokeWidth=".9" />
          <path d="M13 30v-6q3-6 6 0v6Z" fill="#574a3f" />
        </g>
      </symbol>
      <symbol id="fort-piece" viewBox="0 0 44 38">
        <g
          stroke="#382f24"
          strokeWidth="1.5"
          strokeLinejoin="round"
          fill="url(#stone)"
        >
          <path d="M15 7h4v3h2V5h4v5h2V7h4v9l-3 2v12H18V18l-3-2Z" />
          <path d="M3 13h4v3h3v-3h4v9l-2 2v8h21v-8l-2-2v-9h4v3h3v-3h4v9l-2 2v10l2 2H2l3-3v-9l-2-2Z" />
          <path d="M12 24h20v10H12Z" />
          <path d="M19 35v-6q3-6 6 0v6" fill="#443a30" />
          <path d="M4 23h8m20 0h8M18 17h10m-14 12h3m11 1h4" />
          <path fill="url(#gilt)" d="M18 18h9v5l-4.5 3-4.5-3Z" />
        </g>
      </symbol>
      <symbol id="barrel-piece" viewBox="0 0 24 28">
        <g stroke="#50341e" strokeWidth="1.4">
          <path
            d="M5 4q7-4 14 0 5 10 0 21-7 4-14 0Q0 14 5 4Z"
            fill="url(#wood)"
          />
          <ellipse cx="12" cy="4" rx="7" ry="2.4" fill="#d39c5b" />
          <path
            d="M9 7q-2 10 0 17m6-17q2 10 0 17"
            fill="none"
            strokeWidth=".8"
          />
          <path
            d="M3 9q9 3 18 0v3q-9 3-18 0Zm0 9q9 3 18 0l-1 3q-8 3-16 0Z"
            fill="#b8ada0"
          />
        </g>
      </symbol>
      <symbol id="crown-piece" viewBox="0 0 30 26">
        <path
          d="m2 6 7 5 6-9 5 9 8-5-4 15H6Z"
          fill="url(#gilt)"
          stroke="#533b21"
          strokeWidth="1.6"
        />
        <path d="M6 19q9 3 18 0v4q-9 3-18 0Z" fill="#d59c39" stroke="#533b21" />
        <path d="m15 12 2 3-2 3-2-3Z" fill="#8c3231" />
      </symbol>
    </defs>
  );
}
export function PortPiece() {
  return (
    <g>
      <circle r="17" fill="#143a68" stroke="#3b2f1d" strokeWidth="2.4" />
      <circle r="14.2" fill="#2a6494" stroke="#efc873" strokeWidth="2.6" />
      <circle
        r="11.4"
        fill="none"
        stroke="#f6dfae"
        strokeWidth=".8"
      />
      <Anchor
        x="-10.5"
        y="-10.5"
        width="21"
        height="21"
        color="#fffaf0"
        strokeWidth="2.2"
      />
    </g>
  );
}

function Catapult() {
  return (
    <g
      fill="none"
      stroke="#3b3222"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M-7 5h13M-5 5l1.5-3h7L5 5" />
      <path d="M-3 2l4.5-6M1.5-4l4 1.5-2.5 2.5" />
      <circle cx="-5.5" cy="6" r="1.6" />
      <circle cx="4.5" cy="6" r="1.6" />
    </g>
  );
}
/** A tabletop miniature: house-liveried silhouette with a pale cast rim. */
function UnitGlyph({
  type,
  fill,
  rim,
  rimWidth,
}: {
  type: Unit;
  fill: string;
  rim?: string;
  rimWidth?: number;
}) {
  const ink = "#241d12";
  return (
    <g
      fill={fill}
      stroke={rim ?? fill}
      strokeWidth={rimWidth ?? 3.4}
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {type === "footman" && (
        <>
          <path d="M17.4 2.2l4.4 4.4-1.3 1.3-4.4-4.4z" />
          <circle cx="9.6" cy="7" r="2.9" />
          <path d="M9.6 10.4c4.2 0 6.4 2.2 6.4 5.4v5.6H3.2v-5.6c0-3.2 2.2-5.4 6.4-5.4z" />
        </>
      )}
      {type === "knight" && (
        <>
          <path d="M5 21.6c0-3 1.9-5.4 4.7-6.5l1.5-4.3-1.3-2.5 1.7-4.2 2.6.9 2.7-1.9 1 3.1 2.4 1.8-2 4.4c-1.9 3.3-4.2 5.4-4.2 5.4h2c1.7 0 3 1.3 3 3v.8z" />
        </>
      )}
      {type === "ship" && (
        <>
          <path d="M2.6 14.6h18.8l-3.6 6.2H6.2z" />
          <path d="M12 2.4v12.2" strokeWidth="2" />
          <path d="M13.4 4.4l5.4 6.4h-5.4z" />
        </>
      )}
      {!["footman", "knight", "ship"].includes(type) && (
        <>
          <path d="M3.4 20.6h17.2v2.2H3.4z" />
          <path d="M6.4 20.6l6.4-10.4" strokeWidth="2" />
          <path d="M11.6 7.8l4.6-3 1 2.4-4.2 2.8z" />
          <circle cx="6.6" cy="18.2" r="2.1" />
          <circle cx="17.4" cy="18.2" r="2.1" />
        </>
      )}
      <g fill={ink} stroke="none">
        {type === "footman" && (
          <>
            <circle cx="9.6" cy="7" r="1.6" />
            <path d="M6.4 14.6h6.4v1.4H6.4z" />
          </>
        )}
        {type === "knight" && (
          <>
            <circle cx="12.4" cy="8" r=".9" />
            <path d="M7 16.4l1.5 1.6" strokeWidth="1.1" />
          </>
        )}
        {type === "ship" && (
          <>
            <path d="M5.6 16.2h13l-1 1.8H6.6z" />
          </>
        )}
      </g>
    </g>
  );
}
export function UnitPiece({ type, house }: { type: Unit; house: HouseId }) {
  return (
    <g className="unitPuck">
      <circle r="19" fill="#262a27" stroke={bannerColors[house]} strokeWidth="4" />
      <circle r="15.5" fill="#e3d9c2" stroke="#f5ebd4" strokeWidth="1" />
      <g transform="translate(-12 -12) scale(1.12)">
        <UnitGlyph type={type} fill={bannerColors[house]} rim="#27231a" rimWidth={1.8} />
      </g>
    </g>
  );
}
export function GarrisonSeal({ n }: { n: number }) {
  return (
    <g>
      <path
        d="M-9.5-11H9.5V1Q8.6 8 0 12Q-8.6 8-9.5 1Z"
        fill="#4c2f2a"
        stroke="#f7dc9f"
        strokeWidth="1.8"
      />
      <path d="M-6.4-8H6.4V.6Q5.8 6 0 9Q-5.8 6-6.4.6Z" fill="#6d423a" />
      <text
        textAnchor="middle"
        y="4"
        fill="#fff4d6"
        fontSize="11.5"
        fontWeight="700"
      >
        {n}
      </text>
    </g>
  );
}
export function HouseShield({ house }: { house: HouseId }) {
  return (
    <g>
      <path
        d="M-10-13H10V0Q9 8 0 13Q-9 8-10 0Z"
        fill={bannerColors[house]}
        stroke="#382e26"
        strokeWidth="2.4"
      />
      <path d="M-9-12H9V0Q8 7 0 12Q-8 7-9 0Z" fill="none" stroke="#e8cd92" />
      <image
        href={publicAsset(`sigils/${house}.svg`)}
        x="-8"
        y="-10"
        width="16"
        height="17"
      />
    </g>
  );
}
export function OrderPiece({ id, back }: { id: OrderId; back?: HouseId }) {
  const o = orderSet[id],
    Icon = {
      raid: Flame,
      march: Footprints,
      defense: Shield,
      support: Handshake,
      powerOrder: Crown,
    }[o.kind];
  return (
    <svg
      className="orderPiece"
      viewBox="0 0 40 40"
      width="40"
      height="40"
      aria-hidden="true"
    >
      <circle
        cx="20"
        cy="20"
        r="18.5"
        fill="#292821"
        stroke="#a88241"
        strokeWidth="2.5"
      />
      <circle
        cx="20"
        cy="20"
        r="15.5"
        fill="none"
        stroke="#d6b877"
        strokeWidth=".8"
      />
      {back ? (
        <image
          href={publicAsset(`sigils/${back}.svg`)}
          x="9"
          y="8"
          width="22"
          height="24"
        />
      ) : (
        <>
          <Icon
            x="10"
            y={o.modifier ? 6 : 10}
            width="20"
            height="20"
            stroke="#ebcd8d"
          />
          <text
            x="20"
            y="32"
            fontSize="10"
            fontWeight="bold"
            textAnchor="middle"
            fill="#ffdea0"
          >
            {o.modifier}
            {o.star ? "★" : ""}
          </text>
        </>
      )}
    </svg>
  );
}

// Stable SVG symbol and token renderers avoid rebuilding piece subtrees on hover.
export const MemoPieceDefs = memo(PieceDefs);
export const MemoPortPiece = memo(PortPiece);
export const MemoUnitPiece = memo(UnitPiece);
export const MemoGarrisonSeal = memo(GarrisonSeal);
export const MemoHouseShield = memo(HouseShield);
export const MemoOrderPiece = memo(OrderPiece);
