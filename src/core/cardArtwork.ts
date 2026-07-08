const CARD_ARTWORK: Record<string, string> = {
  B_STAR_COOP: '001_恒星广播_合作_01.png',
  B_STAR_DISG: '010_恒星广播_伪装_01.png',
  B_UNI_COOP: '015_宇宙广播_合作_01.png',
  B_UNI_DISG: '021_宇宙广播_伪装_01.png',
  B_HYPER_COOP: '025_超距广播_合作_01.png',
  B_HYPER_DISG: '027_超距广播_伪装_01.png',
  A_THERMO_STANDARD: '029_热核打击_普通_01.png',
  A_THERMO_DEFENSIBLE: '032_热核打击_可防御恒星版_01.png',
  A_PHOTON_STANDARD: '033_光粒打击_普通_01.png',
  A_PHOTON_DEFENSIBLE: '036_光粒打击_可被掩体星环防御_01.png',
  A_ANTIMATTER: '037_湮灭打击_普通_01.png',
  A_DIMENSION: '040_降维打击_普通_01.png',
  A_TECH_LOCK: '043_科技锁死_普通_01.png',
  C_QUANTUM_GHOST: '046_量子幽灵_普通_01.png',
  C_SHELTER_RING_L2: '049_掩体星环_等级2防御_01.png',
  C_SHELTER_RING_TYPED: '053_掩体星环_防御热核光粒_01.png',
  C_LIGHTSPEED_SHIP: '054_光速飞船_普通_01.png',
  C_MONITOR_BASE: '056_监听基地_普通_01.png',
  C_FUSION_REACTOR: '058_聚变反应堆_普通_01.png',
  C_ANTIMATTER_ENGINE: '062_反物质引擎_普通_01.png',
  C_DYSON_SPHERE: '065_戴森球_普通_01.png',
  C_SOLAR_ARRAY: '068_太阳能阵列_普通_01.png',
};

export function getCardArtworkFilename(code: string): string | undefined {
  return CARD_ARTWORK[code];
}

export function getCardArtworkUrl(code: string): string {
  const filename = getCardArtworkFilename(code);
  return filename ? `/cards/${encodeURIComponent(filename)}` : '';
}
