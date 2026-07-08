import { Server, Socket } from 'socket.io';
import type {
  FullGameState,
  GameCommand,
  RoomConfig,
} from '../src/core/index.js';

export interface RoomSession {
  roomId: string;
  config: RoomConfig;
  hostSocketId: string;
  players: {
    id: string;
    name: string;
    socketId: string;
    reconnectToken: string;
    isReady: boolean;
    isAi?: boolean;
  }[];
  gameState: FullGameState | null;
  timer: NodeJS.Timeout | null;
  timerKey: string | null;
  currentTimerRemaining: number;
}

const AI_NAMES = [
  'AI·智子-01',
  'AI·歌者清洁工',
  'AI·执剑人Bot',
  'AI·水滴探针',
  'AI·云天明',
  'AI·万有引力号',
  'AI·关一帆',
];

export class RoomManager {
  private rooms = new Map<string, RoomSession>();
  private socketToRoom = new Map<string, { roomId: string; playerSeat: number }>();
  private io: Server;
  private aiTimerMap = new Map<string, NodeJS.Timeout>();
  private disconnectTimeouts = new Map<string, NodeJS.Timeout>();
  private core: any = null;

  constructor(io: Server) {
    this.io = io;
    this.reloadCore().catch(err => {
      console.error("Failed to load initial core game modules:", err);
    });
  }

  async reloadCore() {
    const version = Date.now();
    const [reducer, privacy, starmap] = await Promise.all([
      import(`../src/core/reducer.js?v=${version}`),
      import(`../src/core/privacy.js?v=${version}`),
      import(`../src/core/starmap.js?v=${version}`)
    ]);
    this.core = {
      createInitialGameState: reducer.createInitialGameState,
      handleCommand: reducer.handleCommand,
      expireBroadcastResponses: reducer.expireBroadcastResponses,
      completeBroadcastReveal: reducer.completeBroadcastReveal,
      generatePlayerView: privacy.generatePlayerView,
      getShortestDistance: starmap.getShortestDistance,
    };

    // 释放所有现存的房间，清扫公网残留房间资源并清除定时器
    for (const [roomId, session] of this.rooms.entries()) {
      if (session.timer) clearInterval(session.timer);
      this.rooms.delete(roomId);
    }

    console.log(`🚀 [HotPatch] Core game submodules loaded successfully (version: ${version}), all public rooms released.`);
  }

  private isHostSocket(session: RoomSession, socketId: string): boolean {
    const hostPlayer = session.players.find(p => p.socketId === session.hostSocketId) || session.players[0];
    const reqPlayer = session.players.find(p => p.socketId === socketId);
    return !!(hostPlayer && reqPlayer && hostPlayer.id === reqPlayer.id);
  }

  getLobbyState(session: RoomSession) {
    const hostPlayer = session.players.find(p => p.socketId === session.hostSocketId) || session.players[0];
    return {
      roomId: session.roomId,
      config: session.config,
      hostSocketId: session.hostSocketId,
      hostPlayerId: hostPlayer ? hostPlayer.id : session.hostSocketId,
      players: session.players.map((p) => ({
        id: p.id,
        name: p.name,
        isReady: p.isReady,
        isAi: !!p.isAi,
        isDisconnected: this.disconnectTimeouts.has(p.reconnectToken),
      })),
    };
  }

  private generateUnique4DigitRoomId(): string {
    for (let i = 0; i < 2000; i++) {
      const code = Math.floor(1000 + Math.random() * 9000).toString();
      if (!this.rooms.has(code)) return code;
    }
    throw new Error('当前在线房间已满，请稍后再试');
  }

