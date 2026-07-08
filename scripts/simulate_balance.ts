import {
  createInitialGameState,
  handleCommand,
  getShortestDistance,
  FullGameState,
  RoomConfig,
  Card,
} from '../src/core/index.js';

interface SimulationMetrics {
  totalGames: number;
  stalemateGames: number; // >60 轮
  totalTurns: number;
  totalBroadcasts: number;
  totalAttacks: number;
  peakEnergySum: number;
  victories: number;
}

function runSingleAiGame(config: RoomConfig, maxTurnsThreshold = 80): {
  turns: number;
  isStalemate: boolean;
  broadcastCount: number;
  attackCount: number;
  peakEnergy: number;
  winnerSeat: number | null;
} {
  const playerInfos = [
    { id: 'bot_1', name: 'AI·智子-01' },
    { id: 'bot_2', name: 'AI·歌者清洁工' },
    { id: 'bot_3', name: 'AI·执剑人Bot' },
    { id: 'bot_4', name: 'AI·水滴探针' },
  ];

  let state = createInitialGameState('SIM_ROOM', config, playerInfos, Math.floor(Math.random() * 1000000));

  let broadcastCount = 0;
  let attackCount = 0;
  let peakEnergy = 0;

  while (state.stage !== 'FINISHED' && state.turnNumber <= maxTurnsThreshold) {
    // 记录最大能量峰值
    for (const p of state.players) {
      if (p.isAlive && p.energy > peakEnergy) {
        peakEnergy = p.energy;
      }
    }

    // 1. ACTION 阶段
    if (state.stage === 'ACTION') {
      const currentSeat = state.currentTurnSeat;
      const aiPlayer = state.players[currentSeat];

      if (!aiPlayer || !aiPlayer.isAlive) {
        // 结束回合切下一个人
        state = handleCommand(state, currentSeat, { type: 'END_TURN' });
        continue;
      }

      // 策略：优先建设，次选打牌（广播/打击），无牌可打则结束回合
      // 如果已达建设上限，建设牌不可打
      const canConstructMore = !aiPlayer.isTechLocked
        && (config.maxConstructions === undefined || aiPlayer.constructedCards.length < config.maxConstructions);
      
      const constCard = canConstructMore
        ? aiPlayer.hand.find(
            (c) => c.category === 'CONSTRUCTION' && c.cost <= aiPlayer.energy && c.constructionType !== 'LIGHTSPEED_SHIP'
          )
        : null;

      if (constCard) {
        state = handleCommand(state, currentSeat, {
          type: 'PLAY_CARD',
          cardId: constCard.id,
        });
      } else {
        // 尝试广播或打击
        const playableCards = aiPlayer.hand.filter(
          (c) => (c.category === 'BROADCAST' || c.category === 'ATTACK') && c.cost <= aiPlayer.energy
        );

        let played = false;
        for (const actionCard of playableCards) {
          const validTargets = state.players.filter((p) => {
            if (!p.isAlive || p.seatIndex === currentSeat) return false;
            const dist = getShortestDistance(aiPlayer.starSystemId, p.starSystemId, state.starNodes);

            if (actionCard.category === 'BROADCAST') {
              const maxDist = actionCard.broadcastDistance ?? 1;
              if (dist > maxDist) return false;
              if (aiPlayer.lastBroadcastTargetSystem === p.starSystemId) return false;
            }

            if (actionCard.category === 'ATTACK') {
              if (dist === Infinity) return false;
            }

            return true;
          });

          if (validTargets.length > 0) {
            const chosenTarget = validTargets[Math.floor(Math.random() * validTargets.length)];
            
            if (actionCard.category === 'BROADCAST') broadcastCount++;
            if (actionCard.category === 'ATTACK') attackCount++;

            state = actionCard.attackType === 'TECH_LOCK'
              ? handleCommand(state, currentSeat, {
                  type: 'PLAY_CARD',
                  cardId: actionCard.id,
                  targetPlayerSeat: chosenTarget.seatIndex,
                })
              : handleCommand(state, currentSeat, {
                  type: 'PLAY_CARD',
                  cardId: actionCard.id,
                  targetSystemId: chosenTarget.starSystemId,
                });
            played = true;
            break;
          }
        }

        if (!played) {
          state = handleCommand(state, currentSeat, { type: 'END_TURN' });
        }
      }
    }
    // 2. BROADCAST_RESPONSE 阶段
    else if (state.stage === 'BROADCAST_RESPONSE' && state.pendingBroadcast) {
      const pb = state.pendingBroadcast;
      const unrespondedSeat = pb.candidateSeats.find((seat) => pb.responses[seat] === undefined);

      if (unrespondedSeat !== undefined) {
        const aiPlayer = state.players[unrespondedSeat];
        const allBroadcastCards = aiPlayer.hand.filter((c) => c.category === 'BROADCAST');
        const affordableCards = allBroadcastCards.filter((c) => c.cost <= aiPlayer.energy);

        let chosenCard: string | null = null;
        if (affordableCards.length > 0) {
          chosenCard = affordableCards[0].id;
        } else if (allBroadcastCards.length > 0 && pb.mandatorySeats.includes(unrespondedSeat)) {
          chosenCard = allBroadcastCards[0].id;
        }

        state = handleCommand(state, unrespondedSeat, {
          type: 'RESPOND_BROADCAST',
          cardId: pb.mandatorySeats.includes(unrespondedSeat) ? chosenCard : null,
        });
      }
    }
    // 3. BROADCAST_SELECT 阶段
    else if (state.stage === 'BROADCAST_SELECT' && state.pendingBroadcast) {
      const pb = state.pendingBroadcast;
      const broadcasterSeat = pb.broadcasterSeat;
      const validResponders = Object.keys(pb.responses).map(Number);

      if (validResponders.length > 0) {
        const chosenSeat = validResponders[Math.floor(Math.random() * validResponders.length)];
        state = handleCommand(state, broadcasterSeat, {
          type: 'SELECT_BROADCAST_RESPONDER',
          responderSeat: chosenSeat,
        });
      }
    }
  }

  const isStalemate = state.turnNumber > maxTurnsThreshold || state.winnerSeat === null;

  return {
    turns: state.turnNumber,
    isStalemate,
    broadcastCount,
    attackCount,
    peakEnergy,
    winnerSeat: state.winnerSeat,
  };
}

