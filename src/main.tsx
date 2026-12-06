import React from 'react'
import { createRoot } from 'react-dom/client'
import './style.css'

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error) => console.error('PWAの設定を読み込めませんでした', error))
  })
}

type Color = { id: string; name: string; value: string }
type Yarn = { id: string; manufacturer: string; productName: string; colorNumber: string; colorName: string; colorValue: string; stock: number; note: string }
type SavedPalette = { id: string; name: string; colors: Color[]; memo: string; updatedAt: string }
type SavedDesign = { id: string; name: string; item: 'bag' | 'sweater' | 'hat' | 'scarf'; pattern: 'stripes' | 'blocks' | 'checks' | 'gradient' | 'free'; repeat: number; colors: Color[]; status?: 'draft' | 'in-progress' | 'complete'; updatedAt: string }
type PatternCell = string | null | 'removed'
type SavedPattern = { id: string; name: string; rows: number; columns: number; cells: PatternCell[]; colors: Color[]; status?: 'draft' | 'in-progress' | 'complete'; updatedAt: string }
type SavedPhoto = { id: string; name: string; dataUrl: string; createdAt: string; memo?: string; workDate?: string }
type LibraryTheme = 'gallery' | 'aquarium' | 'museum' | 'natural-history' | 'forest' | 'sea' | 'mountain' | 'temple' | 'pyramid' | 'flower-field' | 'waterfall' | 'aurora' | 'castle' | 'library' | 'cathedral' | 'crystal-palace' | 'sky-garden' | 'fairy-forest' | 'moon' | 'underwater-city' | 'space' | 'cafe' | 'tiny-house' | 'antique-shop' | 'greenhouse' | 'flower-shop' | 'yokai-night' | 'yokai-forest' | 'yokai-museum' | 'specialz' | 'greatest-unknown' | 'aizo' | 'ceremony' | 'colorful-dot-garden' | 'handdrawn-forest'
type GridSnapshot = { rows: number; columns: number; cells: PatternCell[] }
type Mode = 'palette' | 'wheel' | 'families'
type InspirationPalette = { id: string; name: string; theme: string; mood: string; pattern: string; colors: string[]; note: string }
const STORAGE_KEY = 'knit-design-studio-color-studio-v1'
const DATABASE_NAME = 'knit-design-studio-local'
const DATABASE_STORE = 'app-state'
const DATABASE_RECORD = 'workspace'
type AppData = { selected: Color[]; maxColors: number; candidate: Color | null; yarns: Yarn[]; palettes: SavedPalette[]; designs: SavedDesign[]; patterns: SavedPattern[]; photos?: SavedPhoto[]; libraryTheme?: LibraryTheme }
type BackupFile = { format: 'knit-design-studio-backup'; version: 1 | 2 | 3 | 4; exportedAt: string; data: AppData }

function isColor(value: unknown): value is Color {
  if (!value || typeof value !== 'object') return false
  const color = value as Partial<Color>
  return typeof color.id === 'string' && color.id.length <= 200 && typeof color.name === 'string' && color.name.length <= 200 && typeof color.value === 'string' && color.value.length <= 100
}

function parseBackup(value: unknown): AppData {
  if (!value || typeof value !== 'object') throw new Error('バックアップの形式を確認できません。')
  const backup = value as Partial<BackupFile>
  const data = backup.format === 'knit-design-studio-backup' && (backup.version === 1 || backup.version === 2 || backup.version === 3 || backup.version === 4) ? backup.data : null
  if (!data || !Array.isArray(data.selected) || !data.selected.every(isColor) || ![2, 3, 4, 5].includes(data.maxColors) || data.selected.length > data.maxColors || (data.candidate !== null && !isColor(data.candidate)) || !Array.isArray(data.yarns)) {
    throw new Error('このファイルは読み込めないか、データが壊れています。')
  }
  const validYarns = data.yarns.every((item) => item && typeof item.id === 'string' && typeof item.productName === 'string' && typeof item.manufacturer === 'string' && typeof item.colorNumber === 'string' && typeof item.colorName === 'string' && typeof item.colorValue === 'string' && Number.isFinite(item.stock) && typeof item.note === 'string')
  if (!validYarns) throw new Error('毛糸データの形式を確認できません。')
  const palettes = Array.isArray(data.palettes) ? data.palettes : []
  const validPalettes = palettes.every((palette) => palette && typeof palette.id === 'string' && typeof palette.name === 'string' && typeof palette.memo === 'string' && typeof palette.updatedAt === 'string' && Array.isArray(palette.colors) && palette.colors.length > 0 && palette.colors.length <= 5 && palette.colors.every(isColor))
  if (!validPalettes) throw new Error('保存した配色データの形式を確認できません。')
  const designs = Array.isArray(data.designs) ? data.designs : []
  const validDesigns = designs.every((design) => design && typeof design.id === 'string' && typeof design.name === 'string' && ['bag', 'sweater', 'hat', 'scarf'].includes(design.item) && ['stripes', 'blocks', 'checks', 'gradient', 'free'].includes(design.pattern) && Number.isInteger(design.repeat) && design.repeat >= 2 && design.repeat <= 12 && Array.isArray(design.colors) && design.colors.length > 0 && design.colors.length <= 5 && design.colors.every(isColor) && typeof design.updatedAt === 'string')
  if (!validDesigns) throw new Error('保存したデザインデータの形式を確認できません。')
  const patterns = Array.isArray(data.patterns) ? data.patterns : []
  const validPatterns = patterns.every((pattern) => pattern && typeof pattern.id === 'string' && typeof pattern.name === 'string' && Number.isInteger(pattern.rows) && pattern.rows >= 1 && pattern.rows <= 100 && Number.isInteger(pattern.columns) && pattern.columns >= 1 && pattern.columns <= 100 && Array.isArray(pattern.cells) && pattern.cells.length === pattern.rows * pattern.columns && pattern.cells.every((cell) => cell === null || cell === 'removed' || (typeof cell === 'string' && cell.length <= 100)) && Array.isArray(pattern.colors) && pattern.colors.every(isColor) && typeof pattern.updatedAt === 'string')
  if (!validPatterns) throw new Error('保存した編み図データの形式を確認できません。')
  return { ...data, palettes, designs, patterns }
}

function openLocalDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(DATABASE_STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('端末内データベースを開けませんでした'))
  })
}

async function readLocalData(): Promise<AppData | null> {
  const database = await openLocalDatabase()
  return new Promise((resolve, reject) => {
    const request = database.transaction(DATABASE_STORE, 'readonly').objectStore(DATABASE_STORE).get(DATABASE_RECORD)
    request.onsuccess = () => { database.close(); resolve((request.result as AppData | undefined) ?? null) }
    request.onerror = () => { database.close(); reject(request.error ?? new Error('端末内データを読み込めませんでした')) }
  })
}

async function writeLocalData(data: AppData): Promise<void> {
  const database = await openLocalDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(DATABASE_STORE, 'readwrite')
    transaction.objectStore(DATABASE_STORE).put(data, DATABASE_RECORD)
    transaction.oncomplete = () => { database.close(); resolve() }
    transaction.onerror = () => { database.close(); reject(transaction.error ?? new Error('端末内データを保存できませんでした')) }
    transaction.onabort = () => { database.close(); reject(transaction.error ?? new Error('端末内データの保存が中断されました')) }
  })
}

const sections = [
  { label: 'Color Studio', ja: '色を選ぶ', icon: '◉' },
  { label: 'Design Studio', ja: '作品をデザイン', icon: '⌁' },
  { label: 'Pattern Editor', ja: '編み図をつくる', icon: '▦' },
  { label: 'My Library', ja: 'マイライブラリ', icon: '▤' },
]

const neutralColors: Color[] = [
  { id: 'neutral-white', name: 'ホワイト', value: '#fffdf9' },
  { id: 'neutral-light-gray', name: 'ライトグレー', value: '#d8d6d1' },
  { id: 'neutral-gray', name: 'グレー', value: '#9d9b96' },
  { id: 'neutral-charcoal', name: 'チャコール', value: '#555653' },
  { id: 'neutral-black', name: 'ブラック', value: '#252725' },
]

function createPalette(): Color[] {
  return Array.from({ length: 7 }, (_, row) => Array.from({ length: 19 }, (_, col) => {
    const hue = (col * 18 + row * 4) % 360
    const lightness = 34 + row * 7
    const saturation = 58 + (col % 3) * 8
    return {
      id: `palette-${row}-${col}`,
      name: `${hueName(hue)}・明るさ${lightness}%`,
      value: `hsl(${hue} ${saturation}% ${lightness}%)`,
    }
  })).flat()
}

function hueName(hue: number): string {
  if (hue < 10 || hue >= 350) return '赤'
  if (hue < 25) return '赤橙'
  if (hue < 42) return 'オレンジ'
  if (hue < 62) return '黄橙'
  if (hue < 78) return '黄色'
  if (hue < 100) return '黄緑'
  if (hue < 145) return '緑'
  if (hue < 175) return '青緑'
  if (hue < 195) return 'ターコイズ'
  if (hue < 220) return '水色'
  if (hue < 250) return '青'
  if (hue < 275) return '青紫'
  if (hue < 295) return '紫'
  if (hue < 320) return 'マゼンタ'
  if (hue < 340) return '赤紫'
  return 'ピンク'
}

function colorFromHue(hue: number, saturation: number, lightness: number): Color {
  const safeHue = (hue + 360) % 360
  return {
    id: `wheel-${safeHue}-${saturation}-${lightness}`,
    name: `${hueName(safeHue)}・鮮やかさ${saturation}%・明るさ${lightness}%`,
    value: `hsl(${safeHue} ${saturation}% ${lightness}%)`,
  }
}

