export const WINNING_COMBOS = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export const API_BASE_URL = "https://morpion-full-python-server.onrender.com";
export const SOCKET_URL = "https://morpion-full.onrender.com"; // Socket.IO server port

export const POS_LABEL = [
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

// Import icons will be handled in the component that uses them
export const MODES = [
  {
    id: "2p",
    label: "Two Players",
    tag: "LOCAL",
    desc: "Classic head-to-head on the same device. No AI, just brains.",
    iconName: "TwoPlayerIcon",
    cls: "two",
    badge: null,
    p2: "Player 2",
    aiFunction: null,
    online: false,
  },
  {
    id: "ia",
    label: "Vs IA",
    tag: "Machine Learning",
    desc: "Logistic regression trained on minimax game data. Calculated, statistical, beatable.",
    iconName: "VsIAIcon",
    cls: "ia",
    badge: "ML",
    p2: "IA",
    aiFunction: null, // Will be imported from ai.js
    online: false,
  },
  {
    id: "is",
    label: "Vs IS",
    tag: "Hybrid Engine",
    desc: "Minimax depth-3 with ML model evaluation at every node. Adaptive, ruthless, unpredictable.",
    iconName: "VsISIcon",
    cls: "is",
    badge: "HYBRID",
    p2: "IS",
    aiFunction: null, // Will be imported from ai.js
    online: false,
  },
  {
    id: "online",
    label: "Online Multiplayer",
    tag: "SOCKET",
    desc: "Play against real players online. Challenge friends or random opponents.",
    iconName: "OnlineIcon",
    cls: "online",
    badge: "ONLINE",
    p2: "Opponent",
    aiFunction: null,
    online: true,
  },
];
