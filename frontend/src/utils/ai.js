import { API_BASE_URL } from "./constants";
import { boardToFeatures, checkWinner } from "./gameLogic";

export async function getAIMoveLogistic(board, aiPlayer = "O") {
  try {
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
      return { move: getHeuristicMove(board, aiPlayer), apiData: null };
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
    return {
      move: getHeuristicMove(board, aiPlayer),
      apiData: { type: "logistic", error: error.message },
    };
  }
}

export async function getHybridMove(board, aiPlayer = "O") {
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
    return {
      move: getHeuristicMove(board, aiPlayer),
      apiData: { type: "hybrid", error: error.message },
    };
  }
}

export function getHeuristicMove(board, aiPlayer) {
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