  createRoom(
    socket: Socket,
    playerName: string,
    customRoomId?: string,
    config: Partial<RoomConfig> & { withAiCount?: number } = {}
  ): { success: boolean; roomId?: string; reconnectToken?: string; lobbyState?: any; message?: string } {
    let roomId = customRoomId ? customRoomId.trim() : '';

    if (roomId) {
      if (!/^\d{4}$/.test(roomId)) {
        return { success: false, message: '房间号必须为 4 位纯数字 (如 1234)' };
      }
      if (this.rooms.has(roomId)) {
        return { success: false, message: `房间号 #${roomId} 已存在，请更换其他4位数字` };
      }
    } else {
      roomId = this.generateUnique4DigitRoomId();
    }

    const reconnectToken = `token_${socket.id}_${Date.now()}`;

    const roomConfig: RoomConfig = {
      playerLimit: 5,
      isAdvanced: config.isAdvanced ?? false,
      isTimerEnabled: config.isTimerEnabled ?? true,
      mainTimerSeconds: config.mainTimerSeconds ?? 180,
      broadcastTimerSeconds: config.broadcastTimerSeconds ?? 40,
      maxConstructions: 4,
      mapId: config.mapId ?? 'map1',
      developerMode: config.developerMode ?? false,
    };

    const session: RoomSession = {
      roomId,
      config: roomConfig,
      hostSocketId: socket.id,
      players: [
        {
          id: socket.id,
          name: playerName || '房主文明',
          socketId: socket.id,
          reconnectToken,
          isReady: true,
        },
      ],
      gameState: null,
      timer: null,
      timerKey: null,
      currentTimerRemaining: 0,
    };

    this.rooms.set(roomId, session);
    this.socketToRoom.set(socket.id, { roomId, playerSeat: 0 });
    socket.join(roomId);

    // 如果指定了一键添加 AI (例如 2 个 AI)
    const withAiCount = config.withAiCount || 0;
    for (let i = 0; i < withAiCount; i++) {
      this.addAiPlayerToSession(session);
    }

    const lobbyState = this.getLobbyState(session);
    this.broadcastLobbyState(session);

    return { success: true, roomId, reconnectToken, lobbyState };
  }

  addAiPlayer(socket: Socket): { success: boolean; message?: string } {
    const info = this.socketToRoom.get(socket.id);
    if (!info) return { success: false, message: '玩家不在任何房间' };

    const session = this.rooms.get(info.roomId);
    if (!session) return { success: false, message: '房间不存在' };

    if (session.players.length >= session.config.playerLimit) {
      return { success: false, message: '房间人数已满 (上限 5 人)' };
    }

    this.addAiPlayerToSession(session);
    this.broadcastLobbyState(session);
    return { success: true };
  }

  updateRoomConfig(socket: Socket, config: Partial<RoomConfig>): { success: boolean; message?: string } {
    const info = this.socketToRoom.get(socket.id);
    if (!info) return { success: false, message: '玩家不在任何房间' };

    const session = this.rooms.get(info.roomId);
    if (!session) return { success: false, message: '房间不存在' };
    if (!this.isHostSocket(session, socket.id)) return { success: false, message: '只有房主可以更改设置' };

    session.config = {
      ...session.config,
      ...config,
    };

    this.broadcastLobbyState(session);
    return { success: true };
  }

  kickPlayer(socket: Socket, targetPlayerId: string): { success: boolean; message?: string } {
    const info = this.socketToRoom.get(socket.id);
    if (!info) return { success: false, message: '玩家不在任何房间' };

    const session = this.rooms.get(info.roomId);
    if (!session) return { success: false, message: '房间不存在' };
    if (!this.isHostSocket(session, socket.id)) return { success: false, message: '只有房主可以踢出玩家' };
    
    const hostPlayer = session.players.find(p => p.socketId === session.hostSocketId) || session.players[0];
    if (targetPlayerId === (hostPlayer ? hostPlayer.id : session.hostSocketId)) {
      return { success: false, message: '房主不能踢出自己' };
    }

    const targetIndex = session.players.findIndex((p) => p.id === targetPlayerId);
    if (targetIndex === -1) return { success: false, message: '未找到该玩家' };

    const targetPlayer = session.players[targetIndex];
    session.players.splice(targetIndex, 1);
    this.socketToRoom.delete(targetPlayer.id);

    const targetSocket = this.io.sockets.sockets.get(targetPlayer.socketId);
    if (targetSocket) {
      targetSocket.leave(session.roomId);
      targetSocket.emit('kicked');
    }

    this.broadcastLobbyState(session);
    return { success: true };
  }

