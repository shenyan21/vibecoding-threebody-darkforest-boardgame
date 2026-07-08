import React, { useState } from 'react';
import {
  Bot,
  Bug,
  Check,
  CheckCircle,
  Circle,
  Clipboard,
  Clock,
  Copy,
  Dice5,
  DoorOpen,
  Gamepad2,
  LogOut,
  Map,
  Play,
  Radio,
  RotateCcw,
  Settings,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserRound,
  UsersRound,
  Video,
  X,
  Zap,
  ChevronUp,
  ChevronDown,
  Globe,
} from 'lucide-react';
import { RoomConfig, INITIAL_STAR_NODES } from '../core/index.js';
import { getCardArtworkUrl } from '../core/cardArtwork.js';

const HomeScene3D = React.lazy(() => import('./HomeScene3D.js').then((module) => ({
  default: module.HomeScene3D,
})));

import { HomeArtworkWaterfall } from './HomeArtworkWaterfall.js';
import { DevCoordsWindow } from './DevCoordsWindow.js';

interface LobbyPlayer {
  id: string;
  name: string;
  isAi?: boolean;
  isReady?: boolean;
  isDisconnected?: boolean;
}

export interface LobbySnapshot {
  roomId: string;
  hostSocketId: string;
  hostPlayerId?: string;
  players: LobbyPlayer[];
  config?: RoomConfig;
}

interface LobbyProps {
  onCreateRoom: (playerName: string, customRoomId: string, config: Partial<RoomConfig>) => void;
  onJoinRoom: (roomId: string, playerName: string) => void;
  onLeaveRoom: () => void;
  onAddAiPlayer: () => void;
  lobbyState: LobbySnapshot | null;
  onStartGame: (roomId: string) => void;
  onUpdateRoomConfig?: (config: Partial<RoomConfig>) => void;
  onKickPlayer?: (targetPlayerId: string) => void;
  onReorderPlayers?: (playerIds: string[]) => void;
  onShufflePlayers?: () => void;
  onToggleReady?: () => void;
  isHost?: boolean;
  myPlayerId: string | null;
}

export interface CardShowcaseItem {
  code: string;
  name: string;
  src: string;
  category: string;
  cost: number;
  effect: string;
  desc: string;
}

