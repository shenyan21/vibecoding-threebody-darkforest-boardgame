export type GameMode = 'STANDARD' | 'ADVANCED';

export interface MapEdge {
  from: number;
  to: number;
  distance: number;
}

export interface MapConfig {
  id: string;           // 'map1' | 'map2'
  name: string;          // 地图名称
  imagePath: string;     // 地图背景图片路径
  nodes: StarNode[];     // 星系坐标（仅包含 id, name, x, y）
  edges: MapEdge[];      // 带距离的边列表
  showEdges: boolean;    // 是否绘制连线
  viewBox: string;       // SVG viewBox
}

export interface RoomConfig {
  playerLimit: number; // 3-5
  isAdvanced: boolean;
  isTimerEnabled: boolean;
  mainTimerSeconds: number; // 默认 90
  broadcastTimerSeconds: number; // 默认 20
  maxConstructions?: number; // 已建建筑物数量上限
  maxEnergyGainPerTurn?: number; // 每回合能量收益上限
  mapId?: string; // 所选地图 ID，默认 'map1'
  developerMode?: boolean; // 地图开发者模式（仅房主）
}

export type CardCategory = 'BROADCAST' | 'ATTACK' | 'CONSTRUCTION';

export type BroadcastType = 'STAR' | 'UNIVERSE' | 'HYPERSPACE'; // 恒星 / 宇宙 / 超距
export type BroadcastContent = 'COOPERATION' | 'DISGUISE'; // 合作 / 伪装

export type CardVariant =
  | '合作'
  | '伪装'
  | '普通'
  | '可防御恒星版'
  | '可被掩体星环防御'
  | '等级2防御';

export type AttackType = 
  | 'THERMONUCLEAR' // 热核
  | 'PHOTON'        // 光粒
  | 'ANTIMATTER'    // 反物质
  | 'DIMENSION'     // 降维
  | 'TECH_LOCK';    // 科技锁死

export type ConstructionType = 
  | 'QUANTUM_GHOST'
  | 'SHELTER_RING'
  | 'LIGHTSPEED_SHIP'
  | 'MONITOR_BASE'
  | 'FUSION_REACTOR'
  | 'ANTIMATTER_ENGINE'
  | 'DYSON_SPHERE'
  | 'SOLAR_ARRAY';

export interface Card {
  id: string;
  code: string;
  name: string;
  variant: CardVariant;
  category: CardCategory;
  cost: number;
  description: string;
  keyEffect: string;
  targetSystemId?: number;

  broadcastType?: BroadcastType;
  broadcastDistance?: number;
  broadcastContent?: BroadcastContent;

  attackType?: AttackType;
  attackLevel?: number;
  effectsPersistWhenDefended?: boolean;

  constructionType?: ConstructionType;
  starDependent?: boolean;
  defenseLevel?: number;
  defendsAttackTypes?: AttackType[];
  production?: number;
}

export interface InFlightAttack {
  id: string;
  attackerSeat: number;
  targetSystemId: number;
  attackCard: Card;
  remainingFlightTurns: number;
  totalDistance: number;
}

export interface StarNode {
  id: number; // 1-9
  name: string;
  x: number;
  y: number;
  isDestroyed: boolean;
  isDimensionRemoved: boolean;
  /** 湮灭打击留下的永久建造限制：该星系仅允许建造光速飞船。 */
  isAnnihilated: boolean;
}

export interface Player {
  id: string;
  name: string;
  seatIndex: number;
  starSystemId: number;
  energy: number;
  isAlive: boolean;
  hand: Card[];
  constructedCards: Card[];
  faceUpBroadcasts: Card[];
  lastBroadcastTargetSystem: number | null;
  usedLightSpeedShip: boolean;
  isConnected: boolean;
  reconnectToken: string;
  isTechLocked?: boolean;
  /** 科技锁死剩余回合数（按被锁玩家自身回合计数） */
  techLockRemainingTurns?: number;
  /** 内部标记：该玩家是否已经历过首个回合（用于控制首次回能） */
  hasHadFirstTurn?: boolean;
}

export type GameStage = 
  | 'WAITING'
  | 'ACTION'
  | 'BROADCAST_RESPONSE'
  | 'BROADCAST_SELECT'
  | 'BROADCAST_REVEAL'
  | 'COUNTER_ATTACK_NEGOTIATION'
  | 'FINISHED';

export interface LastAttackHit {
  eventId: string;
  attackType: AttackType;
  targetSystemId: number;
}

