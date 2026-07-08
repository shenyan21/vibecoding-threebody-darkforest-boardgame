import { Card } from './types.js';

export interface CardTemplate {
  code: string;
  name: string;
  variant: Card['variant'];
  category: Card['category'];
  cost: number;
  description: string;
  keyEffect: string;
  count: number;

  broadcastType?: Card['broadcastType'];
  broadcastDistance?: number;
  broadcastContent?: Card['broadcastContent'];

  attackType?: Card['attackType'];
  attackLevel?: number;
  effectsPersistWhenDefended?: boolean;

  constructionType?: Card['constructionType'];
  starDependent?: boolean;
  defenseLevel?: number;
  defendsAttackTypes?: Card['defendsAttackTypes'];
  production?: number;
}

export const CARD_TEMPLATES: CardTemplate[] = [
  // --- 广播牌 (28张) ---
  {
    code: 'B_STAR_COOP',
    name: '恒星广播',
    variant: '合作',
    category: 'BROADCAST',
    cost: 0,
    broadcastType: 'STAR',
    broadcastDistance: 1,
    broadcastContent: 'COOPERATION',
    count: 9,
    keyEffect: '合作',
    description: '以恒星为超级天线，向宇宙发布恒星级功率的电磁波',
  },
  {
    code: 'B_STAR_DISG',
    name: '恒星广播',
    variant: '伪装',
    category: 'BROADCAST',
    cost: 0,
    broadcastType: 'STAR',
    broadcastDistance: 1,
    broadcastContent: 'DISGUISE',
    count: 5,
    keyEffect: '伪装',
    description: '以恒星为超级天线，向宇宙发布恒星级功率的电磁波',
  },
  {
    code: 'B_UNI_COOP',
    name: '宇宙广播',
    variant: '合作',
    category: 'BROADCAST',
    cost: 1,
    broadcastType: 'UNIVERSE',
    broadcastDistance: 2,
    broadcastContent: 'COOPERATION',
    count: 6,
    keyEffect: '合作',
    description: '以简并态物质作为引力波振荡弦，向宇宙发射引力波',
  },
  {
    code: 'B_UNI_DISG',
    name: '宇宙广播',
    variant: '伪装',
    category: 'BROADCAST',
    cost: 1,
    broadcastType: 'UNIVERSE',
    broadcastDistance: 2,
    broadcastContent: 'DISGUISE',
    count: 4,
    keyEffect: '伪装',
    description: '以简并态物质作为引力波振荡弦，向宇宙发射引力波',
  },
  {
    code: 'B_HYPER_COOP',
    name: '超距广播',
    variant: '合作',
    category: 'BROADCAST',
    cost: 2,
    broadcastType: 'HYPERSPACE',
    broadcastDistance: Infinity,
    broadcastContent: 'COOPERATION',
    count: 2,
    keyEffect: '合作',
    description: '利用宇宙的膜结构，在高维空间的投影产生信号的超距通讯',
  },
  {
    code: 'B_HYPER_DISG',
    name: '超距广播',
    variant: '伪装',
    category: 'BROADCAST',
    cost: 2,
    broadcastType: 'HYPERSPACE',
    broadcastDistance: Infinity,
    broadcastContent: 'DISGUISE',
    count: 2,
    keyEffect: '伪装',
    description: '利用宇宙的膜结构，在高维空间的投影产生信号的超距通讯',
  },

  // --- 打击牌 (17张) ---
  {
    code: 'A_THERMO_STANDARD',
    name: '热核打击',
    variant: '普通',
    category: 'ATTACK',
    cost: 4,
    attackType: 'THERMONUCLEAR',
    attackLevel: 1,
    count: 3,
    keyEffect: '打击不毁灭恒星\n可被掩体星环及以上防御',
    description: '向目标行星发射恒星级核弹，造成毁灭性打击',
  },
  {
    code: 'A_THERMO_DEFENSIBLE',
    name: '热核打击',
    variant: '可防御恒星版',
    category: 'ATTACK',
    cost: 4,
    attackType: 'THERMONUCLEAR',
    attackLevel: 1,
    count: 1,
    keyEffect: '打击不毁灭恒星\n可被掩体星环及以上防御',
    description: '向目标行星发射恒星级核弹，造成毁灭性打击',
  },
  {
    code: 'A_PHOTON_STANDARD',
    name: '光粒打击',
    variant: '普通',
    category: 'ATTACK',
    cost: 6,
    attackType: 'PHOTON',
    attackLevel: 2,
    effectsPersistWhenDefended: true,
    count: 3,
    keyEffect: '打击毁灭恒星\n可被掩体星环及以上防御',
    description: '将一个质量点加速至接近光速，使被其撞击的恒星爆发',
  },
  {
    code: 'A_PHOTON_DEFENSIBLE',
    name: '光粒打击',
    variant: '可被掩体星环防御',
    category: 'ATTACK',
    cost: 6,
    attackType: 'PHOTON',
    attackLevel: 2,
    effectsPersistWhenDefended: true,
    count: 1,
    keyEffect: '打击毁灭恒星\n可被掩体星环及以上防御',
    description: '将一个质量点加速至接近光速，使被其撞击的恒星爆发',
  },
  {
    code: 'A_ANTIMATTER',
    name: '湮灭打击',
    variant: '普通',
    category: 'ATTACK',
    cost: 8,
    attackType: 'ANTIMATTER',
    attackLevel: 3,
    effectsPersistWhenDefended: true,
    count: 3,
    keyEffect: '毁灭目标恒星和全部建造卡牌\n可被量子幽灵防御',
    description: '反物质导弹到达目标星系时，会发生完全的质能转换，湮灭一切物质',
  },
  {
    code: 'A_DIMENSION',
    name: '降维打击',
    variant: '普通',
    category: 'ATTACK',
    cost: 10,
    attackType: 'DIMENSION',
    attackLevel: Infinity,
    count: 3,
    keyEffect: '彻底清除目标星系',
    description: '发射二向箔将目标星系空间维度降低，进行彻底“清理”',
  },
  {
    code: 'A_TECH_LOCK',
    name: '科技锁死',
    variant: '普通',
    category: 'ATTACK',
    cost: 4,
    attackType: 'TECH_LOCK',
    attackLevel: Infinity,
    count: 3,
    keyEffect: '打击生效时，目标星系玩家需弃掉\n手中所有建造牌，不影响其生存',
    description: '将微观粒子雕刻成超级计算机，干扰目标星系的基础物理研究',
  },

  // --- 建设牌 (27张) ---
  {
    code: 'C_QUANTUM_GHOST',
    name: '量子幽灵',
    variant: '普通',
    category: 'CONSTRUCTION',
    cost: 8,
    constructionType: 'QUANTUM_GHOST',
    defenseLevel: 3,
    starDependent: false,
    count: 3,
    keyEffect: '可在等级3及以下的打击中幸存\n被湮灭打击时会被清除',
    description: '文明个体全部被量子化后进入量子态，以概率云来散开，不再需要以实体形式存在',
  },
  {
    code: 'C_SHELTER_RING_L2',
    name: '掩体星环',
    variant: '等级2防御',
    category: 'CONSTRUCTION',
    cost: 6,
    constructionType: 'SHELTER_RING',
    defenseLevel: 2,
    defendsAttackTypes: ['PHOTON'],
    starDependent: false,
    count: 4,
    keyEffect: '可在等级2及以下的打击中幸存\n包括光粒打击',
    description: '在巨行星背面建造的太空城，可躲避光粒打击引发的恒星爆发',
  },
  {
    code: 'C_SHELTER_RING_TYPED',
    name: '掩体星环',
    variant: '等级2防御',
    category: 'CONSTRUCTION',
    cost: 6,
    constructionType: 'SHELTER_RING',
    defenseLevel: 2,
    defendsAttackTypes: ['PHOTON'],
    starDependent: false,
    count: 1,
    keyEffect: '可在等级2及以下的打击中幸存\n包括光粒打击',
    description: '在巨行星背面建造的太空城，可躲避光粒打击引发的恒星爆发',
  },
  {
    code: 'C_LIGHTSPEED_SHIP',
    name: '光速飞船',
    variant: '普通',
    category: 'CONSTRUCTION',
    cost: 10,
    constructionType: 'LIGHTSPEED_SHIP',
    starDependent: false,
    count: 2,
    keyEffect: '可跃迁至随机其他星系，不能携带\n能量和建造牌，且只能使用 1 次',
    description: '操纵时空曲率从而可以达到光速的飞船，可逃离任意打击',
  },
  {
    code: 'C_MONITOR_BASE',
    name: '监听基地',
    variant: '普通',
    category: 'CONSTRUCTION',
    cost: 2,
    constructionType: 'MONITOR_BASE',
    starDependent: false,
    count: 2,
    keyEffect: '所在星系接收广播后可不做回应',
    description: '“不要回答，不要回答，不要回答”',
  },
  {
    code: 'C_FUSION_REACTOR',
    name: '聚变反应堆',
    variant: '普通',
    category: 'CONSTRUCTION',
    cost: 3,
    constructionType: 'FUSION_REACTOR',
    production: 1,
    starDependent: false,
    count: 4,
    keyEffect: '每回合开始时，能量 +1\n不依赖恒星',
    description: '利用可控核聚变产生能量',
  },
  {
    code: 'C_ANTIMATTER_ENGINE',
    name: '反物质引擎',
    variant: '普通',
    category: 'CONSTRUCTION',
    cost: 6,
    constructionType: 'ANTIMATTER_ENGINE',
    production: 2,
    starDependent: false,
    count: 3,
    keyEffect: '每回合开始时，能量 +2\n不依赖恒星',
    description: '利用反物质湮灭产生能量',
  },
  {
    code: 'C_DYSON_SPHERE',
    name: '戴森球',
    variant: '普通',
    category: 'CONSTRUCTION',
    cost: 6,
    constructionType: 'DYSON_SPHERE',
    production: 3,
    starDependent: true,
    count: 3,
    keyEffect: '每回合开始时，能量 +3\n依赖恒星，每个星系只能建造 1 个',
    description: '完全包围恒星并获得其绝大部分能量输出的巨型结构',
  },
  {
    code: 'C_SOLAR_ARRAY',
    name: '太阳能阵列',
    variant: '普通',
    category: 'CONSTRUCTION',
    cost: 2,
    constructionType: 'SOLAR_ARRAY',
    production: 1,
    starDependent: true,
    count: 5,
    keyEffect: '每回合开始时，能量 +1\n依赖恒星',
    description: '建设太阳能风帆阵列以吸收恒星辐射的能量',
  },
];

export function getCardDisplayName(card: Pick<Card, 'name' | 'variant'>): string {
  return card.variant === '普通' ? card.name : `${card.name}·${card.variant}`;
}

export function createDeck(): Card[] {
  const deck: Card[] = [];
  let index = 1;

  for (const template of CARD_TEMPLATES) {
    for (let i = 0; i < template.count; i++) {
      deck.push({
        id: `card_${template.code}_${index++}`,
        code: template.code,
        name: template.name,
        variant: template.variant,
        category: template.category,
        cost: template.cost,
        description: template.description,
        keyEffect: template.keyEffect,
        broadcastType: template.broadcastType,
        broadcastDistance: template.broadcastDistance,
        broadcastContent: template.broadcastContent,
        attackType: template.attackType,
        attackLevel: template.attackLevel,
        effectsPersistWhenDefended: template.effectsPersistWhenDefended,
        constructionType: template.constructionType,
        starDependent: template.starDependent,
        defenseLevel: template.defenseLevel,
        defendsAttackTypes: template.defendsAttackTypes,
        production: template.production,
      });
    }
  }

  return deck;
}