export const ALL_CARD_TEMPLATES: CardShowcaseItem[] = [
  { code: 'B_STAR_COOP', name: '恒星广播 (合作)', src: '/cards/001_%E6%81%92%E6%98%9F%E5%B9%BF%E6%92%AD_%E5%90%88%E4%BD%9C_01.png', category: '广播', cost: 0, effect: '射程 1，合作 (双方皆达成获益 +3 能量)', desc: '以恒星为超级天线，向宇宙发布恒星级功率的电磁波。' },
  { code: 'B_STAR_DISG', name: '恒星广播 (伪装)', src: '/cards/010_%E6%81%92%E6%98%9F%E5%B9%BF%E6%92%AD_%E4%BC%AA%E8%A3%85_01.png', category: '广播', cost: 0, effect: '射程 1，伪装 (诱骗对方合作获得 +5 能量)', desc: '以恒星为超级天线，向宇宙发布恒星级功率的电磁波。' },
  { code: 'B_UNI_COOP', name: '宇宙广播 (合作)', src: '/cards/015_%E5%AE%87%E5%AE%99%E5%B9%BF%E6%92%AD_%E5%90%88%E4%BD%9C_01.png', category: '广播', cost: 1, effect: '射程 2，合作 (双方皆达成获益 +3 能量)', desc: '以简并态物质作为引力波振荡弦，向宇宙发射引力波。' },
  { code: 'B_UNI_DISG', name: '宇宙广播 (伪装)', src: '/cards/021_%E5%AE%87%E5%AE%99%E5%B9%BF%E6%92%AD_%E4%BC%AA%E8%A3%85_01.png', category: '广播', cost: 1, effect: '射程 2，伪装 (诱骗对方合作获得 +5 能量)', desc: '以简并态物质作为引力波振荡弦，向宇宙发射引力波。' },
  { code: 'B_HYPER_COOP', name: '超距广播 (合作)', src: '/cards/025_%E8%B6%85%E8%B7%9D%E5%B9%BF%E6%92%AD_%E5%90%88%E4%BD%9C_01.png', category: '广播', cost: 2, effect: '无限射程，合作 (跨越高维膜的投射交流)', desc: '利用宇宙的膜结构，在高维空间的投影产生信号的超距通讯。' },
  { code: 'B_HYPER_DISG', name: '超距广播 (伪装)', src: '/cards/027_%E8%B6%85%E8%B7%9D%E5%B9%BF%E6%92%AD_%E4%BC%AA%E8%A3%85_01.png', category: '广播', cost: 2, effect: '无限射程，伪装 (跨越高维膜的投射诱骗)', desc: '利用宇宙的膜结构，在高维空间的投影产生信号的超距通讯。' },
  { code: 'A_THERMO_STANDARD', name: '热核打击', src: '/cards/029_%E7%83%AD%E6%A0%B8%E6%89%93%E5%87%BB_%E6%99%AE%E9%80%9A_01.png', category: '打击', cost: 4, effect: '等级 1 打击，不毁恒星，可被掩体星环及以上防御', desc: '向目标行星发射恒星级核弹，造成毁灭性打击。' },
  { code: 'A_PHOTON_STANDARD', name: '光粒打击', src: '/cards/033_%E5%85%89%E7%B2%92%E6%89%93%E5%87%BB_%E6%99%AE%E9%80%9A_01.png', category: '打击', cost: 6, effect: '等级 2 打击，彻底毁灭恒星，可被掩体星环防御', desc: '将一个质量点加速至接近光速，使被其撞击的恒星爆发。' },
  { code: 'A_ANTIMATTER', name: '湮灭打击', src: '/cards/037_%E6%B9%AE%E7%81%AD%E6%89%93%E5%87%BB_%E6%99%AE%E9%80%9A_01.png', category: '打击', cost: 8, effect: '等级 3 打击，毁灭恒星并清空目标全部建造牌', desc: '反物质导弹到达目标星系时，发生完全的质能转换。' },
  { code: 'A_DIMENSION', name: '降维打击', src: '/cards/040_%E9%99%8D%E7%BB%B4%E6%89%93%E5%87%BB_%E6%99%AE%E9%80%9A_01.png', category: '打击', cost: 10, effect: '终极打击，二向箔降维彻底抹除整个星系', desc: '发射二向箔将目标星系空间维度降低，进行彻底“清理”。' },
  { code: 'A_TECH_LOCK', name: '科技锁死', src: '/cards/043_%E7%A7%91%E6%8A%80%E9%94%81%E6%AD%BB_%E6%99%AE%E9%80%9A_01.png', category: '打击', cost: 4, effect: '特殊打击，强制目标文明弃掉手牌中所有建造卡', desc: '将微观粒子雕刻成超级计算机，干扰目标星系基础物理研究。' },
  { code: 'C_QUANTUM_GHOST', name: '量子幽灵', src: '/cards/046_%E9%87%8F%E5%AD%90%E5%B9%BD%E7%81%B5_%E6%99%AE%E9%80%9A_01.png', category: '建设', cost: 8, effect: '等级 3 防御，可防热核、光粒与普通湮灭打击', desc: '文明个体全部被量子化，以概率云散开，不再以实体形式存在。' },
  { code: 'C_SHELTER_RING_L2', name: '掩体星环', src: '/cards/049_%E6%8E%A9%E4%BD%93%E6%98%9F%E7%8E%AF_%E7%AD%89%E7%BA%A72%E9%98%B2%E5%BE%A1_01.png', category: '建设', cost: 6, effect: '等级 2 防御，可防热核打击与光粒打击', desc: '在巨行星背面建造太空城，躲避恒星爆发打击。' },
  { code: 'C_LIGHTSPEED_SHIP', name: '光速飞船', src: '/cards/054_%E5%85%89%E7%B2%92%E9%A3%9E%E8%88%B9_%E6%99%AE%E9%80%9A_01.png', category: '建设', cost: 10, effect: '星系逃逸，随机曲率迁移至空闲星系 (限用 1 次)', desc: '操纵时空曲率达到光速的飞船，可逃离任意危机。' },
  { code: 'C_MONITOR_BASE', name: '监听基地', src: '/cards/056_%E7%9B%91%E5%90%AC%E5%9F%BA%E5%9C%B0_%E6%99%AE%E9%80%9A_01.png', category: '建设', cost: 2, effect: '策略防御，所在星系接收广播后可不做回应', desc: '“不要回答，不要回答，不要回答”' },
  { code: 'C_FUSION_REACTOR', name: '聚变反应堆', src: '/cards/058_%E8%81%9A%E5%8F%98%E5%8F%8D%E5%BA%94%E5%A0%86_%E6%99%AE%E9%80%9A_01.png', category: '建设', cost: 3, effect: '产能设施，每回合能量产出 +1 (不依赖恒星)', desc: '利用可控核聚变产生能量。' },
  { code: 'C_ANTIMATTER_ENGINE', name: '反物质引擎', src: '/cards/062_%E5%8F%8D%E7%89%A9%E8%B4%A8%E5%BC%95%E6%93%8E_%E6%99%AE%E9%80%9A_01.png', category: '建设', cost: 6, effect: '高阶产能，每回合能量产出 +2 (不依赖恒星)', desc: '利用反物质湮灭产生能量。' },
  { code: 'C_DYSON_SPHERE', name: '戴森球', src: '/cards/065_%E6%8D%A1%E6%A3%AE%E7%90%83_%E6%99%AE%E9%80%9A_01.png', category: '建设', cost: 6, effect: '超级工程，每回合能量产出 +3 (依赖恒星，限建 1 个)', desc: '完全包围恒星并获得其绝大部分能量输出的巨型结构。' },
  { code: 'C_SOLAR_ARRAY', name: '太阳能阵列', src: '/cards/068_%E5%A4%AA%E9%98%B3%E8%83%BD%E9%98%B5%E5%88%97_%E6%99%AE%E9%80%9A_01.png', category: '建设', cost: 2, effect: '基础产能，每回合能量产出 +1 (依赖恒星)', desc: '建设太阳能风帆阵列吸收恒星辐射。' },
];

