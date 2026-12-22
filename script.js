const board = document.getElementById("board");

const directions = [
  [1, 0], [-1, 0],
  [0, 1], [0, -1],
  [1, -1], [-1, 1]
];

const cells = [];
const cellSet = new Set();

for (let r = -4; r <= 4; r++) {
  for (let q = Math.max(-4, -r - 4);
       q <= Math.min(4, -r + 4); q++) {
    const k = `${q},${r}`;
    cells.push({ q, r, k });
    cellSet.add(k);
  }
}

let game = {};
let mode = "local";
let difficulty = "medium";
let selected = [];
let gameOver = false;
let computerBusy = false;

function initialBoard() {
  const b = {};

  cells.forEach(c => b[c.k] = null);

  // Black marbles
  for (let q = 0; q <= 4; q++) b[`${q},-4`] = "B";
  for (let q = -1; q <= 4; q++) b[`${q},-3`] = "B";
  for (let q = 0; q <= 2; q++) b[`${q},-2`] = "B";

  // White marbles
  for (let q = -2; q <= 0; q++) b[`${q},2`] = "W";
  for (let q = -4; q <= 1; q++) b[`${q},3`] = "W";
  for (let q = -4; q <= 0; q++) b[`${q},4`] = "W";

  return b;
}

function neighbor(k, d) {
  const [q, r] = k.split(",").map(Number);
  return `${q + directions[d][0]},${r + directions[d][1]}`;
}

function count(color) {
  return Object.values(game.board).filter(v => v === color).length;
}

function captures() {
  return {
    W: 14 - count("W"),
    B: 14 - count("B")
  };
}

function position(q, r) {
  return {
    x: 310 + (q + r / 2) * 48,
    y: 280 + r * 41.6
  };
}

function startGame(selectedMode) {
  mode = selectedMode;
  difficulty = document.getElementById("difficulty").value;

  document.getElementById("menuScreen").classList.add("hidden");
  document.getElementById("gameScreen").classList.remove("hidden");

  restartGame();
}

function backToMenu() {
  document.getElementById("gameScreen").classList.add("hidden");
  document.getElementById("menuScreen").classList.remove("hidden");
  document.getElementById("resultModal").classList.add("hidden");
}

function restartGame() {
  game = {
    board: initialBoard(),
    turn: "W",
    moves: 0
  };

  selected = [];
  gameOver = false;
  computerBusy = false;

  document.getElementById("resultModal").classList.add("hidden");

  render();
  updateStatus("Your turn", "Select a marble to begin.");
}

function clearSelection() {
  selected = [];
  render();
}

function isAdjacent(a, b) {
  return directions.some((_, d) => neighbor(a, d) === b);
}

function groupAxis(group) {
  if (group.length < 2) return null;

  const a = group[0].split(",").map(Number);
  const b = group[1].split(",").map(Number);

  return [b[0] - a[0], b[1] - a[1]];
}

function isInline(group, direction) {
  if (group.length === 1) return true;

  const axis = groupAxis(group);
  const d = directions[direction];

  return (
    (d[0] === axis[0] && d[1] === axis[1]) ||
    (d[0] === -axis[0] && d[1] === -axis[1])
  );
}

function sortGroup(group, direction) {
  const d = directions[direction];

  return [...group].sort((a, b) => {
    const [aq, ar] = a.split(",").map(Number);
    const [bq, br] = b.split(",").map(Number);

    return (aq * d[0] + ar * d[1]) -
           (bq * d[0] + br * d[1]);
  });
}

