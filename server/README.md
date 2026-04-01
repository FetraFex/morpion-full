# Tic Tac Toe — Multiplayer Server

## Quick start

```bash
# 1. Install dependencies (one-time)
pip install fastapi uvicorn

# 2. Start the server
python server.py
```

Server runs at `http://127.0.0.1:8000`  
WebSocket endpoint: `ws://127.0.0.1:8000/ws`

---

## How it works

| Message (client → server) | Purpose |
|---|---|
| `challenge` | Send a game invite to another player |
| `accept_invite` | Accept an incoming invite → starts the game |
| `decline_invite` | Decline an invite → notifies challenger |
| `make_move` | Place a piece on the board |

| Message (server → client) | Purpose |
|---|---|
| `user_list` | Full lobby list, sent on every connect/disconnect |
| `game_invite` | Incoming challenge from another player |
| `game_start` | Game is starting; includes `your_symbol` and `my_turn` |
| `game_move` | Opponent made a move |
| `game_over` | Game ended; includes `winner` (null = draw) |
| `challenge_rejected` | Your challenge was declined |
| `error` | Something went wrong |

---

## AI endpoints (optional)

`POST /predict` — used by **Vs IA** (logistic regression) mode  
`POST /hybrid-move` — used by **Vs IS** (hybrid minimax+ML) mode  

Both return stub responses right now. Replace the logic with your real model.

---

## Production tips

- Change `host="127.0.0.1"` → `host="0.0.0.0"` to accept external connections
- Use `wss://` (TLS) in production and update `SOCKET_URL` in the React app
- Replace `allow_origins=["*"]` with your actual frontend domain
