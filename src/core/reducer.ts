import {
  FullGameState,
  GameCommand,
  GameLogEvent,
  Player,
  RoomConfig,
  Card,
  InFlightAttack,
} from './types.js';
import { createDeck, getCardDisplayName } from './cards.js';
import { getShortestDistance, getMapConfig } from './starmap.js';
import { PRNG } from './prng.js';

export function createInitialGameState(
  roomId: string,
  config: RoomConfig,
  playerInfoList: { id: string; name: string }[],
  hostSeat: number = 0,
  rngSeed: number = Date.now()
): FullGameState {
  const prng = new PRNG(rngSeed, 0);

  // 根据所选地图计算 mapEdges 和 mapId
  const mapId = config.mapId || 'map1';
  const mapConfig = getMapConfig(mapId);
  const starNodes = JSON.parse(JSON.stringify(mapConfig.nodes));
  const mapEdges = mapConfig.edges;
  const developerMode = config.developerMode ?? false;

  const availableSystems = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  const shuffledSystems = prng.shuffle(availableSystems);

  const fullDeck = createDeck();
  const shuffledDeck = prng.shuffle(fullDeck);

  const players: Player[] = playerInfoList.map((info, idx) => {
    const hand = shuffledDeck.splice(0, 4);
    return {
      id: info.id,
      name: info.name,
      seatIndex: idx,
      starSystemId: shuffledSystems[idx],
      energy: 4,
      isAlive: true,
      hand,
      constructedCards: [],
      faceUpBroadcasts: [],
      lastBroadcastTargetSystem: null,
      usedLightSpeedShip: false,
      isConnected: true,
      reconnectToken: `token_${info.id}_${Math.random().toString(36).substring(2, 8)}`,
      hasHadFirstTurn: false,
    };
  });

  const finalConfig: RoomConfig = {
    ...config,
    maxConstructions: config.maxConstructions ?? 4,
  };

  const state: FullGameState = {
    roomId,
    config: finalConfig,
    stage: 'ACTION',
    rngSeed,
    seedOffset: 10,
    players,
    currentTurnSeat: 0,
    turnNumber: 1,
    drawPile: shuffledDeck,
    discardPile: [],
    starNodes,
    mapEdges,
    mapId,
    hostSeat,
    developerMode,
    inFlightAttacks: [],
    pendingBroadcast: null,
    winnerSeat: null,
    logs: [
      {
        id: `log_${Date.now()}_0`,
        timestamp: Date.now(),
        text: `对局开始！房间模式: ${config.isAdvanced ? '进阶' : '标准'}模式, 玩家数: ${players.length}, 地图: ${mapConfig.name}`,
        type: 'SYSTEM',
      },
    ],
    lastAttackHit: null,
  };

  return startTurn(state, 0);
}

