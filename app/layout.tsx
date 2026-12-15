import type { Metadata } from "next";
import type { CSSProperties } from "react";
import palette from "./palette.json";
import { projectName } from "./story";
import "./styles.css";

export const metadata: Metadata = {
  title: projectName,
  description: "Explore EV registrations and public charging across Washington’s 39 counties.",
};

const chartColors = {
  "--accent": palette.accent,
  "--standard": palette.standard,
  "--fast": palette.fast,
  "--no-ports": palette.noPorts,
  "--map-canvas": palette.mapCanvas,
} as CSSProperties;

function Landscape() {
  return (
    <svg
      className="landscape"
      aria-hidden="true"
      viewBox="0 0 1440 330"
      preserveAspectRatio="none"
    >
      <circle cx="1190" cy="115" r="64" fill="#c2964a" opacity=".12" />
      <path d="M0 134 Q160 60 330 108 T744 117 Q892 93 965 70 L1010 51 1043 46 1106 76 Q1250 122 1440 90 V330 H0Z" fill="#dbe7d0" opacity=".78" />
      <path d="M0 175 C300 110 550 182 885 140 S1300 118 1440 153 V330 H0Z" fill="#cddfbf" opacity=".72" />
      <path d="M0 222 C370 185 780 231 1080 194 S1360 197 1440 204 V330 H0Z" fill="#e8dcbd" opacity=".62" />
      <g fill="none" stroke="#91b17d" strokeWidth="1.35" opacity=".46">
        {Array.from({ length: 16 }, (_, index) => {
          const lane = index < 8 ? index - 8 : index - 7;
          return (
            <path
              key={lane}
              d={`M${825 + lane * 28} 168 Q${720 + lane * 70} 230 ${810 + lane * 190} 330`}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </g>
      <path d="M797 168 Q650 230 620 330 H1000 Q790 230 853 168Z" fill="#fffefa" opacity=".35" />
      <path d="M825 168 Q720 230 810 330" stroke="#fffefa" strokeWidth="4" strokeDasharray="15 12" fill="none" opacity=".9" />
    </svg>
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" style={chartColors}>
      <body>
        <Landscape />
        {children}
      </body>
    </html>
  );
}
