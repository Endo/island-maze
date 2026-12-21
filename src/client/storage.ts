import {
  ActionKind,
  Instruction,
  LevelDef,
  ProgramSlots,
  SignalColor,
  TrackId,
} from '../core/types';
import {
  AnimalSpecies,
  CharacterAppearance,
  DEFAULT_APPEARANCES,
  FUR_PALETTES,
} from './types';
import { Locale, TRANSLATIONS, detectBrowserLocale } from './i18n/translations';

export interface GameSaveSlot {
  id: string;
  slotNumber: number;
  updatedAt: number;
  appearance: CharacterAppearance;
  explorerName: string;
  hasCustomName: boolean;
  bestStars: Record<string, 0 | 1 | 2 | 3>;
  totalGemsCollected: number;
  unlockedLevelIds: string[];
  unlockAll: boolean;
  lastLevelId: string | null;
  savedPlans: Record<string, ProgramSlots>;
}

export interface MultiSaveRoot {
  version: 3;
  locale: Locale;
  sfxEnabled: boolean;
  musicEnabled: boolean;
  cameraMode: 'angled' | 'straight';
  activeSaveId: string | null;
  saves: GameSaveSlot[];
}

export interface UnifiedSave {
  version: number;
  appearance: CharacterAppearance;
  explorerName: string;
  hasCustomName: boolean;
  locale: Locale;
  bestStars: Record<string, 0 | 1 | 2 | 3>;
  totalGemsCollected: number;
  unlockedLevelIds: string[];
  unlockAll: boolean;
  lastLevelId: string | null;
  cameraMode: 'angled' | 'straight';
  sfxEnabled: boolean;
  musicEnabled: boolean;
  savedPlans: Record<string, ProgramSlots>;
}

const STORAGE_KEY = 'island_maze_saves_v3';
const LEGACY_V2_STORAGE_KEY = 'isla_runa_save_v2';
const STORAGE_VERSION = 3;

const VALID_SPECIES: readonly AnimalSpecies[] = ['fox', 'cat', 'capybara'];

const VALID_ACTIONS: readonly ActionKind[] = [
  'forward',
  'left',
  'right',
  'call1',
  'call2',
  'flip',
  'return',
];

const VALID_SIGNALS: readonly SignalColor[] = ['amber', 'coral', 'sky'];

function cloneAppearance(a: CharacterAppearance): CharacterAppearance {
  return {
    species: a.species,
    furPaletteId: a.furPaletteId,
    headbandColor: a.headbandColor,
    vestColor: a.vestColor,
  };
}

function defaultAppearanceForSlot(slotNumber: number): CharacterAppearance {
  const idx = Math.max(0, slotNumber - 1) % DEFAULT_APPEARANCES.length;
  return cloneAppearance(DEFAULT_APPEARANCES[idx]);
}

function defaultNameForSlot(locale: Locale, slotNumber: number): string {
  return `${TRANSLATIONS[locale].defaultExplorerName} ${slotNumber}`;
}

