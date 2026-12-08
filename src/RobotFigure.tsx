export const robotFigures = [
  ["classic", "Robo"],
  ["goggles", "Pilot"],
  ["terminal", "Pixel"],
  ["bulb", "Lumi"],
  ["owl", "Eule"],
  ["chip", "Chip"],
  ["helmet", "Builder"],
  ["hex-visor", "Nova"],
  ["tv-head", "Retro"],
  ["pod", "Pod"],
  ["periscope", "Scout"],
  ["dual-screen", "Duo"],
] as const;

/** Values are the upstream robot-avatar IDs; artwork and motion are client presentation. */
export function RobotFigure({ kind }: { kind: string }) {
  const round = ["goggles", "owl", "bulb", "pod"].includes(kind);
  const wide = ["terminal", "tv-head", "dual-screen"].includes(kind);
  return (
    <svg
      className={"robot-figure figure-" + kind}
      viewBox="0 0 80 80"
      aria-hidden="true"
      fill="none"
    >
      <ellipse
        className="figure-shadow"
        cx="40"
        cy="72"
        rx="19"
        ry="3"
        fill="currentColor"
        opacity=".15"
      />
      <g className="figure-body">
        <path
          d="M28 61v5m24-5v5M14 39H9v11h5m52-11h5v11h-5"
          stroke="currentColor"
          strokeWidth="5"
          strokeLinecap="round"
        />
        {kind === "hex-visor" ? (
          <path
            d="M25 21h30l12 15v20L54 66H26L13 56V36Z"
            fill="currentColor"
            stroke="currentColor"
            strokeWidth="2"
          />
        ) : (
          <rect
            x={wide ? 12 : 17}
            y="22"
            width={wide ? 56 : 46}
            height="42"
            rx={round ? 22 : kind === "chip" ? 6 : 12}
            fill="currentColor"
          />
        )}
        <path
          d="M22 30c2-3 6-4 10-4"
          stroke="white"
          strokeWidth="3"
          opacity=".5"
          strokeLinecap="round"
        />
        {kind === "bulb" ? (
          <>
            <circle cx="40" cy="15" r="8" fill="currentColor" />
            <path
              className="figure-spark"
              d="M40 1v3M24 7l3 2M56 7l-3 2"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </>
        ) : kind === "helmet" ? (
          <path
            d="M16 28q2-19 24-19t24 19H16Zm24-19v19"
            fill="currentColor"
            stroke="var(--text)"
            strokeWidth="2"
          />
        ) : kind === "tv-head" ? (
          <path
            d="m28 10 12 12 12-12"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        ) : kind === "periscope" ? (
          <path
            d="M40 22V10h13v6"
            stroke="currentColor"
            strokeWidth="5"
            strokeLinecap="round"
          />
        ) : (
          <>
            <path d="M40 22v-8" stroke="currentColor" strokeWidth="3" />
            <circle cx="40" cy="11" r="4" fill="currentColor" />
          </>
        )}
        <rect
          x={wide ? 17 : 22}
          y="33"
          width={wide ? 46 : 36}
          height="23"
          rx={round ? 11 : 7}
          fill="#10212e"
        />
        {kind === "goggles" || kind === "owl" ? (
          <>
            <circle
              cx="30"
              cy="44"
              r="9"
              stroke="white"
              opacity=".6"
              strokeWidth="2"
            />
            <circle
              cx="50"
              cy="44"
              r="9"
              stroke="white"
              opacity=".6"
              strokeWidth="2"
            />
          </>
        ) : null}
        {kind === "terminal" ? (
          <path
            className="figure-eyes"
            d="m23 40 5 4-5 4m13 0h8"
            stroke="#e9fff9"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ) : (
          <g className="figure-eyes" fill="#e9fff9">
            <rect x="28" y="39" width="5" height="10" rx="2.5" />
            <rect x="47" y="39" width="5" height="10" rx="2.5" />
          </g>
        )}
        <path
          d="M35 59q5 4 10 0"
          stroke="#10212e"
          strokeWidth="2"
          strokeLinecap="round"
        />
        {kind === "chip" ? (
          <path
            d="M22 19v-5m12 5v-5m12 5v-5m12 5v-5M22 67v4m12-4v4m12-4v4m12-4v4"
            stroke="currentColor"
            strokeWidth="3"
          />
        ) : null}
        {kind === "dual-screen" ? (
          <path d="M40 35v19" stroke="currentColor" strokeWidth="3" />
        ) : null}
      </g>
    </svg>
  );
}
