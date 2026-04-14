// Kahoot-style quiz server
// - Host creates a room and gets a 6-digit PIN
// - Players join at /player using the PIN + nickname
// - Host controls pace (start, next question)
// - Scoring: up to 1000 pts for a correct answer, scaled by speed

const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname, 'public')));

const quiz = JSON.parse(fs.readFileSync(path.join(__dirname, 'questions.json'), 'utf8'));

// rooms: pin -> { hostSocketId, players: Map<socketId, {nickname, score}>, qIndex, questionStart, answered: Set, state }
const rooms = new Map();

function genPin() {
  let pin;
  do { pin = String(Math.floor(100000 + Math.random() * 900000)); }
  while (rooms.has(pin));
  return pin;
}

function playerList(room) {
  return [...room.players.values()].map(p => ({ nickname: p.nickname, score: p.score }));
}

function leaderboard(room) {
  return playerList(room).sort((a, b) => b.score - a.score);
}

function scorePoints(timeLeftMs, timeLimitMs) {
  // Kahoot formula: up to 1000 pts, scaled so answering late gives as low as 500
  const frac = Math.max(0, Math.min(1, timeLeftMs / timeLimitMs));
  return Math.round(1000 * (0.5 + 0.5 * frac));
}

io.on('connection', (socket) => {
  let joinedPin = null;
  let role = null; // 'host' | 'player'

  socket.on('host:create', (cb) => {
    const pin = genPin();
    rooms.set(pin, {
      hostSocketId: socket.id,
      players: new Map(),
      qIndex: -1,
      state: 'lobby',
      questionStart: 0,
      answered: new Set(),
      timer: null,
    });
    joinedPin = pin;
    role = 'host';
    socket.join(pin);
    cb({ pin, quizTitle: quiz.title, totalQuestions: quiz.questions.length });
  });

  socket.on('player:join', ({ pin, nickname }, cb) => {
    const room = rooms.get(pin);
    if (!room) return cb({ error: 'No game found with that PIN.' });
    if (room.state !== 'lobby') return cb({ error: 'Game already in progress.' });
    const clean = String(nickname || '').trim().slice(0, 20);
    if (!clean) return cb({ error: 'Nickname required.' });
    if ([...room.players.values()].some(p => p.nickname.toLowerCase() === clean.toLowerCase())) {
      return cb({ error: 'That nickname is taken.' });
    }
    room.players.set(socket.id, { nickname: clean, score: 0 });
    joinedPin = pin;
    role = 'player';
    socket.join(pin);
    cb({ ok: true, nickname: clean });
    io.to(room.hostSocketId).emit('lobby:update', { players: playerList(room) });
  });

  socket.on('host:start', () => {
    const room = rooms.get(joinedPin);
    if (!room || role !== 'host') return;
    sendNextQuestion(joinedPin);
  });

  socket.on('host:next', () => {
    const room = rooms.get(joinedPin);
    if (!room || role !== 'host') return;
    sendNextQuestion(joinedPin);
  });

  socket.on('player:answer', ({ choice }) => {
    const room = rooms.get(joinedPin);
    if (!room || role !== 'player' || room.state !== 'question') return;
    if (room.answered.has(socket.id)) return;
    room.answered.add(socket.id);
    const q = quiz.questions[room.qIndex];
    const timeLimit = quiz.timePerQuestion * 1000;
    const elapsed = Date.now() - room.questionStart;
    const timeLeft = Math.max(0, timeLimit - elapsed);
    const player = room.players.get(socket.id);
    const correct = choice === q.correct;
    if (correct && player) {
      player.score += scorePoints(timeLeft, timeLimit);
    }
    socket.emit('player:answer-ack', { correct });
    io.to(room.hostSocketId).emit('host:answer-progress', {
      answered: room.answered.size,
      total: room.players.size,
    });
    if (room.answered.size >= room.players.size) {
      clearTimeout(room.timer);
      endQuestion(joinedPin);
    }
  });

  socket.on('disconnect', () => {
    if (!joinedPin) return;
    const room = rooms.get(joinedPin);
    if (!room) return;
    if (role === 'host' && room.hostSocketId === socket.id) {
      io.to(joinedPin).emit('game:ended', { reason: 'Host disconnected.' });
      clearTimeout(room.timer);
      rooms.delete(joinedPin);
    } else if (role === 'player') {
      room.players.delete(socket.id);
      io.to(room.hostSocketId).emit('lobby:update', { players: playerList(room) });
    }
  });
});

function sendNextQuestion(pin) {
  const room = rooms.get(pin);
  if (!room) return;
  room.qIndex += 1;
  if (room.qIndex >= quiz.questions.length) {
    room.state = 'done';
    io.to(pin).emit('game:over', { leaderboard: leaderboard(room) });
    return;
  }
  const q = quiz.questions[room.qIndex];
  room.state = 'question';
  room.questionStart = Date.now();
  room.answered = new Set();
  const publicQ = {
    index: room.qIndex,
    total: quiz.questions.length,
    q: q.q,
    choices: q.choices,
    timeLimit: quiz.timePerQuestion,
  };
  io.to(pin).emit('question:show', publicQ);
  clearTimeout(room.timer);
  room.timer = setTimeout(() => endQuestion(pin), quiz.timePerQuestion * 1000);
}

function endQuestion(pin) {
  const room = rooms.get(pin);
  if (!room) return;
  room.state = 'results';
  const q = quiz.questions[room.qIndex];
  io.to(pin).emit('question:end', {
    correct: q.correct,
    explanation: q.explanation,
    citation: q.citation,
    leaderboard: leaderboard(room),
    isLast: room.qIndex === quiz.questions.length - 1,
  });
}

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Preventative medicine Kahoot running at http://localhost:${PORT}`);
  console.log(`Host view:   http://localhost:${PORT}/host.html`);
  console.log(`Player view: http://localhost:${PORT}/player.html`);
});
