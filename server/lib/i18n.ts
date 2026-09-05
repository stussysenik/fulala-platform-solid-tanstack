// ============================================================================
// UI-chrome i18n — server-side dictionary for SSR-less email/receipt strings
// and a shared shape the client consumes. Menu content lives in the DB
// (nameLocal / nameChinese / nameGerman); this is only interface chrome.
// ============================================================================

import type { Locale } from './types.js'

export const LOCALES: Locale[] = ['en', 'cs', 'zh', 'de']
export const DEFAULT_LOCALE: Locale = 'en'

export interface Messages {
  'nav.home': string
  'nav.menu': string
  'nav.story': string
  'nav.contact': string
  'nav.gallery': string
  'nav.reservations': string
  'nav.login': string
  'nav.logout': string
  'nav.account': string
  'nav.admin': string

  'cta.order': string
  'cta.reserve': string
  'cta.addToOrder': string

  'cart.title': string
  'cart.empty': string
  'cart.checkout': string
  'cart.total': string
  'cart.subtotal': string
  'cart.tax': string
  'cart.remove': string

  'menu.search': string
  'menu.all': string
  'menu.dietary': string
  'menu.allergens': string

  'order.status': string
  'order.placed': string
  'order.confirm': string
  'order.cancel': string
  'order.number': string

  'auth.email': string
  'auth.password': string
  'auth.name': string
  'auth.signIn': string
  'auth.signUp': string
  'auth.needAccount': string
  'auth.haveAccount': string

  'admin.board': string
  'admin.orders': string
  'admin.menu': string
  'admin.reservations': string
  'admin.tables': string
  'admin.gallery': string
  'admin.analytics': string
  'admin.events': string
  'admin.settings': string

  'common.loading': string
  'common.error': string
  'common.save': string
  'common.delete': string
  'common.edit': string
  'common.cancel': string
  'common.back': string
  'common.next': string
  'common.search': string
  'common.close': string
}

const en: Messages = {
  'nav.home': 'Home',
  'nav.menu': 'Menu',
  'nav.story': 'Our Story',
  'nav.contact': 'Contact',
  'nav.gallery': 'Gallery',
  'nav.reservations': 'Reservations',
  'nav.login': 'Sign in',
  'nav.logout': 'Sign out',
  'nav.account': 'Account',
  'nav.admin': 'Admin',

  'cta.order': 'Order Now',
  'cta.reserve': 'Reserve a Table',
  'cta.addToOrder': 'Add to Order',

  'cart.title': 'Your Order',
  'cart.empty': 'Your order is empty',
  'cart.checkout': 'Checkout',
  'cart.total': 'Total',
  'cart.subtotal': 'Subtotal',
  'cart.tax': 'Tax',
  'cart.remove': 'Remove',

  'menu.search': 'Search the menu…',
  'menu.all': 'All',
  'menu.dietary': 'Dietary',
  'menu.allergens': 'Allergens',

  'order.status': 'Status',
  'order.placed': 'Order placed',
  'order.confirm': 'Confirm',
  'order.cancel': 'Cancel',
  'order.number': 'Order #',

  'auth.email': 'Email',
  'auth.password': 'Password',
  'auth.name': 'Name',
  'auth.signIn': 'Sign In',
  'auth.signUp': 'Sign Up',
  'auth.needAccount': 'Need an account? Sign up',
  'auth.haveAccount': 'Have an account? Sign in',

  'admin.board': 'Kitchen Board',
  'admin.orders': 'Orders',
  'admin.menu': 'Menu',
  'admin.reservations': 'Reservations',
  'admin.tables': 'Tables & QR',
  'admin.gallery': 'Gallery',
  'admin.analytics': 'Analytics',
  'admin.events': 'Events',
  'admin.settings': 'Settings',

  'common.loading': 'Loading…',
  'common.error': 'Something went wrong',
  'common.save': 'Save',
  'common.delete': 'Delete',
  'common.edit': 'Edit',
  'common.cancel': 'Cancel',
  'common.back': 'Back',
  'common.next': 'Next',
  'common.search': 'Search',
  'common.close': 'Close',
}

const cs: Messages = {
  'nav.home': 'Domů',
  'nav.menu': 'Menu',
  'nav.story': 'Náš příběh',
  'nav.contact': 'Kontakt',
  'nav.gallery': 'Galerie',
  'nav.reservations': 'Rezervace',
  'nav.login': 'Přihlásit',
  'nav.logout': 'Odhlásit',
  'nav.account': 'Účet',
  'nav.admin': 'Správa',

  'cta.order': 'Objednat',
  'cta.reserve': 'Rezervovat stůl',
  'cta.addToOrder': 'Přidat',

  'cart.title': 'Vaše objednávka',
  'cart.empty': 'Objednávka je prázdná',
  'cart.checkout': 'K pokladně',
  'cart.total': 'Celkem',
  'cart.subtotal': 'Mezisoučet',
  'cart.tax': 'DPH',
  'cart.remove': 'Odebrat',

  'menu.search': 'Hledat v menu…',
  'menu.all': 'Vše',
  'menu.dietary': 'Stravovací',
  'menu.allergens': 'Alergeny',

  'order.status': 'Stav',
  'order.placed': 'Objednáno',
  'order.confirm': 'Potvrdit',
  'order.cancel': 'Zrušit',
  'order.number': 'Objednávka #',

  'auth.email': 'E-mail',
  'auth.password': 'Heslo',
  'auth.name': 'Jméno',
  'auth.signIn': 'Přihlásit se',
  'auth.signUp': 'Registrovat se',
  'auth.needAccount': 'Nemáte účet? Zaregistrujte se',
  'auth.haveAccount': 'Máte účet? Přihlaste se',

  'admin.board': 'Kuchyně',
  'admin.orders': 'Objednávky',
  'admin.menu': 'Menu',
  'admin.reservations': 'Rezervace',
  'admin.tables': 'Stoly a QR',
  'admin.gallery': 'Galerie',
  'admin.analytics': 'Analytika',
  'admin.events': 'Akce',
  'admin.settings': 'Nastavení',

  'common.loading': 'Načítání…',
  'common.error': 'Něco se pokazilo',
  'common.save': 'Uložit',
  'common.delete': 'Smazat',
  'common.edit': 'Upravit',
  'common.cancel': 'Zrušit',
  'common.back': 'Zpět',
  'common.next': 'Dále',
  'common.search': 'Hledat',
  'common.close': 'Zavřít',
}

