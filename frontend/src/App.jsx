import React, { useState } from "react";
import ModeMenu from "./components/ModeMenu.jsx";
import GameBoard from "./components/GameBoard.jsx";
import OnlineGame from "./components/OnlineGame.jsx";
import { MODES } from "./utils/constants";

export default function App() {
  const [mode, setMode] = useState(null);

  if (!mode) return <ModeMenu onSelect={setMode} />;

  const selectedMode = MODES.find((m) => m.id === mode);
  if (selectedMode?.online)
    return <OnlineGame mode={mode} onBack={() => setMode(null)} />;

  return <GameBoard mode={mode} onBack={() => setMode(null)} />;
}
