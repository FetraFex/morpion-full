import React from "react";
import { MODES } from "../utils/constants";
import TwoPlayerIcon from "./icons/OnlineIcon";
import VsIAIcon from "./icons/VsIAIcon";
import VsISIcon from "./icons/VsISIcon";
import OnlineIcon from "./icons/OnlineIcon";
import "./styles.css";

// Map icon names to components
const iconMap = {
  TwoPlayerIcon,
  VsIAIcon,
  VsISIcon,
  OnlineIcon,
};

export default function ModeMenu({ onSelect }) {
  return (
    <>
      <div className="noise" />
      <div className="grid-bg" />
      <div className="menu">
        <div className="menu-header">
          <div className="menu-title">TIC TAC TOE</div>
          <div className="menu-sub">choose your game mode</div>
        </div>
        <div style={{ width: "100%" }}>
          <div className="section-label">select mode</div>
          <div className="mode-cards">
            {MODES.map((m) => {
              const IconComponent = iconMap[m.iconName];
              return (
                <button
                  key={m.id}
                  className={`mode-card ${m.cls}`}
                  onClick={() => onSelect(m.id)}
                >
                  <div className="icon-box">
                    {IconComponent && <IconComponent />}
                  </div>
                  <div className="mode-info">
                    <div className="mode-name-row">
                      <span className="mode-name">{m.label}</span>
                      <span className="mode-tag">{m.tag}</span>
                    </div>
                    <div className="mode-desc">{m.desc}</div>
                  </div>
                  {m.badge && <div className="mode-badge">{m.badge}</div>}
                </button>
              );
            })}
          </div>
        </div>
        <div className="menu-footer">v2.0 · select a mode to begin</div>
      </div>
    </>
  );
}
