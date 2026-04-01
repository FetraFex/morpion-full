import React, { useState, useEffect, useRef } from "react";
import { MODES, POS_LABEL } from "../utils/constants";
import { checkWinner } from "../utils/gameLogic";
import { getAIMoveLogistic, getHybridMove } from "../utils/ai";
import XSymbol from "./XSymbol";
import OSymbol from "./OSymbol";
import "./styles.css";

// Import AI functions to MODES
MODES.find((m) => m.id === "ia").aiFunction = getAIMoveLogistic;
MODES.find((m) => m.id === "is").aiFunction = getHybridMove;

export default function GameBoard({ mode, onBack }) {
  const meta = MODES.find((m) => m.id === mode);
  const aiFunction = meta?.aiFunction;

  const [board, setBoard] = useState(Array(9).fill(null));
  const [xIsNext, setXIsNext] = useState(true);
  const [scores, setScores] = useState({ X: 0, O: 0, D: 0 });
  const [ripple, setRipple] = useState({ idx: -1, key: 0 });
  const [isFetching, setIsFetching] = useState(false);
  const [suggestion, setSuggestion] = useState(null);

  const cancelRef = useRef(false);
  const fetchIdRef = useRef(0);
  const hasFetchedRef = useRef(false);

  const result = checkWinner(board);
  const isDraw = !result && board.every(Boolean);
  const gameOver = !!result || isDraw;

  useEffect(() => {
    if (result)
      setScores((s) => ({ ...s, [result.winner]: s[result.winner] + 1 }));
    else if (isDraw) setScores((s) => ({ ...s, D: s.D + 1 }));
  }, [result?.winner, isDraw]);

  // Reset fetch flags when turn changes
  useEffect(() => {
    if (xIsNext || gameOver) {
      hasFetchedRef.current = false;
      cancelRef.current = false;
    }
  }, [board, xIsNext, gameOver]);

  // AI suggestion fetch
  useEffect(() => {
    const isAITurn = !gameOver && mode !== "2p" && !xIsNext;

    if (!isAITurn) {
      if (suggestion || isFetching) {
        setSuggestion(null);
        setIsFetching(false);
        hasFetchedRef.current = false;
        cancelRef.current = false;
      }
      return;
    }

    if (isFetching || suggestion) return;

    const fetchSuggestion = async () => {
      const id = ++fetchIdRef.current;
      setIsFetching(true);
      hasFetchedRef.current = true;
      cancelRef.current = false;
      try {
        const { move, apiData } = await aiFunction(board, "O");
        if (cancelRef.current || id !== fetchIdRef.current) return;
        if (move !== null && move !== undefined && !board[move] && !gameOver) {
          setSuggestion({ move, apiData });
        }
      } catch (err) {
        console.error(err);
      } finally {
        if (!cancelRef.current && id === fetchIdRef.current)
          setIsFetching(false);
      }
    };

    fetchSuggestion();
  }, [board, xIsNext, gameOver, mode, aiFunction, isFetching, suggestion]);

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
      setIsFetching(false);
      hasFetchedRef.current = false;
      cancelRef.current = false;
      fetchIdRef.current++;
    }
  };

  const handleCancel = () => {
    cancelRef.current = true;
    fetchIdRef.current++;
    setSuggestion(null);
    setIsFetching(false);
    hasFetchedRef.current = false;
    setTimeout(() => {
      cancelRef.current = false;
    }, 50);
  };

  const handleClick = (idx) => {
    if (board[idx] || gameOver) return;
    if (mode !== "2p" && !xIsNext) return;
    if (isFetching || suggestion) return;

    const newBoard = [...board];
    newBoard[idx] = xIsNext ? "X" : "O";
    setBoard(newBoard);
    setXIsNext((p) => !p);
    setRipple({ idx, key: Date.now() });
    setSuggestion(null);
    setIsFetching(false);
    hasFetchedRef.current = false;
    cancelRef.current = false;
    fetchIdRef.current++;
  };

  const reset = () => {
    setBoard(Array(9).fill(null));
    setXIsNext(true);
    setIsFetching(false);
    setSuggestion(null);
    hasFetchedRef.current = false;
    cancelRef.current = false;
    fetchIdRef.current = 0;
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
        {isFetching ? "AI thinking…" : "Getting suggestion…"}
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

  const previewBoard = suggestion
    ? (() => {
        const p = [...board];
        p[suggestion.move] = "O";
        return p;
      })()
    : board;

  return (
    <>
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

        {/* Suggestion panel */}
        {mode !== "2p" && (
          <div className="suggestion-panel">
            <div className="panel-header">
              <div className="panel-icon">🎯</div>
              <div className="panel-title">AI MOVE SUGGESTION</div>
            </div>

            {isFetching && !suggestion && (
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
                  {previewBoard.map((cell, idx) => {
                    const isPending = idx === suggestion.move;
                    return (
                      <div
                        key={idx}
                        className={`mini-cell ${
                          cell === "X" ? "x" : cell === "O" ? "o" : ""
                        } ${isPending ? "pending" : ""}`}
                      >
                        {cell || (isPending ? "O" : "")}
                      </div>
                    );
                  })}
                </div>
                <div className="move-info">
                  <div className="move-position">
                    Position: {POS_LABEL[suggestion.move]}
                  </div>
                  {suggestion.apiData?.type === "logistic" &&
                    suggestion.apiData.win_probability != null && (
                      <div className="win-probability">
                        Win probability:{" "}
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
                    suggestion.apiData.score != null && (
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

            {!isFetching &&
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

            {!isFetching && !suggestion && (xIsNext || gameOver) && (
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
