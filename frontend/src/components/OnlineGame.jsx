import React, { useState, useEffect, useRef, useCallback } from "react";
import io from "socket.io-client";
import { MODES, SOCKET_URL } from "../utils/constants";
import { checkWinner } from "../utils/gameLogic";
import XSymbol from "./XSymbol";
import OSymbol from "./OSymbol";
import "./styles.css";

export default function OnlineGame({ mode, onBack }) {
  const meta = MODES.find((m) => m.id === mode);

  const [username, setUsername] = useState("");
  const [isConnected, setIsConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [board, setBoard] = useState(Array(9).fill(null));
  const [mySymbol, setMySymbol] = useState(null);
  const [myTurn, setMyTurn] = useState(false);
  const [opponentName, setOpponentName] = useState("");
  const [gameId, setGameId] = useState(null);
  const [status, setStatus] = useState("disconnected");
  const [connectionError, setConnectionError] = useState("");
  const [pendingInvite, setPendingInvite] = useState(null);
  const [scores, setScores] = useState({ me: 0, opp: 0, D: 0 });

  const socketRef = useRef(null);
  const boardRef = useRef(board);
  const gameIdRef = useRef(gameId);
  const myTurnRef = useRef(myTurn);
  const mySymbolRef = useRef(mySymbol);

  useEffect(() => {
    mySymbolRef.current = mySymbol;
  }, [mySymbol]);

  useEffect(() => {
    boardRef.current = board;
  }, [board]);

  useEffect(() => {
    gameIdRef.current = gameId;
  }, [gameId]);

  useEffect(() => {
    myTurnRef.current = myTurn;
  }, [myTurn]);

  useEffect(() => {
    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, []);

  const handleSocketEvents = useCallback(
    (socket) => {
      socket.on("user_list", (data) => {
        console.log("User list received:", data.users);
        setOnlineUsers(data.users || []);
      });

      socket.on("game_invite", (data) => {
        console.log("Game invite received:", data);
        setPendingInvite({
          from: data.from,
          fromId: data.from_id,
          gameId: data.game_id,
        });
      });

      socket.on("game_start", (data) => {
        console.log("Game start received:", data);
        setGameId(data.game_id);
        setOpponentName(data.opponent);
        setMySymbol(data.your_symbol);
        setMyTurn(data.my_turn);
        setBoard(Array(9).fill(null));
        boardRef.current = Array(9).fill(null);
        setStatus("playing");
        setConnectionError("");
      });

      socket.on("game_move", (data) => {
        const newBoard = [...boardRef.current];
        newBoard[data.position] = data.player;
        setBoard(newBoard);
        boardRef.current = newBoard;

        const winner = checkWinner(newBoard);
        const isDraw = !winner && newBoard.every((cell) => cell !== null);

        if (winner) {
          if (winner.winner === mySymbolRef.current) {
            // ← use ref
            setScores((s) => ({ ...s, me: s.me + 1 }));
            setConnectionError("You win! 🎉");
          } else {
            setScores((s) => ({ ...s, opp: s.opp + 1 }));
            setConnectionError(`${opponentName} wins!`);
          }
          setStatus("game_over");
          setMyTurn(false);
          setTimeout(() => setConnectionError(""), 3000);
        } else if (isDraw) {
          setScores((s) => ({ ...s, D: s.D + 1 }));
          setConnectionError("Game ended in a draw!");
          setStatus("game_over");
          setMyTurn(false);
          setTimeout(() => setConnectionError(""), 3000);
        } else {
          // Only give turn to the player who did NOT just move
          if (data.player !== mySymbolRef.current) {
            // ← use ref
            setMyTurn(true);
          }
        }
      });

      socket.on("game_over", (data) => {
        setStatus("game_over");
        setMyTurn(false);
        if (data.winner) {
          if (data.winner === mySymbolRef.current) {
            // ← use ref
            setScores((s) => ({ ...s, me: s.me + 1 }));
            setConnectionError("You win! 🎉");
          } else {
            setScores((s) => ({ ...s, opp: s.opp + 1 }));
            setConnectionError(`${data.winner_username} wins!`);
          }
          setTimeout(() => setConnectionError(""), 3000);
        } else if (data.isDraw) {
          setScores((s) => ({ ...s, D: s.D + 1 }));
          setConnectionError("Game ended in a draw!");
          setTimeout(() => setConnectionError(""), 3000);
        }
      });

      socket.on("challenge_rejected", (data) => {
        console.log("Challenge rejected:", data);
        setStatus("connected");
        setConnectionError(`${data.opponent} declined your challenge`);
        setTimeout(() => setConnectionError(""), 3000);
      });

      socket.on("player_disconnected", (data) => {
        console.log("Player disconnected:", data);
        setConnectionError(data.message);
        setStatus("disconnected");
        setTimeout(() => {
          resetGame();
          disconnect();
        }, 2000);
      });

      socket.on("error", (data) => {
        console.log("Error received:", data);
        setConnectionError(data.message || "Server error");
      });

      socket.on("registered", (data) => {
        console.log("Registered:", data);
        setIsConnected(true);
        setStatus("connected");
        setConnectionError("");
      });
    },
    [mySymbol, opponentName]
  );

  const connectToServer = () => {
    if (!username.trim()) {
      setConnectionError("Please enter a username");
      return;
    }
    setConnectionError("");

    const socket = io(SOCKET_URL, {
      transports: ["websocket"],
      upgrade: false,
    });

    socketRef.current = socket;

    handleSocketEvents(socket);

    socket.on("connect", () => {
      console.log("Connected to server");
      socket.emit("register", { username: username.trim() });
    });

    socket.on("connect_error", (error) => {
      console.error("Connection error:", error);
      setConnectionError("Cannot connect to server. Is it running?");
      setIsConnected(false);
      setStatus("error");
    });

    socket.on("disconnect", (reason) => {
      console.log("Disconnected:", reason);
      setIsConnected(false);
      setStatus("disconnected");
      if (reason === "io server disconnect") {
        setConnectionError("Connection lost. Please reconnect.");
      }
    });
  };

  const send = (event, payload) => {
    const socket = socketRef.current;
    if (socket && socket.connected) {
      console.log(`Sending ${event}:`, payload);
      socket.emit(event, payload);
    } else {
      console.error("Socket not connected");
    }
  };

  const acceptInvite = () => {
    if (!pendingInvite) return;
    send("accept_invite", {
      game_id: pendingInvite.gameId,
      from: pendingInvite.fromId,
    });
    setPendingInvite(null);
  };

  const declineInvite = () => {
    if (!pendingInvite) return;
    send("decline_invite", {
      game_id: pendingInvite.gameId,
      from: pendingInvite.fromId,
    });
    setPendingInvite(null);
  };

  const challengePlayer = (opponentId, opponentUsername) => {
    send("challenge", {
      opponent_id: opponentId,
      opponent_name: opponentUsername,
    });
    setStatus("waiting");
    setOpponentName(opponentUsername);
  };

  const makeMove = (position) => {
    console.log("Making move:", {
      myTurn: myTurnRef.current,
      gameId: gameIdRef.current,
      position,
      currentBoard: boardRef.current,
      status,
    });

    if (!myTurnRef.current) {
      console.log("Not your turn");
      return;
    }
    if (!gameIdRef.current) {
      console.log("No game ID");
      return;
    }
    if (boardRef.current[position] !== null) {
      console.log("Position already filled");
      return;
    }
    if (status !== "playing") {
      console.log("Game not in playing state");
      return;
    }

    // Update local state immediately
    const newBoard = [...boardRef.current];
    newBoard[position] = mySymbol;
    setBoard(newBoard);
    boardRef.current = newBoard;
    setMyTurn(false);

    // Send move to server
    send("make_move", {
      game_id: gameIdRef.current,
      position,
    });

    // Check for immediate win/draw locally
    const winner = checkWinner(newBoard);
    if (winner) {
      setStatus("game_over");
      setScores((s) => ({ ...s, me: s.me + 1 }));
      setConnectionError("You win! 🎉");
      setTimeout(() => setConnectionError(""), 3000);
    } else if (newBoard.every(Boolean)) {
      setStatus("game_over");
      setScores((s) => ({ ...s, D: s.D + 1 }));
      setConnectionError("Draw!");
      setTimeout(() => setConnectionError(""), 3000);
    }
  };

  const resetGame = () => {
    setBoard(Array(9).fill(null));
    boardRef.current = Array(9).fill(null);
    setMyTurn(false);
    setOpponentName("");
    setGameId(null);
    setMySymbol(null);
    setStatus("connected");
    setPendingInvite(null);
  };

  const disconnect = () => {
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setIsConnected(false);
    setStatus("disconnected");
    setOnlineUsers([]);
    resetGame();
  };

  const result = checkWinner(board);
  const isDraw = !result && board.every(Boolean);
  const gameOver = !!result || isDraw;

  let statusText;
  if (gameOver) {
    if (result)
      statusText =
        result.winner === mySymbol ? "You win! 🎉" : `${opponentName} wins`;
    else statusText = "Draw!";
  } else if (status === "playing") {
    statusText = myTurn ? `Your turn (${mySymbol})` : `${opponentName}'s turn`;
  } else if (status === "waiting") {
    statusText = `Waiting for ${opponentName} to accept…`;
  } else {
    statusText = "Select an opponent to start";
  }

  const otherUsers = onlineUsers.filter((u) => u.username !== username);

  return (
    <>
      <div className="noise" />
      <div className="grid-bg" />

      {pendingInvite && (
        <div className="invite-toast">
          <div className="invite-toast-title">Game invite</div>
          <div className="invite-toast-msg">
            <strong style={{ color: "var(--online-color)" }}>
              {pendingInvite.from}
            </strong>{" "}
            wants to play!
          </div>
          <div className="invite-toast-btns">
            <button className="invite-accept" onClick={acceptInvite}>
              Accept
            </button>
            <button className="invite-decline" onClick={declineInvite}>
              Decline
            </button>
          </div>
        </div>
      )}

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

          {!isConnected ? (
            <div className="online-panel" style={{ width: "100%" }}>
              <div className="panel-header">
                <div className="panel-icon">👤</div>
                <div className="panel-title">CONNECT TO PLAY</div>
              </div>
              <div className="connect-form">
                <input
                  className="connect-input"
                  type="text"
                  placeholder="Enter your username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && connectToServer()}
                />
                {connectionError && (
                  <div className="error-box">{connectionError}</div>
                )}
                <button
                  className="proceed-btn"
                  onClick={connectToServer}
                  disabled={!username.trim()}
                  style={{
                    background:
                      "linear-gradient(135deg, var(--online-color), var(--accent))",
                  }}
                >
                  CONNECT
                </button>
              </div>
            </div>
          ) : (
            <>
              {gameId && (
                <div className="scoreboard">
                  <div className="score-player">
                    <span className="score-label">You ({mySymbol})</span>
                    <span
                      className="score-num"
                      style={{ color: "var(--online-color)" }}
                    >
                      {scores.me}
                    </span>
                  </div>
                  <div className="score-divider" />
                  <div className="score-player">
                    <span className="score-label">draws</span>
                    <span className="score-num">{scores.D}</span>
                  </div>
                  <div className="score-divider" />
                  <div className="score-player">
                    <span className="score-label">{opponentName}</span>
                    <span
                      className="score-num"
                      style={{ color: "var(--x-color)" }}
                    >
                      {scores.opp}
                    </span>
                  </div>
                </div>
              )}

              <div className="status-bar">
                <span className="status-text">{statusText}</span>
              </div>

              <div className="board-wrap">
                <div className="board">
                  {board.map((cell, i) => {
                    const winLine = result?.line ?? [];
                    const isWin = winLine.includes(i);
                    const disabled = gameOver || !myTurn || !gameId || !!cell;
                    return (
                      <div
                        key={i}
                        className={[
                          "cell",
                          cell ? "filled" : "",
                          disabled && !cell ? "disabled" : "",
                          isWin ? "win-cell" : "",
                        ].join(" ")}
                        onClick={() => makeMove(i)}
                      >
                        {cell === "X" && <XSymbol />}
                        {cell === "O" && <OSymbol />}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div style={{ display: "flex", gap: "10px", width: "100%" }}>
                <button
                  className="btn-ghost"
                  onClick={resetGame}
                  style={{ flex: 1 }}
                >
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
                  new game
                </button>
                <button
                  className="btn-ghost"
                  onClick={disconnect}
                  style={{
                    flex: 1,
                    borderColor: "rgba(255,77,109,0.4)",
                    color: "var(--x-color)",
                  }}
                >
                  <svg
                    width="13"
                    height="13"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                  disconnect
                </button>
              </div>
            </>
          )}
        </div>

        {isConnected && (
          <div className="online-panel">
            <div className="panel-header">
              <div className="panel-icon">🌐</div>
              <div className="panel-title">ONLINE PLAYERS</div>
            </div>

            {status === "waiting" ? (
              <div className="waiting-panel">
                <div className="thinking-dots">
                  <div className="thinking-dot" />
                  <div className="thinking-dot" />
                  <div className="thinking-dot" />
                </div>
                <div className="waiting-text">
                  Waiting for {opponentName} to accept…
                </div>
              </div>
            ) : (
              <div className="player-list">
                {otherUsers.length > 0 ? (
                  otherUsers.map((user) => (
                    <div key={user.id} className="player-item">
                      <div className="player-info">
                        <div className="player-status" />
                        <span className="player-name">{user.username}</span>
                      </div>
                      <button
                        className="challenge-btn"
                        onClick={() => challengePlayer(user.id, user.username)}
                        disabled={status === "playing"}
                      >
                        CHALLENGE
                      </button>
                    </div>
                  ))
                ) : (
                  <div className="waiting-panel">
                    <div className="waiting-text">No other players online</div>
                    <div
                      className="waiting-text"
                      style={{ fontSize: "9px", marginTop: "8px" }}
                    >
                      Share this game with friends!
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="panel-divider" />
            <div className="info-box">
              Logged in as:{" "}
              <strong style={{ color: "var(--online-color)" }}>
                {username}
              </strong>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