function addLog(state: FullGameState, text: string, type: GameLogEvent['type']) {
  state.logs.unshift({
    id: `log_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    timestamp: Date.now(),
    text,
    type,
  });
  if (state.logs.length > 50) {
    state.logs.pop();
  }
}

function advanceAttacksForSeat(state: FullGameState, seatIndex: number) {
  const remainingAttacks: InFlightAttack[] = [];
  for (const attack of state.inFlightAttacks) {
    const nextTurns = attack.attackerSeat === seatIndex
      ? attack.remainingFlightTurns - 1
      : attack.remainingFlightTurns;
    if (nextTurns <= 0) {
      executeAttackHit(state, attack);
    } else {
      remainingAttacks.push({ ...attack, remainingFlightTurns: nextTurns });
    }
  }
  state.inFlightAttacks = remainingAttacks;
}

function startTurn(
  state: FullGameState,
  seatIndex: number,
  _grantTurnEnergy?: boolean
): FullGameState {
  state.currentTurnSeat = seatIndex;
  const player = state.players[seatIndex];
  
  if (!player || !player.isAlive) {
    return checkWinCondition(state);
  }

  // 每个玩家的首个回合不额外回能（初始 4 能量已发放）
  const isFirstTurn = !player.hasHadFirstTurn;
  player.hasHadFirstTurn = true;

  addLog(state, `轮到玩家 [${player.name}] (席位 ${seatIndex + 1}) 的回合`, 'INFO');

  // 科技锁死倒计时（按被锁玩家自身回合计数）
  if (player.isTechLocked && player.techLockRemainingTurns !== undefined && player.techLockRemainingTurns > 0) {
    player.techLockRemainingTurns -= 1;
    if (player.techLockRemainingTurns <= 0) {
      player.isTechLocked = false;
      player.techLockRemainingTurns = undefined;
      addLog(state, `🔓 玩家 [${player.name}] 的科技锁死已解除，现在可以正常建造设施了！`, 'SYSTEM');
    } else {
      addLog(state, `🔒 玩家 [${player.name}] 仍处于科技锁死状态，还需 ${player.techLockRemainingTurns} 回合后解除`, 'SYSTEM');
    }
  }

  advanceAttacksForSeat(state, seatIndex);

  let rawProductionEnergy = 0;
  const homeNode = state.starNodes.find((node) => node.id === player.starSystemId);
  const hasUsableStar = homeNode !== undefined && !homeNode.isDestroyed && !homeNode.isDimensionRemoved;
  const failedFacilities: string[] = [];
  for (const card of player.constructedCards) {
    if (card.production) {
      if (card.starDependent && !hasUsableStar) {
        failedFacilities.push(getCardDisplayName(card));
      } else {
        rawProductionEnergy += card.production;
      }
    }
  }
  if (failedFacilities.length > 0) {
    addLog(state, `⚠️ 玩家 [${player.name}] 的星系恒星已毁灭或降维，设施 [${failedFacilities.join('、')}] 无法产生能量产出效果！`, 'INFO');
  }
  let actualProductionEnergy = rawProductionEnergy;
  if (state.config.maxEnergyGainPerTurn !== undefined) {
    actualProductionEnergy = Math.min(rawProductionEnergy, state.config.maxEnergyGainPerTurn);
  }
  const turnEnergy = isFirstTurn ? 0 : 1 + actualProductionEnergy;
  if (turnEnergy > 0) {
    player.energy += turnEnergy;
    addLog(state, `玩家 [${player.name}] 回合恢复 +${turnEnergy} 能量`, 'INFO');
  }

  state.stage = 'ACTION';
  return checkWinCondition(state);
}

function executeAttackHit(state: FullGameState, attack: InFlightAttack) {
  const targetNode = state.starNodes.find((n) => n.id === attack.targetSystemId);
  const targetPlayer = state.players.find(
    (p) => p.isAlive && p.starSystemId === attack.targetSystemId
  );
  const initialConstructedCards = targetPlayer ? [...targetPlayer.constructedCards] : [];

  const card = attack.attackCard;
  const level = card.attackLevel ?? 1;

  // 1. 科技锁死特殊处理（兼容单元测试与残留打击）
  if (card.attackType === 'TECH_LOCK') {
    if (targetPlayer) {
      targetPlayer.isTechLocked = true;
      targetPlayer.techLockRemainingTurns = 3;
      const constructionInHand = targetPlayer.hand.filter(
        (c) => c.category === 'CONSTRUCTION'
      );
      targetPlayer.hand = targetPlayer.hand.filter(
        (c) => c.category !== 'CONSTRUCTION'
      );
      state.discardPile.push(...constructionInHand);
      addLog(
        state,
        `🔒 玩家 [${targetPlayer.name}] 遭受科技锁死，手牌中所有建造牌被强制弃置（共 ${constructionInHand.length} 张），接下来 3 回合内无法建造任何设施！`,
        'ATTACK'
      );
    }
    return;
  }

  // 2. 检查防御机制
  let defended = false;
  if (targetPlayer) {
    const defender = targetPlayer.constructedCards.find((c) =>
      (c.defenseLevel !== undefined && c.defenseLevel >= level) ||
      (card.attackType !== undefined && c.defendsAttackTypes?.includes(card.attackType))
    );
    if (defender) {
      defended = true;
    }
  }

  // 3. 如果成功防御，且不是附带持久伤害(effectsPersistWhenDefended)的打击类型，直接静默结束，不记录任何成功防御日志！
  if (defended && !card.effectsPersistWhenDefended && card.attackType !== 'PHOTON') {
    return;
  }

  // 4. 构建压缩版一句话打击命中日志
  const targetNodeName = targetNode ? targetNode.name : `星系 ${attack.targetSystemId}`;

  // 应用星体与设施持久破坏效果
  let starDestroyed = false;
  let facilitiesCleared = false;
  let dimensionRemoved = false;

  if (card.attackType === 'PHOTON' || card.attackType === 'ANTIMATTER') {
    if (targetNode) {
      targetNode.isDestroyed = true;
      starDestroyed = true;
    }
  }

  if (card.attackType === 'ANTIMATTER') {
    if (targetNode) {
      targetNode.isAnnihilated = true;
    }
    if (targetPlayer) {
      state.discardPile.push(...targetPlayer.constructedCards);
      targetPlayer.constructedCards = [];
      facilitiesCleared = true;
    }
  }

  if (card.attackType === 'DIMENSION') {
    if (targetNode) {
      targetNode.isDimensionRemoved = true;
      dimensionRemoved = true;
    }
  }

  // 组装压缩描述
  let logDesc = `[${card.name}] 命中星系 [${targetNodeName}]！`;
  if (starDestroyed) logDesc += '恒星毁灭 ';
  if (facilitiesCleared) logDesc += '清空全部设施 ';
  if (dimensionRemoved) logDesc += '星系降维二维化 ';

  // 5. 结算淘汰与清空数据
  const isEliminated = targetPlayer && !defended;
  if (isEliminated && targetPlayer) {
    targetPlayer.isAlive = false;
    state.discardPile.push(...targetPlayer.hand, ...targetPlayer.constructedCards);
    targetPlayer.hand = [];
    targetPlayer.constructedCards = [];
    
    logDesc += '文明毁灭淘汰';
  }

  // 6. 如果有设施被摧毁，则换行具体列出哪些设施被摧毁
  if ((facilitiesCleared || isEliminated) && targetPlayer && initialConstructedCards.length > 0) {
    const listStr = initialConstructedCards.map(c => `[${getCardDisplayName(c)}]`).join('、');
    logDesc += `\n -> 玩家 [${targetPlayer.name}] 的 ${listStr} 设施被摧毁`;
  }

  // 最终记录压缩日志
  addLog(state, logDesc.trim(), 'ATTACK');

  // 如果淘汰，记录淘汰动作与奖励
  if (isEliminated && targetPlayer) {
    addLog(state, `💥 玩家 [${targetPlayer.name}] 的文明被彻底毁灭与淘汰！`, 'ELIMINATION');

    // 打击者获得剩余玩家数量 * 3 的能量
    const aliveCount = state.players.filter((p) => p.isAlive).length;
    const attacker = state.players[attack.attackerSeat];
    if (attacker && attacker.isAlive) {
      const reward = aliveCount * 3;
      attacker.energy += reward;
      addLog(
        state,
        `玩家 [${attacker.name}] 获得 +${reward} 能量猎手奖励！`,
        'INFO'
      );
    }
  }
  // 记录打击生效事件，供前端播放动画
  state.lastAttackHit = {
    eventId: `hit_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    attackType: card.attackType!,
    targetSystemId: attack.targetSystemId,
  };
}

export function checkWinCondition(state: FullGameState): FullGameState {
  const alivePlayers = state.players.filter((p) => p.isAlive);

  // 只有当有在途打击的目标是当前唯一的存活玩家时，才等待该打击落地；
  // 否则，即使其他在途打击还在飞，唯一的存活玩家也已锁定胜利。
  if (alivePlayers.length === 1) {
    const winnerSystemId = alivePlayers[0].starSystemId;
    const isTargetingWinner = state.inFlightAttacks.some(
      (attack) => attack.targetSystemId === winnerSystemId
    );
    if (isTargetingWinner) {
      return state;
    }
  } else if (alivePlayers.length === 0 && state.inFlightAttacks.length > 0) {
    return state;
  }

  if (alivePlayers.length === 1) {
    state.winnerSeat = alivePlayers[0].seatIndex;
    state.stage = 'FINISHED';
    addLog(
      state,
      `🏆 游戏结束！玩家 [${alivePlayers[0].name}] 成为黑暗森林的唯一存活文明！`,
      'SYSTEM'
    );
  } else if (alivePlayers.length === 0) {
    state.winnerSeat = null;
    state.stage = 'FINISHED';
    addLog(state, `🌌 游戏结束！全宇宙文明尽数灭绝，陷入永恒黑暗。`, 'SYSTEM');
  }
  return state;
}

export function handleCommand(
  state: FullGameState,
  seatIndex: number,
  command: GameCommand
): FullGameState {
  if (state.stage === 'FINISHED') return state;

  const player = state.players[seatIndex];
  if (!player || !player.isAlive) return state;

  switch (command.type) {
    case 'PLAY_CARD':
      return handlePlayCard(
        state,
        player,
        command.cardId,
        command.targetSystemId,
        command.targetPlayerSeat
      );

    case 'DEMOLISH_CONSTRUCTION':
      return handleDemolish(state, player, command.cardId);

    case 'DISCARD_CARDS':
      return handleDiscardCards(state, player, command.cardIds);

    case 'RESPOND_BROADCAST':
      return handleRespondBroadcast(state, player, command.cardId);

    case 'SELECT_BROADCAST_RESPONDER':
      return handleSelectBroadcastResponder(state, player, command.responderSeat);

    case 'END_TURN':
      return handleEndTurn(state, player);

    default:
      return state;
  }
}

function handlePlayCard(
  state: FullGameState,
  player: Player,
  cardId: string,
  targetSystemId?: number,
  targetPlayerSeat?: number
): FullGameState {
  if (state.stage !== 'ACTION' || state.currentTurnSeat !== player.seatIndex) {
    return state;
  }

  const cardIndex = player.hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) return state;

  const card = player.hand[cardIndex];
  if (player.energy < card.cost) return state;

  if (card.category === 'BROADCAST') {
    if (!targetSystemId) return state;
    if (player.lastBroadcastTargetSystem === targetSystemId) {
      addLog(state, `禁止连续两次向同一星系指定广播！`, 'SYSTEM');
      return state;
    }

    // 广播射程基于原始拓扑图，不受恒星状态影响
    const dist = getShortestDistance(player.starSystemId, targetSystemId, state.starNodes, state.mapEdges, true);
    // broadcastDistance 可能因 JSON 序列化而丢失 Infinity（变成 null），null 表示无限距离
    const maxDist = card.broadcastDistance ?? null;

    if (maxDist !== null && dist > maxDist) {
      addLog(state, `广播信号超出最大射程距离 (距离 ${dist} > ${maxDist})`, 'SYSTEM');
      return state;
    }

    // 广播牌在广播窗口内只锁定，不提前支付能量；只有最终翻开的牌才结算。
    player.hand.splice(cardIndex, 1);
    player.lastBroadcastTargetSystem = targetSystemId;

    const candidateSeats = state.players
      .filter((p) => p.isAlive && p.seatIndex !== player.seatIndex)
      .map((p) => p.seatIndex);
    const mandatorySeats = candidateSeats.filter((seat) => {
      const candidate = state.players[seat];
      return candidate.starSystemId === targetSystemId &&
        !candidate.constructedCards.some((c) => c.constructionType === 'MONITOR_BASE') &&
        getLegalBroadcastResponses(state, candidate, targetSystemId).length > 0;
    });
    const responses: Record<number, Card | null> = {};
    for (const seat of candidateSeats) {
      if (getLegalBroadcastResponses(state, state.players[seat], targetSystemId).length === 0) {
        responses[seat] = null;
      }
    }

    state.pendingBroadcast = {
      id: `broadcast_${Date.now()}_${Math.random()}`,
      broadcasterSeat: player.seatIndex,
      card,
      targetSystemId,
      candidateSeats,
      mandatorySeats,
      responses,
      selectedResponderSeat: null,
    };

    state.stage = 'BROADCAST_RESPONSE';
    addLog(state, `星系 ${targetSystemId} 出现广播信号，等待回应`, 'BROADCAST');
    return advanceBroadcastAfterResponses(state);
  }

  if (card.category === 'ATTACK') {
    if (card.attackType === 'TECH_LOCK') {
      const targetPlayer = state.players.find(
        (candidate) => candidate.seatIndex === targetPlayerSeat
      );
      if (!targetPlayer || !targetPlayer.isAlive || targetPlayer.seatIndex === player.seatIndex) {
        addLog(state, `科技锁死目标无效`, 'SYSTEM');
        return state;
      }
      targetSystemId = targetPlayer.starSystemId;

      // 科技锁死距离基于原始拓扑图，不受恒星状态影响
      const dist = getShortestDistance(player.starSystemId, targetSystemId, state.starNodes, state.mapEdges, true);
      if (dist === Infinity) {
        addLog(state, `目标星系不可达，无法发动科技锁死`, 'SYSTEM');
        return state;
      }

      player.energy -= card.cost;
      player.hand.splice(cardIndex, 1);
      state.discardPile.push(card);
      targetPlayer.isTechLocked = true;
      targetPlayer.techLockRemainingTurns = 3;
      const constructionsInHand = targetPlayer.hand.filter(
        (candidate) => candidate.category === 'CONSTRUCTION'
      );
      targetPlayer.hand = targetPlayer.hand.filter(
        (candidate) => candidate.category !== 'CONSTRUCTION'
      );
      state.discardPile.push(...constructionsInHand);
      addLog(
        state,
        `🔒 玩家 [${player.name}] 对玩家 [${targetPlayer.name}] 发动 [${card.name}]：立即弃置其手中全部建造牌（共 ${constructionsInHand.length} 张），接下来 3 回合内无法建造任何设施！`,
        'ATTACK'
      );
      return state;
    }

    if (!targetSystemId) return state;
    if (targetSystemId === player.starSystemId) {
      addLog(state, `不能打击自己的星系`, 'SYSTEM');
      return state;
    }

    // 飞行距离基于原始拓扑图，不受恒星状态影响
    const dist = getShortestDistance(player.starSystemId, targetSystemId, state.starNodes, state.mapEdges, true);
    if (dist === Infinity) {
      addLog(state, `目标星系不可达，无法发射打击`, 'SYSTEM');
      return state;
    }

    player.energy -= card.cost;
    player.hand.splice(cardIndex, 1);
    state.discardPile.push(card);

    const attack: InFlightAttack = {
      id: `attack_${Date.now()}_${Math.random()}`,
      attackerSeat: player.seatIndex,
      targetSystemId,
      attackCard: card,
      remainingFlightTurns: Math.max(1, dist),
      totalDistance: dist,
    };

    state.inFlightAttacks.push(attack);
    addLog(
      state,
      `🚀 玩家 [${player.name}] 打出 [${card.name}]，对星系 ${targetSystemId} 发起打击！飞行倒计时: ${attack.remainingFlightTurns} 轮`,
      'ATTACK'
    );
    return state;
  }

  if (card.category === 'CONSTRUCTION') {
    if (player.isTechLocked) {
      addLog(state, `由于处于科技锁死状态（剩余 ${player.techLockRemainingTurns} 回合），无法建造任何设施！`, 'SYSTEM');
      return state;
    }
    const homeNode = state.starNodes.find((node) => node.id === player.starSystemId);
    if (homeNode?.isAnnihilated && card.constructionType !== 'LIGHTSPEED_SHIP') {
      addLog(state, `该星系已遭湮灭，只能建造光速飞船`, 'SYSTEM');
      return state;
    }
    if (state.config.maxConstructions !== undefined) {
      if (player.constructedCards.length >= state.config.maxConstructions) {
        addLog(state, `达到已建建筑物数量上限 (${state.config.maxConstructions})，无法继续建造！`, 'SYSTEM');
        return state;
      }
    }
    if (card.constructionType === 'LIGHTSPEED_SHIP') {
      if (player.usedLightSpeedShip) {
        addLog(state, `每名文明限使用一次光速飞船！`, 'SYSTEM');
        return state;
      }

      const occupiedSystems = new Set(
        state.players.filter((p) => p.isAlive).map((p) => p.starSystemId)
      );
      const validNodes = state.starNodes.filter(
        (n) => !n.isDimensionRemoved && !occupiedSystems.has(n.id)
      );

      if (validNodes.length === 0) {
        addLog(state, `无空闲星系可供曲率迁移！`, 'SYSTEM');
        return state;
      }

      player.energy -= card.cost;
      player.hand.splice(cardIndex, 1);
      state.discardPile.push(card);

      const prng = new PRNG(state.rngSeed, state.seedOffset++);
      const targetNode = validNodes[prng.nextInt(0, validNodes.length - 1)];

      player.starSystemId = targetNode.id;
      player.energy = 0;
      state.discardPile.push(...player.constructedCards);
      player.constructedCards = [];
      player.usedLightSpeedShip = true;

      addLog(
        state,
        `🌌 玩家 [${player.name}] 启动光速飞船！进行曲率迁移，清空能量与全部已建牌！`,
        'SYSTEM'
      );
      return state;
    }

    if (
      card.constructionType === 'DYSON_SPHERE' &&
      player.constructedCards.some((c) => c.constructionType === 'DYSON_SPHERE')
    ) {
      addLog(state, `每个星系只能建造 1 个戴森球！`, 'SYSTEM');
      return state;
    }

    if (card.starDependent) {
      if (!homeNode || homeNode.isDestroyed || homeNode.isDimensionRemoved) {
        addLog(state, `当前星系无可用恒星，无法建造 [${card.name}]！`, 'SYSTEM');
        return state;
      }
    }

    player.energy -= card.cost;
    player.hand.splice(cardIndex, 1);
    player.constructedCards.push(card);

    addLog(state, `玩家 [${player.name}] 完成建设 [${card.name}]`, 'INFO');
    return state;
  }

  return state;
}