async function extractPhotoColors(file: File): Promise<Color[]> {
  if (!file.type.startsWith('image/')) throw new Error('画像ファイルを選んでください。')
  if (file.size > 20 * 1024 * 1024) throw new Error('画像が大きすぎます（上限20MB）。')
  const bitmap = await createImageBitmap(file)
  try {
    const scale = Math.min(1, 180 / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('画像を読み取れませんでした。別の画像をお試しください。')
    context.drawImage(bitmap, 0, 0, width, height)
    const pixels = context.getImageData(0, 0, width, height).data
    const buckets = new Map<number, { count: number; red: number; green: number; blue: number }>()
    for (let index = 0; index < pixels.length; index += 16) {
      const alpha = pixels[index + 3]
      if (alpha < 128) continue
      const red = pixels[index]
      const green = pixels[index + 1]
      const blue = pixels[index + 2]
      const key = ((red >> 5) << 6) | ((green >> 5) << 3) | (blue >> 5)
      const bucket = buckets.get(key) ?? { count: 0, red: 0, green: 0, blue: 0 }
      bucket.count += 1
      bucket.red += red
      bucket.green += green
      bucket.blue += blue
      buckets.set(key, bucket)
    }
    const ranked = [...buckets.entries()].sort((a, b) => b[1].count - a[1].count).slice(0, 8)
    if (!ranked.length) throw new Error('画像から色を見つけられませんでした。')
    return ranked.map(([key, bucket], index) => {
      const red = Math.round(bucket.red / bucket.count)
      const green = Math.round(bucket.green / bucket.count)
      const blue = Math.round(bucket.blue / bucket.count)
      const max = Math.max(red, green, blue) / 255
      const min = Math.min(red, green, blue) / 255
      const delta = max - min
      let hue = 0
      if (delta) {
        if (max === red / 255) hue = 60 * (((green - blue) / 255 / delta) % 6)
        else if (max === green / 255) hue = 60 * ((blue - red) / 255 / delta + 2)
        else hue = 60 * ((red - green) / 255 / delta + 4)
      }
      if (hue < 0) hue += 360
      const hex = `#${[red, green, blue].map((channel) => channel.toString(16).padStart(2, '0')).join('')}`
      return { id: `photo-${Date.now()}-${key}-${index}`, name: `写真の色 ${index + 1}・${hueName(hue)}`, value: hex }
    })
  } finally {
    bitmap.close()
  }
}

function hexToRgb(hex: string): [number, number, number] | null {
  const value = hex.replace('#', '')
  if (!/^[\da-f]{6}$/i.test(value)) return null
  return [0, 2, 4].map((index) => Number.parseInt(value.slice(index, index + 2), 16)) as [number, number, number]
}

function colorMatches(color: Color, query: string): boolean {
  const normalized = query.trim().toLocaleLowerCase()
  if (!normalized) return false
  if (color.name.toLocaleLowerCase().includes(normalized)) return true
  const rgb = hexToRgb(color.value)
  const hue = color.value.match(/hsl\((\d+)\s+(\d+)%\s+(\d+)%\)/)
  if (!rgb && hue) {
    const h = Number(hue[1])
    const s = Number(hue[2])
    const l = Number(hue[3])
    const name = hueName(h)
    const tone = l < 38 ? '濃い深い' : l < 56 ? '落ち着いた' : '明るい淡い'
    const chroma = s < 50 ? 'くすんだ' : s > 76 ? '鮮やかな' : ''
    return `${tone}${chroma}${name}`.includes(normalized) || `${chroma}${tone}${name}`.includes(normalized)
  }
  if (!rgb) return false
  const [r, g, b] = rgb
  const neutralName = color.name
  return normalized === neutralName.toLocaleLowerCase() || (normalized.includes('白') && r > 245 && g > 245 && b > 245) || (normalized.includes('黒') && r < 50 && g < 50 && b < 50) || (normalized.includes('グレー') && Math.max(r, g, b) - Math.min(r, g, b) < 12)
}

const colorFamilies: { name: string; hue: number; colors: number[] }[] = [
  { name: 'Red', hue: 4, colors: [28, 38, 48, 58, 68, 78, 88] },
  { name: 'Pink', hue: 338, colors: [34, 42, 50, 58, 66, 74, 82] },
  { name: 'Orange', hue: 27, colors: [32, 40, 48, 56, 64, 72, 80] },
  { name: 'Yellow', hue: 51, colors: [34, 42, 50, 58, 66, 74, 82] },
  { name: 'Green', hue: 132, colors: [28, 36, 44, 52, 60, 68, 76] },
  { name: 'Blue', hue: 218, colors: [30, 38, 46, 54, 62, 70, 78] },
  { name: 'Purple', hue: 278, colors: [28, 36, 44, 52, 60, 68, 76] },
  { name: 'Brown', hue: 28, colors: [24, 30, 36, 42, 48, 54, 60] },
]

const inspirationPalettes: InspirationPalette[] = [
  { id: 'deep-ocean', name: '深海のきらめき', theme: 'Ocean', mood: '落ち着いた', pattern: '類似色', colors: ['#123C52', '#167C80', '#55A6A0', '#E1B66B'], note: '深い海の青緑に、砂浜のような金色をひとさじ。' },
  { id: 'tropical-beach', name: 'トロピカルビーチ', theme: 'Ocean', mood: 'ポップ', pattern: '補色', colors: ['#087F8C', '#F2C14E', '#F78154', '#F4E9CD'], note: '海のターコイズと、陽射しのオレンジを合わせて。' },
  { id: 'coastal-breeze', name: '海辺のそよ風', theme: 'Ocean', mood: '優しい', pattern: '類似色', colors: ['#D9E8E2', '#86AFA6', '#547F85', '#E6CFA8'], note: '潮風の淡い色と、流木のあたたかさ。' },
  { id: 'autumn-leaves', name: '秋の木の実', theme: 'Autumn', mood: 'ナチュラル', pattern: '3色配色', colors: ['#9C4A32', '#D18A43', '#65734B', '#E3C89A'], note: '赤く色づく葉と、森の深い緑。' },
  { id: 'cafe-latte', name: 'カフェラテ', theme: 'Cafe', mood: '落ち着いた', pattern: '類似色', colors: ['#523F35', '#866B56', '#B99B79', '#E5D6C3'], note: '深煎りコーヒーからミルクまでのグラデーション。' },
  { id: 'forest-moss', name: '苔むす森', theme: 'Forest', mood: 'ナチュラル', pattern: '類似色', colors: ['#314A3D', '#58745A', '#9A9B65', '#C8AE7B'], note: '木陰の緑と、木漏れ日の落ち着いた配色。' },
  { id: 'spring-garden', name: '春の花園', theme: 'Spring', mood: 'かわいい', pattern: 'トライアド', colors: ['#DF8FA3', '#E9C85B', '#7FA88C', '#F6EBDD'], note: '花びらと若葉のやわらかな色を集めました。' },
  { id: 'summer-citrus', name: '夏のシトラス', theme: 'Summer', mood: 'ポップ', pattern: '補色', colors: ['#168C8C', '#F2CF55', '#F28F63', '#FFF1D3'], note: '涼やかな青緑に、柑橘の明るさを合わせて。' },
  { id: 'winter-night', name: '冬の夜空', theme: 'Winter', mood: '上品', pattern: '4色配色', colors: ['#26364E', '#7885A2', '#C9CCD3', '#A97964'], note: '夜空の紺色に、星明かりと温かな差し色。' },
  { id: 'sunset-glow', name: '夕焼けの余韻', theme: 'Sunset', mood: '大人っぽい', pattern: '類似色', colors: ['#723F51', '#B45C58', '#E08A62', '#E7BD86'], note: '日が沈む直前の深い赤から淡い橙へ。' },
  { id: 'vintage-rose', name: 'ヴィンテージローズ', theme: 'Vintage', mood: 'レトロ', pattern: '3色配色', colors: ['#9E6570', '#C99588', '#728078', '#E5D7C1'], note: '少しくすんだ薔薇色と、古い陶器のような緑。' },
  { id: 'nordic-calm', name: '北欧の静けさ', theme: 'Nordic', mood: '上品', pattern: '2色配色', colors: ['#334A50', '#C9B78F', '#F0EBDD', '#83948A'], note: '静かな青緑と生成りを中心にした配色。' },
  { id: 'flower-pop', name: '花束のポップ', theme: 'Flower', mood: '個性的', pattern: 'トライアド', colors: ['#C74375', '#F0B33E', '#4C8792', '#F5E6D4'], note: '花束から選んだ、明るく印象的な色。' },
]

function createFamilyColor(family: typeof colorFamilies[number], lightness: number, index: number): Color {
  const saturation = family.name === 'Brown' ? 42 : 62 + (index % 3) * 8
  return {
    id: `family-${family.name.toLowerCase()}-${index}`,
    name: `${family.name} ${index + 1}`,
    value: `hsl(${family.hue} ${saturation}% ${lightness}%)`,
  }
}

function createSimilarColors(color: Color, depth: number): Color[] {
  const match = color.value.match(/hsl\((\d+)\s+(\d+)%\s+(\d+)%\)/)
  const baseHue = match ? Number(match[1]) : 32
  const baseSat = match ? Number(match[2]) : 66
  const baseLight = match ? Number(match[3]) : 48
  const steps = [-22, -16, -11, -7, -4, -2, 0, 2, 4, 7, 11, 16, 22, -30, -26, 26, 30, 0, 0]
  return steps.map((step, index) => {
    const hue = (baseHue + step + 360) % 360
    const row = Math.floor(index / 19)
    const variantLight = Math.max(22, Math.min(78, baseLight + (row - 3) * 3 + ((index % 5) - 2) * 1.5))
    const value = `hsl(${hue} ${Math.max(40, Math.min(92, baseSat + ((index % 3) - 1) * 8))}% ${variantLight}%)`
    return { id: `detail-${depth}-${color.id}-${index}`, name: `似た色 ${index + 1}`, value }
  })
}

function App() {
  const [active, setActive] = React.useState('Color Studio')
  const [backupOpen, setBackupOpen] = React.useState(false)
  const backupInputRef = React.useRef<HTMLInputElement>(null)
  const photoInputRef = React.useRef<HTMLInputElement>(null)
  const [yarnLibraryOpen, setYarnLibraryOpen] = React.useState(false)
  const [yarns, setYarns] = React.useState<Yarn[]>([])
  const [savedPalettes, setSavedPalettes] = React.useState<SavedPalette[]>([])
  const [savedDesigns, setSavedDesigns] = React.useState<SavedDesign[]>([])
  const [savedPatterns, setSavedPatterns] = React.useState<SavedPattern[]>([])
  const [savedPhotos, setSavedPhotos] = React.useState<SavedPhoto[]>([])
  const [patternStatus, setPatternStatus] = React.useState<SavedPattern['status']>('draft')
  const [libraryTheme, setLibraryTheme] = React.useState<LibraryTheme>('gallery')
  const libraryPhotoInputRef = React.useRef<HTMLInputElement>(null)
  const [patternRows, setPatternRows] = React.useState(20)
  const [patternColumns, setPatternColumns] = React.useState(20)
  const [patternCells, setPatternCells] = React.useState<PatternCell[]>(() => Array(400).fill(null))
  const [patternName, setPatternName] = React.useState('')
  const [patternTool, setPatternTool] = React.useState<'paint' | 'erase' | 'restore' | 'select'>('paint')
  const [patternContinuous, setPatternContinuous] = React.useState(false)
  const [patternColor, setPatternColor] = React.useState<string | null>(null)
  const [patternSelection, setPatternSelection] = React.useState<number[]>([])
  const [patternSelectRow, setPatternSelectRow] = React.useState(1)
  const [patternSelectColumn, setPatternSelectColumn] = React.useState(1)
  const [rangeStartRow, setRangeStartRow] = React.useState(1)
  const [rangeStartColumn, setRangeStartColumn] = React.useState(1)
  const [rangeRows, setRangeRows] = React.useState(5)
  const [rangeColumns, setRangeColumns] = React.useState(5)
  const [patternUndo, setPatternUndo] = React.useState<GridSnapshot[]>([])
  const [patternRedo, setPatternRedo] = React.useState<GridSnapshot[]>([])
  const [editingPatternId, setEditingPatternId] = React.useState<string | null>(null)
  const patternStrokeRef = React.useRef(false)
  const [designItem, setDesignItem] = React.useState<SavedDesign['item']>('bag')
  const [designPattern, setDesignPattern] = React.useState<SavedDesign['pattern']>('stripes')
  const [designRepeat, setDesignRepeat] = React.useState(6)
  const [designName, setDesignName] = React.useState('')
  const [editingDesignId, setEditingDesignId] = React.useState<string | null>(null)
  const [designStatus, setDesignStatus] = React.useState<SavedDesign['status']>('draft')
  const [paletteDraftName, setPaletteDraftName] = React.useState('')
  const [paletteDraftMemo, setPaletteDraftMemo] = React.useState('')
  const [paletteDraftColors, setPaletteDraftColors] = React.useState<Color[] | null>(null)
  const [editingPaletteId, setEditingPaletteId] = React.useState<string | null>(null)
  const [paletteFormOpen, setPaletteFormOpen] = React.useState(false)
  const [yarnFormOpen, setYarnFormOpen] = React.useState(false)
  const [editingYarnId, setEditingYarnId] = React.useState<string | null>(null)
  const [yarnDraft, setYarnDraft] = React.useState<Omit<Yarn, 'id'>>({ manufacturer: '', productName: '', colorNumber: '', colorName: '', colorValue: '#b45c58', stock: 1, note: '' })
  const [inspirationOpen, setInspirationOpen] = React.useState(false)
  const [inspirationTheme, setInspirationTheme] = React.useState('すべて')
  const [inspirationMood, setInspirationMood] = React.useState('すべて')
  const [inspirationPattern, setInspirationPattern] = React.useState('すべて')
  const [mode, setMode] = React.useState<Mode>('palette')
  const [candidate, setCandidate] = React.useState<Color | null>(null)
  const [selected, setSelected] = React.useState<Color[]>([])
  const [maxColors, setMaxColors] = React.useState(3)
  const [detailDepth, setDetailDepth] = React.useState(0)
  const [detailSource, setDetailSource] = React.useState<Color | null>(null)
  const [notice, setNotice] = React.useState('')
  const [storageReady, setStorageReady] = React.useState(false)
  const [storageStatus, setStorageStatus] = React.useState<'loading' | 'saved' | 'error'>('loading')
  const [searchQuery, setSearchQuery] = React.useState('')
  const [photoColors, setPhotoColors] = React.useState<Color[]>([])
  const [photoBusy, setPhotoBusy] = React.useState(false)
  const [wheelHue, setWheelHue] = React.useState(32)
  const [wheelSaturation, setWheelSaturation] = React.useState(72)
  const [wheelLightness, setWheelLightness] = React.useState(48)
  const palette = React.useMemo(createPalette, [])
  const current = sections.find((item) => item.label === active)!

  React.useEffect(() => {
    let cancelled = false
    const restore = async () => {
      try {
        let data = await readLocalData()
        if (!data) {
          const legacy = localStorage.getItem(STORAGE_KEY)
          if (legacy) {
            const previous = JSON.parse(legacy) as Partial<AppData>
            data = {
              selected: Array.isArray(previous.selected) ? previous.selected : [],
              maxColors: [2, 3, 4, 5].includes(previous.maxColors ?? 3) ? previous.maxColors ?? 3 : 3,
              candidate: previous.candidate && typeof previous.candidate.id === 'string' ? previous.candidate : null,
              yarns: Array.isArray(previous.yarns) ? previous.yarns : [],
              palettes: Array.isArray(previous.palettes) ? previous.palettes : [],
              designs: Array.isArray(previous.designs) ? previous.designs : [],
              patterns: Array.isArray(previous.patterns) ? previous.patterns : [],
            }
            await writeLocalData(data)
            localStorage.removeItem(STORAGE_KEY)
          }
        }
        if (cancelled) return
        if (data) {
          if (Array.isArray(data.selected)) setSelected(data.selected)
          if (Array.isArray(data.yarns)) setYarns(data.yarns)
          if (Array.isArray(data.palettes)) setSavedPalettes(data.palettes)
          if (Array.isArray(data.designs)) setSavedDesigns(data.designs)
          if (Array.isArray(data.patterns)) setSavedPatterns(data.patterns)
          if (Array.isArray(data.photos)) setSavedPhotos(data.photos)
          if (['gallery', 'aquarium', 'museum', 'natural-history', 'forest', 'sea', 'mountain', 'temple', 'pyramid', 'flower-field', 'waterfall', 'aurora', 'castle', 'library', 'cathedral', 'crystal-palace', 'sky-garden', 'fairy-forest', 'moon', 'underwater-city', 'space', 'cafe', 'tiny-house', 'antique-shop', 'greenhouse', 'flower-shop', 'yokai-night', 'yokai-forest', 'yokai-museum', 'specialz', 'greatest-unknown', 'aizo', 'ceremony', 'colorful-dot-garden', 'handdrawn-forest'].includes(data.libraryTheme ?? '')) setLibraryTheme(data.libraryTheme!)
          if ([2, 3, 4, 5].includes(data.maxColors)) setMaxColors(data.maxColors)
          if (data.candidate && typeof data.candidate.id === 'string') setCandidate(data.candidate)
        }
      } catch {
        if (!cancelled) {
          setStorageStatus('error')
          setNotice('端末内データを読み込めませんでした。保存内容を保持したまま再読み込みしてください。')
        }
      } finally {
        if (!cancelled) setStorageReady(true)
      }
    }
    void restore()
    return () => { cancelled = true }
  }, [])

  React.useEffect(() => {
    if (!storageReady || storageStatus === 'error') return
    setStorageStatus('loading')
    void writeLocalData({ selected, maxColors, candidate, yarns, palettes: savedPalettes, designs: savedDesigns, patterns: savedPatterns, photos: savedPhotos, libraryTheme })
      .then(() => setStorageStatus('saved'))
      .catch(() => {
        setStorageStatus('error')
        setNotice('端末への自動保存ができませんでした。空き容量を確認してください。')
      })
  }, [selected, maxColors, candidate, yarns, savedPalettes, savedDesigns, savedPatterns, savedPhotos, libraryTheme, storageReady])

  const addLibraryPhotos = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    const images = files.filter((file) => file.type.startsWith('image/'))
    if (!images.length) { setNotice('画像ファイルを選んでください。'); return }
    if (images.some((file) => file.size > 8 * 1024 * 1024)) { setNotice('写真は1枚8MB以下を選んでください。'); return }
    try {
      const additions = await Promise.all(images.map((file) => new Promise<SavedPhoto>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => typeof reader.result === 'string' ? resolve({ id: `photo-${Date.now()}-${Math.random().toString(36).slice(2)}`, name: file.name.replace(/\\.[^.]+$/, '').slice(0, 60) || '作品の写真', dataUrl: reader.result, createdAt: new Date().toISOString() }) : reject(new Error('写真を読み込めませんでした。'))
        reader.onerror = () => reject(new Error('写真を読み込めませんでした。'))
        reader.readAsDataURL(file)
      })))
      setSavedPhotos((items) => [...additions, ...items])
      setNotice(`${additions.length}枚をこの端末に保存しました。`)
    } catch { setNotice('写真を読み込めませんでした。画像を確認してください。') }
  }

  const chooseColor = (color: Color) => {
    setCandidate(color)
    setNotice('')
  }

  const addCandidate = () => {
    if (!candidate) return
    if (selected.some((color) => color.id === candidate.id || color.value === candidate.value)) {
      setNotice('この色はすでに追加されています。')
      return
    }
    if (selected.length >= maxColors) {
      setNotice(`選べる色は最大${maxColors}色です。色数を変更してください。`)
      return
    }
    setSelected((colors) => [...colors, candidate])
    setNotice(`${candidate.name}を追加しました。`)
  }

  const removeColor = (id: string) => {
    setSelected((colors) => colors.filter((color) => color.id !== id))
    setNotice('選択済みカラーから解除しました。')
  }

  const saveYarn = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!yarnDraft.productName.trim()) return
    const yarn: Yarn = { ...yarnDraft, id: editingYarnId ?? `yarn-${Date.now()}`, manufacturer: yarnDraft.manufacturer.trim(), productName: yarnDraft.productName.trim(), colorNumber: yarnDraft.colorNumber.trim(), colorName: yarnDraft.colorName.trim(), note: yarnDraft.note.trim(), stock: Math.max(0, yarnDraft.stock) }
    setYarns((items) => editingYarnId ? items.map((item) => item.id === editingYarnId ? yarn : item) : [yarn, ...items])
    setEditingYarnId(null)
    setYarnFormOpen(false)
    setYarnDraft({ manufacturer: '', productName: '', colorNumber: '', colorName: '', colorValue: '#b45c58', stock: 1, note: '' })
    setNotice(`${yarn.productName}を毛糸ライブラリに保存しました。`)
  }

  const savePalette = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = paletteDraftName.trim()
    const colors = paletteDraftColors ?? selected
    if (!name || colors.length === 0) return
    const entry: SavedPalette = { id: editingPaletteId ?? `palette-save-${Date.now()}`, name, colors: [...colors], memo: paletteDraftMemo.trim(), updatedAt: new Date().toISOString() }
    setSavedPalettes((items) => editingPaletteId ? items.map((item) => item.id === editingPaletteId ? entry : item) : [entry, ...items])
    setPaletteFormOpen(false)
    setEditingPaletteId(null)
    setPaletteDraftName('')
    setPaletteDraftMemo('')
    setPaletteDraftColors(null)
    setNotice(`「${name}」を配色ライブラリに保存しました。`)
  }

  const editPalette = (palette: SavedPalette) => {
    setEditingPaletteId(palette.id)
    setPaletteDraftName(palette.name)
    setPaletteDraftMemo(palette.memo)
    setPaletteDraftColors([...palette.colors])
    setPaletteFormOpen(true)
  }

  const applyPalette = (palette: SavedPalette) => {
    setSelected([...palette.colors])
    setMaxColors(Math.max(2, palette.colors.length))
    setNotice(`「${palette.name}」を選択中の配色にしました。`)
  }

  const duplicatePalette = (palette: SavedPalette) => {
    const copy: SavedPalette = { ...palette, id: `palette-save-${Date.now()}`, name: `${palette.name}（コピー）`, colors: [...palette.colors], updatedAt: new Date().toISOString() }
    setSavedPalettes((items) => [copy, ...items])
    setNotice(`「${copy.name}」を複製しました。`)
  }

  const loadDesign = (design: SavedDesign) => {
    setEditingDesignId(design.id)
    setDesignItem(design.item)
    setDesignPattern(design.pattern)
    setDesignRepeat(design.repeat)
    setDesignName(design.name)
    setDesignStatus(design.status ?? 'draft')
    setSelected([...design.colors])
    setMaxColors(Math.max(2, design.colors.length))
  }

  const saveDesign = () => {
    if (!selected.length) {
      setNotice('先にColor Studioで色を選ぶと、作品イメージに反映できます。')
      return
    }
    const design: SavedDesign = { id: editingDesignId ?? `design-${Date.now()}`, name: designName.trim() || `${designItem === 'bag' ? 'バッグ' : designItem === 'sweater' ? 'セーター' : designItem === 'hat' ? '帽子' : 'マフラー'}デザイン`, item: designItem, pattern: designPattern, repeat: designRepeat, colors: [...selected], status: designStatus, updatedAt: new Date().toISOString() }
    setSavedDesigns((items) => editingDesignId ? items.map((item) => item.id === editingDesignId ? design : item) : [design, ...items])
    setDesignName(design.name)
    setEditingDesignId(null)
    setNotice(`「${design.name}」を端末内に保存しました。`)
  }

  const downloadSvg = (filename: string, markup: string) => {
    const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice(`${filename} を保存しました。`)
  }

  const exportDesignImage = () => {
    const svg = document.querySelector('.knit-preview svg')
    if (!svg) return
    const markup = new XMLSerializer().serializeToString(svg)
    downloadSvg(`${designName.trim() || '作品デザイン'}.svg`, markup)
  }

  const exportPatternImage = () => {
    const cellSize = 18, left = 42, top = 32
    const cells = patternCells.map((cell, index) => {
      const row = Math.floor(index / patternColumns), column = index % patternColumns
      const safeColor = typeof cell === 'string' && (/^#[0-9a-f]{3,8}$/i.test(cell) || /^(hsl|rgb)a?\([0-9.% ,/deg]+\)$/i.test(cell)) ? cell : '#ffffff'
      const fill = cell === 'removed' ? '#f0eee8' : cell ? safeColor : '#ffffff'
      const hatch = cell === 'removed' ? `<path d="M${left + column * cellSize} ${top + row * cellSize + cellSize}l${cellSize} -${cellSize}" stroke="#aaa69d" stroke-width="1"/>` : ''
      return `<rect x="${left + column * cellSize}" y="${top + row * cellSize}" width="${cellSize}" height="${cellSize}" fill="${fill}" stroke="#99968f" stroke-width=".6"/>${hatch}`
    }).join('')
    const rowLabels = Array.from({ length: patternRows }, (_, row) => `<text x="${left - 7}" y="${top + row * cellSize + 13}" text-anchor="end" font-size="9">${row + 1}</text>`).join('')
    const columnLabels = Array.from({ length: patternColumns }, (_, column) => `<text x="${left + column * cellSize + 9}" y="${top - 8}" text-anchor="middle" font-size="9">${column + 1}</text>`).join('')
    const width = left + patternColumns * cellSize + 12, height = top + patternRows * cellSize + 12
    const title = (patternName.trim() || '編み図').replace(/[&<>"']/g, '')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="white"/><text x="${left}" y="16" font-size="12" font-family="sans-serif">${title} · ${patternRows}段 × ${patternColumns}目</text>${rowLabels}${columnLabels}${cells}</svg>`
    downloadSvg(`${title}.svg`, svg)
  }

  const duplicateDesign = (design: SavedDesign) => {
    const copy: SavedDesign = { ...design, id: `design-${Date.now()}`, name: `${design.name}（コピー）`, colors: [...design.colors], updatedAt: new Date().toISOString() }
    setSavedDesigns((items) => [copy, ...items])
    setNotice(`「${copy.name}」を複製しました。`)
  }

  const rememberPattern = () => {
    setPatternUndo((items) => [...items.slice(-39), { rows: patternRows, columns: patternColumns, cells: [...patternCells] }])
    setPatternRedo([])
  }

  const resizePattern = (rows: number, columns: number) => {
    const next = Array<PatternCell>(rows * columns).fill(null)
    for (let row = 0; row < Math.min(rows, patternRows); row += 1) {
      for (let column = 0; column < Math.min(columns, patternColumns); column += 1) {
        next[row * columns + column] = patternCells[row * patternColumns + column]
      }
    }
    rememberPattern()
    setPatternRows(rows)
    setPatternColumns(columns)
    setPatternCells(next)
    setPatternSelection([])
  }

  const applyPatternShape = (shape: 'rectangle' | 'trapezoid' | 'rounded') => {
    const next = [...patternCells]
    const center = (patternColumns - 1) / 2
    for (let row = 0; row < patternRows; row += 1) {
      const progress = patternRows <= 1 ? 0 : row / (patternRows - 1)
      let halfWidth = (patternColumns - 1) / 2
      if (shape === 'trapezoid') halfWidth *= 0.68 + progress * 0.32
      if (shape === 'rounded') {
        const edgeRound = Math.min(patternColumns * 0.16, patternRows * 0.22)
        const verticalInset = Math.max(0, edgeRound - Math.min(row, patternRows - 1 - row))
        halfWidth = Math.max(0, halfWidth - verticalInset)
      }
      for (let column = 0; column < patternColumns; column += 1) {
        if (Math.abs(column - center) > halfWidth + 0.001) next[row * patternColumns + column] = 'removed'
        else if (next[row * patternColumns + column] === 'removed') next[row * patternColumns + column] = null
      }
    }
    rememberPattern()
    setPatternCells(next)
    setPatternSelection([])
    setNotice(shape === 'rectangle' ? '四角い輪郭に整えました。' : shape === 'trapezoid' ? '台形の輪郭を作りました。セルを個別に調整できます。' : '丸みのある輪郭を作りました。セルを個別に調整できます。')
  }

  const editPatternCell = (index: number) => {
    if (patternTool === 'select') {
      setPatternSelection((items) => items.includes(index) ? items.filter((item) => item !== index) : [...items, index])
      return
    }
    let value: PatternCell
    if (patternTool === 'erase') value = 'removed'
    else if (patternTool === 'restore') value = null
    else {
      const color = patternColor ?? selected[0]?.value
      if (!color) {
        setNotice('色が選ばれていません。Color Studioで色を選んでください。')
        return
      }
      value = color
    }
    rememberPattern()
    setPatternCells((items) => items.map((cell, cellIndex) => cellIndex === index ? value : cell))
  }

  const applyPatternStrokeCell = (index: number) => {
    let value: PatternCell
    if (patternTool === 'erase') value = 'removed'
    else if (patternTool === 'restore') value = null
    else {
      const color = patternColor ?? selected[0]?.value
      if (!color) return
      value = color
    }
    setPatternCells((items) => items[index] === value ? items : items.map((cell, cellIndex) => cellIndex === index ? value : cell))
  }

  const startPatternStroke = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!patternContinuous) return
    const cellButton = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-cell-index]')
    if (!cellButton) return
    const index = Number(cellButton.dataset.cellIndex)
    if (patternTool === 'select') {
      event.preventDefault()
      editPatternCell(index)
      return
    }
    if (patternTool === 'paint' && !(patternColor ?? selected[0]?.value)) {
      setNotice('色が選ばれていません。Color Studioで色を選んでください。')
      return
    }
    event.preventDefault()
    rememberPattern()
    patternStrokeRef.current = true
    event.currentTarget.setPointerCapture(event.pointerId)
    applyPatternStrokeCell(index)
  }

  const continuePatternStroke = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!patternStrokeRef.current) return
    const element = document.elementFromPoint(event.clientX, event.clientY)
    const cellButton = element?.closest<HTMLButtonElement>('[data-cell-index]')
    if (cellButton) applyPatternStrokeCell(Number(cellButton.dataset.cellIndex))
  }

  const endPatternStroke = () => { patternStrokeRef.current = false }

  const fillPatternSelection = () => {
    const color = patternColor ?? selected[0]?.value
    if (!color || !patternSelection.length) return
    rememberPattern()
    const selectedIndices = new Set(patternSelection)
    setPatternCells((items) => items.map((cell, index) => selectedIndices.has(index) ? color : cell))
    setPatternSelection([])
    setPatternTool('paint')
  }

  const restorePatternHistory = (direction: 'undo' | 'redo') => {
    const source = direction === 'undo' ? patternUndo : patternRedo
    if (!source.length) return
    const current: GridSnapshot = { rows: patternRows, columns: patternColumns, cells: [...patternCells] }
    const target = source[source.length - 1]
    if (direction === 'undo') {
      setPatternUndo(source.slice(0, -1))
      setPatternRedo((items) => [...items, current])
    } else {
      setPatternRedo(source.slice(0, -1))
      setPatternUndo((items) => [...items.slice(-39), current])
    }
    setPatternRows(target.rows)
    setPatternColumns(target.columns)
    setPatternCells([...target.cells])
    setPatternSelection([])
  }

  const loadSavedPattern = (pattern: SavedPattern) => {
    setEditingPatternId(pattern.id)
    setPatternName(pattern.name)
    setPatternStatus(pattern.status ?? 'draft')
    setPatternRows(pattern.rows)
    setPatternColumns(pattern.columns)
    setPatternCells([...pattern.cells])
    setPatternUndo([])
    setPatternRedo([])
    setPatternSelection([])
    if (pattern.colors.length) {
      setSelected([...pattern.colors])
      setMaxColors(Math.max(2, pattern.colors.length))
    }
    if (pattern.colors[0]) setPatternColor(pattern.colors[0].value)
  }

  const savePattern = () => {
    const pattern: SavedPattern = { id: editingPatternId ?? `pattern-${Date.now()}`, name: patternName.trim() || '編み図の下書き', rows: patternRows, columns: patternColumns, cells: [...patternCells], colors: [...selected], status: patternStatus, updatedAt: new Date().toISOString() }
    setSavedPatterns((items) => editingPatternId ? items.map((item) => item.id === editingPatternId ? pattern : item) : [pattern, ...items])
    setEditingPatternId(null)
    setPatternName(pattern.name)
    setNotice(`「${pattern.name}」を端末内に保存しました。`)
  }

  const duplicatePattern = (pattern: SavedPattern) => {
    const copy: SavedPattern = { ...pattern, id: `pattern-${Date.now()}`, name: `${pattern.name}（コピー）`, cells: [...pattern.cells], colors: [...pattern.colors], updatedAt: new Date().toISOString() }
    setSavedPatterns((items) => [copy, ...items])
  }

  const selectPatternRange = () => {
    const indices: number[] = []
    const endRow = Math.min(patternRows, rangeStartRow + rangeRows - 1)
    const endColumn = Math.min(patternColumns, rangeStartColumn + rangeColumns - 1)
    for (let row = rangeStartRow - 1; row < endRow; row += 1) for (let column = rangeStartColumn - 1; column < endColumn; column += 1) indices.push(row * patternColumns + column)
    setPatternSelection(indices)
    setPatternTool('select')
  }

  const mirrorPatternSelection = (axis: 'horizontal' | 'vertical') => {
    if (!patternSelection.length) { setNotice('先に範囲を選択してください。'); return }
    const rows = patternSelection.map((index) => Math.floor(index / patternColumns))
    const columns = patternSelection.map((index) => index % patternColumns)
    const minRow = Math.min(...rows), maxRow = Math.max(...rows), minColumn = Math.min(...columns), maxColumn = Math.max(...columns)
    const next = [...patternCells]
    for (const index of patternSelection) {
      const row = Math.floor(index / patternColumns), column = index % patternColumns
      const sourceRow = axis === 'vertical' ? minRow + (maxRow - row) : row
      const sourceColumn = axis === 'horizontal' ? minColumn + (maxColumn - column) : column
      next[sourceRow * patternColumns + sourceColumn] = patternCells[index]
    }
    rememberPattern(); setPatternCells(next); setNotice('選択範囲をミラーしました。')
  }

  const repeatPatternSelection = () => {
    if (!patternSelection.length) { setNotice('先に繰り返したい範囲を選択してください。'); return }
    const rows = patternSelection.map((index) => Math.floor(index / patternColumns)), columns = patternSelection.map((index) => index % patternColumns)
    const minRow = Math.min(...rows), maxRow = Math.max(...rows), minColumn = Math.min(...columns), maxColumn = Math.max(...columns)
    const height = maxRow - minRow + 1, width = maxColumn - minColumn + 1, next = [...patternCells]
    for (let row = 0; row < patternRows; row += 1) for (let column = 0; column < patternColumns; column += 1) {
      const sourceRow = minRow + ((row - minRow) % height + height) % height, sourceColumn = minColumn + ((column - minColumn) % width + width) % width
      if (row >= minRow && column >= minColumn) next[row * patternColumns + column] = patternCells[sourceRow * patternColumns + sourceColumn]
    }
    rememberPattern(); setPatternCells(next); setNotice('選択範囲の模様をグリッド全体に繰り返しました。')
  }

  const editYarn = (yarn: Yarn) => {
    setEditingYarnId(yarn.id)
    setYarnDraft({ manufacturer: yarn.manufacturer, productName: yarn.productName, colorNumber: yarn.colorNumber, colorName: yarn.colorName, colorValue: yarn.colorValue, stock: yarn.stock, note: yarn.note })
    setYarnFormOpen(true)
  }

  const chooseYarnColor = (yarn: Yarn) => {
    setYarnLibraryOpen(false)
    setCandidate({ id: `yarn-color-${yarn.id}`, name: `${yarn.productName}${yarn.colorName ? `・${yarn.colorName}` : ''}`, value: yarn.colorValue })
    setActive('Color Studio')
    setNotice('毛糸ライブラリの色を候補にしました。「追加」で選択できます。')
  }

  const changeMaxColors = (value: number) => {
    if (selected.length > value) {
      setNotice(`現在${selected.length}色を選択中です。先に色を解除してから変更してください。`)
      return
    }
    setMaxColors(value)
    setNotice(`選択できる色数を${value}色にしました。`)
  }

  const exportBackup = () => {
    const backup: BackupFile = {
      format: 'knit-design-studio-backup',
      version: 4,
      exportedAt: new Date().toISOString(),
      data: { selected, maxColors, candidate, yarns, palettes: savedPalettes, designs: savedDesigns, patterns: savedPatterns, photos: savedPhotos },
    }
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `knit-design-studio-backup-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setNotice('バックアップファイルを書き出しました。安全な場所に保管してください。')
  }

  const importBackup = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('ファイルが大きすぎます（上限20MB）。')
      const data = parseBackup(JSON.parse(await file.text()))
      if (!window.confirm('この端末にある色と毛糸のデータを、バックアップの内容で置き換えます。続けますか？')) return
      await writeLocalData(data)
      setSelected(data.selected)
      setMaxColors(data.maxColors)
      setCandidate(data.candidate)
      setYarns(data.yarns)
      setSavedPalettes(data.palettes)
      setSavedDesigns(data.designs)
      setSavedPatterns(data.patterns)
      setSavedPhotos(data.photos ?? [])
      setStorageStatus('saved')
      setNotice('バックアップからデータを復元しました。')
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'バックアップを読み込めませんでした。')
    }
  }

  const handlePhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setPhotoBusy(true)
    try {
      const extracted = await extractPhotoColors(file)
      setPhotoColors(extracted)
      setNotice(`写真から${extracted.length}色を見つけました。使う色を選んでください。写真自体は保存していません。`)
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '写真から色を抽出できませんでした。')
    } finally {
      setPhotoBusy(false)
    }
  }

  const openDetails = () => {
    if (!candidate) return
    setDetailSource(candidate)
    setDetailDepth((depth) => depth + 1)
    setMode('palette')
    setNotice('似た色を選び、「さらに細かく見る」で色を探せます。')
  }

  const colors = detailDepth > 0 && detailSource ? createSimilarColors(detailSource, detailDepth) : palette
  const selectMode = (nextMode: Mode) => {
    setMode(nextMode)
    setDetailDepth(0)
    setDetailSource(null)
    setNotice('')
  }
  const viewColor = (color: Color) => {
    setCandidate(color)
    setNotice('')
  }
  const useInspirationPalette = (paletteItem: InspirationPalette) => {
    const converted = paletteItem.colors.map((value, index) => ({ id: `inspiration-${paletteItem.id}-${index}`, name: `${paletteItem.name} ${index + 1}`, value }))
    const available = maxColors - selected.length
    if (available <= 0) {
      setNotice('選択枠がいっぱいです。色数を変更するか、色を解除してください。')
      return
    }
    const additions = converted.filter((color) => !selected.some((existing) => existing.value.toLowerCase() === color.value.toLowerCase())).slice(0, available)
    if (!additions.length) {
      setNotice('この配色の色はすでに選択済みです。')
      return
    }
    setSelected((colors) => [...colors, ...additions])
    setNotice(`${additions.length}色を選択済みカラーに追加しました。`)
  }
  const wheelColor = colorFromHue(wheelHue, wheelSaturation, wheelLightness)
  const themes = ['すべて', 'Autumn', 'Ocean', 'Spring', 'Winter', 'Summer', 'Cafe', 'Forest', 'Flower', 'Sunset', 'Vintage', 'Nordic']
  const moods = ['すべて', 'かわいい', '大人っぽい', '落ち着いた', 'ナチュラル', '上品', 'レトロ', 'ポップ', '優しい', '高級感', '個性的']
  const patterns = ['すべて', '補色', '類似色', 'トライアド', '2色配色', '3色配色', '4色配色']
  const inspirationResults = inspirationPalettes.filter((paletteItem) => (inspirationTheme === 'すべて' || paletteItem.theme === inspirationTheme) && (inspirationMood === 'すべて' || paletteItem.mood === inspirationMood) && (inspirationPattern === 'すべて' || paletteItem.pattern === inspirationPattern))
  const searchableColors = [...palette, ...neutralColors, ...colorFamilies.flatMap((family) => family.colors.map((lightness, index) => createFamilyColor(family, lightness, index)))]
  const searchResults = searchQuery.trim() ? searchableColors.filter((color) => colorMatches(color, searchQuery)).slice(0, 24) : []

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#home" aria-label="Knit Design Studio ホーム">
          <span className="brand-mark">〰</span><span>Knit Design<br /><strong>Studio</strong></span>
        </a>
        <p className="nav-caption">WORKSPACE</p>
        <nav aria-label="メインメニュー">
          {sections.map((item) => <button className={`nav-item ${active === item.label ? 'selected' : ''}`} key={item.label} onClick={() => setActive(item.label)}><span className="nav-icon">{item.icon}</span><span>{item.label}</span></button>)}
        </nav>
        <div className="sidebar-note"><span>✿</span><p>ひと目ずつ、<br />あなたらしい色に。</p></div>
        <div className="profile"><div className="avatar">K</div><div><b>マイスタジオ</b><small>自分だけの作業スペース</small></div><span className="more">···</span></div>
      </aside>

      <section className="main-area">
        <header className="topbar"><div className="breadcrumb">Workspace <span>/</span> <b>{current.label}</b></div><div className="top-actions"><span className={`saved ${storageStatus}`}><i /> {storageStatus === 'loading' ? '端末に保存中…' : storageStatus === 'saved' ? '端末内に保存済み' : '保存エラー'}</span><button className="backup-toggle" onClick={() => setBackupOpen((open) => !open)}>データのバックアップ</button><button className="help-button" aria-label="ヘルプ">?</button></div></header>
        <div className="content">
          {backupOpen ? <section className="backup-panel"><div><b>端末データのバックアップ</b><p>色・毛糸・配色・デザイン・編み図・作品写真・テーマをJSONファイルに保存できます。写真を含めるとファイルサイズが大きくなります。</p></div><div className="backup-actions"><button className="add-button" onClick={exportBackup}>バックアップを書き出す</button><button className="detail-button" onClick={() => backupInputRef.current?.click()}>ファイルから復元</button><input ref={backupInputRef} type="file" accept="application/json,.json" onChange={importBackup} hidden /></div><small>復元すると、この端末の色と毛糸データが置き換わります。先に現在のデータを書き出してください。</small></section> : null}
          <div className="page-heading"><div><p className="eyebrow">YOUR CREATIVE SPACE</p><h1>{current.label}</h1><p className="subtitle">{active === 'Design Studio' ? '選んだ色で、作品の完成イメージをつくりましょう。' : active === 'Pattern Editor' ? '段と目の数を決め、セルを塗って編み図を作れます。' : active === 'Color Studio' ? '毛糸の色を見つけて、あなたらしい配色をつくりましょう。' : '作品やデザインをまとめる場所です。'}</p></div>{active === 'Color Studio' ? <div className="heading-actions"><button className="yarn-open-button" onClick={() => { setYarnLibraryOpen((open) => !open); setYarnFormOpen(false); setNotice('') }}>🧶 毛糸ライブラリ <span>{yarns.length}</span></button><button className={`date-chip inspiration-toggle ${inspirationOpen ? 'open' : ''}`} onClick={() => { setInspirationOpen((open) => !open); setNotice('') }}><span>✳</span> 配色のヒントを探す</button></div> : null}</div>
          {active === 'Color Studio' ? <>
          {yarnLibraryOpen ? <section className="yarn-library"><div className="yarn-library-heading"><div><span className="eyebrow">YARN LIBRARY</span><h2>手持ちの毛糸</h2><p>毛糸の色を候補にして、配色づくりに使えます。</p></div><button className="close-inspiration" onClick={() => setYarnLibraryOpen(false)} aria-label="毛糸ライブラリを閉じる">×</button></div><div className="yarn-toolbar"><span>{yarns.length}種類を登録中</span><button className="add-button" onClick={() => { setEditingYarnId(null); setYarnDraft({ manufacturer: '', productName: '', colorNumber: '', colorName: '', colorValue: '#b45c58', stock: 1, note: '' }); setYarnFormOpen((open) => !open) }}>＋ 毛糸を登録</button></div>{yarnFormOpen ? <form className="yarn-form" onSubmit={saveYarn}><h3>{editingYarnId ? '毛糸情報を編集' : '毛糸を登録'}</h3><label>メーカー<input value={yarnDraft.manufacturer} onChange={(event) => setYarnDraft({ ...yarnDraft, manufacturer: event.target.value })} placeholder="例：ハマナカ" /></label><label>商品名<input required value={yarnDraft.productName} onChange={(event) => setYarnDraft({ ...yarnDraft, productName: event.target.value })} placeholder="例：アメリー" /></label><div className="yarn-form-row"><label>色番号<input value={yarnDraft.colorNumber} onChange={(event) => setYarnDraft({ ...yarnDraft, colorNumber: event.target.value })} placeholder="例： col. 12" /></label><label>色名<input value={yarnDraft.colorName} onChange={(event) => setYarnDraft({ ...yarnDraft, colorName: event.target.value })} placeholder="例：ローズ" /></label></div><div className="yarn-form-row"><label>毛糸の色<input className="yarn-color-input" type="color" value={yarnDraft.colorValue} onChange={(event) => setYarnDraft({ ...yarnDraft, colorValue: event.target.value })} /></label><label>在庫数<input type="number" min="0" value={yarnDraft.stock} onChange={(event) => setYarnDraft({ ...yarnDraft, stock: Number(event.target.value) })} /></label></div><label>メモ<textarea rows={2} value={yarnDraft.note} onChange={(event) => setYarnDraft({ ...yarnDraft, note: event.target.value })} placeholder="太さや素材など" /></label><div className="yarn-form-actions"><button type="button" className="detail-button" onClick={() => { setYarnFormOpen(false); setEditingYarnId(null) }}>キャンセル</button><button className="add-button" type="submit">保存する</button></div></form> : null}{yarns.length ? <div className="yarn-grid">{yarns.map((yarn) => <article className="yarn-card" key={yarn.id}><button className="yarn-swatch" style={{ background: yarn.colorValue }} onClick={() => chooseYarnColor(yarn)} aria-label={`${yarn.productName}の色を候補にする`} title="色を候補にする" /><div className="yarn-info"><h3>{yarn.productName}</h3><p>{[yarn.manufacturer, yarn.colorNumber, yarn.colorName].filter(Boolean).join(' · ') || '詳細情報なし'}</p><small>在庫 {yarn.stock}{yarn.note ? ` · ${yarn.note}` : ''}</small></div><div className="yarn-actions"><button onClick={() => chooseYarnColor(yarn)}>この色を使う</button><button onClick={() => editYarn(yarn)} aria-label={`${yarn.productName}を編集`}>編集</button><button onClick={() => setYarns((items) => items.filter((item) => item.id !== yarn.id))} aria-label={`${yarn.productName}を削除`}>削除</button></div></article>)}</div> : <div className="yarn-empty"><span>🧶</span><b>毛糸を登録すると、ここに並びます</b><small>メーカー・商品名・色番号・在庫などを記録できます。</small></div>}</section> : null}
          {inspirationOpen ? <section className="inspiration-panel"><div className="inspiration-heading"><div><span className="eyebrow">COLOR INSPIRATION</span><h2>テーマや気分から配色を探す</h2><p>気になる組み合わせを見つけたら、選択済みカラーへ取り込めます。</p></div><button className="close-inspiration" onClick={() => setInspirationOpen(false)} aria-label="配色提案を閉じる">×</button></div><div className="inspiration-filters"><label>テーマ<select value={inspirationTheme} onChange={(event) => setInspirationTheme(event.target.value)}>{themes.map((theme) => <option key={theme}>{theme}</option>)}</select></label><label>雰囲気<select value={inspirationMood} onChange={(event) => setInspirationMood(event.target.value)}>{moods.map((mood) => <option key={mood}>{mood}</option>)}</select></label><label>配色パターン<select value={inspirationPattern} onChange={(event) => setInspirationPattern(event.target.value)}>{patterns.map((pattern) => <option key={pattern}>{pattern}</option>)}</select></label></div><div className="inspiration-grid">{inspirationResults.map((paletteItem) => <article className="inspiration-card" key={paletteItem.id}><div className="inspiration-swatches">{paletteItem.colors.map((color, index) => <button key={`${color}-${index}`} style={{ background: color }} aria-label={`${paletteItem.name}の色${index + 1}`} title={`${color}を候補にする`} onClick={() => viewColor({ id: `inspiration-${paletteItem.id}-${index}`, name: `${paletteItem.name} ${index + 1}`, value: color })} />)}</div><div className="inspiration-meta"><span>{paletteItem.theme}</span><span>{paletteItem.mood}</span><span>{paletteItem.pattern}</span></div><h3>{paletteItem.name}</h3><p>{paletteItem.note}</p><button className="use-palette-button" onClick={() => useInspirationPalette(paletteItem)}>この配色を使う</button></article>)}</div>{inspirationResults.length === 0 ? <p className="no-inspiration">条件に合う配色がありません。別の条件を選んでください。</p> : null}</section> : null}
          <div className="studio-card">
            <div className="card-top"><div><h2>{detailDepth > 0 ? `色の詳細を探す · レベル${detailDepth}` : '色を見つける'}</h2><p>気になる色を選んで、組み合わせを考えてみましょう。</p></div><div className="color-tools"><button className="photo-pick-button" onClick={() => photoInputRef.current?.click()} disabled={photoBusy}>{photoBusy ? '色を抽出中…' : '📷 写真から色を抽出'}</button><input ref={photoInputRef} type="file" accept="image/*" onChange={handlePhoto} hidden /><button className="quiet-button" onClick={() => document.getElementById('palette-search')?.focus()}>⌕ <span>色を検索</span></button></div></div>
            {photoColors.length ? <section className="photo-colors"><div className="photo-colors-heading"><b>写真から見つけた色</b><button onClick={() => setPhotoColors([])}>閉じる</button></div><div className="photo-colors-grid">{photoColors.map((color) => <button key={color.id} className={`photo-color ${candidate?.id === color.id ? 'active' : ''}`} onClick={() => chooseColor(color)}><span style={{ background: color.value }} /><small>{color.name}</small></button>)}</div><small className="photo-local-note">写真はこの端末内で解析し、保存・送信しません。気に入った色は「追加」で保存できます。</small></section> : null}
            <label className="search-field">⌕<input id="palette-search" value={searchQuery} placeholder="色名や雰囲気で検索（例：深い青）" onChange={(event) => setSearchQuery(event.target.value)} /></label>
            {searchQuery.trim() ? <div className="search-results"><div className="palette-title"><span>SEARCH RESULTS</span><span>{searchResults.length ? `${searchResults.length}色` : '一致する色がありません'}</span></div><div className="search-swatches">{searchResults.map((color) => <button key={color.id} className={`swatch ${candidate?.id === color.id ? 'candidate' : ''}`} style={{ background: color.value }} aria-label={color.name} title={color.name} onClick={() => viewColor(color)} />)}</div>{searchResults.length ? <div className="search-result-names">{searchResults.slice(0, 6).map((color) => <button key={`name-${color.id}`} onClick={() => viewColor(color)}>{color.name}</button>)}</div> : null}</div> : null}
            <div className="mode-tabs" role="tablist" aria-label="色の探し方">
              <button className={`mode-tab ${mode === 'palette' ? 'active' : ''}`} role="tab" aria-selected={mode === 'palette'} onClick={() => selectMode('palette')}><span>▦</span> カラーパレット</button>
              <button className={`mode-tab ${mode === 'wheel' ? 'active' : ''}`} role="tab" aria-selected={mode === 'wheel'} onClick={() => selectMode('wheel')}><span>◉</span> カラーホイール</button>
              <button className={`mode-tab ${mode === 'families' ? 'active' : ''}`} role="tab" aria-selected={mode === 'families'} onClick={() => selectMode('families')}><span>▥</span> 色系統から</button>
            </div>

            {mode === 'wheel' ? <div className="wheel-panel"><div className="hue-wheel" role="group" aria-label="色相環から色を選ぶ">{Array.from({ length: 24 }, (_, index) => { const hue = index * 15; return <button key={hue} className={`hue-stop ${Math.abs(wheelHue - hue) < 8 ? 'active' : ''}`} style={{ background: `hsl(${hue} 78% 48%)`, transform: `translate(-50%, -50%) rotate(${hue}deg) translateY(-76px)` }} aria-label={`${hueName(hue)} 色相 ${hue}度`} onClick={() => { setWheelHue(hue); viewColor(colorFromHue(hue, wheelSaturation, wheelLightness)) }} /> })}<button className="wheel-center" style={{ background: wheelColor.value }} onClick={() => viewColor(wheelColor)} aria-label={`現在の色 ${wheelColor.name}を候補にする`} /></div><div className="wheel-adjustments"><label>鮮やかさ <output>{wheelSaturation}%</output><input type="range" min="20" max="100" value={wheelSaturation} onChange={(event) => setWheelSaturation(Number(event.target.value))} onMouseUp={() => viewColor(colorFromHue(wheelHue, wheelSaturation, wheelLightness))} onTouchEnd={() => viewColor(colorFromHue(wheelHue, wheelSaturation, wheelLightness))} /></label><label>明るさ <output>{wheelLightness}%</output><input type="range" min="20" max="78" value={wheelLightness} onChange={(event) => setWheelLightness(Number(event.target.value))} onMouseUp={() => viewColor(colorFromHue(wheelHue, wheelSaturation, wheelLightness))} onTouchEnd={() => viewColor(colorFromHue(wheelHue, wheelSaturation, wheelLightness))} /></label><button className="wheel-preview" style={{ background: wheelColor.value }} onClick={() => viewColor(wheelColor)} aria-label={`現在の色 ${wheelColor.name}を候補にする`} /><p>色相環を選び、鮮やかさと明るさを調整します。選んだ色は候補になり、「追加」まで登録されません。</p></div></div> : <>
              <div className="palette-title"><span>{mode === 'families' ? 'COLOR FAMILIES' : 'PALETTE'}</span><span>{mode === 'families' ? '色系統を見比べる' : '色をタップして候補にする'}</span></div>
              {mode === 'families' ? <div className="families-grid">{colorFamilies.map((family) => <section className="family-group" key={family.name}><h3>{family.name}</h3><div className="family-swatches">{family.colors.map((lightness, index) => { const color = createFamilyColor(family, lightness, index); return <button key={color.id} className={`swatch ${candidate?.id === color.id ? 'candidate' : ''} ${selected.some((item) => item.value === color.value) ? 'already-selected' : ''}`} style={{ background: color.value }} aria-label={color.name} title={color.name} onClick={() => viewColor(color)} /> })}</div></section>)}</div> : <div className="palette-grid" aria-label="カラーパレット">{colors.map((color) => <button key={color.id} className={`swatch ${candidate?.id === color.id ? 'candidate' : ''} ${selected.some((item) => item.value === color.value) ? 'already-selected' : ''}`} style={{ backgroundColor: color.value }} aria-label={color.name} title={color.name} onClick={() => viewColor(color)} />)}</div>}
              {detailDepth > 0 ? <div className="detail-actions"><button className="back-button" onClick={() => { setDetailDepth(0); setDetailSource(null); setNotice('色の一覧に戻りました。') }}>← 色の一覧に戻る</button></div> : <div className="neutral-row"><span>NEUTRALS</span>{neutralColors.map((color) => <button key={color.id} className={`neutral-swatch ${candidate?.id === color.id ? 'neutral-candidate' : ''} ${selected.some((item) => item.id === color.id) ? 'already-selected' : ''}`} style={{ backgroundColor: color.value }} aria-label={color.name} title={color.name} onClick={() => chooseColor(color)} />)}</div>}
            </>}

            {candidate ? <div className="candidate-panel"><div className="candidate-preview" style={{ background: candidate.value }} /><div className="candidate-copy"><span>候補色</span><b>{candidate.name}</b>{selected.some((color) => color.id === candidate.id || color.value === candidate.value) ? <small>選択済み</small> : null}</div><div className="candidate-actions"><button className="detail-button" onClick={openDetails}>{detailDepth > 0 ? 'さらに細かく見る' : '詳しく見る'}</button><button className="add-button" onClick={addCandidate}>＋ 追加</button></div></div> : <div className="hint-row"><span className="hint-dot">i</span><span>色をタップすると候補色になります。候補色を確認してから「追加」できます。</span></div>}
            {notice ? <p className="notice" role="status">{notice}</p> : null}
          </div>

          <section className="selected-panel">
            <div className="selected-heading"><div><span className="eyebrow">YOUR PALETTE</span><h2>選択したカラー <small>{selected.length} / {maxColors} 色</small></h2></div><div className="palette-heading-actions"><label className="count-label">色数 <select value={maxColors} aria-label="選択する色数" onChange={(event) => changeMaxColors(Number(event.target.value))}><option value="2">2色</option><option value="3">3色</option><option value="4">4色</option><option value="5">5色</option></select></label><button className="save-palette-button" disabled={!selected.length} onClick={() => { setEditingPaletteId(null); setPaletteDraftColors(null); setPaletteDraftName(''); setPaletteDraftMemo(''); setPaletteFormOpen((open) => !open) }}>配色を保存</button></div></div>
            {selected.length === 0 ? <div className="empty-colors"><span className="plus">＋</span><span>お気に入りの色を「追加」して、配色をつくりましょう</span></div> : <div className="selected-colors">{Array.from({ length: maxColors }, (_, index) => {
              const color = selected[index]
              return color ? <div className="selected-color" key={color.id}><span className="selected-chip" style={{ background: color.value }} /><span className="selected-name">{color.name}</span><button onClick={() => removeColor(color.id)} aria-label={`${color.name}を解除`}>×</button></div> : <div className="selected-slot" key={`slot-${index}`}><span>＋</span><small>色を追加</small></div>
            })}</div>}
            {paletteFormOpen ? <form className="palette-save-form" onSubmit={savePalette}><b>{editingPaletteId ? '保存した配色を編集' : '配色を保存'}</b><label>配色名<input required maxLength={60} value={paletteDraftName} onChange={(event) => setPaletteDraftName(event.target.value)} placeholder="例：春色のバッグ" /></label><label>メモ<textarea rows={2} maxLength={500} value={paletteDraftMemo} onChange={(event) => setPaletteDraftMemo(event.target.value)} placeholder="毛糸や作品のアイデアなど" /></label><div><button type="button" className="detail-button" onClick={() => { setPaletteFormOpen(false); setEditingPaletteId(null); setPaletteDraftColors(null) }}>キャンセル</button><button className="add-button" type="submit">保存する</button></div></form> : null}
            <section className="saved-palettes"><div className="saved-palettes-heading"><b>保存した配色</b><small>{savedPalettes.length}件</small></div>{savedPalettes.length ? <div className="saved-palettes-grid">{savedPalettes.map((palette) => <article className="saved-palette-card" key={palette.id}><div className="saved-palette-swatches">{palette.colors.map((color) => <span key={color.id} style={{ background: color.value }} title={color.name} />)}</div><h3>{palette.name}</h3>{palette.memo ? <p>{palette.memo}</p> : null}<small>{new Date(palette.updatedAt).toLocaleDateString('ja-JP')}</small><div className="saved-palette-actions"><button className="add-button" onClick={() => applyPalette(palette)}>この配色を使う</button><button onClick={() => editPalette(palette)}>編集</button><button onClick={() => duplicatePalette(palette)}>複製</button><button onClick={() => setSavedPalettes((items) => items.filter((item) => item.id !== palette.id))}>削除</button></div></article>)}</div> : <p className="saved-palettes-empty">色を選んで「配色を保存」すると、ここに記録されます。</p>}</section>
          </section>
          </> : active === 'Design Studio' ? <section className="design-studio">
            <div className="design-controls"><div><span className="eyebrow">DESIGN SIMULATOR</span><h2>作品の完成イメージ</h2><p>Color Studioで選択した色を使います。</p></div><div className="design-fields"><label>作品<select value={designItem} onChange={(event) => setDesignItem(event.target.value as SavedDesign['item'])}><option value="bag">バッグ</option><option value="sweater">セーター</option><option value="hat">帽子</option><option value="scarf">マフラー</option></select></label><label>模様<select value={designPattern} onChange={(event) => setDesignPattern(event.target.value as SavedDesign['pattern'])}><option value="stripes">ボーダー</option><option value="blocks">ブロック</option><option value="checks">チェック</option><option value="gradient">グラデーション</option><option value="free">自由配色</option></select></label><label>段の数<input type="range" min="2" max="12" value={designRepeat} onChange={(event) => setDesignRepeat(Number(event.target.value))} /><small>{designRepeat}段</small></label></div></div>
            <div className="design-preview-area"><div className={`knit-preview ${designItem}`}><svg viewBox="0 0 180 210" role="img" aria-label={`${designItem === 'bag' ? 'バッグ' : designItem === 'sweater' ? 'セーター' : designItem === 'hat' ? '帽子' : 'マフラー'}の${({ stripes: 'ボーダー', blocks: 'ブロック', checks: 'チェック', gradient: 'グラデーション', free: '自由配色' }[designPattern])}模様のイメージ`}><defs><clipPath id="knit-shape">{designItem === 'bag' ? <path d="M32 55 Q90 42 148 55 L158 190 Q90 205 22 190 Z" /> : designItem === 'sweater' ? <path d="M54 42 L25 55 L10 100 L38 111 L49 87 L49 190 L131 190 L131 87 L142 111 L170 100 L155 55 L126 42 Q90 58 54 42 Z" /> : designItem === 'hat' ? <path d="M30 158 Q34 55 90 38 Q146 55 150 158 Z" /> : <rect x="28" y="35" width="124" height="160" rx="12" />}</clipPath></defs>{designItem === 'bag' ? <path d="M58 70 L58 45 Q60 12 90 12 Q120 12 122 45 L122 70" fill="none" stroke="#806b53" strokeWidth="9" strokeLinecap="round" /> : null}<g clipPath="url(#knit-shape)">{Array.from({ length: designRepeat }, (_, row) => Array.from({ length: designPattern === 'stripes' ? 1 : designPattern === 'checks' ? 6 : 4 }, (_, column) => { const colorIndex = designPattern === 'stripes' ? row % selected.length : designPattern === 'checks' ? (Math.floor(row / 2) + Math.floor(column / 2)) % selected.length : designPattern === 'gradient' ? Math.floor((row / Math.max(1, designRepeat - 1)) * (selected.length - 1)) : designPattern === 'free' ? (row * 3 + column * 2) % selected.length : (row + column) % selected.length; return <rect key={`tile-${row}-${column}`} x={designPattern === 'stripes' ? 0 : column * (180 / (designPattern === 'checks' ? 6 : 4))} y={35 + row * (165 / designRepeat)} width={designPattern === 'stripes' ? 180 : (180 / (designPattern === 'checks' ? 6 : 4)) + 1} height={166 / designRepeat + 1} fill={selected[colorIndex]?.value ?? '#d8d6d1'} /> }))}</g><path d={designItem === 'bag' ? 'M32 55 Q90 42 148 55 L158 190 Q90 205 22 190 Z' : designItem === 'sweater' ? 'M54 42 L25 55 L10 100 L38 111 L49 87 L49 190 L131 190 L131 87 L142 111 L170 100 L155 55 L126 42 Q90 58 54 42 Z' : designItem === 'hat' ? 'M30 158 Q34 55 90 38 Q146 55 150 158 Z' : 'M28 35 H152 V195 H28 Z'} fill="none" stroke="#8c8577" strokeWidth="2" /></svg></div><div className="design-palette"><b>使用色</b>{selected.length ? <div>{selected.map((color) => <span key={color.id} title={color.name} style={{ background: color.value }} />)}</div> : <p>色がまだ選ばれていません。Color Studioで2〜5色を選んでください。</p>}<button className="detail-button" onClick={() => setActive('Color Studio')}>Color Studioで色を選ぶ</button></div></div>
            <div className="design-save-row"><label>デザイン名<input value={designName} maxLength={60} onChange={(event) => setDesignName(event.target.value)} placeholder="例：秋色のかぎ針バッグ" /></label>{editingDesignId ? <button className="detail-button" onClick={() => { setEditingDesignId(null); setDesignName(''); setDesignStatus('draft') }}>新しく作る</button> : null}<label className="design-status-select">進捗<select value={designStatus} onChange={(event) => setDesignStatus(event.target.value as SavedDesign['status'])}><option value="draft">下書き</option><option value="in-progress">制作中</option><option value="complete">完成</option></select></label><button className="detail-button" onClick={exportDesignImage}>画像を保存</button><button className="add-button" onClick={saveDesign}>{editingDesignId ? '変更を保存' : 'デザインを保存'}</button></div>
            {savedDesigns.length ? <div className="design-library"><h3>保存したデザイン</h3><div className="design-library-grid">{savedDesigns.map((design) => <article key={design.id}><button className="design-card-main" onClick={() => loadDesign(design)}><b>{design.name}</b><small>{design.item === 'bag' ? 'バッグ' : design.item === 'sweater' ? 'セーター' : design.item === 'hat' ? '帽子' : 'マフラー'} · {({ stripes: 'ボーダー', blocks: 'ブロック', checks: 'チェック', gradient: 'グラデーション', free: '自由配色' }[design.pattern])} · {design.status === 'complete' ? '完成' : design.status === 'in-progress' ? '制作中' : '下書き'} · {new Date(design.updatedAt).toLocaleDateString('ja-JP')}</small><span>{design.colors.map((color) => <i key={color.id} style={{ background: color.value }} />)}</span></button><button className="design-delete" onClick={() => duplicateDesign(design)}>複製</button><button className="design-delete" onClick={() => setSavedDesigns((items) => items.filter((item) => item.id !== design.id))}>削除</button></article>)}</div></div> : <p className="design-empty">保存したデザインはここに並びます。</p>}
            {notice ? <p className="notice" role="status">{notice}</p> : null}
          </section> : active === 'Pattern Editor' ? <section className="pattern-editor">
            <div className="pattern-editor-heading"><div><span className="eyebrow">PATTERN EDITOR</span><h2>編み図グリッド</h2><p>セルを選び、色を塗ったり形を整えたりできます。</p></div><div className="pattern-heading-actions"><button className="detail-button print-pattern-button" onClick={exportPatternImage}>画像を保存</button><button className="detail-button print-pattern-button" onClick={() => window.print()}>印刷・PDF保存</button><div className="pattern-history"><button className="detail-button" disabled={!patternUndo.length} onClick={() => restorePatternHistory('undo')}>↶ 元に戻す</button><button className="detail-button" disabled={!patternRedo.length} onClick={() => restorePatternHistory('redo')}>↷ やり直す</button></div></div></div>
          <div className="pattern-size-controls"><label>縦（段）<select value={patternRows} onChange={(event) => resizePattern(Number(event.target.value), patternColumns)}>{Array.from({ length: 100 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label><label>横（目）<select value={patternColumns} onChange={(event) => resizePattern(patternRows, Number(event.target.value))}>{Array.from({ length: 100 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label><span>{(patternRows * patternColumns).toLocaleString()}セル</span></div>
          <div className="pattern-shapes"><b>バッグの輪郭</b><button onClick={() => applyPatternShape('rectangle')}>四角形</button><button onClick={() => applyPatternShape('trapezoid')}>台形</button><button onClick={() => applyPatternShape('rounded')}>丸み</button><span>形を選んだ後、セルの追加・削除で細かく調整できます。</span></div>
          <div className="pattern-tools"><div className="pattern-tool-buttons"><button className={patternTool === 'paint' ? 'active' : ''} onClick={() => setPatternTool('paint')}>✎ 塗る</button><button className={patternTool === 'erase' ? 'active' : ''} onClick={() => setPatternTool('erase')}>⌫ セルを削除</button><button className={patternTool === 'restore' ? 'active' : ''} onClick={() => setPatternTool('restore')}>＋ セルを戻す</button><button className={patternTool === 'select' ? 'active' : ''} onClick={() => setPatternTool('select')}>▧ 範囲選択</button><button className={patternContinuous ? 'active' : ''} onClick={() => setPatternContinuous((value) => !value)}>{patternContinuous ? '指で連続編集 ON' : '指で連続編集 OFF'}</button></div><div className="pattern-select-tools"><label>行<select value={patternSelectRow} onChange={(event) => setPatternSelectRow(Number(event.target.value))}>{Array.from({ length: patternRows }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label><button onClick={() => { setPatternSelection(Array.from({ length: patternColumns }, (_, column) => (patternSelectRow - 1) * patternColumns + column)); setPatternTool('select') }}>行を選ぶ</button><label>列<select value={patternSelectColumn} onChange={(event) => setPatternSelectColumn(Number(event.target.value))}>{Array.from({ length: patternColumns }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}</select></label><button onClick={() => { setPatternSelection(Array.from({ length: patternRows }, (_, row) => row * patternColumns + patternSelectColumn - 1)); setPatternTool('select') }}>列を選ぶ</button><button onClick={() => { setPatternSelection(Array.from({ length: Math.min(patternRows, patternColumns) }, (_, index) => index * patternColumns + index)); setPatternTool('select') }}>↘ 斜め</button><button onClick={() => { setPatternSelection(Array.from({ length: Math.min(patternRows, patternColumns) }, (_, index) => index * patternColumns + (patternColumns - index - 1))); setPatternTool('select') }}>↙ 斜め</button><button onClick={() => { setPatternSelection(Array.from({ length: patternRows * patternColumns }, (_, index) => index)); setPatternTool('select') }}>すべて選択</button><button onClick={() => setPatternSelection([])}>選択解除</button><button className="add-button" disabled={!patternSelection.length || !(patternColor ?? selected[0]?.value)} onClick={fillPatternSelection}>選択範囲を塗る ({patternSelection.length})</button></div><div className="pattern-range-tools"><b>開始位置で範囲選択</b><label>開始段<input type="number" min="1" max={patternRows} value={rangeStartRow} onChange={(event) => setRangeStartRow(Math.max(1, Math.min(patternRows, Number(event.target.value))))} /></label><label>段数<input type="number" min="1" max={patternRows} value={rangeRows} onChange={(event) => setRangeRows(Math.max(1, Math.min(patternRows, Number(event.target.value))))} /></label><label>開始目<input type="number" min="1" max={patternColumns} value={rangeStartColumn} onChange={(event) => setRangeStartColumn(Math.max(1, Math.min(patternColumns, Number(event.target.value))))} /></label><label>目数<input type="number" min="1" max={patternColumns} value={rangeColumns} onChange={(event) => setRangeColumns(Math.max(1, Math.min(patternColumns, Number(event.target.value))))} /></label><button onClick={selectPatternRange}>範囲を選ぶ</button><button onClick={() => mirrorPatternSelection('horizontal')}>左右ミラー</button><button onClick={() => mirrorPatternSelection('vertical')}>上下ミラー</button><button onClick={repeatPatternSelection}>全体に繰り返す</button></div></div>
            <div className="pattern-palette"><b>使う色</b>{selected.length ? selected.map((color) => <button key={color.id} className={patternColor === color.value || (!patternColor && selected[0]?.value === color.value) ? 'active' : ''} style={{ background: color.value }} title={color.name} aria-label={`${color.name}を使う`} onClick={() => setPatternColor(color.value)} />) : <span>Color Studioで色を選ぶと、ここに使える色が並びます。</span>}<button className="detail-button" onClick={() => setActive('Color Studio')}>色を追加</button></div>
            <div className={`pattern-grid-viewport ${patternContinuous && patternTool !== 'select' ? 'drawing' : ''}`} onPointerDown={startPatternStroke} onPointerMove={continuePatternStroke} onPointerUp={endPatternStroke} onPointerCancel={endPatternStroke}><div className="pattern-grid" style={{ gridTemplateColumns: `36px repeat(${patternColumns}, 22px)` }}><span className="pattern-axis-corner">段＼目</span>{Array.from({ length: patternColumns }, (_, column) => <span className="pattern-column-number" key={`col-${column}`}>{column + 1}</span>)}{Array.from({ length: patternRows }, (_, row) => <React.Fragment key={`row-${row}`}><span className="pattern-row-number">{row + 1}</span>{Array.from({ length: patternColumns }, (_, column) => { const index = row * patternColumns + column; const cell = patternCells[index]; return <button key={`cell-${index}`} data-cell-index={index} className={`pattern-cell ${cell === 'removed' ? 'removed' : ''} ${patternSelection.includes(index) ? 'selected' : ''}`} style={{ backgroundColor: cell && cell !== 'removed' ? cell : undefined }} aria-label={`${row + 1}段 ${column + 1}目${cell === 'removed' ? ' 削除済み' : cell ? ' 着色済み' : ''}`} onClick={(event) => { if (!patternContinuous || event.detail === 0) editPatternCell(index) }} /> })}</React.Fragment>)}</div></div>
            <div className="pattern-save-row"><label>編み図名<input value={patternName} maxLength={60} onChange={(event) => setPatternName(event.target.value)} placeholder="例：小花模様のバッグ" /></label>{editingPatternId ? <button className="detail-button" onClick={() => { setEditingPatternId(null); setPatternName(''); setPatternStatus('draft') }}>新しく作る</button> : null}<label>進捗<select value={patternStatus} onChange={(event) => setPatternStatus(event.target.value as SavedPattern['status'])}><option value="draft">下書き</option><option value="in-progress">制作中</option><option value="complete">完成</option></select></label><button className="add-button" onClick={savePattern}>{editingPatternId ? '変更を保存' : '下書きを保存'}</button></div>
            {savedPatterns.length ? <div className="pattern-library"><h3>保存した編み図</h3><div>{savedPatterns.map((pattern) => <article key={pattern.id}><button onClick={() => loadSavedPattern(pattern)}><b>{pattern.name}</b><small>{pattern.rows}段 × {pattern.columns}目 · {pattern.status === 'complete' ? '完成' : pattern.status === 'in-progress' ? '制作中' : '下書き'} · {new Date(pattern.updatedAt).toLocaleDateString('ja-JP')}</small><span>{pattern.colors.map((color) => <i key={color.id} style={{ background: color.value }} />)}</span></button><button onClick={() => duplicatePattern(pattern)}>複製</button><button onClick={() => setSavedPatterns((items) => items.filter((item) => item.id !== pattern.id))}>削除</button></article>)}</div></div> : <p className="design-empty">編み図は自動保存されません。「下書きを保存」を押すとここに記録されます。</p>}
            {notice ? <p className="notice" role="status">{notice}</p> : null}
          </section> : active === 'My Library' ? <section className={`personal-library theme-${libraryTheme}`}><div className="library-heading"><div><span className="eyebrow">MY PRIVATE GALLERY</span><h2>作品のライブラリ</h2><p>写真・配色・デザイン・編み図をこの端末内でまとめて管理します。</p></div><button className="add-button" onClick={() => libraryPhotoInputRef.current?.click()}>＋ 写真を追加</button><input ref={libraryPhotoInputRef} type="file" accept="image/*" multiple hidden onChange={addLibraryPhotos} /></div><div className="library-theme-bar"><label>ギャラリーのテーマ<select value={libraryTheme} onChange={(event) => setLibraryTheme(event.target.value as LibraryTheme)}><option value="gallery">ギャラリー</option><option disabled>基本テーマ</option><option value="aquarium">水族館</option><option value="museum">美術館</option><option value="natural-history">博物館</option><option value="forest">森</option><option value="sea">海</option><option value="mountain">山</option><option value="temple">神殿</option><option value="pyramid">ピラミッド</option><option value="flower-field">花畑</option><option value="waterfall">滝・渓谷</option><option value="aurora">オーロラ・星空</option><option value="castle">城</option><option value="library">図書館</option><option value="cathedral">大聖堂</option><option value="crystal-palace">クリスタルパレス</option><option value="sky-garden">スカイガーデン</option><option value="fairy-forest">妖精の森</option><option value="moon">月の世界</option><option value="underwater-city">水中都市</option><option value="space">宇宙</option><option value="cafe">カフェ</option><option value="tiny-house">小さな家</option><option value="antique-shop">アンティークショップ</option><option value="greenhouse">温室</option><option value="flower-shop">花屋</option><option disabled>妖怪テーマ</option><option value="yokai-night">妖怪の夜</option><option value="yokai-forest">妖怪の森</option><option value="yokai-museum">妖怪博物館</option><option disabled>音楽から着想</option><option value="specialz">SPECIALZ</option><option value="greatest-unknown">THE GREATEST UNKNOWN</option><option value="aizo">AIZO</option><option value="ceremony">CEREMONY</option><option value="colorful-dot-garden">カラフル・ドットガーデン</option><option value="handdrawn-forest">手描きの森と草花（オリジナル）</option></select></label><span>背景の雰囲気を切り替えます。写真は見やすいままです。</span></div>{libraryTheme.startsWith('yokai-') ? <div className="yokai-theme-art"><img src={`${import.meta.env.BASE_URL}illustrations/${libraryTheme}.svg`} alt="妖怪テーマのオリジナルイラスト" /><span>{libraryTheme === 'yokai-night' ? '夜の小さな住人たち' : libraryTheme === 'yokai-forest' ? '森の木陰にいる住人たち' : '展示室の小さな住人たち'}</span></div> : null}<div className="library-summary"><span>写真 <b>{savedPhotos.length}</b></span><span>配色 <b>{savedPalettes.length}</b></span><span>デザイン <b>{savedDesigns.length}</b></span><span>編み図 <b>{savedPatterns.length}</b></span></div>{savedPhotos.length ? <section className="library-section"><h3>作品写真</h3><div className="personal-photo-grid">{savedPhotos.map((photo, photoIndex) => <article key={photo.id} style={{ zIndex: savedPhotos.length - photoIndex }}><img src={photo.dataUrl} alt={photo.name} loading="lazy" /><div className="photo-card-details"><input aria-label="作品名" value={photo.name} maxLength={60} onChange={(event) => setSavedPhotos((items) => items.map((item) => item.id === photo.id ? { ...item, name: event.target.value } : item))} /><input aria-label="制作日" type="date" value={photo.workDate ?? photo.createdAt.slice(0, 10)} onChange={(event) => setSavedPhotos((items) => items.map((item) => item.id === photo.id ? { ...item, workDate: event.target.value } : item))} /><textarea aria-label="作品メモ" placeholder="思い出やメモ（任意）" value={photo.memo ?? ''} maxLength={300} onChange={(event) => setSavedPhotos((items) => items.map((item) => item.id === photo.id ? { ...item, name: item.name, workDate: event.target.value } : item))} /><button onClick={() => setSavedPhotos((items) => items.filter((item) => item.id !== photo.id))}>削除</button></div></article>)}</div></section> : null}{savedPalettes.length ? <section className="library-section"><h3>保存した配色</h3><div className="library-item-grid">{savedPalettes.map((palette) => <article key={palette.id}><button onClick={() => { applyPalette(palette); setActive('Color Studio') }}><span className="library-swatches">{palette.colors.map((color) => <i key={color.id} style={{ background: color.value }} />)}</span><b>{palette.name}</b><small>{palette.colors.length}色 · {new Date(palette.updatedAt).toLocaleDateString('ja-JP')}</small></button><button onClick={() => setSavedPalettes((items) => items.filter((item) => item.id !== item.id))}>削除</button></article>)}</div></section> : null}{savedDesigns.length ? <section className="library-section"><h3>作品デザイン</h3><div className="library-item-grid">{savedDesigns.map((design) => <article key={design.id}><button onClick={() => { loadDesign(design); setActive('Design Studio') }}><span className="library-swatches">{design.colors.map((color) => <i key={color.id} style={{ background: color.value }} />)}</span><b>{design.name}</b><small>{design.item === 'bag' ? 'バッグ' : design.item === 'sweater' ? 'セーター' : design.item === 'hat' ? '帽子' : 'マフラー'} · {({ stripes: 'ボーダー', blocks: 'ブロック', checks: 'チェック', gradient: 'グラデーション', free: '自由配色' }[design.pattern])} · {design.status === 'complete' ? '完成' : design.status === 'in-progress' ? '制作中' : '下書き'}</small></button><button onClick={() => setSavedDesigns((items) => items.filter((item) => item.id !== design.id))}>削除</button></article>)}</div></section> : null}{savedPatterns.length ? <section className="library-section"><h3>編み図</h3><div className="library-item-grid">{savedPatterns.map((pattern) => <article key={pattern.id}><button onClick={() => { loadSavedPattern(pattern); setActive('Pattern Editor') }}><span className="library-swatches">{pattern.colors.map((color) => <i key={color.id} style={{ background: color.value }} />)}</span><b>{pattern.name}</b><small>{pattern.rows}段 × {pattern.columns}目 · {pattern.status === 'complete' ? '完成' : pattern.status === 'in-progress' ? '制作中' : '下書き'}</small></button><button onClick={() => setSavedPatterns((items) => items.filter((item) => item.id !== pattern.id))}>削除</button></article>)}</div></section> : null}{!savedPhotos.length && !savedPalettes.length && !savedDesigns.length && !savedPatterns.length ? <div className="library-empty"><span>✿</span><b>作品の写真やデザインを飾りましょう</b><small>保存した配色・デザイン・編み図もここにまとまります。</small></div> : null}{notice ? <p className="notice" role="status">{notice}</p> : null}</section> : <section className="design-studio"><h2>{current.label}は次の段階で作ります</h2><p>まずはColor StudioとDesign Studioから順に仕上げています。</p></section>}
          <footer>ひと目ずつ、ゆっくりと。 <span>Made for makers ♡</span></footer>
        </div>
        <nav className="mobile-nav" aria-label="メインメニュー">{sections.map((item) => <button key={item.label} className={active === item.label ? 'current' : ''} onClick={() => setActive(item.label)}><span>{item.icon}</span><small>{item.ja}</small></button>)}</nav>
      </section>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>)
