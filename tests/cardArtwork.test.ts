import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { getCardArtworkFilename } from '../src/core/cardArtwork.js';
import { CARD_TEMPLATES } from '../src/core/cards.js';

describe('card artwork manifest', () => {
  it('covers every card template with a generated PNG', () => {
    const generatedMap = JSON.parse(
      fs.readFileSync(path.resolve('output_cards', 'card_art_map.json'), 'utf8'),
    ) as Record<string, string>;

    for (const template of CARD_TEMPLATES) {
      const filename = getCardArtworkFilename(template.code);
      expect(filename, template.code).toBeTruthy();
      expect(generatedMap[template.code], template.code).toBe(filename);
      expect(fs.existsSync(path.resolve('output_cards', filename!)), filename).toBe(true);
    }
  });

  it('uses the same approved effect text for every same-name artwork variant', () => {
    const rows = JSON.parse(
      fs.readFileSync(path.resolve('scripts', 'card_data.json'), 'utf8'),
    ) as Array<{ card_name: string; effect_text: string }>;
    const effectByName = new Map<string, Set<string>>();
    for (const row of rows) {
      const effects = effectByName.get(row.card_name) ?? new Set<string>();
      effects.add(row.effect_text);
      effectByName.set(row.card_name, effects);
    }

    for (const name of ['热核打击', '光粒打击', '掩体星环']) {
      expect(effectByName.get(name)?.size, name).toBe(1);
    }
  });
});
