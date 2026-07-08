import React, { useEffect, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { GameCommand, PlayerView, RoomConfig } from './core/index.js';
import { BrandLogo } from './components/BrandLogo.js';
import { GameBoard } from './components/GameBoard.js';
import { Lobby, LobbySnapshot } from './components/Lobby.js';

export const App: React.FC = () => {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [lobbyState, setLobbyState] = useState<LobbySnapshot | null>(null);
  const [gameView, setGameView] = useState<PlayerView | null>(null);
  const [timerRemaining, setTimerRemaining] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);

  useEffect(() => {
    const newSocket = io({
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 10,
    });

    setSocket(newSocket);
    newSocket.on('connect', () => {
      setIsConnected(true);
      const savedToken = sessionStorage.getItem('darkforest_reconnect_token');
      const savedPlayerId = sessionStorage.getItem('darkforest_my_player_id');
      if (savedPlayerId) {
        setMyPlayerId(savedPlayerId);
      }
      if (!savedToken) return;

      newSocket.emit('reconnect_room', { reconnectToken: savedToken }, (res: { success?: boolean }) => {
        if (!res.success) {
          sessionStorage.removeItem('darkforest_reconnect_token');
          sessionStorage.removeItem('darkforest_my_player_id');
          setMyPlayerId(null);
        }
      });
    });
    newSocket.on('disconnect', () => setIsConnected(false));
    newSocket.on('connect_error', () => setIsConnected(false));
    newSocket.on('lobby_state_update', (data: LobbySnapshot) => setLobbyState(data));
    newSocket.on('game_view_update', (view: PlayerView) => setGameView(view));
    newSocket.on('timer_tick', ({ remaining }: { remaining: number }) => setTimerRemaining(remaining));
    newSocket.on('kicked', () => {
      alert('你已被房主移出房间。');
      sessionStorage.removeItem('darkforest_reconnect_token');
      sessionStorage.removeItem('darkforest_my_player_id');
      setMyPlayerId(null);
      setLobbyState(null);
      setGameView(null);
    });

    return () => {
      newSocket.disconnect();
    };
  }, []);

  const handleCreateRoom = (playerName: string, customRoomId: string, config: Partial<RoomConfig>) => {
    if (!socket?.connected) {
      alert('暂未连接到服务器，请稍后重试。');
      return;
    }

    socket.emit('create_room', { playerName, customRoomId, config }, (res: { success?: boolean; reconnectToken?: string; lobbyState?: LobbySnapshot; message?: string }) => {
      if (!res?.success || !res.reconnectToken) {
        alert(`创建房间失败：${res?.message ?? '服务器未响应'}`);
        return;
      }
      sessionStorage.setItem('darkforest_reconnect_token', res.reconnectToken);
      if (socket.id) {
        sessionStorage.setItem('darkforest_my_player_id', socket.id);
        setMyPlayerId(socket.id);
      }
      if (res.lobbyState) setLobbyState(res.lobbyState);
    });
  };

  const handleJoinRoom = (roomId: string, playerName: string) => {
    if (!socket?.connected) {
      alert('暂未连接到服务器，请稍后重试。');
      return;
    }

    socket.emit('join_room', { roomId, playerName }, (res: { success?: boolean; reconnectToken?: string; lobbyState?: LobbySnapshot; message?: string }) => {
      if (!res?.success || !res.reconnectToken) {
        alert(res?.message ?? '无法加入房间');
        return;
      }
      sessionStorage.setItem('darkforest_reconnect_token', res.reconnectToken);
      if (socket.id) {
        sessionStorage.setItem('darkforest_my_player_id', socket.id);
        setMyPlayerId(socket.id);
      }
      if (res.lobbyState) setLobbyState(res.lobbyState);
    });
  };

  const handleLeaveRoom = () => {
    if (!socket) return;
    socket.emit('leave_room', () => {
      sessionStorage.removeItem('darkforest_reconnect_token');
      sessionStorage.removeItem('darkforest_my_player_id');
      setMyPlayerId(null);
      setLobbyState(null);
      setGameView(null);
    });
  };

  const handleAddAiPlayer = () => {
    if (!socket) return;
    socket.emit('add_ai_player', (res: { success?: boolean; message?: string }) => {
      if (res && !res.success) alert(res.message ?? '无法添加 AI 玩家');
    });
  };

  const handleStartGame = (roomId: string) => {
    if (!socket) return;
    socket.emit('start_game', { roomId }, (res: { success?: boolean; message?: string }) => {
      if (!res.success) alert(res.message ?? '无法开始游戏');
    });
  };

  const handleSendCommand = (command: GameCommand) => socket?.emit('game_command', command);

  const handleUpdateRoomConfig = (config: Partial<RoomConfig>) => {
    socket?.emit('update_room_config', { config });
  };

  const handleKickPlayer = (targetPlayerId: string) => {
    socket?.emit('kick_player', { targetPlayerId });
  };

  const handleReorderPlayers = (playerIds: string[]) => {
    socket?.emit('reorder_players', { playerIds });
  };

  const handleToggleReady = () => {
    socket?.emit('toggle_ready');
  };

  const handleShufflePlayers = () => {
    socket?.emit('shuffle_players');
  };

  const handleReturnToRoom = () => {
    if (!socket) return;
    socket.emit('return_to_lobby', () => {
      setGameView(null);
    });
  };

  const isHost = lobbyState && myPlayerId && lobbyState.hostPlayerId
    ? myPlayerId === lobbyState.hostPlayerId
    : false;

  const isAtHome = lobbyState === null && gameView === null;

  return (
    <div className="app-shell">
      {!isAtHome && <div className="deep-space-bg" />}
      {!isAtHome && <div className="stars-overlay" />}
      {!isAtHome && <BrandLogo />}

      {!isConnected ? <div className="connection-banner">正在连接服务器…</div> : null}

      {gameView ? (
        <GameBoard view={gameView} timerRemaining={timerRemaining} onSendCommand={handleSendCommand} onReturnToRoom={handleReturnToRoom} />
      ) : (
        <Lobby
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onLeaveRoom={handleLeaveRoom}
          onAddAiPlayer={handleAddAiPlayer}
          lobbyState={lobbyState}
          onStartGame={handleStartGame}
          onUpdateRoomConfig={handleUpdateRoomConfig}
          onKickPlayer={handleKickPlayer}
          onReorderPlayers={handleReorderPlayers}
          onShufflePlayers={handleShufflePlayers}
          onToggleReady={handleToggleReady}
          isHost={isHost}
          myPlayerId={myPlayerId}
        />
      )}
    </div>
  );
};