export interface FullGameState {
  roomId: string;
  config: RoomConfig;
  stage: GameStage;
  rngSeed: number;
  seedOffset: number;
  
  players: Player[];
  currentTurnSeat: number;
  turnNumber: number;
  
  drawPile: Card[];
  discardPile: Card[];
  
  starNodes: StarNode[];
  /** 当前地图的边列表（带权重），用于距离计算 */
  mapEdges: MapEdge[];
  /** 当前地图配置 */
  mapId: string;
  /** 房主在玩家列表中的 seatIndex（用于隐私控制：确定 isHost） */
  hostSeat: number;
  /** 开发者模式（仅房主可见距离等额外信息） */
  developerMode: boolean;
  inFlightAttacks: InFlightAttack[];
  pendingBroadcast: {
    id: string;
    broadcasterSeat: number;
    card: Card;
    targetSystemId: number;
    candidateSeats: number[];
    mandatorySeats: number[];
    responses: Record<number, Card | null>;
    selectedResponderSeat: number | null;
  } | null;
  
  winnerSeat: number | null;
  logs: GameLogEvent[];
  lastAttackHit: LastAttackHit | null;
}

export interface PlayerView {
  roomId: string;
  config: RoomConfig;
  stage: GameStage;
  
  mySeatIndex: number;
  myStarSystemId: number;
  myEnergy: number;
  myHand: Card[];
  myConstructedCards: Card[];
  usedLightSpeedShip: boolean;
  myLastBroadcastTargetSystem: number | null;
  isTechLocked?: boolean;
  techLockRemainingTurns?: number;
  
  /** 当前地图的边列表（带权重），用于距离计算 */
  mapEdges: MapEdge[];
  /** 当前地图 ID */
  mapId: string;
  /** 当前玩家是否为房主（决定是否显示开发者模式信息） */
  isHost: boolean;
  /** 开发者模式是否启用 */
  developerMode: boolean;
  
  playersPublic: {
    id: string;
    name: string;
    seatIndex: number;
    energy: number;
    isAlive: boolean;
    constructedCount: number;
    constructedCards: Card[];
    faceUpBroadcasts: Card[];
    handCount: number;
    isConnected: boolean;
    isTechLocked?: boolean;
    techLockRemainingTurns?: number;
  }[];

  currentTurnSeat: number;
  turnNumber: number;
  
  drawPileCount: number;
  discardPile: Card[];
  
  starNodes: StarNode[];
  inFlightAttacks: {
    id: string;
    targetSystemId: number;
    attackType: AttackType;
    remainingFlightTurns: number;
    attackLevel: number;
  }[];

  pendingBroadcast: {
    id: string;
    targetSystemId: number;
    isBroadcaster: boolean;
    /** 仅发布者本人可见；其他玩家为 null，避免泄露信号来源。 */
    broadcasterSeat: number | null;
    myResponseNeeded: boolean;
    isMandatoryForMe: boolean;
    /** 本人已提交回应牌或明确不回应。 */
    hasSubmittedResponse: boolean;
    mySubmittedResponseCard: Card | null;
    myBroadcastCard: Card | null;
    responderSeats: number[];
    /** 兼容旧界面的别名，内容同 responderSeats，不包含未实际回应者。 */
    candidateSeats: number[];
    reveal: {
      broadcasterSeat: number;
      responderSeat: number;
      broadcasterName: string;
      responderName: string;
      broadcasterCard: Card;
      responderCard: Card;
    } | null;
  } | null;
  
  winnerSeat: number | null;
  logs: GameLogEvent[];
  lastAttackHit: LastAttackHit | null;
}

export interface GameLogEvent {
  id: string;
  timestamp: number;
  text: string;
  type: 'INFO' | 'BROADCAST' | 'ATTACK' | 'DEFENSE' | 'ELIMINATION' | 'SYSTEM';
}

export type GameCommand = 
  | { type: 'PLAY_CARD'; cardId: string; targetSystemId?: number; targetPlayerSeat?: number; constructionSlot?: number }
  | { type: 'DISCARD_CARDS'; cardIds: string[] }
  | { type: 'DEMOLISH_CONSTRUCTION'; cardId: string }
  | { type: 'RESPOND_BROADCAST'; cardId: string | null }
  | { type: 'SELECT_BROADCAST_RESPONDER'; responderSeat: number }
  | { type: 'ANNOUNCE_ARRIVED_ATTACKS' }
  | { type: 'END_TURN' };
