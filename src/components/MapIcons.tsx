import React from 'react';

interface IconProps {
  className?: string;
}

export const BASE_CASTLE_PATH =
  'M3 10V5h3v2h2V5h3v2h2V5h3v2h2V5h3v5l-1 1v9H4v-9l-1-1zm6 10h6v-4a3 3 0 0 0-6 0v4z';

export const THRONE_BASTION_PATH =
  'M3 17l2-8 4 3 3-7 3 7 4-3 2 8H3zm1 2h16v2H4v-2z';

export const TOWER_FORT_PATH =
  'M6 4h2v2h2V4h4v2h2V4h2v5l-2 2v8h2v2H6v-2h2v-8L6 9V4zm5 9v5h2v-5h-2z';

export const CRYSTAL_SHARD_PATH =
  'M12 2l6 8.5L12 22 6 10.5 12 2zm0 4.2L9.2 10.5 12 17.5l2.8-7L12 6.2z';

export const CURRENT_PIN_PATH =
  'M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6a2.5 2.5 0 0 1 0 5.5z';

/** 大本营图标（城墙城堡） */
export const BaseCastleIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d={BASE_CASTLE_PATH} />
  </svg>
);

/** 堡垒 / 冰封王座图标（皇冠堡垒） */
export const ThroneBastionIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d={THRONE_BASTION_PATH} />
  </svg>
);

/** 要塞图标（哨塔） */
export const TowerFortIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d={TOWER_FORT_PATH} />
  </svg>
);

/** 晶石据点图标（菱形晶体） */
export const CrystalShardIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d={CRYSTAL_SHARD_PATH} />
  </svg>
);

/** 当前位置标记（绿色定位标） */
export const CurrentPinIcon: React.FC<IconProps> = ({ className = 'h-4 w-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d={CURRENT_PIN_PATH} />
  </svg>
);