function handleDemolish(state: FullGameState, player: Player, cardId: string): FullGameState {
  if (state.stage !== 'ACTION' || state.currentTurnSeat !== player.seatIndex) return state;

  const idx = player.constructedCards.findIndex((c) => c.id === cardId);
  if (idx === -1) return state;

  const card = player.constructedCards[idx];
  const refund = Math.floor(card.cost / 2);

  player.constructedCards.splice(idx, 1);
  state.discardPile.push(card);
  player.energy += refund;

  addLog(state, `玩家 [${player.name}] 拆除了 [${card.name}]，回收 ${refund} 能量`, 'INFO');
  return state;
}

function handleDiscardCards(
  state: FullGameState,
  player: Player,
  cardIds: string[]
): FullGameState {
  if (state.stage !== 'ACTION' || state.currentTurnSeat !== player.seatIndex) return state;

  const discarded = player.hand.filter((c) => cardIds.includes(c.id));
  player.hand = player.hand.filter((c) => !cardIds.includes(c.id));
  state.discardPile.push(...discarded);

  addLog(state, `玩家 [${player.name}] 选择了弃牌，弃置了 ${discarded.length} 张卡牌`, 'INFO');
  return handleEndTurn(state, player);
}

function getLegalBroadcastResponses(
  state: FullGameState,
  player: Player,
  targetSystemId: number
): Card[] {
  return player.hand.filter((card) => {
    if (card.category !== 'BROADCAST' || card.cost > player.energy) return false;
    // 广播射程基于原始拓扑图，不受恒星状态影响
    const distance = getShortestDistance(player.starSystemId, targetSystemId, state.starNodes, state.mapEdges, true);
    const maxDist = card.broadcastDistance ?? null;
    return maxDist === null || distance <= maxDist;
  });
}

