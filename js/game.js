(function () {
  'use strict';

  var NUM_POINTS = 24;
  var PIECES_EACH = 9;

  var displayNames = ['Player 1', 'Player 2'];

  /** Ring 0 = outer, 2 = inner. Index 0–7: NW, N, NE, E, SE, S, SW, W */
  var RING_D = [1, 0.52, 0.2];

  function toId(ring, idx) {
    return ring * 8 + idx;
  }

  function buildNeighbors() {
    var n = [];
    var r;
    var i;
    var id;
    for (id = 0; id < NUM_POINTS; id++) {
      n[id] = [];
    }
    for (r = 0; r < 3; r++) {
      for (i = 0; i < 8; i++) {
        id = toId(r, i);
        n[id].push(toId(r, (i + 1) % 8));
        n[id].push(toId(r, (i + 7) % 8));
      }
    }
    var radialIdx = [1, 3, 5, 7];
    for (i = 0; i < radialIdx.length; i++) {
      var j = radialIdx[i];
      n[toId(0, j)].push(toId(1, j));
      n[toId(1, j)].push(toId(0, j));
      n[toId(1, j)].push(toId(2, j));
      n[toId(2, j)].push(toId(1, j));
    }
    return n;
  }

  var NEIGHBORS = buildNeighbors();

  function buildMills() {
    var mills = [];
    var r;
    var base;
    for (r = 0; r < 3; r++) {
      base = r * 8;
      mills.push([base + 0, base + 1, base + 2]);
      mills.push([base + 2, base + 3, base + 4]);
      mills.push([base + 4, base + 5, base + 6]);
      mills.push([base + 6, base + 7, base + 0]);
    }
    mills.push([1, 9, 17]);
    mills.push([3, 11, 19]);
    mills.push([5, 13, 21]);
    mills.push([7, 15, 23]);
    return mills;
  }

  var MILLS = buildMills();

  function pointNormXY(id) {
    var r = (id / 8) | 0;
    var i = id % 8;
    var d = RING_D[r];
    switch (i) {
      case 0:
        return { x: -d, y: d };
      case 1:
        return { x: 0, y: d };
      case 2:
        return { x: d, y: d };
      case 3:
        return { x: d, y: 0 };
      case 4:
        return { x: d, y: -d };
      case 5:
        return { x: 0, y: -d };
      case 6:
        return { x: -d, y: -d };
      case 7:
        return { x: -d, y: 0 };
      default:
        return { x: 0, y: 0 };
    }
  }

  var canvas = document.getElementById('game');
  var statusEl = document.getElementById('status');
  var countAEl = document.getElementById('count-a');
  var countBEl = document.getElementById('count-b');
  var pillNameAEl = document.getElementById('pill-name-a');
  var pillNameBEl = document.getElementById('pill-name-b');
  var newGameBtns = document.querySelectorAll('.btn-new-game');

  if (!canvas || !canvas.getContext || !statusEl || !countAEl || !countBEl || !pillNameAEl || !pillNameBEl) {
    return;
  }

  var ctx = canvas.getContext('2d');
  var W = 800;
  var H = 640;
  var cx = W * 0.5;
  var cy = H * 0.5;
  var boardScale = Math.min(W, H) * 0.36;

  var state = {
    board: [],
    phase: 'place',
    current: 0,
    selected: null,
    winner: null,
    mustRemove: false,
    placed: [0, 0]
  };

  var matchEndNotified = false;

  function reset() {
    var i;
    state.board = [];
    for (i = 0; i < NUM_POINTS; i++) {
      state.board.push(-1);
    }
    state.phase = 'place';
    state.current = 0;
    state.selected = null;
    state.winner = null;
    state.mustRemove = false;
    state.placed = [0, 0];
    matchEndNotified = false;
    updateHud();
    draw();
  }

  function setDisplayNames(a, b) {
    displayNames[0] = (a && String(a).trim()) || 'Player 1';
    displayNames[1] = (b && String(b).trim()) || 'Player 2';
    updateHud();
  }

  function endGameIfNextPlayerCannotPlay() {
    if (state.winner !== null) {
      return;
    }
    var p = state.current;
    if (totalStonesRemainingForPlayer(p) <= 2) {
      state.winner = 1 - p;
      state.phase = 'gameover';
      return;
    }
    if (state.phase === 'move' && !hasLegalMove(p)) {
      state.winner = 1 - p;
      state.phase = 'gameover';
    }
  }

  function countPlayer(p) {
    var c = 0;
    var i;
    for (i = 0; i < NUM_POINTS; i++) {
      if (state.board[i] === p) {
        c++;
      }
    }
    return c;
  }

  /** Stones still belonging to this player: on the board plus any not yet placed from the hand during placement. */
  function totalStonesRemainingForPlayer(p) {
    var onBoard = countPlayer(p);
    if (state.phase === 'place' && state.placed[p] < PIECES_EACH) {
      return onBoard + (PIECES_EACH - state.placed[p]);
    }
    return onBoard;
  }

  function inMillAt(pid, player, board) {
    var b = board || state.board;
    var m;
    var k;
    for (k = 0; k < MILLS.length; k++) {
      m = MILLS[k];
      if (m.indexOf(pid) === -1) {
        continue;
      }
      if (b[m[0]] === player && b[m[1]] === player && b[m[2]] === player) {
        return true;
      }
    }
    return false;
  }

  function removableIndices(opp) {
    var ids = [];
    var i;
    for (i = 0; i < NUM_POINTS; i++) {
      if (state.board[i] === opp) {
        ids.push(i);
      }
    }
    var someOutsideMill = false;
    for (i = 0; i < ids.length; i++) {
      if (!inMillAt(ids[i], opp)) {
        someOutsideMill = true;
        break;
      }
    }
    if (!someOutsideMill) {
      return ids;
    }
    return ids.filter(function (pid) {
      return !inMillAt(pid, opp);
    });
  }

  function millsCompletedBy(boardBefore, boardAfter, player, at) {
    var completed = [];
    var k;
    var m;
    var a;
    var b;
    var c;
    for (k = 0; k < MILLS.length; k++) {
      m = MILLS[k];
      if (m.indexOf(at) === -1) {
        continue;
      }
      a = m[0];
      b = m[1];
      c = m[2];
      if (
        boardAfter[a] === player &&
        boardAfter[b] === player &&
        boardAfter[c] === player &&
        !(boardBefore[a] === player && boardBefore[b] === player && boardBefore[c] === player)
      ) {
        completed.push(m);
      }
    }
    return completed;
  }

  function hasLegalMove(player) {
    var cnt = countPlayer(player);
    var i;
    var j;
    var nb;
    var flying = cnt === 3 && state.phase === 'move';
    for (i = 0; i < NUM_POINTS; i++) {
      if (state.board[i] !== player) {
        continue;
      }
      if (flying) {
        for (j = 0; j < NUM_POINTS; j++) {
          if (state.board[j] === -1) {
            return true;
          }
        }
        return false;
      }
      nb = NEIGHBORS[i];
      for (j = 0; j < nb.length; j++) {
        if (state.board[nb[j]] === -1) {
          return true;
        }
      }
    }
    return false;
  }

  function checkWinAfterCapture() {
    var opp = 1 - state.current;
    if (totalStonesRemainingForPlayer(opp) <= 2) {
      state.winner = state.current;
      state.phase = 'gameover';
      return true;
    }
    return false;
  }

  function tryEnterMovePhase() {
    if (state.placed[0] < PIECES_EACH || state.placed[1] < PIECES_EACH) {
      return;
    }
    state.phase = 'move';
    endGameIfNextPlayerCannotPlay();
  }

  function advanceTurnAfterRemove() {
    if (checkWinAfterCapture()) {
      updateHud();
      return;
    }
    state.mustRemove = false;
    state.current = 1 - state.current;
    if (state.phase === 'place') {
      tryEnterMovePhase();
    }
    endGameIfNextPlayerCannotPlay();
    updateHud();
  }

  function tryRemove(at) {
    var opp = 1 - state.current;
    if (state.board[at] !== opp) {
      return;
    }
    var ok = removableIndices(opp).indexOf(at) !== -1;
    if (!ok) {
      return;
    }
    state.board[at] = -1;
    advanceTurnAfterRemove();
    draw();
  }

  function tryPlace(at) {
    if (state.board[at] !== -1) {
      return;
    }
    if (state.placed[state.current] >= PIECES_EACH) {
      return;
    }
    var before = state.board.slice();
    state.board[at] = state.current;
    state.placed[state.current]++;
    var mills = millsCompletedBy(before, state.board, state.current, at);
    if (mills.length > 0) {
      state.mustRemove = true;
      updateHud();
      draw();
      return;
    }
    state.current = 1 - state.current;
    tryEnterMovePhase();
    endGameIfNextPlayerCannotPlay();
    updateHud();
    draw();
  }

  function tryMove(from, to) {
    if (state.board[from] !== state.current || state.board[to] !== -1) {
      return;
    }
    var cnt = countPlayer(state.current);
    var flying = cnt === 3;
    var allowed = false;
    var k;
    if (flying) {
      allowed = true;
    } else {
      var nb = NEIGHBORS[from];
      for (k = 0; k < nb.length; k++) {
        if (nb[k] === to) {
          allowed = true;
          break;
        }
      }
    }
    if (!allowed) {
      return;
    }
    var before = state.board.slice();
    state.board[from] = -1;
    state.board[to] = state.current;
    state.selected = null;
    var mills = millsCompletedBy(before, state.board, state.current, to);
    if (mills.length > 0) {
      state.mustRemove = true;
      updateHud();
      draw();
      return;
    }
    state.current = 1 - state.current;
    endGameIfNextPlayerCannotPlay();
    updateHud();
    draw();
  }

  function screenXY(id) {
    var p = pointNormXY(id);
    return {
      x: cx + p.x * boardScale,
      y: cy - p.y * boardScale
    };
  }

  function hitTest(px, py) {
    var hitR = 22;
    var best = -1;
    var bestD = hitR * hitR;
    var i;
    var s;
    var dx;
    var dy;
    for (i = 0; i < NUM_POINTS; i++) {
      s = screenXY(i);
      dx = px - s.x;
      dy = py - s.y;
      var d2 = dx * dx + dy * dy;
      if (d2 <= bestD) {
        bestD = d2;
        best = i;
      }
    }
    return best;
  }

  function clientToCanvas(clientX, clientY) {
    var rect = canvas.getBoundingClientRect();
    var sx = canvas.width / rect.width;
    var sy = canvas.height / rect.height;
    return {
      x: (clientX - rect.left) * sx,
      y: (clientY - rect.top) * sy
    };
  }

  function onPointer(ev) {
    if (state.winner !== null) {
      return;
    }
    var pt = clientToCanvas(ev.clientX, ev.clientY);
    var id = hitTest(pt.x, pt.y);
    if (id < 0) {
      return;
    }

    if (state.mustRemove) {
      tryRemove(id);
      return;
    }

    if (state.phase === 'place') {
      tryPlace(id);
      return;
    }

    if (state.phase === 'move') {
      if (state.selected === null) {
        if (state.board[id] === state.current) {
          state.selected = id;
          updateHud();
          draw();
        }
        return;
      }
      if (state.board[id] === state.current) {
        state.selected = id;
        updateHud();
        draw();
        return;
      }
      tryMove(state.selected, id);
    }
  }

  function updateHud() {
    var names = displayNames;
    var aOn = countPlayer(0);
    var bOn = countPlayer(1);
    var aHand = PIECES_EACH - state.placed[0];
    var bHand = PIECES_EACH - state.placed[1];

    pillNameAEl.textContent = names[0];
    pillNameBEl.textContent = names[1];

    countAEl.textContent =
      state.phase === 'place' ? aHand + ' to place' : aOn + ' on board';
    countBEl.textContent =
      state.phase === 'place' ? bHand + ' to place' : bOn + ' on board';

    document.querySelector('.pill--a').classList.toggle(
      'pill--turn',
      state.current === 0 && state.winner === null
    );
    document.querySelector('.pill--b').classList.toggle(
      'pill--turn',
      state.current === 1 && state.winner === null
    );

    statusEl.classList.remove('status--winner');

    if (state.winner !== null) {
      statusEl.textContent = names[state.winner] + ' wins.';
      statusEl.classList.add('status--winner');
      if (!matchEndNotified) {
        matchEndNotified = true;
        var api = window.NineMensMorris;
        if (api && typeof api.recordMatchEnd === 'function') {
          api.recordMatchEnd(state.winner);
        }
      }
    } else if (state.mustRemove) {
      statusEl.textContent =
        names[state.current] + ' formed a mill — click an enemy stone to remove.';
    } else if (state.phase === 'place') {
      statusEl.textContent = names[state.current] + ' — place a stone on an empty point.';
    } else if (state.phase === 'move') {
      if (state.selected !== null) {
        statusEl.textContent =
          names[state.current] +
          ' — move the selected stone along a line to an empty neighbor' +
          (countPlayer(state.current) === 3 ? ' (or jump to any empty point).' : '.');
      } else {
        statusEl.textContent =
          names[state.current] + ' — click one of your stones, then an empty linked point.';
      }
    }
  }

  function drawBoardGeometry() {
    var lineW = 5;
    var lineColor = '#2a4535';
    var lineInner = '#4a6e58';

    function lineBetween(a, b) {
      var pa = screenXY(a);
      var pb = screenXY(b);
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = lineW + 2;
      ctx.lineCap = 'square';
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
      ctx.strokeStyle = lineInner;
      ctx.lineWidth = lineW;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    }

    var drawn = {};
    function keyPair(u, v) {
      return u < v ? u + '-' + v : v + '-' + u;
    }
    function drawEdge(u, v) {
      var k = keyPair(u, v);
      if (drawn[k]) {
        return;
      }
      drawn[k] = true;
      lineBetween(u, v);
    }

    var id;
    var nb;
    var i;
    for (id = 0; id < NUM_POINTS; id++) {
      nb = NEIGHBORS[id];
      for (i = 0; i < nb.length; i++) {
        drawEdge(id, nb[i]);
      }
    }
  }

  function drawPoints() {
    var i;
    var s;
    var r = 14;
    for (i = 0; i < NUM_POINTS; i++) {
      s = screenXY(i);
      ctx.beginPath();
      ctx.arc(s.x, s.y, r + 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10, 28, 18, 0.35)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#1a2e22';
      ctx.fill();
      ctx.strokeStyle = '#4a6e58';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawPieces() {
    var i;
    var s;
    var owner;
    for (i = 0; i < NUM_POINTS; i++) {
      owner = state.board[i];
      if (owner === -1) {
        continue;
      }
      s = screenXY(i);
      var pr = 18;
      var grad = ctx.createRadialGradient(
        s.x - 5,
        s.y - 5,
        3,
        s.x,
        s.y,
        pr
      );
      if (owner === 0) {
        grad.addColorStop(0, '#fff8ea');
        grad.addColorStop(1, '#c4b49a');
      } else {
        grad.addColorStop(0, '#a84848');
        grad.addColorStop(1, '#4a1818');
      }
      ctx.beginPath();
      ctx.arc(s.x, s.y, pr, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawSelection() {
    if (state.selected === null || state.phase !== 'move') {
      return;
    }
    var s = screenXY(state.selected);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 26, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(201, 162, 39, 0.95)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  function draw() {
    ctx.clearRect(0, 0, W, H);

    var g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#2f4f3a');
    g.addColorStop(0.5, '#243d2e');
    g.addColorStop(1, '#1a2e22');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    drawBoardGeometry();
    drawPoints();
    drawPieces();
    drawSelection();
  }

  canvas.addEventListener('click', onPointer);
  var bi;
  for (bi = 0; bi < newGameBtns.length; bi++) {
    newGameBtns[bi].addEventListener('click', reset);
  }

  reset();

  window.NineMensMorris = {
    setDisplayNames: setDisplayNames,
    resetMatch: reset,
    recordMatchEnd: null
  };
})();
