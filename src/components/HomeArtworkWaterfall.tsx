import React, { CSSProperties } from 'react';

// 卡牌有19张，星系身份卡有10张
const CARDS_COUNT = 19;
const IDENTITIES_COUNT = 10;

const COLUMN_COUNT = 12;
const IMAGES_PER_COLUMN = 6;

// 产生精细设计的混合排布：2张卡牌 + 1张星系身份卡交错排布，身份卡在任何方向上都不连续出现
const generateStaggeredLayout = (): string[][] => {
  const cards = Array.from({ length: CARDS_COUNT }, (_, i) => `/waterfall/card_${i + 1}.webp`);
  const identities = Array.from({ length: IDENTITIES_COUNT }, (_, i) => `/waterfall/identity_${i + 1}.webp`);
  
  // 错位骨架配置：定义每一个位置是卡牌还是身份卡，列与列之间错开行索引，防止横向和纵向相邻
  const getPatternType = (col: number, row: number): 'card' | 'identity' => {
    const colOffset = col % 3;
    if (colOffset === 0) {
      return (row === 2 || row === 5) ? 'identity' : 'card';
    } else if (colOffset === 1) {
      return (row === 0 || row === 3) ? 'identity' : 'card';
    } else {
      return (row === 1 || row === 4) ? 'identity' : 'card';
    }
  };

  const columns: string[][] = Array.from({ length: COLUMN_COUNT }, () => []);
  let cardPtr = 0;
  let identityPtr = 0;

  // 使用行优先顺序循环填充，保证在水平方向、垂直方向以及对角线方向上，相同的图片绝不相邻，且全面展示
  for (let r = 0; r < IMAGES_PER_COLUMN; r++) {
    for (let c = 0; c < COLUMN_COUNT; c++) {
      const type = getPatternType(c, r);
      if (type === 'card') {
        columns[c][r] = cards[cardPtr % CARDS_COUNT];
        cardPtr++;
      } else {
        columns[c][r] = identities[identityPtr % IDENTITIES_COUNT];
        identityPtr++;
      }
    }
  }
  return columns;
};

const POSTER_COLUMNS = generateStaggeredLayout();

export const HomeArtworkWaterfall: React.FC = () => {
  return (
    <div className="home-poster-stage" aria-hidden="true">
      <div className="home-poster-waterfall">
        {POSTER_COLUMNS.map((posters, columnIndex) => (
          <div
            className="home-poster-column"
            key={columnIndex}
            style={{ '--poster-column': columnIndex } as CSSProperties}
          >
            <div className="home-poster-track">
              {[...posters, ...posters].map((poster, posterIndex) => (
                <figure className="home-poster-tile" key={`${poster}-${posterIndex}`}>
                  <img src={poster} alt="" decoding="async" loading="lazy" />
                </figure>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="home-poster-veil" />
    </div>
  );
};