const zh: Messages = {
  'nav.home': '首页',
  'nav.menu': '菜单',
  'nav.story': '我们的故事',
  'nav.contact': '联系',
  'nav.gallery': '画廊',
  'nav.reservations': '预订',
  'nav.login': '登录',
  'nav.logout': '退出',
  'nav.account': '账户',
  'nav.admin': '管理',

  'cta.order': '立即点餐',
  'cta.reserve': '预订座位',
  'cta.addToOrder': '加入订单',

  'cart.title': '您的订单',
  'cart.empty': '订单为空',
  'cart.checkout': '结账',
  'cart.total': '总计',
  'cart.subtotal': '小计',
  'cart.tax': '税费',
  'cart.remove': '移除',

  'menu.search': '搜索菜单…',
  'menu.all': '全部',
  'menu.dietary': '饮食',
  'menu.allergens': '过敏原',

  'order.status': '状态',
  'order.placed': '已下单',
  'order.confirm': '确认',
  'order.cancel': '取消',
  'order.number': '订单 #',

  'auth.email': '邮箱',
  'auth.password': '密码',
  'auth.name': '姓名',
  'auth.signIn': '登录',
  'auth.signUp': '注册',
  'auth.needAccount': '没有账户？注册',
  'auth.haveAccount': '已有账户？登录',

  'admin.board': '厨房看板',
  'admin.orders': '订单',
  'admin.menu': '菜单',
  'admin.reservations': '预订',
  'admin.tables': '桌台与二维码',
  'admin.gallery': '画廊',
  'admin.analytics': '分析',
  'admin.events': '活动',
  'admin.settings': '设置',

  'common.loading': '加载中…',
  'common.error': '出错了',
  'common.save': '保存',
  'common.delete': '删除',
  'common.edit': '编辑',
  'common.cancel': '取消',
  'common.back': '返回',
  'common.next': '下一步',
  'common.search': '搜索',
  'common.close': '关闭',
}

const de: Messages = {
  'nav.home': 'Start',
  'nav.menu': 'Speisekarte',
  'nav.story': 'Unsere Geschichte',
  'nav.contact': 'Kontakt',
  'nav.gallery': 'Galerie',
  'nav.reservations': 'Reservierungen',
  'nav.login': 'Anmelden',
  'nav.logout': 'Abmelden',
  'nav.account': 'Konto',
  'nav.admin': 'Verwaltung',

  'cta.order': 'Jetzt bestellen',
  'cta.reserve': 'Tisch reservieren',
  'cta.addToOrder': 'Hinzufügen',

  'cart.title': 'Ihre Bestellung',
  'cart.empty': 'Ihre Bestellung ist leer',
  'cart.checkout': 'Zur Kasse',
  'cart.total': 'Gesamt',
  'cart.subtotal': 'Zwischensumme',
  'cart.tax': 'Steuer',
  'cart.remove': 'Entfernen',

  'menu.search': 'Speisekarte durchsuchen…',
  'menu.all': 'Alle',
  'menu.dietary': 'Diät',
  'menu.allergens': 'Allergene',

  'order.status': 'Status',
  'order.placed': 'Bestellt',
  'order.confirm': 'Bestätigen',
  'order.cancel': 'Stornieren',
  'order.number': 'Bestellung #',

  'auth.email': 'E-Mail',
  'auth.password': 'Passwort',
  'auth.name': 'Name',
  'auth.signIn': 'Anmelden',
  'auth.signUp': 'Registrieren',
  'auth.needAccount': 'Noch kein Konto? Registrieren',
  'auth.haveAccount': 'Schon ein Konto? Anmelden',

  'admin.board': 'Küche',
  'admin.orders': 'Bestellungen',
  'admin.menu': 'Speisekarte',
  'admin.reservations': 'Reservierungen',
  'admin.tables': 'Tische & QR',
  'admin.gallery': 'Galerie',
  'admin.analytics': 'Auswertung',
  'admin.events': 'Veranstaltungen',
  'admin.settings': 'Einstellungen',

  'common.loading': 'Lädt…',
  'common.error': 'Etwas ist schiefgelaufen',
  'common.save': 'Speichern',
  'common.delete': 'Löschen',
  'common.edit': 'Bearbeiten',
  'common.cancel': 'Abbrechen',
  'common.back': 'Zurück',
  'common.next': 'Weiter',
  'common.search': 'Suchen',
  'common.close': 'Schließen',
}

const MESSAGES: Record<Locale, Messages> = { en, cs, zh, de }

export function getMessages(locale: Locale): Messages {
  return MESSAGES[locale] ?? en
}

export function t(locale: Locale, key: keyof Messages): string {
  return (MESSAGES[locale] ?? en)[key] ?? en[key] ?? key
}
