import React from "react";

export default function XSymbol() {
  return (
    <svg viewBox="0 0 60 60" fill="none" className="symbol">
      <line
        x1="10"
        y1="10"
        x2="50"
        y2="50"
        stroke="var(--x-color)"
        strokeWidth="7"
        strokeLinecap="round"
      />
      <line
        x1="50"
        y1="10"
        x2="10"
        y2="50"
        stroke="var(--x-color)"
        strokeWidth="7"
        strokeLinecap="round"
      />
    </svg>
  );
}
