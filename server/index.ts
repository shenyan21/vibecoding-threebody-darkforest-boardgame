import express from 'express';
import http from 'http';
import path from 'node:path';
import { Server } from 'socket.io';
import { createServer as createViteServer } from 'vite';
import { RoomManager } from './roomStore.js';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' },
  pingTimeout: 30000,
  pingInterval: 15000,
});

const roomManager = new RoomManager(io);

// Generated card artwork stays outside the Vite bundle so the same files are
// available in development and production without duplicating large assets.
app.use(
  '/cards',
  express.static(path.resolve(process.cwd(), 'output_cards'), {
    immutable: isProduction,
    maxAge: isProduction ? '1y' : 0,
  }),
);

app.use(
  '/media',
  express.static(path.resolve(process.cwd(), 'public/media'))
);

app.get('/map.png', (_req, res) => {
  res.sendFile(path.resolve(process.cwd(), 'map.png'));
});

app.get('/maps/map2.png', (_req, res) => {
  res.sendFile(path.resolve(process.cwd(), 'map2.png'));
});

app.get('/assets/brand-logo.png', (_req, res) => {
  res.sendFile(path.resolve(process.cwd(), 'logo_删除背景版.png'));
});

app.get('/assets/board-promo.png', (_req, res) => {
  res.sendFile(path.resolve(process.cwd(), '桌游实体宣传图.png'));
});

app.post('/api/hot-patch', async (req, res) => {
  const remoteIp = req.socket.remoteAddress;
  console.log(`Received hot patch request from: ${remoteIp}`);
  if (
    remoteIp !== '127.0.0.1' &&
    remoteIp !== '::1' &&
    remoteIp !== '::ffff:127.0.0.1'
  ) {
    console.warn(`Unauthorized hot patch attempt from: ${remoteIp}`);
    return res.status(403).json({ success: false, message: 'Forbidden' });
  }

  try {
    await roomManager.reloadCore();
    res.json({ success: true, message: 'Hot patch applied successfully!' });
  } catch (err: any) {
    console.error('Failed to reload core game modules:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

io.on('connection', (socket) => {
  console.log(`Socket client connected: ${socket.id}`);

  socket.on('create_room', ({ playerName, customRoomId, config }, reply) => {
    try {
      const result = roomManager.createRoom(socket, playerName, customRoomId, config);
      if (typeof reply === 'function') reply(result);
    } catch (e: any) {
      if (typeof reply === 'function') reply({ success: false, message: e.message });
    }
  });

  socket.on('join_room', ({ roomId, playerName }, reply) => {
    try {
      const result = roomManager.joinRoom(socket, roomId, playerName);
      if (typeof reply === 'function') reply(result);
    } catch (e: any) {
      if (typeof reply === 'function') reply({ success: false, message: e.message });
    }
  });

  socket.on('leave_room', (reply) => {
    try {
      const result = roomManager.leaveRoom(socket, true);
      if (typeof reply === 'function') reply(result);
    } catch (e: any) {
      if (typeof reply === 'function') reply({ success: false });
    }
  });

  socket.on('add_ai_player', (reply) => {
    try {
      const result = roomManager.addAiPlayer(socket);
      if (typeof reply === 'function') reply(result);
    } catch (e: any) {
      if (typeof reply === 'function') reply({ success: false, message: e.message });
    }
  });

  socket.on('update_room_config', ({ config }, reply) => {
    try {
      const result = roomManager.updateRoomConfig(socket, config);
      if (typeof reply === 'function') reply(result);
    } catch (e: any) {
      if (typeof reply === 'function') reply({ success: false, message: e.message });
    }
  });

  socket.on('kick_player', ({ targetPlayerId }, reply) => {
    try {
      const result = roomManager.kickPlayer(socket, targetPlayerId);
      if (typeof reply === 'function') reply(result);
    } catch (e: any) {
      if (typeof reply === 'function') reply({ success: false, message: e.message });
    }
  });

  socket.on('reorder_players', ({ playerIds }, reply) => {
    try {
      const result = roomManager.reorderPlayers(socket, playerIds);
      if (typeof reply === 'function') reply(result);
    } catch (e: any) {
      if (typeof reply === 'function') reply({ success: false, message: e.message });
    }
  });

  socket.on('shuffle_players', (reply) => {
    try {
      const result = roomManager.shufflePlayers(socket);
      if (typeof reply === 'function') reply(result);
    } catch (e: any) {
      if (typeof reply === 'function') reply({ success: false, message: e.message });
    }
  });

  socket.on('toggle_ready', (reply) => {
    try {
      const result = roomManager.toggleReady(socket);
      if (typeof reply === 'function') reply(result);
    } catch (e: any) {
      if (typeof reply === 'function') reply({ success: false, message: e.message });
    }
  });

  socket.on('reconnect_room', ({ reconnectToken }, reply) => {
    const result = roomManager.reconnect(socket, reconnectToken);
    if (typeof reply === 'function') reply(result);
  });

  socket.on('start_game', ({ roomId }, reply) => {
    const result = roomManager.startGame(socket, roomId);
    if (typeof reply === 'function') reply(result);
  });

  socket.on('return_to_lobby', (reply) => {
    try {
      const result = roomManager.returnToLobby(socket);
      if (typeof reply === 'function') reply(result);
    } catch (e: any) {
      if (typeof reply === 'function') reply({ success: false, message: e.message });
    }
  });

  socket.on('game_command', (command) => {
    roomManager.handlePlayerCommand(socket, command);
  });

  socket.on('disconnect', () => {
    console.log(`Socket client disconnected: ${socket.id}`);
    roomManager.leaveRoom(socket);
  });
});

if (!isProduction) {
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: { server: httpServer } },
    appType: 'spa',
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static('dist'));
}

httpServer.listen(PORT, () => {
  console.log(`🚀 DarkForest duel server running at http://127.0.0.1:${PORT}`);
});
