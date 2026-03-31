import { useState, useEffect, useRef } from "react";

const WINNING_COMBOS = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board) {
  for (const [a, b, c] of WINNING_COMBOS) {
    if (board[a] && board[a] === board[b] && board[a] === board[c])
      return { winner: board[a], line: [a, b, c] };
  }
  return null;
}

const API_BASE_URL = "https://ml-examen-backend.onrender.com";

function boardToFeatures(board) {
  const features = new Array(18).fill(0);
  for (let i = 0; i < 9; i++) {
    if (board[i] === "X") features[i] = 1;
    else if (board[i] === "O") features[i + 9] = 1;
  }
  return features;
}

// Returns { move, apiData }
async function getAIMoveLogistic(board, aiPlayer = "O") {
  try {
    const features = boardToFeatures(board);
    const available = board.reduce((arr, cell, idx) => {
      if (cell === null) arr.push(idx);
      return arr;
    }, []);
    if (available.length === 0) return { move: null, apiData: null };

    let bestMove = null;
    let bestScore = aiPlayer === "O" ? Infinity : -Infinity;
    let bestApiData = null;
    let perMoveScores = [];

    for (const move of available) {
      const testBoard = [...board];
      testBoard[move] = aiPlayer;
      const testFeatures = boardToFeatures(testBoard);
      const testResponse = await fetch(`${API_BASE_URL}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ features: testFeatures }),
      });
      if (testResponse.ok) {
        const testResult = await testResponse.json();
        const score = testResult.win_probability;
        perMoveScores.push({ move, score, prediction: testResult.prediction });
        if (aiPlayer === "O" ? score < bestScore : score > bestScore) {
          bestScore = score;
          bestMove = move;
          bestApiData = testResult;
        }
      }
    }

    if (bestMove === null) {
      const hm = getHeuristicMove(board, aiPlayer);
      return { move: hm, apiData: null };
    }

    return {
      move: bestMove,
      apiData: {
        type: "logistic",
        best_move: bestMove,
        win_probability: bestApiData?.win_probability,
        prediction: bestApiData?.prediction,
        message: bestApiData?.message,
        per_move_scores: perMoveScores,
      },
    };
  } catch (error) {
    console.error("AI API error:", error);
    const hm = getHeuristicMove(board, aiPlayer);
    return { move: hm, apiData: { type: "logistic", error: error.message } };
  }
}

async function getHybridMove(board, aiPlayer = "O") {
  try {
    const boardStrings = board.map((cell) => (cell === null ? "" : cell));
    const response = await fetch(`${API_BASE_URL}/hybrid-move`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ board: boardStrings }),
    });
    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.detail || "Hybrid API failed");
    }
    const result = await response.json();
    const move =
      result.move !== undefined && result.move !== -1
        ? result.move
        : getHeuristicMove(board, aiPlayer);
    return {
      move,
      apiData: {
        type: "hybrid",
        best_move: result.move,
        score: result.score,
        message: result.message,
        board_after: result.board,
      },
    };
  } catch (error) {
    console.error("Hybrid AI error:", error);
    const hm = getHeuristicMove(board, aiPlayer);
    return { move: hm, apiData: { type: "hybrid", error: error.message } };
  }
}

function getHeuristicMove(board, aiPlayer) {
  const opponent = aiPlayer === "X" ? "O" : "X";
  const available = board.reduce((arr, cell, idx) => {
    if (cell === null) arr.push(idx);
    return arr;
  }, []);
  if (available.length === 0) return null;
  for (let move of available) {
    const t = [...board];
    t[move] = aiPlayer;
    if (checkWinner(t)?.winner === aiPlayer) return move;
  }
  for (let move of available) {
    const t = [...board];
    t[move] = opponent;
    if (checkWinner(t)?.winner === opponent) return move;
  }
  if (available.includes(4)) return 4;
  const corners = [0, 2, 6, 8].filter((c) => available.includes(c));
  if (corners.length)
    return corners[Math.floor(Math.random() * corners.length)];
  return available[Math.floor(Math.random() * available.length)];
}

const MODES = [
  {
    id: "2p",
    label: "Two Players",
    tag: "LOCAL",
    desc: "Classic head-to-head on the same device. No AI, just brains.",
    icon: (
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="8" cy="7" r="3" />
        <circle cx="16" cy="7" r="3" />
        <path d="M2 21v-1a6 6 0 0 1 6-6h1" />
        <path d="M22 21v-1a6 6 0 0 0-6-6h-1" />
      </svg>
    ),
    cls: "two",
    badge: null,
    p2: "Player 2",
    aiFunction: null,
  },
  {
    id: "ia",
    label: "Vs IA",
    tag: "Machine Learning",
    desc: "Logistic regression trained on minimax game data. Calculated, statistical, beatable.",
    icon: (
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="2" y="9" width="20" height="12" rx="2" />
        <path d="M7 9V6a5 5 0 0 1 10 0v3" />
        <circle cx="12" cy="15" r="1.5" fill="currentColor" />
      </svg>
    ),
    cls: "ia",
    badge: "ML",
    p2: "IA",
    aiFunction: getAIMoveLogistic,
  },
  {
    id: "is",
    label: "Vs IS",
    tag: "Hybrid Engine",
    desc: "Minimax depth-3 with ML model evaluation at every node. Adaptive, ruthless, unpredictable.",
    icon: (
      <svg
        width="26"
        height="26"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
      </svg>
    ),
    cls: "is",
    badge: "HYBRID",
    p2: "IS",
    aiFunction: getHybridMove,
  },
];

// ── POSITION LABEL MAP ──
const POS_LABEL = [
  "Top Left",
  "Top Center",
  "Top Right",
  "Middle Left",
  "Center",
  "Middle Right",
  "Bottom Left",
  "Bottom Center",
  "Bottom Right",
];

// ── CSS ── (same as before, keeping it concise)
const css = `
  @import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Mono:wght@300;400;500&display=swap');

  :root {
    --bg: #0a0a0f;
    --surface: #111118;
    --border: #1e1e2e;
    --x-color: #ff4d6d;
    --o-color: #4cc9f0;
    --x-glow: rgba(255,77,109,0.35);
    --o-glow: rgba(76,201,240,0.35);
    --text: #e2e2f0;
    --muted: #4a4a6a;
    --accent: #7b5ea7;
    --win-bg: rgba(123,94,167,0.12);
    --two-color: #f4d03f;
    --ia-color: #4cc9f0;
    --is-color: #ff4d6d;
    --panel-bg: #0d0d14;
    --green: #4ade80;
    --orange: #fb923c;
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }

  body {
    background: var(--bg);
    font-family: 'DM Mono', monospace;
    color: var(--text);
    min-height: 100vh;
    display: flex; align-items: center; justify-content: center;
    overflow-x: hidden;
  }

  .noise {
    position: fixed; inset: 0; pointer-events: none; z-index: 0;
    background-image: url("data:image/svg+xml,%3Csvg viewBox='0 0 256 256' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='noise'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23noise)' opacity='0.04'/%3E%3C/svg%3E");
    opacity: 0.4;
  }

  .grid-bg {
    position: fixed; inset: 0; pointer-events: none; z-index: 0;
    background-image: linear-gradient(var(--border) 1px, transparent 1px),
                      linear-gradient(90deg, var(--border) 1px, transparent 1px);
    background-size: 60px 60px; opacity: 0.3;
  }

  @keyframes fade-up {
    from { opacity: 0; transform: translateY(22px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .menu {
    position: relative; z-index: 1;
    display: flex; flex-direction: column; align-items: center; gap: 36px;
    padding: 56px 28px 48px; width: 100%; max-width: 500px;
    animation: fade-up 0.5s ease forwards;
  }
  .menu-header { text-align: center; }
  .menu-title {
    font-family: 'Bebas Neue', sans-serif;
    font-size: clamp(54px, 13vw, 84px); letter-spacing: 0.08em; line-height: 1;
    background: linear-gradient(135deg, var(--x-color) 0%, var(--accent) 50%, var(--o-color) 100%);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;
    filter: drop-shadow(0 0 36px rgba(123,94,167,0.55));
  }
  .menu-sub { font-size: 11px; letter-spacing: 0.32em; text-transform: uppercase; color: var(--muted); margin-top: 7px; }
  .section-label { font-size: 10px; letter-spacing: 0.3em; text-transform: uppercase; color: var(--muted); margin-bottom: 12px; padding-left: 2px; }
  .mode-cards { display: flex; flex-direction: column; gap: 10px; width: 100%; }
  .mode-card {
    position: relative; background: var(--surface); border: 1px solid var(--border);
    border-radius: 18px; padding: 18px 20px; cursor: pointer;
    display: flex; align-items: center; gap: 16px;
    transition: border-color 0.25s, transform 0.18s, box-shadow 0.25s;
    overflow: hidden; text-align: left; opacity: 0; animation: fade-up 0.4s ease forwards;
  }
  .mode-card::before { content: ''; position: absolute; inset: 0; opacity: 0; transition: opacity 0.3s; pointer-events: none; }
  .mode-card:hover { transform: translateX(5px); }
  .mode-card:hover::before { opacity: 1; }
  .mode-card.two:hover { border-color: rgba(244,208,63,0.5); box-shadow: -4px 0 0 0 rgba(244,208,63,0.5); }
  .mode-card.ia:hover  { border-color: rgba(76,201,240,0.5);  box-shadow: -4px 0 0 0 rgba(76,201,240,0.5); }
  .mode-card.is:hover  { border-color: rgba(255,77,109,0.5);  box-shadow: -4px 0 0 0 rgba(255,77,109,0.5); }
  .mode-card.two::before { background: linear-gradient(90deg, rgba(244,208,63,0.07) 0%, transparent 60%); }
  .mode-card.ia::before  { background: linear-gradient(90deg, rgba(76,201,240,0.07) 0%, transparent 60%); }
  .mode-card.is::before  { background: linear-gradient(90deg, rgba(255,77,109,0.07) 0%, transparent 60%); }
  .icon-box { width: 50px; height: 50px; flex-shrink: 0; border-radius: 13px; display: flex; align-items: center; justify-content: center; border: 1px solid var(--border); transition: border-color 0.25s, background 0.25s; }
  .mode-card.two .icon-box { color: var(--two-color); }
  .mode-card.ia  .icon-box { color: var(--ia-color); }
  .mode-card.is  .icon-box { color: var(--is-color); }
  .mode-info { flex: 1; min-width: 0; }
  .mode-name-row { display: flex; align-items: center; gap: 9px; margin-bottom: 4px; }
  .mode-name { font-family: 'Bebas Neue', sans-serif; font-size: 22px; letter-spacing: 0.06em; line-height: 1; }
  .mode-card.two .mode-name { color: var(--two-color); }
  .mode-card.ia  .mode-name { color: var(--ia-color); }
  .mode-card.is  .mode-name { color: var(--is-color); }
  .mode-tag { font-size: 9px; letter-spacing: 0.18em; text-transform: uppercase; padding: 3px 8px; border-radius: 100px; border: 1px solid transparent; }
  .mode-card.two .mode-tag { color: var(--two-color); border-color: rgba(244,208,63,0.28); background: rgba(244,208,63,0.07); }
  .mode-card.ia  .mode-tag { color: var(--ia-color);  border-color: rgba(76,201,240,0.28);  background: rgba(76,201,240,0.07); }
  .mode-card.is  .mode-tag { color: var(--is-color);  border-color: rgba(255,77,109,0.28);  background: rgba(255,77,109,0.07); }
  .mode-desc { font-size: 11px; color: var(--muted); line-height: 1.65; }
  .mode-badge { flex-shrink: 0; font-family: 'Bebas Neue', sans-serif; font-size: 11px; letter-spacing: 0.12em; padding: 5px 9px; border-radius: 8px; border: 1px solid; line-height: 1; }
  .mode-arrow { color: var(--muted); flex-shrink: 0; transition: transform 0.22s, color 0.22s; }
  .mode-card:hover .mode-arrow { transform: translateX(4px); color: var(--text); }
  .menu-footer { font-size: 10px; letter-spacing: 0.15em; text-transform: uppercase; color: var(--muted); opacity: 0.45; }

  /* Game Layout */
  .game-layout {
    position: relative; z-index: 1;
    display: flex; align-items: flex-start; gap: 24px;
    padding: 32px 24px 40px;
    width: 100%; max-width: 1000px;
    animation: fade-up 0.4s ease forwards;
  }

  .game {
    display: flex; flex-direction: column; align-items: center; gap: 22px;
    width: 100%; max-width: 440px; flex-shrink: 0;
  }

  .game-top { width: 100%; display: flex; align-items: flex-start; gap: 12px; }
  .btn-back {
    background: transparent; border: 1px solid var(--border); color: var(--muted);
    border-radius: 10px; width: 38px; height: 38px; flex-shrink: 0;
    display: flex; align-items: center; justify-content: center;
    cursor: pointer; transition: all 0.2s; margin-top: 3px;
  }
  .btn-back:hover { border-color: var(--accent); color: var(--text); background: rgba(123,94,167,0.1); }
  .game-header { flex: 1; }
  .title {
    font-family: 'Bebas Neue', sans-serif;
    font-size: clamp(36px, 8vw, 54px); letter-spacing: 0.08em; line-height: 1;
    background: linear-gradient(135deg, var(--x-color) 0%, var(--accent) 50%, var(--o-color) 100%);
    -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;
    filter: drop-shadow(0 0 20px rgba(123,94,167,0.45));
  }
  .mode-pill { display: inline-flex; align-items: center; gap: 6px; font-size: 9px; letter-spacing: 0.2em; text-transform: uppercase; padding: 4px 10px; border-radius: 100px; border: 1px solid; margin-top: 5px; }
  .mode-pill-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }

  .scoreboard { display: flex; gap: 8px; align-items: center; background: var(--surface); border: 1px solid var(--border); border-radius: 16px; padding: 10px 18px; width: 100%; }
  .score-player { flex: 1; text-align: center; display: flex; flex-direction: column; gap: 4px; }
  .score-label { font-size: 10px; letter-spacing: 0.25em; text-transform: uppercase; color: var(--muted); }
  .score-num { font-family: 'Bebas Neue', sans-serif; font-size: 32px; line-height: 1; }
  .score-divider { width: 1px; height: 36px; background: var(--border); }

  .status-bar { height: 42px; display: flex; align-items: center; justify-content: center; background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 0 20px; width: 100%; }
  .status-text { font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; font-weight: 500; }
  .marker { display: inline-block; font-family: 'Bebas Neue', sans-serif; font-size: 17px; margin: 0 5px; animation: blink 1s ease-in-out infinite; }
  @keyframes blink { 0%,100% { opacity:1; } 50% { opacity:0.4; } }

  .board-wrap { position: relative; width: 100%; aspect-ratio: 1; max-width: 340px; }
  .board { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; width: 100%; }
  .cell {
    aspect-ratio: 1; background: var(--surface); border: 1px solid var(--border);
    border-radius: 14px; display: flex; align-items: center; justify-content: center;
    cursor: pointer; position: relative; overflow: hidden;
    transition: border-color 0.25s, background 0.25s, transform 0.15s;
  }
  .cell:hover:not(.filled):not(.disabled) { border-color: var(--accent); background: rgba(123,94,167,0.08); transform: scale(1.02); }
  .cell.filled { cursor: default; }
  .cell.disabled { cursor: not-allowed; opacity: 0.6; }
  .cell.win-cell { border-color: var(--accent); background: var(--win-bg); animation: win-pulse 1s ease-in-out infinite; }
  .cell.ai-target { border-color: var(--o-color) !important; box-shadow: 0 0 0 2px rgba(76,201,240,0.25), inset 0 0 12px rgba(76,201,240,0.08); animation: target-pulse 0.8s ease-in-out infinite; }
  @keyframes target-pulse {
    0%,100% { box-shadow: 0 0 0 2px rgba(76,201,240,0.25), inset 0 0 12px rgba(76,201,240,0.08); }
    50%      { box-shadow: 0 0 0 4px rgba(76,201,240,0.4),  inset 0 0 18px rgba(76,201,240,0.15); }
  }
  @keyframes win-pulse {
    0%,100% { box-shadow: 0 0 0 0 rgba(123,94,167,0); }
    50%      { box-shadow: 0 0 0 4px rgba(123,94,167,0.2); }
  }
  .symbol { width: 52%; height: 52%; animation: pop-in 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
  @keyframes pop-in { from { opacity:0; transform: scale(0.3) rotate(-15deg); } to { opacity:1; transform: scale(1) rotate(0deg); } }

  .btn-ghost { background: transparent; border: 1px solid var(--border); color: var(--muted); font-family: 'DM Mono', monospace; font-size: 11px; letter-spacing: 0.2em; text-transform: uppercase; padding: 10px 22px; border-radius: 100px; cursor: pointer; transition: all 0.25s; display: flex; align-items: center; gap: 8px; }
  .btn-ghost:hover { border-color: var(--accent); color: var(--text); background: rgba(123,94,167,0.1); }

  /* AI Suggestion Panel */
  .suggestion-panel {
    flex: 1;
    background: var(--panel-bg);
    border: 1px solid var(--border);
    border-radius: 20px;
    padding: 20px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    align-self: flex-start;
    position: sticky;
    top: 32px;
    animation: fade-up 0.5s ease 0.1s both;
  }

  .panel-header {
    display: flex;
    align-items: center;
    gap: 12px;
    padding-bottom: 12px;
    border-bottom: 1px solid var(--border);
  }

  .panel-icon {
    width: 40px;
    height: 40px;
    border-radius: 10px;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgba(76,201,240,0.1);
    color: var(--o-color);
    font-size: 20px;
  }

  .panel-title {
    font-family: 'Bebas Neue', sans-serif;
    font-size: 18px;
    letter-spacing: 0.08em;
  }

  .mini-board {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 6px;
    background: var(--surface);
    padding: 12px;
    border-radius: 12px;
    margin: 8px 0;
  }

  .mini-cell {
    aspect-ratio: 1;
    background: var(--bg);
    border: 1px solid var(--border);
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-family: 'Bebas Neue', sans-serif;
    font-size: 20px;
    font-weight: bold;
  }

  .mini-cell.x { color: var(--x-color); }
  .mini-cell.o { color: var(--o-color); }
  .mini-cell.pending {
    background: rgba(76,201,240,0.15);
    border-color: var(--o-color);
    animation: pulse 1s ease-in-out infinite;
  }

  @keyframes pulse {
    0%, 100% { box-shadow: 0 0 0 0 rgba(76,201,240,0.4); }
    50% { box-shadow: 0 0 0 4px rgba(76,201,240,0.2); }
  }

  .move-info {
    background: var(--surface);
    padding: 12px;
    border-radius: 10px;
    text-align: center;
  }

  .move-position {
    font-size: 14px;
    color: var(--o-color);
    font-weight: bold;
    margin-bottom: 8px;
  }

  .win-probability {
    font-size: 11px;
    color: var(--muted);
  }

  .win-prob-value {
    color: var(--green);
    font-size: 18px;
    font-weight: bold;
    font-family: 'Bebas Neue', sans-serif;
  }

  .proceed-btn {
    background: linear-gradient(135deg, var(--o-color), var(--accent));
    border: none;
    color: white;
    font-family: 'DM Mono', monospace;
    font-size: 12px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    padding: 12px;
    border-radius: 10px;
    cursor: pointer;
    transition: all 0.3s;
    margin-top: 8px;
  }

  .proceed-btn:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(76,201,240,0.3);
  }

  .proceed-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    transform: none;
  }

  .cancel-btn {
    background: transparent;
    border: 1px solid var(--border);
    color: var(--muted);
    font-family: 'DM Mono', monospace;
    font-size: 11px;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    padding: 8px;
    border-radius: 8px;
    cursor: pointer;
    transition: all 0.2s;
  }

  .cancel-btn:hover {
    border-color: var(--x-color);
    color: var(--x-color);
  }

  .thinking-panel {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 16px;
    padding: 40px 20px;
  }

  .thinking-dots {
    display: flex;
    gap: 8px;
  }

  .thinking-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--o-color);
    animation: bounce 1.4s ease-in-out infinite;
  }

  .thinking-dot:nth-child(2) { animation-delay: 0.2s; }
  .thinking-dot:nth-child(3) { animation-delay: 0.4s; }

  @keyframes bounce {
    0%, 80%, 100% { transform: scale(0.6); opacity: 0.4; }
    40% { transform: scale(1); opacity: 1; }
  }

  .thinking-text {
    font-size: 11px;
    color: var(--muted);
    letter-spacing: 0.1em;
  }

  @media (max-width: 800px) {
    .game-layout { flex-direction: column; align-items: center; }
    .suggestion-panel { width: 100%; max-width: 440px; position: static; }
  }
`;

function XSymbol() {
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

function OSymbol() {
  return (
    <svg viewBox="0 0 60 60" fill="none" className="symbol">
      <circle cx="30" cy="30" r="18" stroke="var(--o-color)" strokeWidth="7" />
    </svg>
  );
}

function ModeMenu({ onSelect }) {
  return (
    <>
      <style>{css}</style>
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
            {MODES.map((m, i) => (
              <button
                key={m.id}
                className={`mode-card ${m.cls}`}
                onClick={() => onSelect(m.id)}
              >
                <div className="icon-box">{m.icon}</div>
                <div className="mode-info">
                  <div className="mode-name-row">
                    <span className="mode-name">{m.label}</span>
                    <span className="mode-tag">{m.tag}</span>
                  </div>
                  <div className="mode-desc">{m.desc}</div>
                </div>
                {m.badge && <div className="mode-badge">{m.badge}</div>}
              </button>
            ))}
          </div>
        </div>
        <div className="menu-footer">v2.0 · select a mode to begin</div>
      </div>
    </>
  );
}

function GameBoard({ mode, onBack }) {
  const meta = MODES.find((m) => m.id === mode);
  const aiFunction = meta?.aiFunction;

  const [board, setBoard] = useState(Array(9).fill(null));
  const [xIsNext, setXIsNext] = useState(true);
  const [scores, setScores] = useState({ X: 0, O: 0, D: 0 });
  const [ripple, setRipple] = useState({ idx: -1, key: 0 });
  const [isFetchingSuggestion, setIsFetchingSuggestion] = useState(false);
  const [suggestion, setSuggestion] = useState(null);
  const hasFetchedRef = useRef(false);
  const cancelRequestRef = useRef(false);
  const fetchTriggerRef = useRef(0);

  const result = checkWinner(board);
  const isDraw = !result && board.every(Boolean);
  const gameOver = !!result || isDraw;

  useEffect(() => {
    if (result)
      setScores((s) => ({ ...s, [result.winner]: s[result.winner] + 1 }));
    else if (isDraw) setScores((s) => ({ ...s, D: s.D + 1 }));
  }, [result?.winner, isDraw]);

  // Reset flags when board changes or human turn
  useEffect(() => {
    if (xIsNext || gameOver) {
      hasFetchedRef.current = false;
      cancelRequestRef.current = false;
    }
  }, [board, xIsNext, gameOver]);

  // Get AI suggestion when it's AI's turn
  useEffect(() => {
    const isAITurn = !gameOver && mode !== "2p" && !xIsNext;

    if (!isAITurn) {
      // Reset when it's not AI's turn
      if (suggestion || isFetchingSuggestion) {
        setSuggestion(null);
        setIsFetchingSuggestion(false);
        hasFetchedRef.current = false;
        cancelRequestRef.current = false;
      }
      return;
    }

    // Don't fetch if already fetching or already have suggestion
    if (isFetchingSuggestion || suggestion) return;

    const getSuggestion = async () => {
      const currentFetchId = ++fetchTriggerRef.current;
      setIsFetchingSuggestion(true);
      hasFetchedRef.current = true;
      cancelRequestRef.current = false;

      try {
        const { move, apiData } = await aiFunction(board, "O");

        // Check if this request was cancelled or a new one started
        if (
          cancelRequestRef.current ||
          currentFetchId !== fetchTriggerRef.current
        ) {
          console.log("Suggestion request was cancelled");
          return;
        }

        if (move !== null && move !== undefined && !board[move] && !gameOver) {
          setSuggestion({ move, apiData });
          setIsFetchingSuggestion(false);
        } else {
          setIsFetchingSuggestion(false);
        }
      } catch (err) {
        console.error("Error getting suggestion:", err);
        if (
          !cancelRequestRef.current &&
          currentFetchId === fetchTriggerRef.current
        ) {
          setSuggestion(null);
          setIsFetchingSuggestion(false);
        }
      }
    };

    getSuggestion();
  }, [
    board,
    xIsNext,
    gameOver,
    mode,
    aiFunction,
    isFetchingSuggestion,
    suggestion,
  ]);

  const handleProceed = () => {
    if (!suggestion) return;

    const { move } = suggestion;
    if (!board[move] && !gameOver) {
      const newBoard = [...board];
      newBoard[move] = "O";
      setBoard(newBoard);
      setXIsNext(true);
      setRipple({ idx: move, key: Date.now() });
      setSuggestion(null);
      setIsFetchingSuggestion(false);
      hasFetchedRef.current = false;
      cancelRequestRef.current = false;
      fetchTriggerRef.current++;
    }
  };

  const handleCancel = () => {
    // Cancel current fetch
    cancelRequestRef.current = true;
    fetchTriggerRef.current++; // Increment to invalidate current fetch

    // Clear current state
    setSuggestion(null);
    setIsFetchingSuggestion(false);
    hasFetchedRef.current = false;

    // Force a re-fetch by toggling a dependency
    // This will trigger the useEffect to run again
    setTimeout(() => {
      cancelRequestRef.current = false;
      // The useEffect will run again because isFetchingSuggestion is false and suggestion is null
    }, 50);
  };

  const handleClick = (idx) => {
    if (board[idx] || gameOver) return;
    if (mode !== "2p" && !xIsNext) return;
    if (isFetchingSuggestion) return;
    if (suggestion) return;

    const newBoard = [...board];
    newBoard[idx] = xIsNext ? "X" : "O";
    setBoard(newBoard);
    setXIsNext((p) => !p);
    setRipple({ idx, key: Date.now() });
    setSuggestion(null);
    setIsFetchingSuggestion(false);
    hasFetchedRef.current = false;
    cancelRequestRef.current = false;
    fetchTriggerRef.current++;
  };

  const reset = () => {
    setBoard(Array(9).fill(null));
    setXIsNext(true);
    setIsFetchingSuggestion(false);
    setSuggestion(null);
    hasFetchedRef.current = false;
    cancelRequestRef.current = false;
    fetchTriggerRef.current = 0;
  };

  const currentPlayer = xIsNext ? "X" : "O";
  const winLine = result?.line ?? [];
  const playerLabel = (sym) =>
    sym === "O" && mode !== "2p" ? meta.p2 : `P${sym === "X" ? 1 : 2}`;

  let statusContent;
  if (result) {
    statusContent = (
      <span className="status-text">
        <span className={`marker ${result.winner.toLowerCase()}`}>
          {result.winner}
        </span>
        {playerLabel(result.winner)} wins
      </span>
    );
  } else if (isDraw) {
    statusContent = <span className="status-text">draw — no winners</span>;
  } else if (suggestion) {
    statusContent = (
      <span className="status-text">
        AI suggests a move — review and confirm
      </span>
    );
  } else if (mode !== "2p" && !xIsNext && !gameOver) {
    statusContent = (
      <span className="status-text">
        {isFetchingSuggestion ? "AI thinking…" : "Getting suggestion…"}
      </span>
    );
  } else {
    statusContent = (
      <span className="status-text">
        <span className={`marker ${currentPlayer.toLowerCase()}`}>
          {currentPlayer}
        </span>
        {playerLabel(currentPlayer)}'s turn
      </span>
    );
  }

  // Create preview board with suggestion
  const getPreviewBoard = () => {
    if (!suggestion) return board;
    const preview = [...board];
    preview[suggestion.move] = "O";
    return preview;
  };

  return (
    <>
      <style>{css}</style>
      <div className="noise" />
      <div className="grid-bg" />
      <div className="game-layout">
        <div className="game">
          <div className="game-top">
            <button className="btn-back" onClick={onBack}>
              <svg
                width="15"
                height="15"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M19 12H5M12 5l-7 7 7 7" />
              </svg>
            </button>
            <div className="game-header">
              <div className="title">TIC TAC TOE</div>
              <div className={`mode-pill ${meta.cls}`}>
                <span className="mode-pill-dot" />
                {meta.label} · {meta.tag}
              </div>
            </div>
          </div>

          <div className="scoreboard">
            <div className="score-player">
              <span className="score-label">X · P1</span>
              <span className="score-num">{scores.X}</span>
            </div>
            <div className="score-divider" />
            <div className="score-player">
              <span className="score-label">draws</span>
              <span className="score-num">{scores.D}</span>
            </div>
            <div className="score-divider" />
            <div className="score-player">
              <span className="score-label">O · {meta.p2}</span>
              <span className="score-num">{scores.O}</span>
            </div>
          </div>

          <div className="status-bar">{statusContent}</div>

          <div className="board-wrap">
            <div className="board">
              {board.map((cell, i) => {
                const isWin = winLine.includes(i);
                const isTarget = suggestion && suggestion.move === i;
                return (
                  <div
                    key={i}
                    className={[
                      "cell",
                      cell ? "filled" : "",
                      gameOver && !cell ? "disabled" : "",
                      isWin ? "win-cell" : "",
                      isTarget ? "ai-target" : "",
                    ].join(" ")}
                    onClick={() => handleClick(i)}
                  >
                    {ripple.idx === i && cell && (
                      <div
                        key={ripple.key}
                        className={`cell-ripple ${cell.toLowerCase()}`}
                      />
                    )}
                    {cell === "X" && <XSymbol />}
                    {cell === "O" && <OSymbol />}
                  </div>
                );
              })}
            </div>
          </div>

          <button className="btn-ghost" onClick={reset}>
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            new round
          </button>
        </div>

        {/* Suggestion Panel */}
        {mode !== "2p" && (
          <div className="suggestion-panel">
            <div className="panel-header">
              <div className="panel-icon">🎯</div>
              <div className="panel-title">AI MOVE SUGGESTION</div>
            </div>

            {isFetchingSuggestion && !suggestion && (
              <div className="thinking-panel">
                <div className="thinking-dots">
                  <div className="thinking-dot" />
                  <div className="thinking-dot" />
                  <div className="thinking-dot" />
                </div>
                <div className="thinking-text">ANALYZING POSITIONS...</div>
              </div>
            )}

            {suggestion && (
              <>
                <div className="mini-board">
                  {getPreviewBoard().map((cell, idx) => {
                    const isPendingMove = idx === suggestion.move;
                    return (
                      <div
                        key={idx}
                        className={`mini-cell ${
                          cell === "X" ? "x" : cell === "O" ? "o" : ""
                        } ${isPendingMove ? "pending" : ""}`}
                      >
                        {cell || (isPendingMove ? "O" : "")}
                      </div>
                    );
                  })}
                </div>

                <div className="move-info">
                  <div className="move-position">
                    Position: {POS_LABEL[suggestion.move]}
                  </div>
                  {suggestion.apiData?.type === "logistic" &&
                    suggestion.apiData.win_probability && (
                      <div className="win-probability">
                        Win probability after move:{" "}
                        <span className="win-prob-value">
                          {(
                            (1 - suggestion.apiData.win_probability) *
                            100
                          ).toFixed(1)}
                          %
                        </span>
                      </div>
                    )}
                  {suggestion.apiData?.type === "hybrid" &&
                    suggestion.apiData.score && (
                      <div className="win-probability">
                        Position score:{" "}
                        <span className="win-prob-value">
                          {(suggestion.apiData.score * 100).toFixed(1)}%
                        </span>
                      </div>
                    )}
                </div>

                <button className="proceed-btn" onClick={handleProceed}>
                  ✓ PROCEED WITH THIS MOVE
                </button>
                <button className="cancel-btn" onClick={handleCancel}>
                  ✗ CANCEL / GET NEW SUGGESTION
                </button>
              </>
            )}

            {!isFetchingSuggestion &&
              !suggestion &&
              mode !== "2p" &&
              !xIsNext &&
              !gameOver && (
                <div className="thinking-panel">
                  <div className="thinking-dots">
                    <div className="thinking-dot" />
                    <div className="thinking-dot" />
                    <div className="thinking-dot" />
                  </div>
                  <div className="thinking-text">GETTING NEW SUGGESTION...</div>
                </div>
              )}

            {!isFetchingSuggestion && !suggestion && (xIsNext || gameOver) && (
              <div className="thinking-panel">
                <div className="thinking-text">Waiting for your move...</div>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}

export default function App() {
  const [mode, setMode] = useState(null);
  if (!mode) return <ModeMenu onSelect={setMode} />;
  return <GameBoard mode={mode} onBack={() => setMode(null)} />;
}