function settleUnansweredBroadcast(state: FullGameState): FullGameState {
  const pb = state.pendingBroadcast;
  if (!pb) return state;
  const broadcaster = state.players[pb.broadcasterSeat];
  broadcaster.energy += 1;
  state.discardPile.push(pb.card);
  addLog(state, `广播无人回应，广播牌背面弃置，发布者获得 1 能量`, 'BROADCAST');
  state.pendingBroadcast = null;
  state.stage = 'ACTION';
  return state;
}

function advanceBroadcastAfterResponses(state: FullGameState): FullGameState {
  const pb = state.pendingBroadcast;
  if (!pb) return state;
  const allResponded = pb.candidateSeats.every((seat) =>
    Object.prototype.hasOwnProperty.call(pb.responses, seat)
  );
  if (!allResponded) return state;

  const responderSeats = pb.candidateSeats.filter((seat) => pb.responses[seat] !== null);
  if (responderSeats.length === 0) return settleUnansweredBroadcast(state);

  state.stage = 'BROADCAST_SELECT';
  addLog(state, `广播收到回应，等待发布者选择`, 'BROADCAST');
  return state;
}

function handleRespondBroadcast(
  state: FullGameState,
  player: Player,
  cardId: string | null
): FullGameState {
  if (state.stage !== 'BROADCAST_RESPONSE' || !state.pendingBroadcast) return state;

  const pb = state.pendingBroadcast;
  if (!pb.candidateSeats.includes(player.seatIndex)) return state;
  if (Object.prototype.hasOwnProperty.call(pb.responses, player.seatIndex)) return state;

  if (cardId === null || cardId === undefined) {
    pb.responses[player.seatIndex] = null;
  } else {
    const legalCards = getLegalBroadcastResponses(state, player, pb.targetSystemId);
    const responseCard = legalCards.find((card) => card.id === cardId);
    if (!responseCard) return state;
    // 回应牌仍留在手中并被状态机锁定；未被选中时无需做任何返还或扣费。
    pb.responses[player.seatIndex] = responseCard;
  }

  return advanceBroadcastAfterResponses(state);
}