// Checks and creates one legal move.
function makeMove(sourceBoard, group, direction, color) {
  const b = { ...sourceBoard };
  const ordered = sortGroup(group, direction);

  if (isInline(group, direction)) {
    const front = ordered[ordered.length - 1];
    let cursor = neighbor(front, direction);
    const enemies = [];

    while (cellSet.has(cursor) && b[cursor] &&
           b[cursor] !== color) {
      enemies.push(cursor);
      cursor = neighbor(cursor, direction);
    }

    // Maximum push strength is 3 vs 2.
    if (enemies.length >= group.length || enemies.length > 2) {
      return null;
    }

    if (cellSet.has(cursor) && b[cursor]) {
      return null;
    }

    // Move the opponent chain.
    for (let i = enemies.length - 1; i >= 0; i--) {
      const destination = neighbor(enemies[i], direction);

      if (cellSet.has(destination)) {
        b[destination] = b[enemies[i]];
      }

      b[enemies[i]] = null;
    }

    // Move our own marbles.
    for (let i = ordered.length - 1; i >= 0; i--) {
      const destination = neighbor(ordered[i], direction);

      if (!cellSet.has(destination) || b[destination]) {
        return null;
      }

      b[destination] = b[ordered[i]];
      b[ordered[i]] = null;
    }

    return {
      board: b,
      pushed: enemies.length,
      destinations: group.map(k => neighbor(k, direction))
    };
  }

  // Broadside movement.
  const destinations = group.map(k => neighbor(k, direction));

  for (const dest of destinations) {
    if (!cellSet.has(dest) || b[dest]) return null;
  }

  group.forEach(k => b[k] = null);
  destinations.forEach(k => b[k] = color);

  return {
    board: b,
    pushed: 0,
    destinations
  };
}

function getMoves(color) {
  const found = new Map();

  // Generate groups along the three unique axes.
  for (const c of cells) {
    if (game.board[c.k] !== color) continue;

    for (const d of [0, 2, 4]) {
      let group = [c.k];

      for (let length = 1; length <= 3; length++) {
        if (length > 1) {
          const next = neighbor(group[group.length - 1], d);

          if (!cellSet.has(next) || game.board[next] !== color) {
            break;
          }

          group.push(next);
        }

        // Keep only groups whose first member is
        // the earliest cell along their axis.
        const sorted = sortGroup(group, d);

        if (sorted[0] !== c.k) continue;

        for (let direction = 0; direction < 6; direction++) {
          const result = makeMove(
            game.board, group, direction, color
          );

          if (!result) continue;

          const signature = cells.map(c =>
            result.board[c.k] || "-"
          ).join("");

          if (!found.has(signature)) {
            found.set(signature, {
              ...result,
              group: [...group],
              direction
            });
          }
        }
      }
    }
  }

  return [...found.values()];
}

function chooseMarble(k) {
  if (gameOver || computerBusy) return;
  if (mode === "ai" && game.turn === "B") return;

  if (game.board[k] === game.turn) {
    if (selected.includes(k)) {
      selected = selected.filter(x => x !== k);
      render();
      return;
    }

    if (selected.length === 0) {
      selected = [k];
    } else if (selected.length < 3 &&
               selected.every(x => isAdjacent(x, k))) {

      const combined = [...selected, k];
      const coords = combined.map(x =>
        x.split(",").map(Number)
      );

      const [q0, r0] = coords[0];

      const aligned = coords.every(([q, r]) =>
        q === q0 || r === r0 || q + r === q0 + r0
      );

      selected = aligned ? combined : [k];
    } else {
      selected = [k];
    }

    render();
    return;
  }

  if (selected.length === 0) return;

  const moves = getMoves(game.turn);

  const move = moves.find(m =>
    m.group.length === selected.length &&
    m.group.every(k => selected.includes(k)) &&
    m.destinations.includes(k)
  );

  if (move) {
    playMove(move);
  }
}

function playMove(move) {
  if (gameOver) return;

  game.board = move.board;
  game.moves++;
  game.turn = game.turn === "W" ? "B" : "W";
  selected = [];

  render();

  const score = captures();

  if (score.W >= 6) {
    finish("W");
    return;
  }

  if (score.B >= 6) {
    finish("B");
    return;
  }

  if (mode === "ai" && game.turn === "B") {
    updateStatus("Computer thinking...", "The computer is choosing a move.");
    computerBusy = true;

    setTimeout(computerTurn, 550);
  } else {
    updateStatus(
      `${game.turn === "W" ? "White" : "Black"}'s turn`,
      move.pushed
        ? `Pushed ${move.pushed} opposing marble(s)!`
        : "Select your marbles to move."
    );
  }
}

