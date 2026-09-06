// ============================================================================
// Seed the database with live menu data from menu.fulala.cz.
// Run with: npm run seed  (tsx server/db/seed.ts)
// Ported 1:1 from the Nuxt reference server/db/seed.ts.
// ============================================================================

import { getDb, closeDb } from '../lib/db.ts'
import { hashPassword } from '../lib/auth.ts'
import type { SQLInputValue } from 'node:sqlite'

// ---------------------------------------------------------------------------
// Minimal canvas-doc builder — produces the same JSON shape the TV route
// parses (CanvasDoc / CanvasNode). This is a seed-time stand-in for the
// client-side visual builder; it is NOT the builder itself.
// ---------------------------------------------------------------------------

interface CanvasDoc {
  version: 1
  slug: string
  name: string
  formatId: string
  mode: 'flow' | 'canvas' | 'document'
  theme?: { accent?: string; paper?: string; ink?: string }
  nodes: CanvasNode[]
}
type CanvasNode =
  | { id: string; type: 'text'; x: number; y: number; w: number; h: number; role?: string; text: string; style?: string }
  | { id: string; type: 'banner'; x: number; y: number; w: number; h: number; text: string; variant: string }
  | { id: string; type: 'foodGrid'; x: number; y: number; w: number; h: number; categoryName: string; showPhotos?: boolean; showPrices?: boolean }

function textNode(id: string, text: string, role: string, h: number): CanvasNode {
  return { id, type: 'text', x: 0, y: 0, w: 1080, h, role, text, style: role }
}
function bannerNode(id: string, text: string, h: number): CanvasNode {
  return { id, type: 'banner', x: 0, y: 0, w: 1080, h, text, variant: 'accent' }
}
function gridNode(id: string, categoryName: string, h: number): CanvasNode {
  return { id, type: 'foodGrid', x: 0, y: 0, w: 1080, h, categoryName, showPhotos: true, showPrices: true }
}
function buildCanvas(slug: string, title: string, categoryName: string): string {
  const doc: CanvasDoc = {
    version: 1, slug, name: title, formatId: 'tv-portrait', mode: 'flow',
    nodes: [textNode('title', title, 'display', 160), gridNode('grid', categoryName, 640)],
  }
  return JSON.stringify(doc)
}
function buildInfoCanvas(slug: string): string {
  const doc: CanvasDoc = {
    version: 1, slug, name: 'Welcome', formatId: 'tv-portrait', mode: 'flow',
    nodes: [
      textNode('brand', 'FULALA.CZ', 'display', 160),
      textNode('welcome', 'Welcome · Vítejte · 欢迎', 'headline', 120),
      textNode('sub', 'Scan your table QR to order', 'subhead', 80),
    ],
  }
  return JSON.stringify(doc)
}
function buildValentinesCanvas(slug: string): string {
  const doc: CanvasDoc = {
    version: 1, slug, name: "Valentine's", formatId: 'tv-portrait', mode: 'flow',
    theme: { accent: '#e8366d', paper: '#fff0f5' },
    nodes: [
      bannerNode('banner', "♥ Valentine's Day ♥", 160),
      textNode('title', 'Special Menu', 'display', 120),
      gridNode('grid', 'steamed-dumplings', 600),
    ],
  }
  return JSON.stringify(doc)
}

// ---------------------------------------------------------------------------
// Seed
// ---------------------------------------------------------------------------