/** 服务端在共享 20 秒窗口结束时调用；强制回应者自动提交最低成本合法牌，其余视为不回应。 */
export function expireBroadcastResponses(state: FullGameState): FullGameState {
  if (state.stage !== 'BROADCAST_RESPONSE' || !state.pendingBroadcast) return state;
  for (const seat of state.pendingBroadcast.candidateSeats) {
    if (!Object.prototype.hasOwnProperty.call(state.pendingBroadcast.responses, seat)) {
      if (state.pendingBroadcast.mandatorySeats.includes(seat)) {
        const legalCards = getLegalBroadcastResponses(
          state,
          state.players[seat],
          state.pendingBroadcast.targetSystemId
        );
        legalCards.sort((a, b) => a.cost - b.cost || a.id.localeCompare(b.id));
        state.pendingBroadcast.responses[seat] = legalCards[0] ?? null;
      } else {
        state.pendingBroadcast.responses[seat] = null;
      }
    }
  }
  return advanceBroadcastAfterResponses(state);
}

function handleSelectBroadcastResponder(
  state: FullGameState,
  player: Player,
  responderSeat: number
): FullGameState {
  if (
    state.stage !== 'BROADCAST_SELECT' ||
    !state.pendingBroadcast ||
    state.pendingBroadcast.broadcasterSeat !== player.seatIndex
  ) {
    return state;
  }

  const pb = state.pendingBroadcast;
  const responder = state.players[responderSeat];
  const responseCard = pb.responses[responderSeat];

  if (!responder || !responseCard) return state;

  const pubCard = pb.card;
  const currentResponse = responder.hand.find((card) => card.id === responseCard.id);
  if (!currentResponse || player.energy < pubCard.cost || responder.energy < responseCard.cost) {
    return state;
  }

  // 只有最终选中并翻开的两张牌先支付费用，再结算广播收益；禁止赊账。
  player.energy -= pubCard.cost;
  responder.energy -= responseCard.cost;
  responder.hand = responder.hand.filter((card) => card.id !== responseCard.id);
  pubCard.targetSystemId = pb.targetSystemId;
  responseCard.targetSystemId = pb.targetSystemId;
  player.faceUpBroadcasts.push(pubCard);
  responder.faceUpBroadcasts.push(responseCard);
  drawCardsForPlayer(state, responder, Math.max(0, 4 - responder.hand.length));

  const pubRange = pubCard.broadcastDistance == null ? '无限' : pubCard.broadcastDistance;
  const respRange = responseCard.broadcastDistance == null ? '无限' : responseCard.broadcastDistance;

  addLog(
    state,
    `📢 广播结果：\n -> 发起者 [${player.name}] 出牌 [${getCardDisplayName(pubCard)}] (距离 ${pubRange})\n -> 回应者 [${responder.name}] 出牌 [${getCardDisplayName(responseCard)}] (距离 ${respRange})`,
    'BROADCAST'
  );

  let playerGain = 0;
  let responderGain = 0;

  const pubContent = pubCard.broadcastContent;
  const respContent = responseCard.broadcastContent;
  if (pubContent === 'COOPERATION' && respContent === 'COOPERATION') {
    player.energy += 3;
    responder.energy += 3;
    playerGain = 3;
    responderGain = 3;
  } else if (pubContent === 'DISGUISE' && respContent === 'COOPERATION') {
    player.energy += 5;
    playerGain = 5;
  } else if (pubContent === 'COOPERATION' && respContent === 'DISGUISE') {
    responder.energy += 5;
    responderGain = 5;
  }

  addLog(
    state,
    `💰 广播结算 (对决方案: ${pubContent === 'COOPERATION' ? '合作' : '伪装'} vs ${respContent === 'COOPERATION' ? '合作' : '伪装'})\n -> [${player.name}] 获得 +${playerGain} 能量\n -> [${responder.name}] 获得 +${responderGain} 能量`,
    'BROADCAST'
  );

  pb.selectedResponderSeat = responderSeat;
  state.stage = 'BROADCAST_REVEAL';
  addLog(state, `${player.name} 与 ${responder.name} 的广播牌已翻开`, 'BROADCAST');
  return state;
}

