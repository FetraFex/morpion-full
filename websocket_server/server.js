const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");
const { v4: uuidv4 } = require("uuid");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "https://tictacdou.vercel.app/", // Your React app URL
    methods: ["GET", "POST"],
    credentials: true,
  },
});

// Store game state
const users = new Map(); // socketId -> { username, socketId }
const games = new Map(); // gameId -> { players, board, currentTurn, status }
const pendingChallenges = new Map(); // challengerId -> { opponentId, opponentName, gameId }

// Helper function to get user by username
const getUserByUsername = (username) => {
  for (const [socketId, user] of users.entries()) {
    if (user.username === username) {
      return { socketId, ...user };
    }
  }
  return null;
};

// Helper function to check winner
const checkWinner = (board) => {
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

  for (const [a, b, c] of WINNING_COMBOS) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line: [a, b, c] };
    }
  }
  return null;
};

// Socket.IO connection handling
io.on("connection", (socket) => {
  console.log(`New connection: ${socket.id}`);

  let currentUser = null;

  // Handle user registration
  socket.on("register", (data) => {
    const { username } = data;

    // Check if username is already taken
    const existingUser = getUserByUsername(username);
    if (existingUser) {
      socket.emit("error", { message: "Username already taken" });
      return;
    }

    currentUser = { username, socketId: socket.id };
    users.set(socket.id, currentUser);

    // Send current user list to everyone
    const userList = Array.from(users.values()).map((user) => ({
      id: user.socketId,
      username: user.username,
    }));
    io.emit("user_list", { users: userList });

    socket.emit("registered", { success: true, username });
    console.log(`User registered: ${username}`);
  });

  // Handle challenge
  socket.on("challenge", (data) => {
    const { opponent_id, opponent_name } = data;
    const challenger = users.get(socket.id);

    if (!challenger) {
      socket.emit("error", { message: "You are not registered" });
      return;
    }

    const gameId = uuidv4();
    pendingChallenges.set(socket.id, {
      opponentId: opponent_id,
      opponentName: opponent_name,
      gameId,
    });

    // Send invite to opponent
    io.to(opponent_id).emit("game_invite", {
      from: challenger.username,
      from_id: socket.id,
      game_id: gameId,
    });

    console.log(`Challenge from ${challenger.username} to ${opponent_name}`);
  });

  // Handle accept invite
  socket.on("accept_invite", (data) => {
    const { game_id, from } = data;
    const accepter = users.get(socket.id);
    const challengerInfo = pendingChallenges.get(from);

    if (!challengerInfo || challengerInfo.gameId !== game_id) {
      socket.emit("error", { message: "Invalid or expired invitation" });
      return;
    }

    const challenger = users.get(from);
    if (!challenger) {
      socket.emit("error", { message: "Challenger no longer connected" });
      return;
    }

    // Create new game
    const game = {
      id: game_id,
      players: {
        [from]: { username: challenger.username, symbol: "X" },
        [socket.id]: { username: accepter.username, symbol: "O" },
      },
      board: Array(9).fill(null),
      currentTurn: from, // X goes first
      status: "active",
      moves: [],
    };

    games.set(game_id, game);

    // Join both players to the game room
    io.sockets.sockets.get(from)?.join(game_id);
    io.sockets.sockets.get(socket.id)?.join(game_id);

    // Notify both players
    io.to(from).emit("game_start", {
      game_id,
      opponent: accepter.username,
      your_symbol: "X",
      my_turn: true,
    });

    io.to(socket.id).emit("game_start", {
      game_id,
      opponent: challenger.username,
      your_symbol: "O",
      my_turn: false,
    });

    // Clean up pending challenge
    pendingChallenges.delete(from);

    console.log(
      `Game started: ${game_id} between ${challenger.username} and ${accepter.username}`
    );
  });

  // Handle decline invite
  socket.on("decline_invite", (data) => {
    const { game_id, from } = data;
    const challenger = users.get(from);

    if (challenger) {
      io.to(from).emit("challenge_rejected", {
        opponent: users.get(socket.id)?.username,
      });
    }

    pendingChallenges.delete(from);
    console.log(`Challenge declined by ${users.get(socket.id)?.username}`);
  });

  // Handle make move
  socket.on("make_move", (data) => {
    const { game_id, position } = data;
    const game = games.get(game_id);
    const player = users.get(socket.id);

    if (!game || !player) {
      socket.emit("error", { message: "Game or player not found" });
      return;
    }

    // Check if it's player's turn
    if (game.currentTurn !== socket.id) {
      socket.emit("error", { message: "Not your turn" });
      return;
    }

    // Check if position is valid
    if (game.board[position] !== null) {
      socket.emit("error", { message: "Invalid move" });
      return;
    }

    const playerSymbol = game.players[socket.id].symbol;
    game.board[position] = playerSymbol;
    game.moves.push({ position, player: playerSymbol, timestamp: Date.now() });

    // Check for winner
    const winner = checkWinner(game.board);
    const isDraw = !winner && game.board.every((cell) => cell !== null);

    if (winner) {
      game.status = "finished";
      const winnerUsername = game.players[socket.id].username;

      // Notify both players about game over
      io.to(game_id).emit("game_over", {
        winner: winner.winner,
        winner_username: winnerUsername,
        line: winner.line,
      });

      // Clean up game
      games.delete(game_id);
    } else if (isDraw) {
      game.status = "finished";

      io.to(game_id).emit("game_over", {
        winner: null,
        isDraw: true,
      });

      games.delete(game_id);
    } else {
      // Switch turn
      const otherPlayerId = Object.keys(game.players).find(
        (id) => id !== socket.id
      );
      game.currentTurn = otherPlayerId;

      // Notify both players about the move
      io.to(game_id).emit("game_move", {
        position,
        player: playerSymbol,
        next_turn: game.players[otherPlayerId].username,
      });
    }
  });

  // Handle rematch request
  socket.on("rematch", (data) => {
    const { game_id } = data;
    const game = games.get(game_id);

    if (game) {
      // Reset game
      game.board = Array(9).fill(null);
      game.currentTurn = Object.keys(game.players)[0]; // X goes first
      game.status = "active";
      game.moves = [];

      // Notify both players
      io.to(game_id).emit("game_restart", {
        board: game.board,
        currentTurn: game.currentTurn,
      });
    }
  });

  // Handle disconnection
  socket.on("disconnect", () => {
    console.log(`Disconnected: ${socket.id}`);

    const user = users.get(socket.id);
    if (user) {
      console.log(`User disconnected: ${user.username}`);

      // Clean up any games this user was in
      for (const [gameId, game] of games.entries()) {
        if (game.players[socket.id]) {
          const otherPlayerId = Object.keys(game.players).find(
            (id) => id !== socket.id
          );
          if (otherPlayerId) {
            io.to(otherPlayerId).emit("player_disconnected", {
              message: `${user.username} has disconnected`,
            });
          }
          games.delete(gameId);
        }
      }

      // Clean up pending challenges from this user
      pendingChallenges.delete(socket.id);
      for (const [challengerId, challenge] of pendingChallenges.entries()) {
        if (challenge.opponentId === socket.id) {
          pendingChallenges.delete(challengerId);
          io.to(challengerId).emit("challenge_rejected", {
            opponent: user.username,
            reason: "disconnected",
          });
        }
      }

      users.delete(socket.id);

      // Update user list for all clients
      const userList = Array.from(users.values()).map((user) => ({
        id: user.socketId,
        username: user.username,
      }));
      io.emit("user_list", { users: userList });
    }
  });
});

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    users: users.size,
    games: games.size,
  });
});

// Get active games (admin endpoint)
app.get("/games", (req, res) => {
  const activeGames = Array.from(games.entries()).map(([id, game]) => ({
    id,
    players: Object.values(game.players).map((p) => p.username),
    status: game.status,
    moves: game.moves.length,
  }));
  res.json({ games: activeGames });
});

const PORT = process.env.PORT || 8001;
server.listen(PORT, () => {
  console.log(`Socket.IO server running on port ${PORT}`);
});
