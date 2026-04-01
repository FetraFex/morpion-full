import { WINNING_COMBOS } from "./constants";

export function checkWinner(board) {
  for (const [a, b, c] of WINNING_COMBOS) {
    if (board[a] && board[a] === board[b] && board[a] === board[c])
      return { winner: board[a], line: [a, b, c] };
  }
  return null;
}

export function boardToFeatures(board) {
  const features = new Array(18).fill(0);
  for (let i = 0; i < 9; i++) {
    if (board[i] === "X") features[i] = 1;
    else if (board[i] === "O") features[i + 9] = 1;
  }
  return features;
}