  reorderPlayers(socket: Socket, playerIds: string[]): { success: boolean; message?: string } {
    const info = this.socketToRoom.get(socket.id);
    if (!info) return { success: false, message: '玩家不在任何房间' };

    const session = this.rooms.get(info.roomId);
    if (!session) return { success: false, message: '房间不存在' };
    if (!this.isHostSocket(session, socket.id)) return { success: false, message: '只有房主可以调整玩家顺序' };

    const sortedPlayers: typeof session.players = [];
    for (const id of playerIds) {
      const p = session.players.find((player) => player.id === id);
      if (p) sortedPlayers.push(p);
    }

    for (const p of session.players) {
      if (!sortedPlayers.some((sorted) => sorted.id === p.id)) {
        sortedPlayers.push(p);
      }
    }

    session.players = sortedPlayers;

    session.players.forEach((p, idx) => {
      const mapped = this.socketToRoom.get(p.id);
      if (mapped) {
        mapped.playerSeat = idx;
      }
    });

    this.broadcastLobbyState(session);
    return { success: true };
  }

  shufflePlayers(socket: Socket): { success: boolean; message?: string } {
    const info = this.socketToRoom.get(socket.id);
    if (!info) return { success: false, message: '玩家不在任何房间' };

    const session = this.rooms.get(info.roomId);
    if (!session) return { success: false, message: '房间不存在' };
    if (!this.isHostSocket(session, socket.id)) return { success: false, message: '只有房主可以打乱顺序' };

    for (let i = session.players.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = session.players[i];
      session.players[i] = session.players[j];
      session.players[j] = temp;
    }

    session.players.forEach((p, idx) => {
      const mapped = this.socketToRoom.get(p.id);
      if (mapped) {
        mapped.playerSeat = idx;
      }
    });

    this.broadcastLobbyState(session);
    return { success: true };
  }