export interface GalaxyShowcaseItem {
  id: number;
  name: string;
  description: string;
}

const GALAXY_DESCRIPTIONS: Record<number, string> = {
  1: '接近绝对零度的极寒文明，以冰晶雕塑恒星，将宇宙视为永恒的艺术画廊。',
  2: '巨大世代飞船中的流浪文明，以舰为家穿梭星海，在无尽旅途中延续生存。',
  3: '位于三星系统中的古老文明，在混沌的昼夜交替中磨砺出无与伦比的坚韧。',
  4: '微观尺度的智慧文明，存在于质子内部的十一维空间，以量子态感知宇宙。',
  5: '银河系最大的碳基生命联盟，奉行黑暗森林法则，统一调配星系资源。',
  6: '掌握宇宙终极规律的超级文明，致力于重启宇宙的轮回，回归田园时代。',
  7: '太阳系第三行星的新兴文明，拥有无限可能的蓝色星球，技术与人文并存。',
  8: '存在于四维空间泡泡中的五维文明碎片，遗留着超越宇宙法则的古老智慧。',
  9: '掌握二向箔技术的古老歌者文明，以歌声作为"清理"工具，穿梭于星际间。',
};

export const GALAXY_CARDS: GalaxyShowcaseItem[] = INITIAL_STAR_NODES.map((node) => ({
  id: node.id,
  name: node.name,
  description: GALAXY_DESCRIPTIONS[node.id] || '来自未知星域的文明。',
}));

/** identity_1.webp 是卡片背面，identity_2~10.webp 对应 1~9 号星系 */
export const getGalaxyIdentityUrl = (galaxyId: number): string =>
  `/waterfall/identity_${galaxyId + 1}.webp`;