export function seedCoreData(): void {
  const now = Date.now()

  // ── Default store (multi-store foundation) ──────────────────────────────
  ensureDefaultStore()

  // ── Categories (from live menu.fulala.cz) ──────────────────────────────
  const categories = [
    { id: 'cat-steamed-dumplings', name: 'steamed-dumplings', displayName: 'STEAMED DUMPLINGS', displayNameLocal: 'PARNÍ KNEDLÍČKY', subtitle: 'Starters / Předkrmy', sortOrder: 1, isActive: 1 },
    { id: 'cat-noodle-soups', name: 'noodle-soups', displayName: 'NOODLE SOUPS', displayNameLocal: 'POLÉVKY S NUDLEMI', subtitle: 'Mains / Hlavní jídla', sortOrder: 2, isActive: 1 },
    { id: 'cat-extras', name: 'extras', displayName: 'EXTRAS', displayNameLocal: 'EXTRA', sortOrder: 3, isActive: 1 },
    { id: 'cat-drinks', name: 'drinks', displayName: 'DRINKS', displayNameLocal: 'NÁPOJE', sortOrder: 4, isActive: 1 },
    { id: 'cat-baos-buns', name: 'baos-buns', displayName: 'BAOS & BUNS', displayNameLocal: 'BAO BUCHTY', sortOrder: 5, isActive: 1 },
    { id: 'cat-rice', name: 'rice', displayName: 'RICE', displayNameLocal: 'RÝŽE', sortOrder: 6, isActive: 1 },
    { id: 'cat-wontons', name: 'wontons', displayName: 'WONTONS', displayNameLocal: 'WONTONY', sortOrder: 7, isActive: 1 },
  ]

  // ── Image map: storage ID → local path ─────────────────────────────────
  const IMG: Record<string, string> = {
    kg225xv0rvfxrsqy67hq2h2nr588vekg: '/food/kg225xv0rvfxrsqy67hq2h2nr588vekg.webp',
    kg28mw3jh58twq18r6kfn2dgk988tads: '/food/kg28mw3jh58twq18r6kfn2dgk988tads.webp',
    kg2d29y0t9n3epmvh6572n4jxn88vx4z: '/food/kg2d29y0t9n3epmvh6572n4jxn88vx4z.webp',
    kg2fz83g24dm7wnf9j2k6f4k4n88v54j: '/food/kg2fz83g24dm7wnf9j2k6f4k4n88v54j.webp',
    kg2b475791v8xt5n07n9qw02t188j7st: '/food/kg2b475791v8xt5n07n9qw02t188j7st.webp',
    kg27eabvm7vswwxm6yxrk8d0rd88jw2c: '/food/kg27eabvm7vswwxm6yxrk8d0rd88jw2c.webp',
    kg26r4yy41ptmx2vs6x6c85gm589aghw: '/food/kg26r4yy41ptmx2vs6x6c85gm589aghw.webp',
    kg21fbb5rczayqdx8ppwptm7m988kf6j: '/food/kg21fbb5rczayqdx8ppwptm7m988kf6j.webp',
    kg20fmzsn9fhmd6a94bhz2m2bn88tpcy: '/food/kg20fmzsn9fhmd6a94bhz2m2bn88tpcy.webp',
    kg2adn79299anmphffbqcjcndx88v9gv: '/food/kg2adn79299anmphffbqcjcndx88v9gv.webp',
    kg252k00kxf58182kftdf2qa5d88txxh: '/food/kg252k00kxf58182kftdf2qa5d88txxh.webp',
    kg27k88zjhchq3tx1f0f5p03jd89bq8q: '/food/kg27k88zjhchq3tx1f0f5p03jd89bq8q.webp',
    kg231sp7ptzxvv936bxpmz42r189a6cr: '/food/kg231sp7ptzxvv936bxpmz42r189a6cr.webp',
    kg2cz9049qg6d59f2p1asvhazh89baqs: '/food/kg2cz9049qg6d59f2p1asvhazh89baqs.webp',
    kg293nzqq3hg9jb5235cm0n2nn89b9m6: '/food/kg293nzqq3hg9jb5235cm0n2nn89b9m6.webp',
    kg239v8qfvbzrzrf7ketbwwczd89bn2a: '/food/kg239v8qfvbzrzrf7ketbwwczd89bn2a.webp',
    kg2bxn1y6nydynnyenem2cbyex88j9j0: '/food/kg2bxn1y6nydynnyenem2cbyex88j9j0.webp',
    kg22wzmdwshp9kaxcnye5y0qmh88kzst: '/food/kg22wzmdwshp9kaxcnye5y0qmh88kzst.webp',
  }

  // ── Menu items (from live menu.fulala.cz) ─────────────────────────────
  type ItemSeed = {
    id: string; name: string; description: string; price: number; categoryId: string;
    isAvailable: number; sortOrder: number; signatureEmoji: string; nameLocal: string;
    nameChinese?: string; nameGerman?: string; isFeatured: number; isSweet?: number;
    isGlutenFree?: number; quantity?: string | null; allergens?: string | null;
    dietaryTags?: string | null; optionGroups?: string | null; imageUrl?: string | null,
  }
  const items: ItemSeed[] = [
    { id: 'item-1', name: 'Shrimp Har Gow Dumplings (Steamed / Fried)', description: 'Crystal shrimp dumplings', price: 189, categoryId: 'cat-steamed-dumplings', isAvailable: 1, sortOrder: 1, signatureEmoji: '🦐', nameLocal: 'Krevetové knedlíčky Har Gow 🦐 (Pářené / Smažené)', nameChinese: '虾饺', nameGerman: 'Garnelen-Har-Gow-Dumplings (Gedämpft / Gebraten)', isFeatured: 1, isSweet: 0, isGlutenFree: 0, quantity: '6ks', allergens: JSON.stringify(['1a', '2', '6', '11']), imageUrl: IMG['kg225xv0rvfxrsqy67hq2h2nr588vekg'] },
    { id: 'item-2', name: 'Chinese Cabbage Pork Dumplings (steamed / fried)', description: 'Steamed pork dumplings with napa cabbage', price: 179, categoryId: 'cat-steamed-dumplings', isAvailable: 1, sortOrder: 2, signatureEmoji: '🐖', nameLocal: 'Vepřové knedlíčky s čínským zelím 🐖 (Pářené / Smažené)', nameChinese: '猪肉蒸饺', nameGerman: 'Schweinefohl-Dumplings mit Chinakohl (Gedämpft / Gebraten)', isFeatured: 1, isSweet: 0, isGlutenFree: 0, quantity: '6ks', allergens: JSON.stringify(['1', '6']), imageUrl: IMG['kg28mw3jh58twq18r6kfn2dgk988tads'] },
    { id: 'item-3', name: 'Beef & Onion Dumplings (Steamed / Fried)', description: 'Steamed beef dumplings with onion', price: 209, categoryId: 'cat-steamed-dumplings', isAvailable: 1, sortOrder: 3, signatureEmoji: '🐂', nameLocal: 'Hovězí knedlíčky s cibulí 🐂 (Pářené / Smažené)', nameChinese: '牛肉蒸饺', nameGerman: 'Rindfisch-Zwiebel-Dumplings (Gedämpft / Gebraten)', isFeatured: 1, isSweet: 0, isGlutenFree: 0, quantity: '6ks', allergens: JSON.stringify(['1', '6']), imageUrl: IMG['kg2d29y0t9n3epmvh6572n4jxn88vx4z'] },
    { id: 'item-4', name: 'Chicken Chinese Dumplings (Steamed or Fried)', description: 'Chicken dumplings with spinach, corn and cheese', price: 199, categoryId: 'cat-steamed-dumplings', isAvailable: 1, sortOrder: 4, signatureEmoji: '🐔', nameLocal: 'Kuřecí knedlíčky se sýrem 🐓 (Pářené / Smažené)', nameChinese: '鸡肉奶酪', nameGerman: 'Hähnchen-Dumplings mit Spinat, Mais und Käse (Gedämpft / Gebraten)', isFeatured: 1, isSweet: 0, isGlutenFree: 0, quantity: '6ks', allergens: JSON.stringify(['1', '3', '7']), imageUrl: IMG['kg2fz83g24dm7wnf9j2k6f4k4n88v54j'] },
    { id: 'item-5', name: 'Sweet steam bao with custard filling', description: 'Sweet steamed bun with custard filling', price: 89, categoryId: 'cat-steamed-dumplings', isAvailable: 1, sortOrder: 5, signatureEmoji: '🍮', nameLocal: 'Bao se zlatým vanilkovým krémem', nameChinese: '玉兔奶黄包', nameGerman: 'Süßes Bao mit Vanillecreme-Füllung', isFeatured: 0, isSweet: 1, isGlutenFree: 0, quantity: '3ks', allergens: JSON.stringify(['1', '3', '7']), imageUrl: IMG['kg2b475791v8xt5n07n9qw02t188j7st'] },
    { id: 'item-6', name: 'Sweet steam bao with red bean paste', description: 'Sweet peach-shaped buns with red bean paste', price: 89, categoryId: 'cat-steamed-dumplings', isAvailable: 1, sortOrder: 6, signatureEmoji: '🫘', nameLocal: 'Bao se sladkou fazolovou pastou 🫘', nameChinese: '寿桃豆沙包', nameGerman: 'Süßes Bao mit Rotbohnenpaste', isFeatured: 0, isSweet: 1, isGlutenFree: 0, quantity: '3ks', allergens: JSON.stringify(['1', '6']), imageUrl: IMG['kg27eabvm7vswwxm6yxrk8d0rd88jw2c'] },
    { id: 'item-7', name: 'Fresh Noodles with Braised Beef Brisket (In-soup or Tossed)', description: 'Tossed or in rich beef broth hand-pulled noodles with braised brisket', price: 319, categoryId: 'cat-noodle-soups', isAvailable: 1, sortOrder: 1, signatureEmoji: '🐂', nameLocal: 'Čerstvé nudle s dušeným hovězím 🐂 (S polévkou / Smažené)', nameChinese: '牛腩面', nameGerman: 'Frische Nudeln mit geschmortem Rinderbraten (In der Suppe / Gerührt)', isFeatured: 1, isSweet: 0, isGlutenFree: 0, allergens: JSON.stringify(['1', '6']), imageUrl: IMG['kg26r4yy41ptmx2vs6x6c85gm589aghw'] },
    { id: 'item-8', name: 'Chongqing Wanza Noodles (In-soup / Tossed)', description: 'Fresh noodles with wanza topping', price: 309, categoryId: 'cat-noodle-soups', isAvailable: 1, sortOrder: 2, signatureEmoji: '🫛', nameLocal: 'Wangza nudle 🫛 (S polévkou / Smažené)', nameChinese: '重庆碗杂面', nameGerman: 'Chongqing-Wanza-Nudeln (In der Suppe / Gerührt)', isFeatured: 1, isSweet: 0, isGlutenFree: 0, allergens: JSON.stringify(['1', '6']), imageUrl: IMG['kg21fbb5rczayqdx8ppwptm7m988kf6j'] },
    { id: 'item-9', name: 'Fresh Noodles with Minced Pork & Seasonal Vegetables (In-soup or Tossed)', description: 'Fresh noodles topped with minced pork and seasonal vegetables', price: 289, categoryId: 'cat-noodle-soups', isAvailable: 1, sortOrder: 3, signatureEmoji: '🐖', nameLocal: 'Tradiční čínské nudle s mletým vepřovým a zeleninkou 🐖 (S polévkou / Smažené)', nameChinese: '猪肉面', nameGerman: 'Frische Nudeln mit Schweinehack und Gemüse (In der Suppe / Gerührt)', isFeatured: 1, isSweet: 0, isGlutenFree: 0, allergens: JSON.stringify(['1', '6']), imageUrl: IMG['kg20fmzsn9fhmd6a94bhz2m2bn88tpcy'] },
    { id: 'item-10', name: 'Fresh Noodles with Eggplant (In-soup or Tossed)', description: 'Fresh noodles with braised eggplant, vegetarian', price: 269, categoryId: 'cat-noodle-soups', isAvailable: 1, sortOrder: 4, signatureEmoji: '🍆', nameLocal: 'Lilkové nudle (S polévkou / Smažené ) 🍆', nameChinese: '茄子素面', nameGerman: 'Frische Nudeln mit Auberginen (In der Suppe / Gerührt), vegetarisch)', isFeatured: 1, isSweet: 0, isGlutenFree: 0, allergens: JSON.stringify(['1', '6']), imageUrl: IMG['kg2adn79299anmphffbqcjcndx88v9gv'] },
    { id: 'item-11', name: 'Diced Chicken with Red & Green Peppers Noodles (In-soup or Tossed)', description: 'Fresh noodles with diced chicken, red and green peppers', price: 279, categoryId: 'cat-noodle-soups', isAvailable: 1, sortOrder: 5, signatureEmoji: '🐔', nameLocal: 'Kuřecí nudle s červenou a zelenou paprikou 🐓 (S polévkou / Smažené)', nameChinese: '青红椒炒鸡丁', nameGerman: 'Frische Nudeln mit Hähnchenwürfeln und Paprika (In der Suppe / Gerührt)', isFeatured: 1, isSweet: 0, isGlutenFree: 0, allergens: JSON.stringify(['1', '6']), imageUrl: IMG['kg252k00kxf58182kftdf2qa5d88txxh'] },
    { id: 'item-12', name: 'Rice Noodles with Minced Pork (In-soup or Tossed)', description: 'Thick rice noodles with minced pork, gluten-free', price: 289, categoryId: 'cat-noodle-soups', isAvailable: 1, sortOrder: 6, signatureEmoji: '🐖', nameLocal: 'Rýžové nudle s mletým vepřovým 🐖 (S polévkou / Smažené)', nameChinese: '猪肉米线', nameGerman: 'Reisnudeln mit Schweinehack (In der Suppe / Gerührt), glutenfrei', isFeatured: 1, isSweet: 0, isGlutenFree: 1, allergens: JSON.stringify(['6']), imageUrl: '/food/0659_MQ.webp' },
    { id: 'item-13', name: 'Fresh noodles with fried tofu puffs', description: 'Fresh noodles with fried tofu puffs, mushrooms', price: 259, categoryId: 'cat-noodle-soups', isAvailable: 1, sortOrder: 7, signatureEmoji: '🍄', nameLocal: 'Čerstvé nudle smažené tofu pufy houby', nameChinese: '豆腐素面', nameGerman: 'Frische Nudeln mit frittiertofu und Pilzen', isFeatured: 0, isSweet: 0, isGlutenFree: 0, imageUrl: '/food/0704_MQ.webp' },
    { id: 'item-14', name: 'Boiled Egg', description: 'Add-on boiled egg', price: 39, categoryId: 'cat-extras', isAvailable: 1, sortOrder: 1, signatureEmoji: '🥚', nameLocal: '+ Vařené vejce', nameGerman: '+ Gekochtes Ei', isFeatured: 0, isSweet: 0, isGlutenFree: 0 },
    { id: 'item-15', name: 'Over-Easy Egg', description: 'Add-on over-easy egg', price: 29, categoryId: 'cat-extras', isAvailable: 1, sortOrder: 2, signatureEmoji: '🍳', nameLocal: '+ Na měkko', nameGerman: '+ Spiegelei', isFeatured: 0, isSweet: 0, isGlutenFree: 0 },
    { id: 'item-16', name: 'Extra Noodles', description: 'Extra portion of noodles', price: 49, categoryId: 'cat-extras', isAvailable: 1, sortOrder: 3, signatureEmoji: '🍜', nameLocal: '+ Nudle', nameGerman: '+ Extra Nudeln', isFeatured: 0, isSweet: 0, isGlutenFree: 0 },
    { id: 'item-17', name: 'Chicken', description: 'Extra chicken topping', price: 79, categoryId: 'cat-extras', isAvailable: 1, sortOrder: 4, signatureEmoji: '🐔', nameLocal: '+ Kuřecí', nameGerman: '+ Hähnchen', isFeatured: 0, isSweet: 0, isGlutenFree: 0 },
    { id: 'item-18', name: 'Pork', description: 'Extra pork topping', price: 69, categoryId: 'cat-extras', isAvailable: 1, sortOrder: 5, signatureEmoji: '🐖', nameLocal: '+ Vepřové', nameGerman: '+ Schweinefleisch', isFeatured: 0, isSweet: 0, isGlutenFree: 0 },
    { id: 'item-19', name: 'Beef', description: 'Extra beef topping', price: 99, categoryId: 'cat-extras', isAvailable: 1, sortOrder: 6, signatureEmoji: '🐂', nameLocal: '+ Hovězí', nameGerman: '+ Rindfleisch', isFeatured: 0, isSweet: 0, isGlutenFree: 0 },
    { id: 'item-20', name: 'Herbal Tea', description: 'Wang Herbal Tea', price: 85, categoryId: 'cat-drinks', isAvailable: 1, sortOrder: 1, signatureEmoji: '🍵', nameLocal: 'Herbal Tea', nameChinese: '王老吉', nameGerman: 'Kräutertee', isFeatured: 1, isSweet: 0, isGlutenFree: 0, imageUrl: IMG['kg27k88zjhchq3tx1f0f5p03jd89bq8q'] },
    { id: 'item-21', name: 'Soft Drink', description: 'Coca Cola or Coca Cola Zero', price: 69, categoryId: 'cat-drinks', isAvailable: 1, sortOrder: 2, signatureEmoji: '🥤', nameLocal: 'Coca Cola/Zero', nameGerman: 'Softdrink', isFeatured: 1, isSweet: 0, isGlutenFree: 0, imageUrl: IMG['kg231sp7ptzxvv936bxpmz42r189a6cr'] },
    { id: 'item-22', name: 'House-crafted cocktails', description: 'House-made lemonades', price: 89, categoryId: 'cat-drinks', isAvailable: 1, sortOrder: 3, signatureEmoji: '🍋', nameLocal: 'Domácí limonády', nameGerman: 'Hausgemachte Limonaden', isFeatured: 1, isSweet: 0, isGlutenFree: 0, imageUrl: IMG['kg2cz9049qg6d59f2p1asvhazh89baqs'] },
    { id: 'item-23', name: 'Beer', description: 'Tsingtao beer', price: 79, categoryId: 'cat-drinks', isAvailable: 1, sortOrder: 4, signatureEmoji: '🍺', nameLocal: 'Tsingtao', nameChinese: '青岛啤酒', nameGerman: 'Tsingtao Bier', isFeatured: 1, isSweet: 0, isGlutenFree: 0, imageUrl: IMG['kg293nzqq3hg9jb5235cm0n2nn89b9m6'] },
    { id: 'item-24', name: 'Coffee', description: 'Fresh coffee', price: 65, categoryId: 'cat-drinks', isAvailable: 1, sortOrder: 5, signatureEmoji: '☕', nameLocal: 'Káva', nameGerman: 'Kaffee', isFeatured: 0, isSweet: 0, isGlutenFree: 0, imageUrl: IMG['kg239v8qfvbzrzrf7ketbwwczd89bn2a'] },
    { id: 'item-25', name: 'Golden Milk', description: 'Sweet bao with milk and eggs', price: 89, categoryId: 'cat-baos-buns', isAvailable: 1, sortOrder: 1, signatureEmoji: '🥛', nameLocal: 'Golden Milk', nameGerman: 'Golden Milk', isFeatured: 1, isSweet: 0, isGlutenFree: 0, quantity: '3ks', imageUrl: IMG['kg2bxn1y6nydynnyenem2cbyex88j9j0'] },
    { id: 'item-26', name: 'Red Bean', description: 'Sweet bao with red bean', price: 89, categoryId: 'cat-baos-buns', isAvailable: 1, sortOrder: 2, signatureEmoji: '🫘', nameLocal: 'Red Bean', nameGerman: 'Rotbohnen-Bao', isFeatured: 1, isSweet: 0, isGlutenFree: 0, quantity: '3ks', imageUrl: '/food/0795_MQ.webp' },
    { id: 'item-27', name: 'Taiwanese Rice', description: 'Beef and onions rice bowl', price: 269, categoryId: 'cat-rice', isAvailable: 1, sortOrder: 1, signatureEmoji: '🍚', nameLocal: 'Taiwanese Rice', nameGerman: 'Taiwanesisches Reisgericht', isFeatured: 1, isSweet: 0, isGlutenFree: 0, quantity: '1x bowl' },
    { id: 'item-28', name: 'Cantonese Wontons', description: 'Meat wontons', price: 89, categoryId: 'cat-wontons', isAvailable: 1, sortOrder: 1, signatureEmoji: '🥟', nameLocal: 'Cantonese Wontons', nameGerman: 'Kantonesische Wontons', isFeatured: 1, isSweet: 0, isGlutenFree: 0, quantity: '3ks', imageUrl: IMG['kg22wzmdwshp9kaxcnye5y0qmh88kzst'] },
  ]

  const db = getDb()

  // Clear existing data — disable FKs so the wipe order doesn't matter.
  db.exec('PRAGMA foreign_keys = OFF')
  db.exec(`
  DELETE FROM order_ledger; DELETE FROM payments; DELETE FROM order_lines;
  DELETE FROM orders; DELETE FROM sessions; DELETE FROM login_attempts;
  DELETE FROM users; DELETE FROM game_profiles; DELETE FROM menu_items;
  DELETE FROM categories; DELETE FROM gallery_images; DELETE FROM display_sections;
  DELETE FROM tv_screens; DELETE FROM qr_codes; DELETE FROM table_sessions;
  DELETE FROM dining_tables; DELETE FROM floor_plans; DELETE FROM reservations;
  DELETE FROM order_counters; DELETE FROM print_jobs; DELETE FROM ledger_head;
  DELETE FROM settings; DELETE FROM canvas_docs;
  `)
  db.exec('PRAGMA foreign_keys = ON')

  // --- users seed ----------------------------------------------------------
  // Test staff accounts. Password for all: fulala123 (admin is admin123).
  const userStmt = db.prepare(
    `INSERT INTO users (id, email, name, passwordHash, role, isActive, createdAt, updatedAt)
     VALUES (@id, @email, @name, @passwordHash, @role, @isActive, @createdAt, @updatedAt)`,
  )
  const users = [
    { id: 'u-admin', email: 'admin@fulala.cz', name: 'Admin', role: 'owner', password: 'admin123' },
    { id: 'u-owner', email: 'owner@fulala.local', name: 'Owner', role: 'owner', password: 'fulala123' },
    { id: 'u-mgr', email: 'mgr@fulala.local', name: 'Manager', role: 'manager', password: 'fulala123' },
    { id: 'u-waiter', email: 'waiter@fulala.local', name: 'Waiter', role: 'waiter', password: 'fulala123' },
    { id: 'u-kitchen', email: 'kitchen@fulala.local', name: 'Kitchen', role: 'kitchen', password: 'fulala123' },
  ]
  for (const u of users) userStmt.run({ id: u.id, email: u.email, name: u.name, passwordHash: hashPassword(u.password), role: u.role, isActive: 1, createdAt: now, updatedAt: now })

  // Insert categories
  const catStmt = db.prepare(
    'INSERT INTO categories (id, name, displayName, displayNameLocal, subtitle, sortOrder, isActive) VALUES (@id, @name, @displayName, @displayNameLocal, @subtitle, @sortOrder, @isActive)',
  )
  for (const c of categories) catStmt.run({ ...c, subtitle: c.subtitle ?? null })

  // Insert items
  const itemStmt = db.prepare(
    `INSERT INTO menu_items (id, name, description, price, categoryId, isAvailable, sortOrder, signatureEmoji, nameLocal, nameChinese, nameGerman, isFeatured, dietaryTags, imageUrl, optionGroups, allergens, isSweet, isGlutenFree, quantity, createdAt, updatedAt)
     VALUES (@id, @name, @description, @price, @categoryId, @isAvailable, @sortOrder, @signatureEmoji, @nameLocal, @nameChinese, @nameGerman, @isFeatured, @dietaryTags, @imageUrl, @optionGroups, @allergens, @isSweet, @isGlutenFree, @quantity, @createdAt, @updatedAt)`,
  )
  for (const it of items) itemStmt.run({ ...it, nameChinese: it.nameChinese ?? null, nameGerman: it.nameGerman ?? null, dietaryTags: it.dietaryTags ?? null, optionGroups: it.optionGroups ?? null, allergens: it.allergens ?? null, isSweet: it.isSweet ?? 0, isGlutenFree: it.isGlutenFree ?? 0, quantity: it.quantity ?? null, createdAt: now, updatedAt: now } as unknown as Record<string, SQLInputValue>)

  // --- gallery seed (featured items from live menu) -------------------------
  const galleryImages = [
    { id: 'g-1', title: 'Shrimp Har Gow', category: 'food', url: IMG['kg225xv0rvfxrsqy67hq2h2nr588vekg'], sortOrder: 1 },
    { id: 'g-2', title: 'Pork & Cabbage Dumplings', category: 'food', url: IMG['kg28mw3jh58twq18r6kfn2dgk988tads'], sortOrder: 2 },
    { id: 'g-3', title: 'Beef & Onion Dumplings', category: 'food', url: IMG['kg2d29y0t9n3epmvh6572n4jxn88vx4z'], sortOrder: 3 },
    { id: 'g-4', title: 'Chicken Dumplings', category: 'food', url: IMG['kg2fz83g24dm7wnf9j2k6f4k4n88v54j'], sortOrder: 4 },
    { id: 'g-5', title: 'Beef Brisket Noodles', category: 'food', url: IMG['kg26r4yy41ptmx2vs6x6c85gm589aghw'], sortOrder: 5 },
    { id: 'g-6', title: 'Wangza Noodles', category: 'food', url: IMG['kg21fbb5rczayqdx8ppwptm7m988kf6j'], sortOrder: 6 },
    { id: 'g-7', title: 'Minced Pork Noodles', category: 'food', url: IMG['kg20fmzsn9fhmd6a94bhz2m2bn88tpcy'], sortOrder: 7 },
    { id: 'g-8', title: 'Chicken Pepper Noodles', category: 'food', url: IMG['kg252k00kxf58182kftdf2qa5d88txxh'], sortOrder: 8 },
    { id: 'g-9', title: 'Eggplant Noodles', category: 'food', url: IMG['kg2adn79299anmphffbqcjcndx88v9gv'], sortOrder: 9 },
    { id: 'g-10', title: 'Herbal Tea', category: 'drinks', url: IMG['kg27k88zjhchq3tx1f0f5p03jd89bq8q'], sortOrder: 10 },
    { id: 'g-11', title: 'House Lemonade', category: 'drinks', url: IMG['kg2cz9049qg6d59f2p1asvhazh89baqs'], sortOrder: 11 },
    { id: 'g-12', title: 'Coffee', category: 'drinks', url: IMG['kg239v8qfvbzrzrf7ketbwwczd89bn2a'], sortOrder: 12 },
    { id: 'g-13', title: 'Tsingtao Beer', category: 'drinks', url: IMG['kg293nzqq3hg9jb5235cm0n2nn89b9m6'], sortOrder: 13 },
    { id: 'g-14', title: 'Sweet Bao Custard', category: 'food', url: IMG['kg2b475791v8xt5n07n9qw02t188j7st'], sortOrder: 14 },
    { id: 'g-15', title: 'Cantonese Wontons', category: 'food', url: IMG['kg22wzmdwshp9kaxcnye5y0qmh88kzst'], sortOrder: 15 },
    { id: 'g-16', title: 'Golden Milk Bao', category: 'food', url: IMG['kg2bxn1y6nydynnyenem2cbyex88j9j0'], sortOrder: 16 },
  ]
  const galStmt = db.prepare(
    'INSERT INTO gallery_images (id, title, category, url, sortOrder, createdAt) VALUES (@id, @title, @category, @url, @sortOrder, @createdAt)',
  )
  for (const g of galleryImages) galStmt.run({ ...g, createdAt: now } as unknown as Record<string, SQLInputValue>)

  // --- TV screens seed -----------------------------------------------------
  const tvScreens = [
    { slug: 'tv-info', title: 'Welcome · FULALA', subtitle: 'Info board · always on', defaultCategory: null, isTvScreen: 1, archived: 0, season: 'evergreen' },
    { slug: 'tv-dumplings', title: 'Steamed Dumplings', subtitle: 'Předkrmy · Starters', defaultCategory: 'steamed-dumplings', isTvScreen: 1, archived: 0, season: 'evergreen' },
    { slug: 'tv-noodles', title: 'Noodle Soups', subtitle: 'Polévky s nudlemi', defaultCategory: 'noodle-soups', isTvScreen: 1, archived: 0, season: 'evergreen' },
    { slug: 'tv-drinks', title: 'Drinks', subtitle: 'Nápoje', defaultCategory: 'drinks', isTvScreen: 1, archived: 0, season: 'evergreen' },
    { slug: 'tv-baos', title: 'Baos & Extras', subtitle: 'Bao & přílohy', defaultCategory: 'baos-buns', isTvScreen: 1, archived: 0, season: 'evergreen' },
    { slug: 'tv-valentines', title: "Valentine's Special", subtitle: 'Den sv. Valentýna', defaultCategory: 'steamed-dumplings', isTvScreen: 1, archived: 0, season: 'valentines' },
  ]
  const tvStmt = db.prepare(
    'INSERT INTO tv_screens (slug, title, subtitle, defaultCategory, isTvScreen, archived, createdAt) VALUES (@slug, @title, @subtitle, @defaultCategory, @isTvScreen, @archived, @createdAt)',
  )
  for (const { season: _season, ...s } of tvScreens) tvStmt.run({ ...s, createdAt: now })

  // --- display sections seed (one menu-category section per screen) --------
  const dispStmt = db.prepare(
    'INSERT INTO display_sections (id, slug, sortOrder, config) VALUES (@id, @slug, @sortOrder, @config)',
  )
  for (const s of tvScreens) {
    dispStmt.run({ id: `${s.slug}-sec-1`, slug: s.slug, sortOrder: 1,
      config: JSON.stringify({ type: 'menu-category', title: s.title, category: s.defaultCategory }) })
  }

  // --- canvas docs seed (one published live canvas per screen) ------------
  const canvasStmt = db.prepare(
    'INSERT INTO canvas_docs (slug, doc, published, updatedAt) VALUES (@slug, @doc, @published, @updatedAt)',
  )
  canvasStmt.run({ slug: 'tv-noodles', doc: buildCanvas('tv-noodles', 'Noodle Soups — live canvas', 'noodle-soups'), published: 1, updatedAt: now })
  canvasStmt.run({ slug: 'tv-dumplings', doc: buildCanvas('tv-dumplings', 'Steamed Dumplings — live canvas', 'steamed-dumplings'), published: 1, updatedAt: now })
  canvasStmt.run({ slug: 'tv-info', doc: buildInfoCanvas('tv-info'), published: 1, updatedAt: now })
  canvasStmt.run({ slug: 'tv-valentines', doc: buildValentinesCanvas('tv-valentines'), published: 1, updatedAt: now })

  // --- floor plans + dining tables + QR codes seed -----------------------
  const floorStmt = db.prepare(
    'INSERT INTO floor_plans (id, name, level, sortOrder, isActive, createdAt) VALUES (@id, @name, @level, @sortOrder, @isActive, @createdAt)',
  )
  const floors = [
    { id: 'floor-main', name: 'Main Hall', level: '1', sortOrder: 1, isActive: 1 },
    { id: 'floor-patio', name: 'Patio', level: '1', sortOrder: 2, isActive: 1 },
  ]
  for (const f of floors) floorStmt.run({ ...f, createdAt: now })

  const tableStmt = db.prepare(
    `INSERT INTO dining_tables (id, floorId, label, seats, status, posX, posY, sortOrder, isActive, createdAt)
     VALUES (@id, @floorId, @label, @seats, @status, @posX, @posY, @sortOrder, @isActive, @createdAt)`,
  )
  const tables = [
    { id: 'table-1', floorId: 'floor-main', label: '1', seats: 2, posX: 1, posY: 1, sortOrder: 1 },
    { id: 'table-2', floorId: 'floor-main', label: '2', seats: 4, posX: 2, posY: 1, sortOrder: 2 },
    { id: 'table-3', floorId: 'floor-main', label: '3', seats: 4, posX: 3, posY: 1, sortOrder: 3 },
    { id: 'table-4', floorId: 'floor-patio', label: 'P1', seats: 6, posX: 1, posY: 2, sortOrder: 4 },
  ]
  for (const t of tables) tableStmt.run({ ...t, status: 'free', isActive: 1, createdAt: now })

  // Provision one active QR code per table (real token -> /t/<token>).
  const qrStmt = db.prepare(
    `INSERT INTO qr_codes (id, tableId, token, url, isActive, createdAt, rotatedAt)
     VALUES (@id, @tableId, @token, @url, @isActive, @createdAt, @rotatedAt)`,
  )
  let qrCount = 0
  for (const t of tables) {
    const token = crypto.randomUUID().replace(/-/g, '').slice(0, 24)
    qrStmt.run({ id: `qr-${t.id}`, tableId: t.id, token, url: `/t/${token}`, isActive: 1, createdAt: now, rotatedAt: null })
    qrCount++
  }

  // --- test orders (blackbox testing: kitchen board, dashboard stats) ----
  const orderStmt = db.prepare(
    `INSERT INTO orders (id, orderType, fulfilment, status, channel, tableToken, dayKey, dailyNumber, customerName, subtotal, tax, total, note, createdBy, createdAt, dueAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  const lineStmt = db.prepare(
    `INSERT INTO order_lines (id, orderId, menuItemId, name, unitPrice, quantity, options, note, sortOrder)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  // Look up real QR tokens per table so the area dashboard can link orders → tables → floors.
  const tokensByTable = db.prepare('SELECT tableId, token FROM qr_codes WHERE isActive = 1').all() as { tableId: string; token: string }[]
  const tokenFor = (tableId: string) => tokensByTable.find(r => r.tableId === tableId)?.token ?? null
  const testOrders = [
    { id: 'ord-1', type: 'dine_in', fulfilment: 'eat_in', status: 'confirmed', tableId: 'table-1', customer: 'Tereza N.', lines: [{ id: 'l-1a', itemId: 'item-1', name: 'Shrimp Har Gow Dumplings', price: 189, qty: 2 }, { id: 'l-1b', itemId: 'item-22', name: 'House-crafted cocktails', price: 89, qty: 1 }], note: 'Allergy: shellfish' },
    { id: 'ord-2', type: 'dine_in', fulfilment: 'eat_in', status: 'preparing', tableId: 'table-2', customer: 'Max M.', lines: [{ id: 'l-2a', itemId: 'item-7', name: 'Fresh Noodles with Braised Beef Brisket', price: 319, qty: 1 }, { id: 'l-2b', itemId: 'item-3', name: 'Beef & Onion Dumplings', price: 209, qty: 1 }] },
    { id: 'ord-3', type: 'dine_in', fulfilment: 'eat_in', status: 'ready', tableId: 'table-3', customer: 'Anna K.', lines: [{ id: 'l-3a', itemId: 'item-9', name: 'Fresh Noodles with Minced Pork', price: 289, qty: 2 }] },
    { id: 'ord-4', type: 'preorder', fulfilment: 'takeaway', status: 'pending', tableId: null, customer: 'Petr S.', lines: [{ id: 'l-4a', itemId: 'item-4', name: 'Chicken Chinese Dumplings', price: 199, qty: 1 }, { id: 'l-4b', itemId: 'item-24', name: 'Coffee', price: 65, qty: 2 }], note: 'Pickup at 12:30' },
    { id: 'ord-5', type: 'dine_in', fulfilment: 'eat_in', status: 'served', tableId: 'table-4', customer: 'Klára V.', lines: [{ id: 'l-5a', itemId: 'item-11', name: 'Diced Chicken with Red & Green Peppers Noodles', price: 279, qty: 1 }, { id: 'l-5b', itemId: 'item-20', name: 'Herbal Tea', price: 85, qty: 1 }] },
    { id: 'ord-6', type: 'dine_in', fulfilment: 'eat_in', status: 'collected', tableId: 'table-1', customer: 'Lukáš P.', lines: [{ id: 'l-6a', itemId: 'item-8', name: 'Chongqing Wanza Noodles', price: 309, qty: 1 }, { id: 'l-6b', itemId: 'item-21', name: 'Soft Drink', price: 69, qty: 2 }] },
    { id: 'ord-7', type: 'dine_in', fulfilment: 'eat_in', status: 'served', tableId: 'table-2', customer: 'Martina K.', lines: [{ id: 'l-7a', itemId: 'item-2', name: 'Chinese Cabbage Pork Dumplings', price: 179, qty: 2 }, { id: 'l-7b', itemId: 'item-25', name: 'Golden Milk', price: 89, qty: 1 }] },
  ]
  testOrders.forEach((o, idx) => {
    const subtotal = o.lines.reduce((s, l) => s + l.price * l.qty, 0)
    const tax = Math.round(subtotal * 0.15)
    const total = subtotal + tax
    const created = now - Math.floor(Math.random() * 3600000)
    const tableToken = o.tableId ? tokenFor(o.tableId) : null
    const dayKey = new Date(created).toISOString().slice(0, 10)
    const dailyNum = idx + 1
    orderStmt.run(o.id, o.type, o.fulfilment, o.status, 'main', tableToken, dayKey, dailyNum, o.customer, subtotal, tax, total, o.note ?? null, 'waiter', created, created + 1800000)
    o.lines.forEach((l, i) => lineStmt.run(l.id, o.id, l.itemId, l.name, l.price, l.qty, '[]', null, i))
  })

  console.log(`✓ Seeded ${users.length} users, ${categories.length} categories, ${items.length} items, ${galleryImages.length} gallery images, ${tvScreens.length} TV screens, ${tables.length} tables, ${qrCount} QR codes, ${testOrders.length} test orders`)

  // --- test reservations (blackbox: reservations page) ----------------------
  const resStmt = db.prepare(
    `INSERT INTO reservations (id, reservationType, guestName, phone, email, partySize, date, timeSlot, endTime, eventType, specialRequests, status, tableId, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  const today: string = new Date().toISOString().split('T')[0]!
  const tomorrow: string = new Date(Date.now() + 86400000).toISOString().split('T')[0]!
  const testReservations = [
    { id: 'res-1', guest: 'Familie Müller', phone: '+420 777 111 222', email: 'mueller@example.de', size: 4, date: today, slot: '12:00', status: 'confirmed', tableId: 'table-2' },
    { id: 'res-2', guest: 'Tereza Nováková', phone: '+420 777 333 444', email: 'tereza@cz.eu', size: 2, date: today, slot: '13:00', status: 'pending', tableId: null },
    { id: 'res-3', guest: 'John Smith', phone: '+420 777 555 666', email: 'john@uk.co', size: 6, date: tomorrow, slot: '19:00', status: 'confirmed', tableId: 'table-4' },
  ]
  for (const r of testReservations) {
    resStmt.run(r.id, 'table', r.guest, r.phone, r.email, r.size, r.date, r.slot, null, null, null, r.status, r.tableId, now, now)
  }
}

// ---------------------------------------------------------------------------
// ensureDefaultStore — keep seed self-contained (the canonical one lives in
// db.ts; this is a thin guard so the seed can run standalone).
// ---------------------------------------------------------------------------
function ensureDefaultStore(): void {
  const db = getDb()
  const existing = db.prepare('SELECT id FROM stores WHERE slug = ?').get('fulala-main')
  if (!existing) {
    db.prepare(`INSERT INTO stores (id, name, slug, timezone, currency, isActive, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)`).run('store-main', 'Fulala Main', 'fulala-main', 'Europe/Prague', 'CZK', Date.now(), Date.now())
  }
}

// CLI entry point — runs when executed directly (npm run seed).
if (import.meta.url === `file://${process.argv[1]}`) {
  seedCoreData()
  closeDb()
}