function runBatchSimulation(
  maxConstructions: number | undefined,
  maxEnergyGainPerTurn: number | undefined,
  numGames = 150
) {
  const config: RoomConfig = {
    playerLimit: 4,
    isAdvanced: false,
    isTimerEnabled: false,
    mainTimerSeconds: 90,
    broadcastTimerSeconds: 20,
    maxConstructions,
    maxEnergyGainPerTurn,
  };

  const metrics: SimulationMetrics = {
    totalGames: numGames,
    stalemateGames: 0,
    totalTurns: 0,
    totalBroadcasts: 0,
    totalAttacks: 0,
    peakEnergySum: 0,
    victories: 0,
  };

  for (let i = 0; i < numGames; i++) {
    const res = runSingleAiGame(config);
    metrics.totalTurns += res.turns;
    metrics.totalBroadcasts += res.broadcastCount;
    metrics.totalAttacks += res.attackCount;
    metrics.peakEnergySum += res.peakEnergy;

    if (res.isStalemate) {
      metrics.stalemateGames++;
    } else {
      metrics.victories++;
    }
  }

  const stalemateRate = ((metrics.stalemateGames / numGames) * 100).toFixed(1);
  const avgTurns = (metrics.totalTurns / numGames).toFixed(1);
  const avgBroadcasts = (metrics.totalBroadcasts / numGames).toFixed(1);
  const avgAttacks = (metrics.totalAttacks / numGames).toFixed(1);
  const avgPeakEnergy = (metrics.peakEnergySum / numGames).toFixed(1);

  return {
    maxConstructions: maxConstructions === undefined ? '无限制' : maxConstructions,
    maxEnergyGainPerTurn: maxEnergyGainPerTurn === undefined ? '无限制' : maxEnergyGainPerTurn,
    stalemateRate: `${stalemateRate}%`,
    avgTurns,
    avgBroadcasts,
    avgAttacks,
    avgPeakEnergy,
  };
}

console.log('========================================================================');
console.log('🚀 开始【黑暗森林博弈平衡性】大规模 AI 自动化对战仿真 (共 10 个配置组 x 150 局 = 1500 局模拟)');
console.log('========================================================================\n');

const testCases: { maxC?: number; maxE?: number }[] = [
  { maxC: undefined, maxE: undefined }, // 无限制 (现状)
  { maxC: 8, maxE: 10 },
  { maxC: 6, maxE: 8 },
  { maxC: 5, maxE: 6 },
  { maxC: 4, maxE: 5 },
  { maxC: 4, maxE: 4 },
  { maxC: 3, maxE: 4 },
  { maxC: 3, maxE: 3 },
  { maxC: 5, maxE: undefined },
  { maxC: undefined, maxE: 6 },
];

const resultsTable = testCases.map((tc) => runBatchSimulation(tc.maxC, tc.maxE, 150));

console.table(resultsTable);

console.log('\n✅ 仿真模拟测试完成！请参考上表分析死锁率与广播活跃度。');