  private addAiPlayerToSession(session: RoomSession) {
    const existingNames = new Set(session.players.map((p) => p.name));
    const availableName = AI_NAMES.find((n) => !existingNames.has(n)) || `AI-文明_${session.players.length + 1}`;
    const botId = `bot_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

    session.players.push({
      id: botId,
      name: availableName,
      socketId: botId,
      reconnectToken: `token_${botId}`,
      isReady: true,
      isAi: true,
    });
  }

  joinRoom(
    socket: Socket,
    roomId: string,
    playerName: string
  ): { success: boolean; message?: string; reconnectToken?: string; lobbyState?: any } {
    const formattedId = roomId ? roomId.trim() : '';
    if (!/^\d{4}$/.test(formattedId)) {
      return { success: false, message: '请输入 4 位纯数字房间号' };
    }

    const session = this.rooms.get(formattedId);
    if (!session) return { success: false, message: '房间不存在，请检查房间号' };

    if (session.gameState) {
      // 允许游戏已开始后的掉线玩家输入原房号+原昵称进行重连关联
      const matchedPlayer = session.players.find(p => p.name === playerName && !p.isAi);
      if (matchedPlayer) {
        const seat = session.players.indexOf(matchedPlayer);
        const gameStatePlayer = session.gameState.players[seat];
        if (gameStatePlayer && !gameStatePlayer.isConnected) {
          // 清除可能在大厅或游戏阶段挂起的离线优雅期定时器
          const timeout = this.disconnectTimeouts.get(matchedPlayer.reconnectToken);
          if (timeout) {
            clearTimeout(timeout);
            this.disconnectTimeouts.delete(matchedPlayer.reconnectToken);
          }

          const isOldHost = session.hostSocketId === matchedPlayer.socketId;
          matchedPlayer.socketId = socket.id;
          if (isOldHost) {
            session.hostSocketId = socket.id;
          }

          this.socketToRoom.set(socket.id, { roomId: session.roomId, playerSeat: seat });
          socket.join(session.roomId);

          console.log(`Game client reconnected via lobby input: ${matchedPlayer.name} (Seat: ${seat})`);
          gameStatePlayer.isConnected = true;

          // 1. 给自己单播最新的游戏视图，确保立刻呈现对局画面
          const gameView = this.core.generatePlayerView(session.gameState, seat);
          socket.emit('game_view_update', gameView);

          // 2. 广播给房间内的所有人
          this.broadcastGameViews(session);

          return {
            success: true,
            reconnectToken: matchedPlayer.reconnectToken,
            lobbyState: this.getLobbyState(session)
          };
        }
      }
      return { success: false, message: '该对局已经开始，无法加入' };
    }

    if (session.players.length >= session.config.playerLimit) {
      return { success: false, message: '房间人数已满 (上限 5 人)' };
    }

    const reconnectToken = `token_${socket.id}_${Date.now()}`;
    const newSeat = session.players.length;

    session.players.push({
      id: socket.id,
      name: playerName || `文明玩家_${newSeat + 1}`,
      socketId: socket.id,
      reconnectToken,
      isReady: false,
    });

    this.socketToRoom.set(socket.id, { roomId: session.roomId, playerSeat: newSeat });
    socket.join(session.roomId);

    const lobbyState = this.getLobbyState(session);
    this.broadcastLobbyState(session);
    return { success: true, reconnectToken, lobbyState };
  }

  leaveRoom(socket: Socket, isExplicitLeave: boolean = false): { success: boolean } {
    const info = this.socketToRoom.get(socket.id);
    if (!info) return { success: false };

    const session = this.rooms.get(info.roomId);
    if (!session) return { success: false };

    const playerIndex = session.players.findIndex((p) => p.socketId === socket.id);
    if (playerIndex === -1) return { success: false };
    const player = session.players[playerIndex];

    this.socketToRoom.delete(socket.id);
    socket.leave(session.roomId);

    const isHost = session.hostSocketId === socket.id;

    // 如果是房主主动离开，立刻释放解散房间
    if (isHost && isExplicitLeave) {
      console.log(`Host ${player.name} explicitly left. Releasing room ${session.roomId}.`);
      session.players.forEach(p => {
        const sck = this.io.sockets.sockets.get(p.socketId);
        if (sck) sck.emit('kicked');
      });
      if (session.timer) clearInterval(session.timer);
      this.rooms.delete(session.roomId);
      return { success: true };
    }

    if (!session.gameState) {
      // 在大厅阶段
      if (isExplicitLeave) {
        // 主动退出直接移除
        session.players = session.players.filter((p) => p.socketId !== socket.id);
        if (session.players.length === 0 || session.players.every((p) => p.isAi)) {
          if (session.timer) clearInterval(session.timer);
          this.rooms.delete(session.roomId);
        } else {
          if (isHost) {
            const humanPlayer = session.players.find((p) => !p.isAi) || session.players[0];
            session.hostSocketId = humanPlayer.socketId;
          }
          this.broadcastLobbyState(session);
        }
      } else {
        // 意外断网，启动 15 秒大厅优雅期
        const token = player.reconnectToken;
        if (!this.disconnectTimeouts.has(token)) {
          console.log(`Lobby client disconnected, starting 15s grace period: ${player.name} (Token: ${token})`);
          const timeout = setTimeout(() => {
            this.disconnectTimeouts.delete(token);
            const s = this.rooms.get(info.roomId);
            if (s) {
              s.players = s.players.filter((p) => p.reconnectToken !== token);
              if (s.players.length === 0 || s.players.every((p) => p.isAi)) {
                if (s.timer) clearInterval(s.timer);
                this.rooms.delete(s.roomId);
              } else {
                if (s.hostSocketId === player.socketId) {
                  // 房主优雅期结束被正式移除，解散房间
                  console.log(`Host grace period expired. Releasing room ${s.roomId}.`);
                  s.players.forEach(p => {
                    const sck = this.io.sockets.sockets.get(p.socketId);
                    if (sck) sck.emit('kicked');
                  });
                  if (s.timer) clearInterval(s.timer);
                  this.rooms.delete(s.roomId);
                } else {
                  this.broadcastLobbyState(s);
                }
              }
            }
          }, 15000);
          this.disconnectTimeouts.set(token, timeout);
          this.broadcastLobbyState(session);
        }
      }
    } else {
      // 在对局中阶段
      if (isHost) {
        // 房主掉线，启动 30 秒游戏内释放宽限期
        const token = player.reconnectToken;
        if (!this.disconnectTimeouts.has(token)) {
          console.log(`Host disconnected from game, starting 30s grace period for room release: ${player.name}`);
          const timeout = setTimeout(() => {
            this.disconnectTimeouts.delete(token);
            const s = this.rooms.get(info.roomId);
            if (s && s.gameState) {
              const seat = s.players.indexOf(player);
              if (seat !== -1 && s.gameState.players[seat] && !s.gameState.players[seat].isConnected) {
                console.log(`Host grace period expired in game. Releasing room ${s.roomId}.`);
                s.players.forEach(p => {
                  const sck = this.io.sockets.sockets.get(p.socketId);
                  if (sck) sck.emit('kicked');
                });
                if (s.timer) clearInterval(s.timer);
                this.rooms.delete(s.roomId);
              }
            }
          }, 30000);
          this.disconnectTimeouts.set(token, timeout);
        }
      }
      console.log(`Game client disconnected: ${player.name} (Seat: ${playerIndex})`);
      session.gameState.players[playerIndex].isConnected = false;
      this.broadcastGameViews(session);
    }
    return { success: true };
  }

  returnToLobby(socket: Socket): { success: boolean; message?: string } {
    const info = this.socketToRoom.get(socket.id);
    if (!info) return { success: false, message: '玩家不在任何房间' };

    const session = this.rooms.get(info.roomId);
    if (!session) return { success: false, message: '房间不存在' };
    if (!session.gameState) return { success: false, message: '当前未在对局中' };

    // 只有对局已结束或者发起人是房主时才允许退回房间
    const isFinished = session.gameState.stage === 'FINISHED';
    const isHost = session.hostSocketId === socket.id;
    if (!isFinished && !isHost) {
      return { success: false, message: '只有房主可以提前中止对局并返回大厅' };
    }

    // 清除游戏状态和计时器
    if (session.timer) clearInterval(session.timer);
    session.timer = null;
    session.timerKey = null;
    session.gameState = null;

    // 重置所有玩家准备状态（但房主始终保持已准备状态）
    session.players.forEach((p) => {
      const isHost = session.hostSocketId === p.socketId;
      if (!p.isAi) p.isReady = isHost;
    });

    // 广播大厅状态以呈现备战画面
    this.broadcastLobbyState(session);

    // 广播空的游戏视图，迫使全房玩家重置 gameView 返回大厅
    this.io.to(session.roomId).emit('game_view_update', null);

    return { success: true };
  }

  reconnect(
    socket: Socket,
    reconnectToken: string
  ): { success: boolean; roomId?: string } {
    for (const session of this.rooms.values()) {
      const p = session.players.find((player) => player.reconnectToken === reconnectToken);
      if (p) {
        // 清除可能存在的大厅断线宽限期定时器
        const timeout = this.disconnectTimeouts.get(reconnectToken);
        if (timeout) {
          clearTimeout(timeout);
          this.disconnectTimeouts.delete(reconnectToken);
          console.log(`Lobby client reconnected, cancelled grace period: ${p.name}`);
        }

        const isOldHost = session.hostSocketId === p.socketId;
        p.socketId = socket.id;
        if (isOldHost) {
          session.hostSocketId = socket.id;
        }
        const seat = session.players.indexOf(p);
        this.socketToRoom.set(socket.id, { roomId: session.roomId, playerSeat: seat });
        socket.join(session.roomId);

        if (session.gameState) {
          console.log(`Game client reconnected: ${p.name} (Seat: ${seat})`);
          session.gameState.players[seat].isConnected = true;
          // 广播所有人，因为我们需要其他人也看到他重连在线了
          this.broadcastGameViews(session);
        } else {
          this.broadcastLobbyState(session);
        }
        return { success: true, roomId: session.roomId };
      }
    }
    return { success: false };
  }

  toggleReady(socket: Socket): { success: boolean; message?: string } {
    const info = this.socketToRoom.get(socket.id);
    if (!info) return { success: false, message: '玩家不在任何房间' };

    const session = this.rooms.get(info.roomId);
    if (!session) return { success: false, message: '房间不存在' };

    if (session.gameState) return { success: false, message: '对局已开始' };

    const player = session.players.find((p) => p.socketId === socket.id);
    if (!player) return { success: false, message: '未找到该玩家' };
    if (player.isAi) return { success: false, message: 'AI 无需准备' };

    if (session.hostSocketId === player.socketId) {
      player.isReady = true;
      this.broadcastLobbyState(session);
      return { success: true };
    }

    player.isReady = !player.isReady;
    this.broadcastLobbyState(session);
    return { success: true };
  }

  allPlayersReady(session: RoomSession): boolean {
    return session.players.every((p) => p.isReady || p.isAi);
  }

  startGame(socket: Socket, roomId: string): { success: boolean; message?: string } {
    const session = this.rooms.get(roomId);
    if (!session) return { success: false, message: '房间不存在' };
    if (!this.isHostSocket(session, socket.id)) return { success: false, message: '只有房主可以开始游戏' };
    if (session.players.length < 3) return { success: false, message: '对局至少需要 3 名文明玩家' };
    if (!this.allPlayersReady(session)) return { success: false, message: '请等待所有玩家准备就绪' };

    const playerInfo = session.players.map((p) => ({ id: p.id, name: p.name }));
    const hostSeat = session.players.findIndex(p => p.socketId === session.hostSocketId);
    session.gameState = this.core.createInitialGameState(roomId, session.config, playerInfo, hostSeat >= 0 ? hostSeat : 0);

    this.startAuthorityTimer(session);
    this.broadcastGameViews(session);
    return { success: true };
  }

  handlePlayerCommand(socket: Socket, command: GameCommand) {
    const info = this.socketToRoom.get(socket.id);
    if (!info) return;

    const session = this.rooms.get(info.roomId);
    if (!session || !session.gameState) return;

    const newState = this.core.handleCommand(session.gameState, info.playerSeat, command);
    session.gameState = newState;

    this.startAuthorityTimer(session);
    this.broadcastGameViews(session);
  }

  private startAuthorityTimer(session: RoomSession) {
    if (!session.gameState) return;
    const state = session.gameState;
    if (state.stage === 'FINISHED') {
      if (session.timer) clearInterval(session.timer);
      session.timer = null;
      session.timerKey = null;
      return;
    }

    const isBroadcastFlow = state.stage.startsWith('BROADCAST_');
    if (!session.config.isTimerEnabled && !isBroadcastFlow) return;

    const timerKey = isBroadcastFlow
      ? `${state.stage}:${state.pendingBroadcast?.id ?? 'none'}`
      : `${state.stage}:${state.currentTurnSeat}:${state.turnNumber}`;
    // 同一广播回应窗口内收到命令时不重置 20 秒权威计时。
    if (session.timer && session.timerKey === timerKey) return;
    if (session.timer) clearInterval(session.timer);
    session.timerKey = timerKey;

    session.currentTimerRemaining = state.stage === 'BROADCAST_RESPONSE'
      ? session.config.broadcastTimerSeconds
      : state.stage === 'BROADCAST_REVEAL'
        ? 10
        : session.config.mainTimerSeconds;

    session.timer = setInterval(() => {
      session.currentTimerRemaining -= 1;
      this.io.to(session.roomId).emit('timer_tick', { remaining: session.currentTimerRemaining });

      if (session.currentTimerRemaining <= 0) {
        clearInterval(session.timer!);
        session.timer = null;
        session.timerKey = null;
        this.handleTimerTimeout(session);
      }
    }, 1000);
  }

  private handleTimerTimeout(session: RoomSession) {
    if (!session.gameState) return;

    if (session.gameState.stage === 'ACTION') {
      session.gameState = this.core.handleCommand(session.gameState, session.gameState.currentTurnSeat, {
        type: 'END_TURN',
      });
    } else if (session.gameState.stage === 'BROADCAST_RESPONSE') {
      session.gameState = this.core.expireBroadcastResponses(session.gameState);
    } else if (session.gameState.stage === 'BROADCAST_SELECT') {
      const pb = session.gameState.pendingBroadcast;
      const responderSeat = pb?.candidateSeats.find((seat) => pb.responses[seat] !== null);
      if (pb && responderSeat !== undefined) {
        session.gameState = this.core.handleCommand(session.gameState, pb.broadcasterSeat, {
          type: 'SELECT_BROADCAST_RESPONDER',
          responderSeat,
        });
      }
    } else if (session.gameState.stage === 'BROADCAST_REVEAL') {
      session.gameState = this.core.completeBroadcastReveal(session.gameState);
    }

    this.startAuthorityTimer(session);
    this.broadcastGameViews(session);
  }

  private broadcastGameViews(session: RoomSession) {
    if (!session.gameState) return;

    session.players.forEach((p, idx) => {
      if (!p.isAi) {
        const view = this.core.generatePlayerView(session.gameState!, idx);
        this.io.to(p.socketId).emit('game_view_update', view);
      }
    });

    this.triggerAiDecision(session);
  }

  private triggerAiDecision(session: RoomSession) {
    if (!session.gameState || session.gameState.stage === 'FINISHED') return;

    // 清理先前的 AI 判定定时器
    if (this.aiTimerMap.has(session.roomId)) {
      clearTimeout(this.aiTimerMap.get(session.roomId)!);
    }

    const stage = session.gameState.stage;
    let aiDelay = 7000;
    if (stage === 'ACTION') {
      aiDelay = Math.floor(7000 + Math.random() * 7000); // 7.0s ~ 14.0s
    } else if (stage === 'BROADCAST_RESPONSE') {
      aiDelay = Math.floor(10000 + Math.random() * 14000); // 10.0s ~ 24.0s
    } else if (stage === 'BROADCAST_SELECT') {
      aiDelay = Math.floor(6000 + Math.random() * 5000); // 6.0s ~ 11.0s
    }

    const timer = setTimeout(() => {
      if (!session.gameState) return;
      const state = session.gameState;

      // 1. ACTION 阶段
      if (state.stage === 'ACTION') {
        const currentSeat = state.currentTurnSeat;
        const playerSession = session.players[currentSeat];
        if (playerSession && playerSession.isAi && state.players[currentSeat].isAlive) {
          const aiPlayer = state.players[currentSeat];

          // 尝试建设
          const homeNode = state.starNodes.find((n) => n.id === aiPlayer.starSystemId);
          const isAnnihilated = homeNode?.isAnnihilated ?? false;
          const isStarUnavailable = !homeNode || homeNode.isDestroyed || homeNode.isDimensionRemoved;
          const maxConstructions = state.config.maxConstructions ?? 4;
          const currentConstCount = aiPlayer.constructedCards.length;

          const constCard = aiPlayer.hand.find((c) => {
            if (aiPlayer.isTechLocked) return false;
            if (c.category !== 'CONSTRUCTION' || c.cost > aiPlayer.energy) return false;
            if (currentConstCount >= maxConstructions) return false;

            if (c.constructionType === 'LIGHTSPEED_SHIP') {
              return !aiPlayer.usedLightSpeedShip && (isAnnihilated || isStarUnavailable);
            }

            if (isAnnihilated) return false;
            if (c.starDependent && isStarUnavailable) return false;
            if (c.constructionType === 'DYSON_SPHERE' && aiPlayer.constructedCards.some((card) => card.constructionType === 'DYSON_SPHERE')) return false;

            return true;
          });

          if (constCard) {
            session.gameState = this.core.handleCommand(state, currentSeat, {
              type: 'PLAY_CARD',
              cardId: constCard.id,
            });
          } else {
            // 尝试广播或打击 (去开天眼模式：AI 仅根据日志和已暴露的广播面卡来获取敌方星系，没有暴露则进行盲打)
            const playableCards = aiPlayer.hand.filter(
              (c) => (c.category === 'BROADCAST' || c.category === 'ATTACK') && c.cost <= aiPlayer.energy
            );

            // 1. 收集已暴露敌人星系 (通过查看他人 faceUpBroadcasts)
            const exposedEnemySystems = new Set<number>();
            state.players.forEach((p) => {
              if (p.isAlive && p.seatIndex !== currentSeat) {
                p.faceUpBroadcasts.forEach((card) => {
                  if (card.targetSystemId) {
                    exposedEnemySystems.add(card.targetSystemId);
                  }
                });
              }
            });

            // 2. 确定所有除 AI 本身外未降维的可达目标星系
            const allPossibleSystems = state.starNodes
              .filter((node) => !node.isDimensionRemoved && node.id !== aiPlayer.starSystemId)
              .map((node) => node.id);

            // 3. 优先打击/广播已暴露星系，如果没有已暴露星系则退化为盲打
            let candidateSystems = allPossibleSystems.filter((sysId) => exposedEnemySystems.has(sysId));
            if (candidateSystems.length === 0) {
              candidateSystems = allPossibleSystems;
            }

            let played = false;
            for (const actionCard of playableCards) {
              const validTargetSystemIds = candidateSystems.filter((targetSystemId) => {
                const dist = this.core.getShortestDistance(aiPlayer.starSystemId, targetSystemId, state.starNodes, state.mapEdges);

                if (actionCard.category === 'BROADCAST') {
                  const maxDist = actionCard.broadcastDistance ?? 1;
                  if (maxDist !== Infinity && dist > maxDist) return false;
                  if (aiPlayer.lastBroadcastTargetSystem === targetSystemId) return false;
                }

                if (actionCard.category === 'ATTACK') {
                  if (dist === Infinity) return false;
                }

                return true;
              });

              if (validTargetSystemIds.length > 0) {
                const chosenSystemId = validTargetSystemIds[Math.floor(Math.random() * validTargetSystemIds.length)];
                if (actionCard.attackType === 'TECH_LOCK') {
                  const targetPlayer = state.players.find(
                    (p) => p.isAlive && p.starSystemId === chosenSystemId
                  );
                  if (targetPlayer) {
                    session.gameState = this.core.handleCommand(state, currentSeat, {
                      type: 'PLAY_CARD',
                      cardId: actionCard.id,
                      targetPlayerSeat: targetPlayer.seatIndex,
                    });
                    played = true;
                    break;
                  }
                } else {
                  session.gameState = this.core.handleCommand(state, currentSeat, {
                    type: 'PLAY_CARD',
                    cardId: actionCard.id,
                    targetSystemId: chosenSystemId,
                  });
                  played = true;
                  break;
                }
              }
            }

            if (!played) {
              // 无合法操作时，结束回合
              session.gameState = this.core.handleCommand(state, currentSeat, {
                type: 'END_TURN',
              });
            }
          }

          this.startAuthorityTimer(session);
          this.broadcastGameViews(session);
        }
      }
      // 2. BROADCAST_RESPONSE 阶段
      else if (state.stage === 'BROADCAST_RESPONSE' && state.pendingBroadcast) {
        const pb = state.pendingBroadcast;
        const unrespondedAiSeat = pb.candidateSeats.find((seat) => {
          return session.players[seat]?.isAi && pb.responses[seat] === undefined;
        });

        if (unrespondedAiSeat !== undefined) {
          const aiPlayer = state.players[unrespondedAiSeat];
          const allBroadcastCards = aiPlayer.hand.filter((c) => c.category === 'BROADCAST');
          const targetDistance = this.core.getShortestDistance(
            aiPlayer.starSystemId,
            pb.targetSystemId,
            state.starNodes,
            state.mapEdges
          );
          const affordableCards = allBroadcastCards
            .filter((c) => {
              if (c.cost > aiPlayer.energy) return false;
              const maxDist = c.broadcastDistance ?? 1;
              return maxDist === Infinity || targetDistance <= maxDist;
            })
            .sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id));

          let chosenCard: string | null = null;
          if (affordableCards.length > 0) {
            chosenCard = affordableCards[0].id;
          }

          session.gameState = this.core.handleCommand(state, unrespondedAiSeat, {
            type: 'RESPOND_BROADCAST',
            cardId: pb.mandatorySeats.includes(unrespondedAiSeat) ? chosenCard : null,
          });

          this.startAuthorityTimer(session);
          this.broadcastGameViews(session);
        }
      }
      // 3. BROADCAST_SELECT 阶段
      else if (state.stage === 'BROADCAST_SELECT' && state.pendingBroadcast) {
        const pb = state.pendingBroadcast;
        const broadcasterSeat = pb.broadcasterSeat;
        if (session.players[broadcasterSeat]?.isAi) {
          const validResponders = Object.keys(pb.responses)
            .map(Number)
            .filter((seat) => pb.responses[seat] !== null);
          if (validResponders.length > 0) {
            const chosenSeat = validResponders[Math.floor(Math.random() * validResponders.length)];
            session.gameState = this.core.handleCommand(state, broadcasterSeat, {
              type: 'SELECT_BROADCAST_RESPONDER',
              responderSeat: chosenSeat,
            });

            this.startAuthorityTimer(session);
            this.broadcastGameViews(session);
          }
        }
      }
    }, aiDelay);

    this.aiTimerMap.set(session.roomId, timer);
  }

  private sendPlayerView(session: RoomSession, seatIndex: number) {
    if (!session.gameState) return;
    const player = session.players[seatIndex];
    if (player && !player.isAi) {
      const view = this.core.generatePlayerView(session.gameState, seatIndex);
      this.io.to(player.socketId).emit('game_view_update', view);
    }
  }

  private broadcastLobbyState(session: RoomSession) {
    this.io.to(session.roomId).emit('lobby_state_update', this.getLobbyState(session));
  }
}
