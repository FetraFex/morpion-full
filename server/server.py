"""
Tic Tac Toe — WebSocket Multiplayer Server
==========================================
Requirements:
    pip install fastapi uvicorn

Run:
    python server.py
    (listens on ws://127.0.0.1:8000/ws)

Optional AI endpoints (if you use Vs IA / Vs IS modes):
    pip install scikit-learn numpy
"""

import asyncio
import json
import uuid
from typing import Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI()

# Allow all origins so your React dev server can connect freely.
# Tighten this in production.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── In-memory state ──────────────────────────────────────────────────────────

class Player:
    def __init__(self, ws: WebSocket, username: str):
        self.id       = str(uuid.uuid4())
        self.ws       = ws
        self.username = username
        self.game_id: Optional[str] = None

    def to_dict(self):
        return {"id": self.id, "username": self.username}


class Game:
    def __init__(self, game_id: str, player_x: Player, player_o: Player):
        self.id       = game_id
        self.players  = {player_x.id: "X", player_o.id: "O"}
        self.sockets  = {player_x.id: player_x, player_o.id: player_o}
        self.board    = [""] * 9
        self.turn     = "X"   # X always goes first

    def current_player_id(self) -> str:
        return next(pid for pid, sym in self.players.items() if sym == self.turn)

    def apply_move(self, player_id: str, position: int) -> bool:
        """Returns True if the move is legal."""
        if self.players.get(player_id) != self.turn:
            return False
        if position < 0 or position > 8:
            return False
        if self.board[position] != "":
            return False
        self.board[position] = self.turn
        self.turn = "O" if self.turn == "X" else "X"
        return True

    def check_winner(self) -> Optional[str]:
        lines = [(0,1,2),(3,4,5),(6,7,8),(0,3,6),(1,4,7),(2,5,8),(0,4,8),(2,4,6)]
        for a, b, c in lines:
            if self.board[a] and self.board[a] == self.board[b] == self.board[c]:
                return self.board[a]
        return None

    def is_draw(self) -> bool:
        return all(cell != "" for cell in self.board) and not self.check_winner()


# Global registries
connected: dict[str, Player] = {}   # player_id → Player
games:     dict[str, Game]   = {}   # game_id   → Game


# ── Helpers ──────────────────────────────────────────────────────────────────

async def send(player: Player, data: dict):
    try:
        await player.ws.send_text(json.dumps(data))
    except Exception:
        pass


async def broadcast_user_list():
    """Push the current lobby list to every connected player not in a game."""
    user_list = [p.to_dict() for p in connected.values()]
    payload   = {"type": "user_list", "users": user_list}
    for player in list(connected.values()):
        await send(player, payload)


# ── WebSocket endpoint ────────────────────────────────────────────────────────

