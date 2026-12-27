const $ = selector => document.querySelector(selector);

const state = {
  size: 3,
  board: [],
  player: "X",
  result: null,
  playerX: localStorage.getItem("ttt-playerX") || "Player X",
  playerO: localStorage.getItem("ttt-playerO") || "Player O",
  theme: localStorage.getItem("ttt-theme") || "ocean",
  history: JSON.parse(localStorage.getItem("ttt-history") || "[]")
};

const themes = {
  ocean: ["#2f80ed", "#ff6b6b", "#fff8f1"],
  sunset: ["#f97316", "#8b5cf6", "#fff4ed"],
  forest: ["#16a34a", "#eab308", "#f1f8e9"]
};

function applyTheme() {
  const [x, o, background] = themes[state.theme];
  document.documentElement.style.setProperty("--x", x);
  document.documentElement.style.setProperty("--o", o);
  document.documentElement.style.setProperty("--background", background);
}

function resetGame(size = state.size) {
  state.size = Number(size);
  state.board = Array.from({ length: state.size }, () => Array(state.size).fill(""));
  state.player = "X";
  state.result = null;
  render();
}

function render() {
  const board = $("#board");
  board.innerHTML = "";
  board.style.gridTemplateColumns = `repeat(${state.size}, 1fr)`;

  for (let row = 0; row < state.size; row++) {
    for (let column = 0; column < state.size; column++) {
      const cell = document.createElement("button");
      cell.className = `cell ${state.board[row][column].toLowerCase()}`;
      cell.textContent = state.board[row][column];
      cell.setAttribute("aria-label", `Row ${row + 1}, column ${column + 1}`);
      cell.disabled = Boolean(state.result || state.board[row][column]);
      cell.addEventListener("click", () => makeMove(row, column));
      board.appendChild(cell);
    }
  }

  $("#versus").textContent = `${state.playerX} X  vs  O ${state.playerO}`;
  if (state.result === "X") {
    $("#status").textContent = `${state.playerX} (X) wins!`;
  } else if (state.result === "O") {
    $("#status").textContent = `${state.playerO} (O) wins!`;
  } else if (state.result === "draw") {
    $("#status").textContent = "It's a draw!";
  } else {
    $("#status").textContent = `${state.player === "X" ? state.playerX : state.playerO} (${state.player})'s turn`;
  }
}

function makeMove(row, column) {
  if (state.result || state.board[row][column]) return;

  state.board[row][column] = state.player;
  if (checkWin(row, column)) {
    state.result = state.player;
    recordMatch(`${state.player === "X" ? state.playerX : state.playerO} (${state.player}) won`);
  } else if (state.board.flat().every(Boolean)) {
    state.result = "draw";
    recordMatch("Draw");
  } else {
    state.player = state.player === "X" ? "O" : "X";
  }
  render();
}

function checkWin(row, column) {
  const player = state.player;
  let count = 0;

  for (let i = 0; i < state.size; i++) if (state.board[row][i] === player) count++;
  if (count === state.size) return true;

  count = 0;
  for (let i = 0; i < state.size; i++) if (state.board[i][column] === player) count++;
  if (count === state.size) return true;

  if (row === column) {
    count = 0;
    for (let i = 0; i < state.size; i++) if (state.board[i][i] === player) count++;
    if (count === state.size) return true;
  }

  if (row + column === state.size - 1) {
    count = 0;
    for (let i = 0; i < state.size; i++) if (state.board[i][state.size - 1 - i] === player) count++;
    if (count === state.size) return true;
  }
  return false;
}

function recordMatch(result) {
  const date = new Intl.DateTimeFormat(undefined, {
    day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit"
  }).format(new Date());
  state.history.unshift(`${date} — ${result}`);
  state.history = state.history.slice(0, 50);
  localStorage.setItem("ttt-history", JSON.stringify(state.history));
}

$("#boardSize").addEventListener("change", event => resetGame(event.target.value));
$("#restartButton").addEventListener("click", () => resetGame());
$("#newGameButton").addEventListener("click", () => {
  $("#boardSize").value = "3";
  resetGame(3);
});

$("#playersButton").addEventListener("click", () => {
  $("#playerXInput").value = state.playerX;
  $("#playerOInput").value = state.playerO;
  $("#playersDialog").showModal();
});

$("#savePlayers").addEventListener("click", event => {
  event.preventDefault();
  state.playerX = $("#playerXInput").value.trim() || "Player X";
  state.playerO = $("#playerOInput").value.trim() || "Player O";
  localStorage.setItem("ttt-playerX", state.playerX);
  localStorage.setItem("ttt-playerO", state.playerO);
  $("#playersDialog").close();
  render();
});

$("#themeButton").addEventListener("click", () => $("#themeDialog").showModal());
document.querySelectorAll(".theme-option").forEach(button => {
  button.addEventListener("click", () => {
    state.theme = button.value;
    localStorage.setItem("ttt-theme", state.theme);
    applyTheme();
  });
});

$("#historyButton").addEventListener("click", () => {
  $("#historyList").textContent = state.history.length ? state.history.join("\n") : "No matches yet.";
  $("#historyDialog").showModal();
});

$("#clearHistory").addEventListener("click", () => {
  state.history = [];
  localStorage.removeItem("ttt-history");
  $("#historyList").textContent = "No matches yet.";
});

applyTheme();
resetGame();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js"));
}
