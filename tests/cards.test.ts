import { describe, it, expect } from 'vitest';
import { createDeck, CARD_TEMPLATES } from '../src/core/cards.js';
import { PRNG } from '../src/core/prng.js';

describe('Card Deck Quantity Conservation Test', () => {
  it('should generate exactly 72 cards in total', () => {
    const deck = createDeck();
    expect(deck.length).toBe(72);
  });

  it('should match the expected card counts by category', () => {
    const deck = createDeck();
    const broadcasts = deck.filter((c) => c.category === 'BROADCAST');
    const attacks = deck.filter((c) => c.category === 'ATTACK');
    const constructions = deck.filter((c) => c.category === 'CONSTRUCTION');

    expect(broadcasts.length).toBe(28);
    expect(attacks.length).toBe(17);
    expect(constructions.length).toBe(27);
  });

  it('should expose all 22 documented variants under stable unique codes', () => {
    expect(CARD_TEMPLATES).toHaveLength(22);
    expect(new Set(CARD_TEMPLATES.map((card) => card.code)).size).toBe(22);

    const expectedVariantCounts: Record<string, number> = {
      A_THERMO_STANDARD: 3,
      A_THERMO_DEFENSIBLE: 1,
      A_PHOTON_STANDARD: 3,
      A_PHOTON_DEFENSIBLE: 1,
      C_SHELTER_RING_L2: 4,
      C_SHELTER_RING_TYPED: 1,
    };

    for (const [code, count] of Object.entries(expectedVariantCounts)) {
      expect(CARD_TEMPLATES.find((card) => card.code === code)?.count).toBe(count);
    }
  });

  it('should match the documented costs, production, names, and variant rules', () => {
    const byCode = (code: string) => CARD_TEMPLATES.find((card) => card.code === code);

    expect(byCode('B_STAR_COOP')).toMatchObject({
      name: '恒星广播',
      variant: '合作',
      keyEffect: '合作',
    });
    expect(byCode('A_ANTIMATTER')).toMatchObject({
      name: '湮灭打击',
      cost: 8,
      effectsPersistWhenDefended: true,
    });
    expect(byCode('A_TECH_LOCK')?.attackLevel).toBe(Infinity);
    expect(byCode('C_QUANTUM_GHOST')).toMatchObject({ cost: 8, defenseLevel: 3 });
    expect(byCode('C_SHELTER_RING_L2')).toMatchObject({ cost: 6, defenseLevel: 2 });
    expect(byCode('C_SHELTER_RING_TYPED')).toMatchObject({
      cost: 6,
      defendsAttackTypes: ['THERMONUCLEAR', 'PHOTON'],
    });
    expect(byCode('C_LIGHTSPEED_SHIP')?.cost).toBe(10);
    expect(byCode('C_FUSION_REACTOR')?.production).toBe(1);
    expect(byCode('C_ANTIMATTER_ENGINE')).toMatchObject({ cost: 6, production: 2 });
    expect(byCode('C_DYSON_SPHERE')?.production).toBe(3);
    expect(byCode('C_SOLAR_ARRAY')).toMatchObject({ cost: 2, production: 1 });
  });

  it('should keep same-name combat card effects and settlement fields consistent', () => {
    const byCode = (code: string) => CARD_TEMPLATES.find((card) => card.code === code);

    expect(byCode('A_THERMO_STANDARD')?.keyEffect).toBe(
      '打击不毁灭恒星\n可被掩体星环及以上防御',
    );
    expect(byCode('A_THERMO_DEFENSIBLE')?.keyEffect).toBe(
      byCode('A_THERMO_STANDARD')?.keyEffect,
    );

    expect(byCode('A_PHOTON_STANDARD')?.keyEffect).toBe(
      '打击毁灭恒星\n可被掩体星环及以上防御',
    );
    expect(byCode('A_PHOTON_DEFENSIBLE')).toMatchObject({
      keyEffect: byCode('A_PHOTON_STANDARD')?.keyEffect,
      effectsPersistWhenDefended: true,
    });

    expect(byCode('A_ANTIMATTER')?.keyEffect).toBe(
      '毁灭目标恒星和全部建造卡牌\n可被量子幽灵防御',
    );
    expect(byCode('A_DIMENSION')?.keyEffect).toBe('彻底清除目标星系');
    expect(byCode('C_QUANTUM_GHOST')?.keyEffect).toBe(
      '可在等级3及以下的打击中幸存\n被湮灭打击时会被清除',
    );

    const shelterEffect = '可在等级2及以下的打击中幸存\n包括热核打击、光粒打击';
    for (const code of ['C_SHELTER_RING_L2', 'C_SHELTER_RING_TYPED']) {
      expect(byCode(code)).toMatchObject({
        keyEffect: shelterEffect,
        defenseLevel: 2,
        defendsAttackTypes: ['THERMONUCLEAR', 'PHOTON'],
      });
    }
  });

  it('should maintain card count after PRNG shuffling', () => {
    const deck = createDeck();
    const prng = new PRNG(12345);
    const shuffled = prng.shuffle(deck);
    expect(shuffled.length).toBe(72);
  });
});