// Computer evaluates possible legal moves.
function evaluateMove(move) {
  const b = move.board;
  const oldWhite = count("W");
  const newWhite = Object.values(b).filter(x => x === "W").length;

  let score = (oldWhite - newWhite) * 120;
  score += move.pushed * 12;

  // Encourage a compact formation near the middle.
  for (const c of cells) {
    if (b[c.k] === "B") {
      const distance = Math.max(
        Math.abs(c.q),
        Math.abs(c.r),
        Math.abs(c.q + c.r)
      );

      score += (4 - distance) * 1.5;
    }
  }

  // Avoid isolated marbles.
  for (const c of cells) {
    if (b[c.k] !== "B") continue;

    const connected = directions.some((_, d) =>
      b[neighbor(c.k, d)] === "B"
    );

    if (!connected) score -= 9;
  }

  if (difficulty === "easy") score += Math.random() * 35;
  if (difficulty === "medium") score += Math.random() * 8;

  return score;
}

function computerTurn() {
  if (gameOver || game.turn !== "B") {
    computerBusy = false;
    return;
  }

  const moves = getMoves("B");

  if (moves.length === 0) {
    computerBusy = false;
    finish("W");
    return;
  }

  let ranked = moves.map(move => ({
    move,
    score: evaluateMove(move)
  }));

  if (difficulty === "hard") {
    // Penalize moves that give the opponent an easy push.
    ranked = ranked.map(item => {
      const oldTurn = game.turn;
      game.turn = "W";

      const replies = getMoves("W");
      const threat = replies.reduce(
        (best, reply) => Math.max(best, reply.pushed),
        0
      );

      game.turn = oldTurn;

      return {
        ...item,
        score: item.score - threat * 18
      };
    });
  }

  ranked.sort((a, b) => b.score - a.score);

  computerBusy = false;
  playMove(ranked[0].move);
}

function updateStatus(title, message) {
  document.getElementById("statusTitle").textContent = title;
  document.getElementById("statusText").textContent = message;
}

function finish(winner) {
  gameOver = true;

  const title = winner === "W"
    ? (mode === "ai" ? "You win!" : "White wins!")
    : (mode === "ai" ? "Computer wins!" : "Black wins!");

  document.getElementById("resultTitle").textContent = title;
  document.getElementById("resultText").textContent =
    "Six opposing marbles have been captured!";

  document.getElementById("resultModal").classList.remove("hidden");

  updateStatus("Game complete", title);
}