/** 服务端在权威 3 秒揭示结束后恢复行动阶段。 */
export function completeBroadcastReveal(state: FullGameState): FullGameState {
  if (state.stage !== 'BROADCAST_REVEAL' || !state.pendingBroadcast) return state;
  state.pendingBroadcast = null;
  state.stage = 'ACTION';
  return state;
}

function handleEndTurn(state: FullGameState, player: Player): FullGameState {
  if (state.stage !== 'ACTION' || state.currentTurnSeat !== player.seatIndex) return state;

  const needDraw = 4 - player.hand.length;
  if (needDraw > 0) {
    drawCardsForPlayer(state, player, needDraw);
  }

  let nextSeat = (state.currentTurnSeat + 1) % state.players.length;
  while (!state.players[nextSeat].isAlive && nextSeat !== state.currentTurnSeat) {
    // 跳过淘汰席位时仍推进该席位此前发射的在途打击。
    advanceAttacksForSeat(state, nextSeat);
    nextSeat = (nextSeat + 1) % state.players.length;
  }

  state.turnNumber += 1;
  return startTurn(state, nextSeat);
}

function drawCardsForPlayer(state: FullGameState, player: Player, count: number) {
  for (let i = 0; i < count; i++) {
    if (state.drawPile.length === 0) {
      if (state.discardPile.length === 0) break;
      const prng = new PRNG(state.rngSeed, state.seedOffset++);
      state.drawPile = prng.shuffle(state.discardPile);
      state.discardPile = [];
      addLog(state, `牌堆已耗尽，重新洗牌重组！`, 'SYSTEM');
    }
    const drawn = state.drawPile.pop();
    if (drawn) {
      player.hand.push(drawn);
    }
  }
}