function generateSaveId(slotNumber: number): string {
  return `save-${slotNumber}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function sanitizeAppearance(raw: unknown, fallbackIndex = 0): CharacterAppearance {
  const fallback = DEFAULT_APPEARANCES[fallbackIndex % DEFAULT_APPEARANCES.length];
  if (!raw || typeof raw !== 'object') {
    return cloneAppearance(fallback);
  }
  const obj = raw as Record<string, unknown>;
  const species: AnimalSpecies =
    typeof obj.species === 'string' && VALID_SPECIES.includes(obj.species as AnimalSpecies)
      ? (obj.species as AnimalSpecies)
      : fallback.species;

  const palettes = FUR_PALETTES[species];
  const rawFur = typeof obj.furPaletteId === 'string' ? obj.furPaletteId : '';
  const validFur = palettes.some((p) => p.id === rawFur) ? rawFur : palettes[0].id;

  const headbandColor =
    typeof obj.headbandColor === 'string' && obj.headbandColor.trim().length > 0
      ? obj.headbandColor
      : fallback.headbandColor;

  const vestColor =
    typeof obj.vestColor === 'string' && obj.vestColor.trim().length > 0
      ? obj.vestColor
      : fallback.vestColor;

  return {
    species,
    furPaletteId: validFur,
    headbandColor,
    vestColor,
  };
}

function sanitizeInstruction(raw: unknown): Instruction | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as { action?: unknown; condition?: unknown };
  if (
    typeof candidate.action !== 'string' ||
    !VALID_ACTIONS.includes(candidate.action as ActionKind)
  ) {
    return null;
  }
  const instr: Instruction = { action: candidate.action as ActionKind };
  if (
    typeof candidate.condition === 'string' &&
    VALID_SIGNALS.includes(candidate.condition as SignalColor)
  ) {
    instr.condition = candidate.condition as SignalColor;
  }
  return instr;
}

function sanitizeBestStars(raw: unknown): Record<string, 0 | 1 | 2 | 3> {
  const bestStars: Record<string, 0 | 1 | 2 | 3> = {};
  if (raw && typeof raw === 'object') {
    for (const [lvlId, val] of Object.entries(raw as Record<string, unknown>)) {
      if (val === 0 || val === 1 || val === 2 || val === 3) {
        bestStars[lvlId] = val;
      }
    }
  }
  return bestStars;
}

function sanitizeUnlockedLevelIds(raw: unknown, firstLevelId: string | null): string[] {
  const unlockedSet = new Set<string>();
  if (firstLevelId) unlockedSet.add(firstLevelId);
  if (Array.isArray(raw)) {
    for (const id of raw) {
      if (typeof id === 'string') unlockedSet.add(id);
    }
  }
  return Array.from(unlockedSet);
}

function sanitizeSavedPlans(raw: unknown): Record<string, ProgramSlots> {
  const savedPlans: Record<string, ProgramSlots> = {};
  if (raw && typeof raw === 'object') {
    for (const [lvlId, rawPlan] of Object.entries(raw as Record<string, unknown>)) {
      if (!rawPlan || typeof rawPlan !== 'object') continue;
      const planObj = rawPlan as Record<string, unknown>;
      const parseTrack = (arr: unknown): (Instruction | null)[] =>
        Array.isArray(arr) ? arr.map(sanitizeInstruction) : [];
      savedPlans[lvlId] = {
        main: parseTrack(planObj.main),
        r1: parseTrack(planObj.r1),
        r2: parseTrack(planObj.r2),
      };
    }
  }
  return savedPlans;
}

function createEmptyRoot(locale: Locale = detectBrowserLocale()): MultiSaveRoot {
  return {
    version: STORAGE_VERSION,
    locale,
    sfxEnabled: true,
    musicEnabled: true,
    cameraMode: 'angled',
    activeSaveId: null,
    saves: [],
  };
}

function createSlot(
  slotNumber: number,
  locale: Locale,
  firstLevelId: string | null,
): GameSaveSlot {
  return {
    id: generateSaveId(slotNumber),
    slotNumber,
    updatedAt: Date.now(),
    appearance: defaultAppearanceForSlot(slotNumber),
    explorerName: defaultNameForSlot(locale, slotNumber),
    hasCustomName: false,
    bestStars: {},
    totalGemsCollected: 0,
    unlockedLevelIds: firstLevelId ? [firstLevelId] : [],
    unlockAll: false,
    lastLevelId: firstLevelId,
    savedPlans: {},
  };
}

function sanitizeSlot(
  raw: unknown,
  fallbackSlotNumber: number,
  locale: Locale,
  firstLevelId: string | null,
): GameSaveSlot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const slotNumber =
    typeof obj.slotNumber === 'number' &&
    Number.isInteger(obj.slotNumber) &&
    obj.slotNumber >= 1
      ? obj.slotNumber
      : fallbackSlotNumber;

  const id =
    typeof obj.id === 'string' && obj.id.trim().length > 0
      ? obj.id
      : generateSaveId(slotNumber);

  const updatedAt =
    typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) && obj.updatedAt > 0
      ? obj.updatedAt
      : Date.now();

  const hasCustomName = Boolean(obj.hasCustomName);
  const rawName =
    typeof obj.explorerName === 'string'
      ? obj.explorerName
      : typeof obj.name === 'string'
        ? obj.name
        : '';

  const explorerName =
    hasCustomName && rawName.trim().length > 0
      ? rawName.trim().slice(0, 18)
      : defaultNameForSlot(locale, slotNumber);

  return {
    id,
    slotNumber,
    updatedAt,
    appearance: sanitizeAppearance(obj.appearance, slotNumber - 1),
    explorerName,
    hasCustomName,
    bestStars: sanitizeBestStars(obj.bestStars),
    totalGemsCollected:
      typeof obj.totalGemsCollected === 'number' && Number.isFinite(obj.totalGemsCollected) && obj.totalGemsCollected >= 0
        ? Math.floor(obj.totalGemsCollected)
        : Object.values(sanitizeBestStars(obj.bestStars)).filter((s) => s >= 2).length,
    unlockedLevelIds: sanitizeUnlockedLevelIds(obj.unlockedLevelIds, firstLevelId),
    unlockAll: Boolean(obj.unlockAll),
    lastLevelId: typeof obj.lastLevelId === 'string' ? obj.lastLevelId : firstLevelId,
    savedPlans: sanitizeSavedPlans(obj.savedPlans),
  };
}

function sanitizeMultiSaveRoot(raw: unknown, firstLevelId: string | null): MultiSaveRoot {
  const base = createEmptyRoot();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const locale: Locale =
    obj.locale === 'es' || obj.locale === 'en' ? obj.locale : base.locale;

  const rawSaves = Array.isArray(obj.saves) ? obj.saves : [];
  const usedIds = new Set<string>();
  const usedNumbers = new Set<number>();
  const saves: GameSaveSlot[] = [];

  for (const item of rawSaves) {
    let nextNum = 1;
    while (usedNumbers.has(nextNum)) nextNum++;
    const slot = sanitizeSlot(item, nextNum, locale, firstLevelId);
    if (!slot) continue;

    if (usedNumbers.has(slot.slotNumber)) {
      slot.slotNumber = nextNum;
      if (!slot.hasCustomName) {
        slot.explorerName = defaultNameForSlot(locale, slot.slotNumber);
      }
    }
    usedNumbers.add(slot.slotNumber);

    if (usedIds.has(slot.id)) {
      slot.id = generateSaveId(slot.slotNumber);
    }
    usedIds.add(slot.id);

    saves.push(slot);
  }

  let activeSaveId: string | null =
    typeof obj.activeSaveId === 'string' && usedIds.has(obj.activeSaveId)
      ? obj.activeSaveId
      : null;

  if (!activeSaveId && saves.length > 0) {
    const newest = [...saves].sort((a, b) => b.updatedAt - a.updatedAt)[0];
    activeSaveId = newest.id;
  }

  return {
    version: STORAGE_VERSION,
    locale,
    sfxEnabled: obj.sfxEnabled === undefined ? true : Boolean(obj.sfxEnabled),
    musicEnabled: obj.musicEnabled === undefined ? true : Boolean(obj.musicEnabled),
    cameraMode: obj.cameraMode === 'straight' ? 'straight' : 'angled',
    activeSaveId,
    saves,
  };
}

function migrateFromV2(rawV2: unknown, firstLevelId: string | null): MultiSaveRoot {
  const base = createEmptyRoot();
  if (!rawV2 || typeof rawV2 !== 'object') return base;
  const v2 = rawV2 as Record<string, unknown>;

  const locale: Locale =
    v2.locale === 'es' || v2.locale === 'en' ? v2.locale : base.locale;

  const root: MultiSaveRoot = {
    version: STORAGE_VERSION,
    locale,
    sfxEnabled: v2.sfxEnabled === undefined ? true : Boolean(v2.sfxEnabled),
    musicEnabled: v2.musicEnabled === undefined ? true : Boolean(v2.musicEnabled),
    cameraMode: v2.cameraMode === 'straight' ? 'straight' : 'angled',
    activeSaveId: null,
    saves: [],
  };

  const bestStars = sanitizeBestStars(v2.bestStars);
  const unlockedLevelIds = sanitizeUnlockedLevelIds(v2.unlockedLevelIds, firstLevelId);
  const savedPlans = sanitizeSavedPlans(v2.savedPlans);
  const hasCustomName = Boolean(v2.hasCustomName);

  const hasProgress =
    Object.keys(bestStars).length > 0 ||
    unlockedLevelIds.length > 1 ||
    Object.keys(savedPlans).length > 0 ||
    hasCustomName;

  if (hasProgress) {
    const rawName =
      typeof v2.explorerName === 'string'
        ? v2.explorerName
        : typeof v2.name === 'string'
          ? v2.name
          : '';
    const explorerName =
      hasCustomName && rawName.trim().length > 0
        ? rawName.trim().slice(0, 18)
        : defaultNameForSlot(locale, 1);

    const slot: GameSaveSlot = {
      id: generateSaveId(1),
      slotNumber: 1,
      updatedAt: Date.now(),
      appearance: sanitizeAppearance(v2.appearance, 0),
      explorerName,
      hasCustomName,
      bestStars,
      totalGemsCollected: Object.values(bestStars).filter((s) => s >= 2).length,
      unlockedLevelIds,
      unlockAll: Boolean(v2.unlockAll),
      lastLevelId: typeof v2.lastLevelId === 'string' ? v2.lastLevelId : firstLevelId,
      savedPlans,
    };
    root.saves.push(slot);
    root.activeSaveId = slot.id;
  }

  return root;
}

export class StoryStorage {
  private root: MultiSaveRoot;
  private firstLevelId: string | null;

  constructor(firstLevelId: string | null) {
    this.firstLevelId = firstLevelId;
    this.root = this.load();
  }

  private load(): MultiSaveRoot {
    try {
      const rawV3 = window.localStorage.getItem(STORAGE_KEY);
      if (rawV3) {
        return sanitizeMultiSaveRoot(JSON.parse(rawV3), this.firstLevelId);
      }

      const rawV2 = window.localStorage.getItem(LEGACY_V2_STORAGE_KEY);
      if (rawV2) {
        const migrated = migrateFromV2(JSON.parse(rawV2), this.firstLevelId);
        this.persist(migrated);
        return migrated;
      }

      const fresh = createEmptyRoot();
      this.persist(fresh);
      return fresh;
    } catch {
      return createEmptyRoot();
    }
  }

  private persist(root: MultiSaveRoot = this.root): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(root));
    } catch {
      // Ignore storage quota or sandbox restrictions
    }
  }

  private getActiveSlot(): GameSaveSlot | null {
    if (this.root.saves.length === 0) return null;
    if (this.root.activeSaveId) {
      const match = this.root.saves.find((s) => s.id === this.root.activeSaveId);
      if (match) return match;
    }
    const newest = this.getSavedGames()[0] ?? null;
    this.root.activeSaveId = newest?.id ?? null;
    return newest;
  }

  private ensureActiveSlot(): GameSaveSlot {
    const existing = this.getActiveSlot();
    if (existing) return existing;
    const slotNumber = this.getLowestUnusedSlotNumber();
    const slot = createSlot(slotNumber, this.root.locale, this.firstLevelId);
    this.root.saves.push(slot);
    this.root.activeSaveId = slot.id;
    return slot;
  }

  private getLowestUnusedSlotNumber(): number {
    const used = new Set(this.root.saves.map((s) => s.slotNumber));
    let n = 1;
    while (used.has(n)) {
      n++;
    }
    return n;
  }

  hasSavedGames(): boolean {
    return this.root.saves.length > 0;
  }

  getSavedGames(): GameSaveSlot[] {
    return [...this.root.saves].sort((a, b) => b.updatedAt - a.updatedAt);
  }

  getActiveSaveId(): string | null {
    return this.root.activeSaveId;
  }

  getNextDefaultProfileDraft(): {
    explorerName: string;
    appearance: CharacterAppearance;
  } {
    const slotNumber = this.getLowestUnusedSlotNumber();
    return {
      explorerName: defaultNameForSlot(this.root.locale, slotNumber),
      appearance: defaultAppearanceForSlot(slotNumber),
    };
  }

  createNewGame(profile?: {
    explorerName?: string;
    appearance?: CharacterAppearance;
  }): UnifiedSave {
    const slotNumber = this.getLowestUnusedSlotNumber();
    const slot = createSlot(slotNumber, this.root.locale, this.firstLevelId);
    if (profile?.appearance) {
      slot.appearance = sanitizeAppearance(profile.appearance, slotNumber - 1);
    }
    if (typeof profile?.explorerName === 'string') {
      const trimmed = profile.explorerName.trim().slice(0, 18);
      const defaultName = defaultNameForSlot(this.root.locale, slotNumber);
      if (trimmed.length > 0) {
        slot.explorerName = trimmed;
        slot.hasCustomName = trimmed !== defaultName;
      }
    }
    this.root.saves.push(slot);
    this.root.activeSaveId = slot.id;
    this.persist();
    return this.getSave();
  }

  selectSave(saveId: string): boolean {
    const slot = this.root.saves.find((s) => s.id === saveId);
    if (!slot) return false;
    this.root.activeSaveId = saveId;
    slot.updatedAt = Date.now();
    this.persist();
    return true;
  }

  deleteSave(saveId: string): void {
    this.root.saves = this.root.saves.filter((s) => s.id !== saveId);
    if (this.root.activeSaveId === saveId) {
      this.root.activeSaveId = this.getSavedGames()[0]?.id ?? null;
    }
    this.persist();
  }

  getSave(): UnifiedSave {
    const slot =
      this.getActiveSlot() ?? createSlot(1, this.root.locale, this.firstLevelId);
    return {
      version: this.root.version,
      appearance: slot.appearance,
      explorerName: slot.explorerName,
      hasCustomName: slot.hasCustomName,
      locale: this.root.locale,
      bestStars: slot.bestStars,
      totalGemsCollected: slot.totalGemsCollected,
      unlockedLevelIds: slot.unlockedLevelIds,
      unlockAll: slot.unlockAll,
      lastLevelId: slot.lastLevelId,
      cameraMode: this.root.cameraMode,
      sfxEnabled: this.root.sfxEnabled,
      musicEnabled: this.root.musicEnabled,
      savedPlans: slot.savedPlans,
    };
  }

  setLocale(locale: Locale): void {
    this.root.locale = locale;
    for (const slot of this.root.saves) {
      if (!slot.hasCustomName) {
        slot.explorerName = defaultNameForSlot(locale, slot.slotNumber);
      }
    }
    this.persist();
  }

  setExplorerName(nextName: string): void {
    const slot = this.ensureActiveSlot();
    const trimmed = nextName.trim().slice(0, 18);
    if (trimmed.length === 0) {
      slot.hasCustomName = false;
      slot.explorerName = defaultNameForSlot(this.root.locale, slot.slotNumber);
    } else {
      slot.hasCustomName = true;
      slot.explorerName = trimmed;
    }
    slot.updatedAt = Date.now();
    this.persist();
  }

  updateAppearance(appearance: CharacterAppearance): void {
    const slot = this.ensureActiveSlot();
    slot.appearance = sanitizeAppearance(appearance, slot.slotNumber - 1);
    slot.updatedAt = Date.now();
    this.persist();
  }

  setCameraMode(mode: 'angled' | 'straight'): void {
    this.root.cameraMode = mode;
    this.persist();
  }

  setSfxEnabled(enabled: boolean): void {
    this.root.sfxEnabled = enabled;
    this.persist();
  }

  setMusicEnabled(enabled: boolean): void {
    this.root.musicEnabled = enabled;
    this.persist();
  }

  setUnlockAll(enabled: boolean): void {
    const slot = this.ensureActiveSlot();
    slot.unlockAll = enabled;
    slot.updatedAt = Date.now();
    this.persist();
  }

  setLastLevelId(levelId: string): void {
    const slot = this.ensureActiveSlot();
    slot.lastLevelId = levelId;
    slot.updatedAt = Date.now();
    this.persist();
  }

  isLevelUnlocked(levelId: string): boolean {
    const slot = this.getActiveSlot();
    if (!slot) {
      return Boolean(this.firstLevelId && levelId === this.firstLevelId);
    }
    if (slot.unlockAll) return true;
    if (this.firstLevelId && levelId === this.firstLevelId) return true;
    if ((slot.bestStars[levelId] ?? 0) > 0) return true;
    return slot.unlockedLevelIds.includes(levelId);
  }

  unlockLevel(levelId: string): void {
    const slot = this.ensureActiveSlot();
    if (!slot.unlockedLevelIds.includes(levelId)) {
      slot.unlockedLevelIds.push(levelId);
    }
    slot.updatedAt = Date.now();
    this.persist();
  }

  getBestStars(levelId: string): 0 | 1 | 2 | 3 {
    const slot = this.getActiveSlot();
    return slot ? (slot.bestStars[levelId] ?? 0) : 0;
  }

  recordStars(levelId: string, stars: 0 | 1 | 2 | 3, nextLevelId?: string | null): void {
    const slot = this.ensureActiveSlot();
    const prev = slot.bestStars[levelId] ?? 0;
    if (stars > prev) {
      slot.bestStars[levelId] = stars;
    }
    if (stars > 0 && nextLevelId && !slot.unlockedLevelIds.includes(nextLevelId)) {
      slot.unlockedLevelIds.push(nextLevelId);
    }
    slot.updatedAt = Date.now();
    this.persist();
  }

  getTotalGems(): number {
    const slot = this.getActiveSlot();
    return slot ? slot.totalGemsCollected : 0;
  }

  addGems(delta: number): number {
    if (delta <= 0) return this.getTotalGems();
    const slot = this.ensureActiveSlot();
    slot.totalGemsCollected = (slot.totalGemsCollected ?? 0) + Math.floor(delta);
    slot.updatedAt = Date.now();
    this.persist();
    return slot.totalGemsCollected;
  }

  getTotalStars(levelIds: string[]): number {
    const slot = this.getActiveSlot();
    if (!slot) return 0;
    let total = 0;
    for (const id of levelIds) {
      total += slot.bestStars[id] ?? 0;
    }
    return total;
  }

  getSavedPlan(level: LevelDef): ProgramSlots | null {
    const slot = this.getActiveSlot();
    const saved = slot?.savedPlans[level.id];
    if (!saved) return null;

    const allowNestedTotems = level.chapterId >= 4;
    const fitTrack = (track: TrackId, limit: number): (Instruction | null)[] => {
      const source = saved[track] ?? [];
      const out: (Instruction | null)[] = [];
      for (let i = 0; i < limit; i++) {
        const item = source[i] ?? null;
        const isTotemCall = item?.action === 'call1' || item?.action === 'call2';
        if (
          item &&
          level.allowedActions.includes(item.action) &&
          (track === 'main' || allowNestedTotems || !isTotemCall) &&
          (!item.condition || level.allowedSignals.includes(item.condition))
        ) {
          out.push({
            action: item.action,
            ...(item.condition ? { condition: item.condition } : {}),
          });
        } else {
          out.push(null);
        }
      }
      return out;
    };

    return {
      main: fitTrack('main', level.slotLimits.main),
      r1: fitTrack('r1', level.slotLimits.r1),
      r2: fitTrack('r2', level.slotLimits.r2),
    };
  }

  savePlan(levelId: string, plan: ProgramSlots): void {
    const slot = this.ensureActiveSlot();
    const cloneTrack = (arr: (Instruction | null)[]): (Instruction | null)[] =>
      arr.map((item) => (item ? { ...item } : null));
    slot.savedPlans[levelId] = {
      main: cloneTrack(plan.main),
      r1: cloneTrack(plan.r1),
      r2: cloneTrack(plan.r2),
    };
    slot.updatedAt = Date.now();
    this.persist();
  }
}