@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket, username: str = "Anonymous"):
    await ws.accept()

    player = Player(ws, username.strip() or "Anonymous")
    connected[player.id] = player
    print(f"[+] {player.username} ({player.id}) connected — {len(connected)} online")

    await broadcast_user_list()

    try:
        while True:
            raw  = await ws.receive_text()
            data = json.loads(raw)
            msg_type = data.get("type")

            # ── Challenge another player ──────────────────────────────────
            if msg_type == "challenge":
                opponent_id = data.get("opponent_id")
                opponent    = connected.get(opponent_id)

                if not opponent:
                    await send(player, {"type": "error", "message": "Player not found or disconnected"})
                    continue

                if opponent.game_id:
                    await send(player, {"type": "error", "message": f"{opponent.username} is already in a game"})
                    continue

                game_id = str(uuid.uuid4())
                await send(opponent, {
                    "type":    "game_invite",
                    "from":    player.username,
                    "from_id": player.id,
                    "game_id": game_id,
                })
                print(f"[~] {player.username} challenged {opponent.username}")

            # ── Accept invite ────────────────────────────────────────────
            elif msg_type == "accept_invite":
                game_id     = data.get("game_id")
                inviter_name = data.get("from")

                # Find the inviter by username (fallback: search connected)
                inviter = next(
                    (p for p in connected.values() if p.username == inviter_name),
                    None,
                )
                if not inviter:
                    await send(player, {"type": "error", "message": "Challenger disconnected"})
                    continue

                # X = inviter (challenger), O = accepter
                game = Game(game_id, inviter, player)
                games[game_id]       = game
                inviter.game_id      = game_id
                player.game_id       = game_id

                # Notify both players
                await send(inviter, {
                    "type":        "game_start",
                    "game_id":     game_id,
                    "opponent":    player.username,
                    "your_symbol": "X",
                    "my_turn":     True,   # X goes first
                })
                await send(player, {
                    "type":        "game_start",
                    "game_id":     game_id,
                    "opponent":    inviter.username,
                    "your_symbol": "O",
                    "my_turn":     False,
                })
                print(f"[G] Game {game_id[:8]} started: {inviter.username}(X) vs {player.username}(O)")
                await broadcast_user_list()

            # ── Decline invite ───────────────────────────────────────────
            elif msg_type == "decline_invite":
                inviter_name = data.get("from")
                inviter = next(
                    (p for p in connected.values() if p.username == inviter_name),
                    None,
                )
                if inviter:
                    await send(inviter, {
                        "type":     "challenge_rejected",
                        "opponent": player.username,
                    })

            # ── Make a move ──────────────────────────────────────────────
            elif msg_type == "make_move":
                game_id  = data.get("game_id")
                position = data.get("position")
                game     = games.get(game_id)

                if not game:
                    await send(player, {"type": "error", "message": "Game not found"})
                    continue

                if not game.apply_move(player.id, position):
                    await send(player, {"type": "error", "message": "Illegal move"})
                    continue

                player_symbol = "X" if game.turn == "O" else "O"  # turn already flipped

                # Broadcast the move to both players
                move_payload = {
                    "type":     "game_move",
                    "position": position,
                    "player":   player_symbol,
                }
                for p in game.sockets.values():
                    await send(p, move_payload)

                # Check end conditions
                winner = game.check_winner()
                if winner or game.is_draw():
                    end_payload = {
                        "type":   "game_over",
                        "winner": winner,  # None → draw
                    }
                    for p in game.sockets.values():
                        await send(p, end_payload)
                        p.game_id = None
                    del games[game_id]
                    print(f"[G] Game {game_id[:8]} over — winner: {winner or 'draw'}")
                    await broadcast_user_list()

    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"[!] Error for {player.username}: {e}")
    finally:
        # Clean up
        connected.pop(player.id, None)

        # If they were in a game, notify the opponent
        if player.game_id and player.game_id in games:
            game = games[player.game_id]
            for pid, p in game.sockets.items():
                if pid != player.id:
                    await send(p, {
                        "type":    "error",
                        "message": f"{player.username} disconnected — game ended",
                    })
                    p.game_id = None
            del games[player.game_id]

        print(f"[-] {player.username} disconnected — {len(connected)} online")
        await broadcast_user_list()


# ── Optional: stub AI endpoints ───────────────────────────────────────────────
# These let the Vs IA / Vs IS modes work too.
# Replace the logic with your real ML model.

from fastapi import Request
from fastapi.responses import JSONResponse

@app.post("/predict")
async def predict(request: Request):
    body = await request.json()
    # features = body.get("features", [])
    # TODO: load your logistic regression model and return a real prediction
    import random
    return JSONResponse({
        "win_probability": round(random.uniform(0.2, 0.8), 4),
        "prediction":      random.choice([-1, 0, 1]),
        "message":         "stub prediction — replace with real model",
    })

@app.post("/hybrid-move")
async def hybrid_move(request: Request):
    body  = await request.json()
    board = body.get("board", [""] * 9)  # list of "X", "O", or ""

    # Simple heuristic fallback until you plug in your real hybrid engine
    available = [i for i, cell in enumerate(board) if cell == ""]
    move = available[0] if available else -1

    new_board = board[:]
    if move != -1:
        new_board[move] = "O"

    return JSONResponse({
        "move":    move,
        "score":   0.5,
        "board":   new_board,
        "message": "stub hybrid move — replace with real minimax+ML engine",
    })


# ── Entry point ───────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8000, log_level="info")