const RULES = [
  { icon: Zap, title: '能量机制', text: '初始 4 点；每回合基础 +1，自动结算聚变反应堆、反物质引擎及戴森球设施产能。' },
  { icon: Radio, title: '广播机制', text: '向星系发送广播，20 秒自由回应。仅最终选择并翻开的广播牌消费能量并结算。' },
  { icon: Swords, title: '打击机制', text: '包含热核、光粒、反物质及二向箔。按距离需数轮飞行，发卡后不因淘汰消失。' },
  { icon: Shield, title: '恒星与掩体', text: '光粒/湮灭能毁灭恒星，破坏依赖恒星的建筑；建造掩体星环或量子幽灵可免遭毁灭。' },
  { icon: Sparkles, title: '降维与曲率', text: '二向箔降维将彻底抹除空间星系；危机时刻可建造光速飞船启动曲率迁移逃逸。' },
  { icon: Trophy, title: '胜负条件', text: '清除所有敌对竞争文明，或在黑暗森林中存活至最后，成为全宇宙唯一存活文明者获胜！' },
] as const;

const createDefaultName = () => `文明_${Math.floor(Math.random() * 9000 + 1000)}`;

export const Lobby: React.FC<LobbyProps> = ({
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onAddAiPlayer,
  lobbyState,
  onStartGame,
  onUpdateRoomConfig,
  onKickPlayer,
  onReorderPlayers,
  onShufflePlayers,
  onToggleReady,
  isHost,
  myPlayerId,
}) => {
  const [playerName, setPlayerName] = useState(createDefaultName);
  const [joinRoomId, setJoinRoomId] = useState('1111');
  const [copied, setCopied] = useState(false);
  const [selectedCardDetail, setSelectedCardDetail] = useState<CardShowcaseItem | null>(null);
  const [selectedGalaxyDetail, setSelectedGalaxyDetail] = useState<GalaxyShowcaseItem | null>(null);
  const [showGalaxyCards, setShowGalaxyCards] = useState(false);
  const [isDevWindowOpen, setIsDevWindowOpen] = useState(false);

  const movePlayer = (index: number, direction: 'up' | 'down') => {
    if (!lobbyState || !onReorderPlayers) return;
    const newPlayers = [...lobbyState.players];
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= newPlayers.length) return;

    const temp = newPlayers[index];
    newPlayers[index] = newPlayers[targetIndex];
    newPlayers[targetIndex] = temp;

    onReorderPlayers(newPlayers.map((p) => p.id));
  };

  const handleCopyRoomId = async () => {
    if (!lobbyState) return;
    await navigator.clipboard.writeText(lobbyState.roomId);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  if (lobbyState) {
    const allReady = lobbyState.players.every((p) => p.isAi || p.isReady);
    const canStart = lobbyState.players.length >= 3 && allReady;
    const myPlayer = lobbyState.players.find((p) => p.id === myPlayerId);
    const iAmReady = myPlayer?.isReady ?? false;

    return (
      <main className="screen lobby-room-screen">
        {selectedCardDetail ? (
          <div className="card-detail-modal-overlay" onClick={() => setSelectedCardDetail(null)}>
            <div className="card-detail-modal card-detail-modal--large" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="card-detail-modal__close"
                onClick={() => setSelectedCardDetail(null)}
                aria-label="关闭"
              >
                <X size={22} />
              </button>
              <img src={getCardArtworkUrl(selectedCardDetail.code)} alt={selectedCardDetail.name} />
              <div className="card-detail-modal__info">
                <div className="card-detail-modal__title">
                  <span>{selectedCardDetail.name}</span>
                  <span className="card-detail-modal__category">{selectedCardDetail.category} · 费用 {selectedCardDetail.cost}</span>
                </div>
                <div className="card-detail-modal__effect">⚡ {selectedCardDetail.effect}</div>
              </div>
            </div>
          </div>
        ) : selectedGalaxyDetail ? (
          <div className="card-detail-modal-overlay" onClick={() => setSelectedGalaxyDetail(null)}>
            <div className="card-detail-modal card-detail-modal--large" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="card-detail-modal__close"
                onClick={() => setSelectedGalaxyDetail(null)}
                aria-label="关闭"
              >
                <X size={22} />
              </button>
              <img
                src={getGalaxyIdentityUrl(selectedGalaxyDetail.id)}
                alt={selectedGalaxyDetail.name}
                style={{
                  width: '280px',
                  aspectRatio: '3 / 4',
                  borderRadius: '12px',
                  border: '2px solid var(--accent-amber)',
                  boxShadow: '0 0 40px rgba(224, 170, 94, 0.25), 0 12px 36px rgba(0,0,0,0.7)',
                  objectFit: 'cover',
                }}
              />
              <div className="card-detail-modal__info">
                <div className="card-detail-modal__title">
                  <span>#{selectedGalaxyDetail.id} {selectedGalaxyDetail.name}</span>
                  <span className="card-detail-modal__category">星系身份</span>
                </div>
                <div className="card-detail-modal__effect">{selectedGalaxyDetail.description}</div>
              </div>
            </div>
          </div>
        ) : null}

        <div className="room-layout">
          <aside className="room-player-rail panel-surface" style={{ display: 'flex', flexDirection: 'column', width: '320px', minHeight: 0, maxHeight: '100%' }}>
            <div style={{ flexShrink: 0 }}>
              <button type="button" className="room-code" onClick={handleCopyRoomId} title="点击复制房间号">
                <span><span className="room-code-label">房间</span>#{lobbyState.roomId}</span>
                {copied ? <Check size={15} /> : <Copy size={15} />}
              </button>
            </div>

            <div className="room-player-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <UsersRound size={17} />
                <span>玩家 {lobbyState.players.length}/5</span>
              </div>
              {isHost && lobbyState.players.length > 1 && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: '26px', height: '26px', padding: '0 6px', fontSize: '11px' }}
                  onClick={onShufflePlayers}
                  title="随机打乱玩家行动顺序"
                >
                  <Dice5 size={14} />
                </button>
              )}
            </div>

            {/* 可滚动区域：玩家列表 + 设置共用一个滚动条，内容增多时整体向下推动 */}
            <div style={{ flex: '1 1 auto', overflowY: 'auto', overflowX: 'hidden', minHeight: 0, display: 'flex', flexDirection: 'column', gap: '8px', paddingBottom: '4px' }}>
              <div className="room-player-list" style={{ flexShrink: 0 }}>
                {lobbyState.players.map((player, index) => {
                  const isHostPlayer = player.id === (lobbyState.hostPlayerId || lobbyState.hostSocketId);
                  return (
                    <div className="room-player" key={player.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', flex: 1 }}>
                        <span className="player-index">{index + 1}</span>
                        {player.isAi ? <Bot size={17} /> : <UserRound size={17} />}
                        <span className="room-player-name" style={{ textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap', opacity: player.isDisconnected ? 0.5 : 1 }}>
                          {player.name} {player.isDisconnected ? ' (断开中)' : ''}
                        </span>
                        {isHostPlayer && <span className="player-role player-role--host" style={{ fontSize: '10px' }}>房主</span>}
                        {player.isAi ? (
                          <CheckCircle size={14} color="var(--accent-green)" />
                        ) : player.isReady ? (
                          <CheckCircle size={14} color="var(--accent-green)" />
                        ) : (
                          <Circle size={14} color="var(--accent-red)" />
                        )}
                      </div>
                      
                      {isHost && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => movePlayer(index, 'up')}
                            style={{ background: 'transparent', border: 0, padding: '2px', cursor: index === 0 ? 'not-allowed' : 'pointer', opacity: index === 0 ? 0.3 : 1 }}
                          >
                            <ChevronUp size={15} color="var(--accent-cyan)" />
                          </button>
                          <button
                            type="button"
                            disabled={index === lobbyState.players.length - 1}
                            onClick={() => movePlayer(index, 'down')}
                            style={{ background: 'transparent', border: 0, padding: '2px', cursor: index === lobbyState.players.length - 1 ? 'not-allowed' : 'pointer', opacity: index === lobbyState.players.length - 1 ? 0.3 : 1 }}
                          >
                            <ChevronDown size={15} color="var(--accent-cyan)" />
                          </button>
                          {!isHostPlayer && (
                            <button
                              type="button"
                              onClick={() => onKickPlayer?.(player.id)}
                              style={{ background: 'transparent', border: 0, padding: '2px', cursor: 'pointer' }}
                              title="踢出该玩家"
                            >
                              <X size={15} color="var(--accent-red)" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {isHost && lobbyState.players.length < 5 ? (
                <button type="button" className="btn-secondary room-add-ai" onClick={onAddAiPlayer} title="添加 AI 玩家">
                  <Bot size={16} />
                </button>
              ) : null}

              {/* 地图选择（仅房主可见） */}
              {isHost && (
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px', flexShrink: 0 }}>
                  <div style={{ fontSize: '12px', color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: '6px' }} title="选择地图">
                    <Map size={14} />
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    {(['map1', 'map2'] as const).map((mid) => {
                      const isSelected = (lobbyState.config?.mapId ?? 'map1') === mid;
                      return (
                        <button
                          key={mid}
                          type="button"
                          disabled={!isHost}
                          onClick={() => onUpdateRoomConfig?.({ mapId: mid })}
                          style={{
                            flex: 1,
                            padding: '6px 10px',
                            border: isSelected ? '1.5px solid var(--accent-cyan)' : '1px solid var(--border)',
                            borderRadius: '8px',
                            background: isSelected ? 'rgba(110, 219, 226, 0.12)' : 'transparent',
                            color: isSelected ? 'var(--accent-cyan)' : 'var(--text-muted)',
                            fontSize: '11px',
                            fontWeight: isSelected ? 700 : 400,
                            cursor: isHost ? 'pointer' : 'not-allowed',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            transition: 'all 0.2s',
                          }}
                        >
                          <span>{mid === 'map1' ? '经典星图' : '赫尔辛基莫斯肯'}</span>
                        </button>
                      );
                    })}
                  </div>
                  {/* 开发者模式（大厅所有人可点击校准） */}
                  <button
                    type="button"
                    className="btn-secondary"
                    style={{
                      marginTop: '6px',
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '6px',
                      fontSize: '11px',
                      padding: '6px 0',
                      border: '1px solid rgba(110, 219, 226, 0.35)',
                      borderRadius: '6px',
                      background: 'rgba(110, 219, 226, 0.08)',
                      color: 'var(--accent-cyan)',
                      cursor: 'pointer'
                    }}
                    onClick={() => setIsDevWindowOpen(true)}
                  >
                    <Bug size={14} /> 开发者模式 (坐标校准)
                  </button>
                </div>
              )}

              {/* 房间设置板块 */}
              <div className="room-settings-panel" style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px', flexShrink: 0 }}>
                <div className="form-block__title" style={{ fontSize: '12px', color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: '6px' }} title="房间设置">
                  <Settings size={14} />
                </div>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span title="行动回合时长"><Clock size={12} style={{ marginRight: '4px' }} />回合</span>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      style={{
                        width: '62px',
                        background: 'var(--bg-dark)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-primary)',
                        borderRadius: '4px',
                        padding: '2px 4px',
                        fontSize: '11px',
                        textAlign: 'center',
                      }}
                      value={lobbyState.config?.mainTimerSeconds ?? 180}
                      disabled={!isHost}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        const val = isNaN(raw) ? 180 : Math.max(1, Math.min(999, raw));
                        onUpdateRoomConfig?.({ mainTimerSeconds: val });
                      }}
                    />
                    <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>秒</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span title="广播回应时长"><Radio size={12} style={{ marginRight: '4px' }} />广播</span>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      style={{
                        width: '62px',
                        background: 'var(--bg-dark)',
                        border: '1px solid var(--border)',
                        color: 'var(--text-primary)',
                        borderRadius: '4px',
                        padding: '2px 4px',
                        fontSize: '11px',
                        textAlign: 'center',
                      }}
                      value={lobbyState.config?.broadcastTimerSeconds ?? 40}
                      disabled={!isHost}
                      onChange={(e) => {
                        const raw = Number(e.target.value);
                        const val = isNaN(raw) ? 40 : Math.max(1, Math.min(999, raw));
                        onUpdateRoomConfig?.({ broadcastTimerSeconds: val });
                      }}
                    />
                    <span style={{ color: 'var(--text-muted)', fontSize: '10px' }}>秒</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 底部按钮：固定不滚动 */}
            <div className="room-rail-actions" style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '10px', flexShrink: 0 }}>
              <button type="button" className="btn-secondary" onClick={onLeaveRoom}>
                <LogOut size={16} /> 离开
              </button>
              {isHost ? (
                <button
                  type="button"
                  className="btn-primary"
                  disabled={!canStart}
                  onClick={() => onStartGame(lobbyState.roomId)}
                >
                  <Play size={16} /> {canStart ? '开始游戏' : allReady && lobbyState.players.length < 3 ? `还需 ${3 - lobbyState.players.length} 人` : !allReady ? '等待玩家准备' : `还需 ${3 - lobbyState.players.length} 人`}
                </button>
              ) : (
                <button
                  type="button"
                  className={iAmReady ? 'btn-secondary' : 'btn-primary'}
                  onClick={onToggleReady}
                >
                  {iAmReady ? (
                    <><RotateCcw size={16} /> 取消准备</>
                  ) : (
                    <><CheckCircle size={16} /> 准备就绪</>
                  )}
                </button>
              )}
            </div>
          </aside>

          <section className="room-content">
            <article className="room-section panel-surface room-rules">
              <header className="section-title"><Clipboard size={17} /> 规则介绍与核心指南</header>
              <div className="rule-strip">
                {RULES.map(({ icon: Icon, title, text }) => (
                  <div className="rule-item" key={title}>
                    <Icon size={18} />
                    <div><strong>{title}</strong><span>{text}</span></div>
                  </div>
                ))}
              </div>
            </article>

            <article className="room-section panel-surface room-cards">
              <header className="section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {showGalaxyCards ? <Globe size={17} /> : <Gamepad2 size={17} />}
                  {showGalaxyCards ? '星系身份卡预览' : '全量卡牌预览'}
                  <span style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 400 }}>(点击可放大查看详情)</span>
                </span>
                <div className="card-view-toggle" style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    className={!showGalaxyCards ? 'toggle-btn toggle-btn--active' : 'toggle-btn'}
                    onClick={() => setShowGalaxyCards(false)}
                    style={{
                      padding: '4px 12px',
                      border: '1px solid var(--border)',
                      borderRadius: '6px',
                      background: !showGalaxyCards ? 'rgba(110, 219, 226, 0.18)' : 'transparent',
                      color: !showGalaxyCards ? 'var(--accent-cyan)' : 'var(--text-muted)',
                      fontSize: '11px',
                      fontWeight: !showGalaxyCards ? 700 : 400,
                      cursor: 'pointer',
                    }}
                  >
                    🃏 卡牌
                  </button>
                  <button
                    type="button"
                    className={showGalaxyCards ? 'toggle-btn toggle-btn--active' : 'toggle-btn'}
                    onClick={() => setShowGalaxyCards(true)}
                    style={{
                      padding: '4px 12px',
                      border: '1px solid var(--border)',
                      borderRadius: '6px',
                      background: showGalaxyCards ? 'rgba(110, 219, 226, 0.18)' : 'transparent',
                      color: showGalaxyCards ? 'var(--accent-cyan)' : 'var(--text-muted)',
                      fontSize: '11px',
                      fontWeight: showGalaxyCards ? 700 : 400,
                      cursor: 'pointer',
                    }}
                  >
                    <Globe size={12} style={{ marginRight: '2px' }} /> 星系
                  </button>
                </div>
              </header>
              {showGalaxyCards ? (
                <div className="galaxy-preview-rail">
                  {GALAXY_CARDS.map((galaxy) => (
                    <figure
                      className="galaxy-preview"
                      key={galaxy.id}
                      onClick={() => setSelectedGalaxyDetail(galaxy)}
                      style={{ cursor: 'pointer' }}
                      title={`${galaxy.name} — 点击查看详情`}
                    >
                      <img
                        className="galaxy-preview__img"
                        src={getGalaxyIdentityUrl(galaxy.id)}
                        alt={galaxy.name}
                        loading="lazy"
                      />
                      <figcaption>{galaxy.name}</figcaption>
                    </figure>
                  ))}
                </div>
              ) : (
                <div className="card-preview-rail">
                  {ALL_CARD_TEMPLATES.map((item) => (
                    <figure
                      className="card-preview"
                      key={item.code}
                      onClick={() => setSelectedCardDetail(item)}
                      style={{ cursor: 'pointer' }}
                      title="点击查看高清卡牌详情"
                    >
                      <img src={getCardArtworkUrl(item.code)} alt={item.name} loading="lazy" />
                      <figcaption>{item.name}</figcaption>
                    </figure>
                  ))}
                </div>
              )}
            </article>

            <article className="room-section panel-surface room-video">
              <header className="section-title"><Video size={17} /> 游戏玩法视频演示</header>
              <video
                src="/media/game-intro.mp4"
                controls
                playsInline
                preload="metadata"
                poster="/assets/board-promo.png"
              >
                <source src="/media/game-intro.mp4" type="video/mp4" />
                当前浏览器不支持视频播放。
              </video>
            </article>
          </section>
        </div>
        {isDevWindowOpen && (
          <DevCoordsWindow mapId={lobbyState?.config?.mapId || 'map1'} onClose={() => setIsDevWindowOpen(false)} />
        )}
      </main>
    );
  }

  return (
    <main className="screen home-screen">
      <HomeArtworkWaterfall />
      <React.Suspense fallback={<div className="home-scene3d__fallback" />}>
        <HomeScene3D />
      </React.Suspense>
      <section className="home-stage">
        <div className="home-product-anchor" aria-hidden="true" />

        <section className="home-console panel-surface">
          <header className="home-console__header">
            <h1>进入黑暗森林</h1>
            <p>3–5 人星际策略桌游</p>
          </header>

          <div className="home-form-container" style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginTop: '10px' }}>
            <label className="form-field">
              <span><UserRound size={15} /> 文明名称</span>
              <input
                value={playerName}
                maxLength={16}
                onChange={(event) => setPlayerName(event.target.value)}
                placeholder="请输入文明名称..."
              />
            </label>

            <label className="form-field">
              <span><DoorOpen size={15} /> 房间号 (4位数字)</span>
              <div className="input-action-row">
                <input
                  className="font-mono"
                  inputMode="numeric"
                  maxLength={4}
                  value={joinRoomId}
                  onChange={(event) => setJoinRoomId(event.target.value.replace(/\D/g, ''))}
                  placeholder="可输入或生成房间号"
                  aria-label="输入房间号"
                />
                <button
                  type="button"
                  className="icon-button"
                  title="生成随机房间号"
                  onClick={() => setJoinRoomId(String(Math.floor(1000 + Math.random() * 9000)))}
                >
                  <Dice5 size={18} />
                </button>
              </div>
            </label>

            <div className="create-actions" style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
              <button
                type="button"
                className="btn-primary"
                style={{ flex: 1 }}
                disabled={!playerName.trim()}
                onClick={() => onCreateRoom(playerName, joinRoomId || '1111', {})}
              >
                <Play size={16} /> 创建房间
              </button>
              <button
                type="button"
                className="btn-amber"
                style={{ flex: 1 }}
                disabled={!playerName.trim() || !/^\d{4}$/.test(joinRoomId)}
                onClick={() => onJoinRoom(joinRoomId, playerName)}
              >
                <DoorOpen size={16} /> 加入房间
              </button>
            </div>
          </div>
        </section>
      </section>
    </main>
  );
};