// Draw the wooden hexagonal board.
function render() {
  board.innerHTML = `
    <defs>
      <radialGradient id="wood">
        <stop stop-color="#f5d9a7"/>
        <stop offset="1" stop-color="#9a6535"/>
      </radialGradient>

      <radialGradient id="whiteMarble" cx="30%" cy="25%">
        <stop stop-color="#ffffff"/>
        <stop offset=".5" stop-color="#edf4eb"/>
        <stop offset="1" stop-color="#788d83"/>
      </radialGradient>

      <radialGradient id="blackMarble" cx="30%" cy="25%">
        <stop stop-color="#858c95"/>
        <stop offset=".5" stop-color="#25292e"/>
        <stop offset="1" stop-color="#030405"/>
      </radialGradient>

      <filter id="whiteGlow" x="-100%" y="-100%" width="300%" height="300%">
        <feGaussianBlur stdDeviation="5" result="blur"/>
        <feMerge>
          <feMergeNode in="blur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>

      <filter id="blueGlow" x="-100%" y="-100%" width="300%" height="300%">
        <feGaussianBlur stdDeviation="5" result="blur"/>
        <feMerge>
          <feMergeNode in="blur"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
    </defs>

    <path d="M310 26 L530 153 L530 407 L310 534 L90 407 L90 153 Z"
      fill="url(#wood)" stroke="#704521" stroke-width="9"/>

    <path d="M310 38 L518 158 L518 402 L310 522 L102 402 L102 158 Z"
      fill="none" stroke="#f5d8a4" stroke-width="2"/>
  `;

  const moves = selected.length ? getMoves(game.turn) : [];

  cells.forEach(c => {
    const { x, y } = position(c.q, c.r);
    const color = game.board[c.k];

    const group = document.createElementNS(
      "http://www.w3.org/2000/svg", "g"
    );

    group.style.cursor = "pointer";
    group.addEventListener("click", () => chooseMarble(c.k));

    const hole = document.createElementNS(
      "http://www.w3.org/2000/svg", "circle"
    );

    hole.setAttribute("cx", x);
    hole.setAttribute("cy", y);
    hole.setAttribute("r", 20);
    hole.setAttribute("fill", "#8d5c30");
    hole.setAttribute("opacity", ".6");

    group.appendChild(hole);

    const rim = document.createElementNS(
      "http://www.w3.org/2000/svg", "circle"
    );

    rim.setAttribute("cx", x);
    rim.setAttribute("cy", y);
    rim.setAttribute("r", 17);
    rim.setAttribute("fill", "#d7ad76");
    rim.setAttribute("stroke", "#f2d19d");
    rim.setAttribute("stroke-width", "2");

    group.appendChild(rim);

    const isSelected = selected.includes(c.k);

    const possible = moves.some(m =>
      m.group.length === selected.length &&
      m.group.every(k => selected.includes(k)) &&
      m.destinations.includes(c.k)
    );

    if (isSelected || possible) {
      const ring = document.createElementNS(
        "http://www.w3.org/2000/svg", "circle"
      );

      ring.setAttribute("cx", x);
      ring.setAttribute("cy", y);
      ring.setAttribute("r", isSelected ? 23 : 21);
      ring.setAttribute("fill", "none");
      ring.setAttribute("stroke", "#8ceaff");
      ring.setAttribute("stroke-width", "4");
      ring.setAttribute("filter", "url(#blueGlow)");

      group.appendChild(ring);
    }

    if (color) {
      const marble = document.createElementNS(
        "http://www.w3.org/2000/svg", "circle"
      );

      marble.setAttribute("cx", x);
      marble.setAttribute("cy", y);
      marble.setAttribute("r", 14);
      marble.setAttribute(
        "fill",
        color === "W"
          ? "url(#whiteMarble)"
          : "url(#blackMarble)"
      );

      marble.setAttribute(
        "stroke",
        color === "W" ? "#eaffff" : "#7b8c98"
      );

      marble.setAttribute("stroke-width", "1");

      marble.setAttribute(
        "filter",
        color === "W"
          ? "url(#whiteGlow)"
          : "url(#blueGlow)"
      );

      group.appendChild(marble);

      const shine = document.createElementNS(
        "http://www.w3.org/2000/svg", "ellipse"
      );

      shine.setAttribute("cx", x - 4);
      shine.setAttribute("cy", y - 6);
      shine.setAttribute("rx", 4);
      shine.setAttribute("ry", 2.5);
      shine.setAttribute("fill", "#ffffff");
      shine.setAttribute("opacity", color === "W" ? ".9" : ".5");

      group.appendChild(shine);
    }

    board.appendChild(group);
  });

  const score = captures();

  document.getElementById("whiteCount").textContent = score.W;
  document.getElementById("blackCount").textContent = score.B;

  document.getElementById("turnLabel").textContent =
    game.turn === "W" ? "WHITE TO MOVE" : "BLACK TO MOVE";

  document.getElementById("turnName").textContent =
    mode === "ai"
      ? (game.turn === "W" ? "You (White)" : "Computer")
      : (game.turn === "W" ? "White" : "Black");
}

// Start with a fresh board when the script loads.
restartGame();
document.getElementById("gameScreen").classList.add("hidden");
