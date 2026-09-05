// ============================================================================
// Game-driven layer — XP, levels, streaks, achievements. Pure logic.
// Ported 1:1 from the Nuxt reference utils/game.ts.
// ============================================================================

import type { Achievement, GameEvent, GameProfile } from './types.ts'

export const XP_PER_LEVEL = 100
export const levelForXp = (xp: number) => Math.floor(xp / XP_PER_LEVEL) + 1
export const xpForOrder = (lineCount: number) => 10 + Math.min(lineCount, 5) * 2

export const ACHIEVEMENTS: Achievement[] = [
  {
    id: 'first_order',
    name: 'First Bite',
    description: 'Place your first order',
    icon: '🍜',
    xp: 20,
    metric: 'ordersPlaced',
    threshold: 1,
  },
  {
    id: 'regular',
    name: 'Regular',
    description: 'Place 5 orders',
    icon: '⭐',
    xp: 50,
    metric: 'ordersPlaced',
    threshold: 5,
  },
  {
    id: 'foodie',
    name: 'Foodie',
    description: 'Place 20 orders',
    icon: '🏆',
    xp: 150,
    metric: 'ordersPlaced',
    threshold: 20,
  },
  {
    id: 'streak_3',
    name: 'On a Roll',
    description: '3-order streak',
    icon: '🔥',
    xp: 30,
    metric: 'streak',
    threshold: 3,
  },
  {
    id: 'streak_7',
    name: 'Week Warrior',
    description: '7-order streak',
    icon: '💥',
    xp: 100,
    metric: 'streak',
    threshold: 7,
  },
  {
    id: 'explorer',
    name: 'Explorer',
    description: 'Try items from 5 categories',
    icon: '🧭',
    xp: 60,
    metric: 'categoryExplored',
    threshold: 5,
  },
  {
    id: 'big_spender',
    name: 'Big Spender',
    description: 'Spend 2000 CZK total',
    icon: '💎',
    xp: 80,
    metric: 'spendTotal',
    threshold: 2000,
  },
]

export function evaluateAchievements(
  profile: Pick<GameProfile, 'achievements' | 'ordersPlaced' | 'streak'>,
  event: GameEvent & { spendTotal?: number; categoriesTried?: number },
): Achievement[] {
  const mv: Record<Achievement['metric'], number> = {
    ordersPlaced: profile.ordersPlaced,
    streak: profile.streak,
    itemsTried: (event.meta?.itemsTried as number) ?? 0,
    spiceLevel: (event.meta?.spiceLevel as number) ?? 0,
    spendTotal: event.spendTotal ?? 0,
    categoryExplored: event.categoriesTried ?? 0,
  }
  return ACHIEVEMENTS.filter(
    a => !profile.achievements.includes(a.id) && (mv[a.metric] ?? 0) >= a.threshold,
  )
}
