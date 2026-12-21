import {
  ActionKind,
  GuidedTutorialStage,
  Instruction,
  LevelDef,
  ProgramSlots,
  SignalColor,
  SimulationResult,
  SimulationSnapshot,
  TrackId,
} from '../../core/types';
import {
  createEmptyProgram,
  countProgramBlocks,
  createInitialSnapshot,
  simulateProgram,
} from '../../core/simulator';
import { CHAPTERS } from '../../data/chapters';
import { getAllLevels } from '../../data/allLevels';
import { DioramaRenderer } from '../diorama/DioramaRenderer';
import {
  CharacterTurntablePreview,
  renderCharacterPortraitDataUrl,
} from '../diorama/CharacterModels';
import {
  AnimalSpecies,
  CharacterAppearance,
  DEFAULT_APPEARANCES,
  FUR_PALETTES,
  HEADBAND_COLORS,
  IDioramaRenderer,
  VEST_COLORS,
} from '../types';
import { Locale, TRANSLATIONS, TranslationBundle } from '../i18n/translations';
import { StoryStorage } from '../storage';
import { SoundManager } from '../audio/SoundManager';

type PlaybackSpeed = 1 | 2 | 4;

interface SlotPointer {
  track: TrackId;
  index: number;
}

interface DragState {
  src: SlotPointer;
  startX: number;
  startY: number;
  active: boolean;
  ghostEl: HTMLElement | null;
  target: SlotPointer | null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderSpeciesBadgeSvg(appearance: CharacterAppearance, size = 24): string {
  const src = renderCharacterPortraitDataUrl(appearance);
  return `<img class="hero-avatar-img" src="${src}" alt="" width="${size}" height="${size}" style="width:${size}px;height:${size}px" draggable="false" />`;
}

function renderSpeciesIconSvg(species: AnimalSpecies, size = 20): string {
  const preset = DEFAULT_APPEARANCES.find((a) => a.species === species) ?? {
    species,
    furPaletteId: FUR_PALETTES[species][0].id,
    headbandColor: 'none',
    vestColor: VEST_COLORS[0].color,
  };
  const src = renderCharacterPortraitDataUrl(preset);
  return `<img class="hero-avatar-img" src="${src}" alt="" width="${size}" height="${size}" style="width:${size}px;height:${size}px" draggable="false" />`;
}

function renderCharacterBustSvg(appearance: CharacterAppearance): string {
  const src = renderCharacterPortraitDataUrl(appearance);
  return `<img class="bust-portrait-img" src="${src}" alt="" draggable="false" />`;
}

function renderActionSvg(action: ActionKind, size = 22): string {
  switch (action) {
    case 'forward':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 19.5V5.5"/>
        <path d="M6.5 11L12 5.5L17.5 11"/>
      </svg>`;
    case 'left':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M16.5 19.5V14.5C16.5 11.7 14.3 9.5 11.5 9.5H5.5"/>
        <path d="M9.5 5.5L5 9.5L9.5 13.5"/>
      </svg>`;
    case 'right':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M7.5 19.5V14.5C7.5 11.7 9.7 9.5 12.5 9.5H18.5"/>
        <path d="M14.5 5.5L19 9.5L14.5 13.5"/>
      </svg>`;
    case 'call1':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 2.5L19 5.5L21.5 12L19 18.5L12 21.5L5 18.5L2.5 12L5 5.5L12 2.5Z" fill="rgba(255,255,255,0.18)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M12.6 8.2V16.2M10.1 10.1L12.6 8.2" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    case 'call2':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path d="M12 2.5L19 5.5L21.5 12L19 18.5L12 21.5L5 18.5L2.5 12L5 5.5L12 2.5Z" fill="rgba(255,255,255,0.18)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
        <path d="M9.6 10.3A2.4 2.4 0 0 1 14.3 10.8C14.3 12.4 11.8 13.5 9.5 15.9H14.5" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    case 'flip':
      return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
        <path d="M12 2.4L14.6 9.4L21.6 12L14.6 14.6L12 21.6L9.4 14.6L2.4 12L9.4 9.4L12 2.4Z"/>
      </svg>`;
  }
}

function renderSignalShapeSvg(signal: SignalColor, size = 10): string {
  switch (signal) {
    case 'amber':
      // Norse Sowilo (stepped lightning-sun rune)
      return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.5 2L5.2 7.5H10.8L5.5 14"/></svg>`;
    case 'coral':
      // Norse Othala (diamond crest with crossed twin legs)
      return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 13.8L11.5 6.8L8 2.4L4.5 6.8L11 13.8"/></svg>`;
    case 'sky':
      // Norse Algiz (three-pronged upright sky trident)
      return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2.2V14M8 7.6L3.4 3.4M8 7.6L12.6 3.4"/></svg>`;
  }
}

const CONFETTI_COLORS = [
  '#FFD43B',
  '#FF595E',
  '#4CC9F0',
  '#7BE854',
  '#B07CFF',
  '#FF9238',
] as const;

function renderConfettiHtml(): string {
  const pieces: string[] = [];
  for (let i = 0; i < 38; i++) {
    const left = ((i * 37 + 11) % 96) + 2;
    const delay = ((i * 17) % 18) * 0.08;
    const dur = 2.4 + ((i * 13) % 14) * 0.14;
    const color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    const isRibbon = i % 3 === 0;
    const w = isRibbon ? 7 : 10;
    const h = isRibbon ? 15 : 9;
    const rot = (i * 47) % 360;
    pieces.push(
      `<span class="confetti-piece" style="left:${left}%;width:${w}px;height:${h}px;background:${color};animation-delay:${delay.toFixed(2)}s;animation-duration:${dur.toFixed(2)}s;--c-rot:${rot}deg"></span>`,
    );
  }
  return `<div class="confetti-layer" aria-hidden="true">${pieces.join('')}</div>`;
}

function formatElapsedTime(totalSeconds: number): string {
  const clamped = Math.max(1, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function renderFloatingPointerSvg(): string {
  return `<span class="floating-action-arrow" aria-hidden="true">
    <svg width="30" height="30" viewBox="0 0 32 32" fill="none">
      <path d="M16 29L4.5 16.2C3.3 14.9 4.2 12.8 6 12.8H11V5.5C11 4.1 12.1 3 13.5 3H18.5C19.9 3 21 4.1 21 5.5V12.8H26C27.8 12.8 28.7 14.9 27.5 16.2L16 29Z" fill="#FFD43B" stroke="#7A3E00" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M13.5 5.2H18.5V14.2H24.2L16 23.5L7.8 14.2H13.5V5.2Z" fill="#FFF3A1" fill-opacity="0.55"/>
    </svg>
  </span>`;
}

let starUidCounter = 0;

function renderStarSvg(earned: boolean, className: string): string {
  // Plump, chubby, rounded-tip Om-Nom style 5-point star silhouette (64x64)
  const chubbyStarPath =
    'M29.9 10.4 Q32 6.2 34.1 10.4 L39.5 19.1 Q40.7 21.0 43.4 21.7 L53.0 24.1 Q57.6 25.2 54.2 28.2 L47.5 35.9 Q46.1 37.6 46.3 40.4 L47.0 50.2 Q47.5 54.8 43.4 52.5 L34.3 48.7 Q32.0 47.8 29.7 48.7 L20.6 52.5 Q16.5 54.8 17.0 50.2 L17.7 40.4 Q17.9 37.6 16.5 35.9 L9.8 28.2 Q6.4 25.2 11.0 24.1 L20.6 21.7 Q23.3 21.0 24.5 19.1 Z';

  if (earned) {
    const uid = ++starUidCounter;
    const bodyGrad = `omStarBody_${uid}`;
    const glossGrad = `omStarGloss_${uid}`;
    return `<svg class="star-svg is-earned ${className}" viewBox="0 0 64 68" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="${bodyGrad}" x1="18" y1="8" x2="46" y2="55" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFF380"/>
          <stop offset="42%" stop-color="#FFCA1A"/>
          <stop offset="100%" stop-color="#F08700"/>
        </linearGradient>
        <linearGradient id="${glossGrad}" x1="24" y1="10" x2="34" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#FFFFFF" stop-opacity="0.78"/>
          <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      <!-- 3D extruded caramel bottom lip -->
      <g transform="translate(0, 3.6)">
        <path d="${chubbyStarPath}" fill="#B35600" stroke="#9C4800" stroke-width="2.8" stroke-linejoin="round"/>
      </g>
      <!-- Plump golden star body -->
      <path d="${chubbyStarPath}" fill="url(#${bodyGrad})" stroke="#C46200" stroke-width="2.6" stroke-linejoin="round"/>
      <!-- Soft puffy upper dome sheen -->
      <path d="M30.5 11.8 Q32 9.0 33.5 11.8 L38.4 19.8 Q39.8 22.0 42.5 22.6 L50.2 24.5 Q40 28.5 28 29.5 Q18.5 30.2 13.5 24.6 L21.4 22.6 Q24.1 22.0 25.5 19.8 Z" fill="url(#${glossGrad})"/>
      <!-- Signature Om-Nom cartoon specular shine droplet & dot -->
      <ellipse cx="26.2" cy="19.5" rx="3.4" ry="1.9" transform="rotate(-32 26.2 19.5)" fill="#FFFFFF" fill-opacity="0.88"/>
      <circle cx="21.2" cy="24.2" r="1.4" fill="#FFFFFF" fill-opacity="0.82"/>
    </svg>`;
  }

  return `<svg class="star-svg is-missing ${className}" viewBox="0 0 64 68" fill="none" aria-hidden="true">
    <path d="${chubbyStarPath}" fill="none" stroke="currentColor" stroke-width="4.2" stroke-dasharray="6.2 5.4" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

export class GameApp {
  private root: HTMLElement;
  private allLevels: LevelDef[];
  private storage: StoryStorage;
  private sound: SoundManager;
  private renderer!: IDioramaRenderer;
  private resizeObserver: ResizeObserver | null = null;

  private currentLevel!: LevelDef;
  private program!: ProgramSlots;
  private selectedSlot: SlotPointer = { track: 'main', index: 0 };
  private pendingSignal: SignalColor | null = null;

  private simulationResult: SimulationResult | null = null;
  private snapshotIndex = 0;
  private isPlaying = false;
  private speed: PlaybackSpeed = 1;
  private playTimerId: number | null = null;
  private victoryDelayId: number | null = null;
  private showVictoryToast = false;
  private levelStartedAtMs = Date.now();
  private lastWinElapsedSec = 1;
  private tutorialDismissed = false;
  private showStartScreen = true;

  private openModal: 'none' | 'menu' | 'levels' | 'wardrobe' | 'saves' | 'options' | 'new-game' =
    'none';
  private levelsModalView: 'chapter' | 'chapters' = 'chapter';
  private viewingChapterId = 1;
  private newGameDraft: {
    explorerName: string;
    appearance: CharacterAppearance;
  } | null = null;
  private dragState: DragState | null = null;
  private turntablePreview: CharacterTurntablePreview | null = null;
  private turntableResizeObserver: ResizeObserver | null = null;

  // Permanent DOM containers so WebGL canvas & tutorial speech bubble never flash on re-render
  private canvasHostEl!: HTMLElement;
  private hudEl!: HTMLElement;
  private stageOverlayEl!: HTMLElement;
  private dockWrapEl!: HTMLElement;
  private tutorialHostEl!: HTMLElement;
  private dockContentEl!: HTMLElement;
  private modalRootEl!: HTMLElement;
  private transitionVeilEl!: HTMLElement;
  private transitionTimerId: number | null = null;
  private hintArrowRafId: number | null = null;
  private lastBustSignature = '';

  constructor(root: HTMLElement) {
    this.root = root;
    this.allLevels = getAllLevels();
    const firstLevelId = this.allLevels[0]?.id ?? null;
    this.storage = new StoryStorage(firstLevelId);
    const initialSave = this.storage.getSave();
    this.sound = new SoundManager(initialSave.sfxEnabled, initialSave.musicEnabled);
    this.syncMusicContext();

    this.buildShell();
    this.renderer = new DioramaRenderer(this.canvasHostEl);
    this.renderer.setCameraMode(initialSave.cameraMode);
    this.renderer.setPlayerAppearance(initialSave.appearance);

    this.bindGlobalEvents();

    const startLevel = this.resolveInitialLevel();
    this.loadLevel(startLevel);
  }

  private get locale(): Locale {
    return this.storage.getSave().locale;
  }

  private get t(): TranslationBundle {
    return TRANSLATIONS[this.locale];
  }

  private syncMusicContext(): void {
    // Only play title-menu music when actually on the Start Screen!
    // Opening Menu / Story Map / Saved Games while inside gameplay keeps the game music playing.
    if (this.showStartScreen) {
      this.sound.setMusicTrack('menu');
      return;
    }
    const chapterId = this.currentLevel?.chapterId ?? 1;
    this.sound.setMusicTrack(chapterId >= 7 ? 'tribal' : chapterId >= 4 ? 'ruins' : 'game');
  }

  private runScreenTransition(onMidpoint: () => void): void {
    if (this.transitionTimerId !== null) {
      window.clearTimeout(this.transitionTimerId);
      this.transitionTimerId = null;
    }
    this.transitionVeilEl.classList.add('is-active');
    this.transitionTimerId = window.setTimeout(() => {
      this.transitionTimerId = null;
      onMidpoint();
      // Hold one animation frame so new DOM paints behind the veil before fading out smoothly
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          this.transitionVeilEl.classList.remove('is-active');
        });
      });
    }, 260);
  }

  private resolveInitialLevel(): LevelDef {
    const save = this.storage.getSave();
    const found = this.allLevels.find(
      (lvl) => lvl.id === save.lastLevelId && this.storage.isLevelUnlocked(lvl.id),
    );
    return found ?? this.allLevels[0];
  }

  private buildShell(): void {
    this.root.innerHTML = '';
    const shell = document.createElement('div');
    shell.className = 'game-shell';

    this.canvasHostEl = document.createElement('div');
    this.canvasHostEl.className = 'stage-canvas-host';

    this.hudEl = document.createElement('header');
    this.hudEl.className = 'hud-bar';

    this.stageOverlayEl = document.createElement('div');
    this.stageOverlayEl.className = 'stage-overlay-layer';

    this.dockWrapEl = document.createElement('section');
    this.dockWrapEl.className = 'bottom-dock-wrap';

    this.tutorialHostEl = document.createElement('div');
    this.tutorialHostEl.className = 'tutorial-host-layer';

    this.dockContentEl = document.createElement('div');
    this.dockContentEl.className = 'dock-cards-stack';

    this.dockWrapEl.appendChild(this.tutorialHostEl);
    this.dockWrapEl.appendChild(this.dockContentEl);

    this.modalRootEl = document.createElement('div');
    this.modalRootEl.className = 'modal-root';

    this.transitionVeilEl = document.createElement('div');
    this.transitionVeilEl.className = 'screen-transition-veil';
    this.transitionVeilEl.setAttribute('aria-hidden', 'true');

    shell.appendChild(this.canvasHostEl);
    shell.appendChild(this.hudEl);
    shell.appendChild(this.stageOverlayEl);
    shell.appendChild(this.dockWrapEl);
    shell.appendChild(this.modalRootEl);
    shell.appendChild(this.transitionVeilEl);

    this.root.appendChild(shell);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.renderer.resize();
      });
      this.resizeObserver.observe(this.canvasHostEl);
    }
  }

  private handleAudioUnlock = (): void => {
    this.sound.unlock();
  };

  private bindGlobalEvents(): void {
    window.addEventListener('resize', this.handleWindowResize);
    window.addEventListener('pointerdown', this.handleAudioUnlock, { passive: true });
    window.addEventListener('keydown', this.handleAudioUnlock, { passive: true });
    window.addEventListener('keydown', this.handleWindowKeyDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerCancel);

    this.hudEl.addEventListener('click', this.handleHudClick);
    this.stageOverlayEl.addEventListener('click', this.handleStageOverlayClick);
    this.dockWrapEl.addEventListener('click', this.handleDockClick);
    this.dockWrapEl.addEventListener('pointerdown', this.handleDockPointerDown);
    this.dockWrapEl.addEventListener('keydown', this.handleDockKeyDown);
    this.modalRootEl.addEventListener('click', this.handleModalClick);
    this.modalRootEl.addEventListener('input', this.handleModalInput);
    this.modalRootEl.addEventListener('keydown', this.handleModalKeyDown);
  }

  private handleWindowResize = (): void => {
    this.renderer.resize();
    this.turntablePreview?.resize();
    this.syncCameraFraming();
  };

  dispose(): void {
    this.stopPlayback();
    this.stopHintArrowSync();
    this.clearVictoryDelay();
    if (this.transitionTimerId !== null) {
      window.clearTimeout(this.transitionTimerId);
      this.transitionTimerId = null;
    }
    this.cleanupDragGhost();
    this.disposeTurntable();
    this.resizeObserver?.disconnect();
    window.removeEventListener('resize', this.handleWindowResize);
    window.removeEventListener('pointerdown', this.handleAudioUnlock);
    window.removeEventListener('keydown', this.handleAudioUnlock);
    window.removeEventListener('keydown', this.handleWindowKeyDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);
    this.sound.dispose();
    this.renderer.dispose();
  }

  private disposeTurntable(): void {
    this.turntableResizeObserver?.disconnect();
    this.turntableResizeObserver = null;
    if (this.turntablePreview) {
      this.turntablePreview.dispose();
      this.turntablePreview = null;
    }
  }

  private loadLevel(level: LevelDef): void {
    this.stopPlayback();
    this.clearVictoryDelay();

    this.currentLevel = level;
    if (!this.showStartScreen) {
      this.storage.setLastLevelId(level.id);
    }

    const saved = this.storage.getSavedPlan(level);
    this.program = saved ?? createEmptyProgram(level.slotLimits);
    this.selectedSlot = { track: 'main', index: 0 };
    this.pendingSignal = null;
    this.simulationResult = null;
    this.snapshotIndex = 0;
    this.showVictoryToast = false;
    this.levelStartedAtMs = Date.now();
    this.tutorialDismissed = false;
    this.syncGuidedCursor();

    const initial = createInitialSnapshot(level);
    this.renderer.setBiome(level.biome);
    this.renderer.loadLevel(level, initial);

    this.renderAll();
  }

  private getCurrentSnapshot(): SimulationSnapshot {
    if (this.simulationResult && this.simulationResult.snapshots[this.snapshotIndex]) {
      return this.simulationResult.snapshots[this.snapshotIndex];
    }
    return createInitialSnapshot(this.currentLevel);
  }

  private onProgramEdited(): void {
    const wasMidRun = this.isPlaying || this.snapshotIndex > 0;
    this.stopPlayback();
    this.clearVictoryDelay();
    this.showVictoryToast = false;
    this.simulationResult = null;
    this.snapshotIndex = 0;
    this.storage.savePlan(this.currentLevel.id, this.program);
    if (wasMidRun) {
      this.renderer.applySnapshot(createInitialSnapshot(this.currentLevel), 180);
    }
    this.renderGameplayZones();
  }

  private getTrackArray(track: TrackId): (Instruction | null)[] {
    return this.program[track];
  }

  private getSelectedInstruction(): Instruction | null {
    const arr = this.getTrackArray(this.selectedSlot.track);
    return arr[this.selectedSlot.index] ?? null;
  }

  private isNestedTotemAllowed(): boolean {
    return this.currentLevel.chapterId >= 5;
  }

  private isGuidedSpotlightLevel(): boolean {
    const tut = this.currentLevel.tutorial;
    return Boolean(tut?.spotlightSteps || tut?.guidedStages?.length);
  }

  private syncGuidedCursor(): void {
    const guided = this.getActiveGuidedState();
    if (guided.mode === 'guided-stage') {
      this.selectedSlot = {
        track: guided.stage.track,
        index: guided.firstMissingIndex,
      };
    } else if (guided.mode === 'select-actions') {
      const firstEmpty = this.program.main.findIndex((s) => s === null);
      if (firstEmpty !== -1) {
        this.selectedSlot = { track: 'main', index: firstEmpty };
      }
    }
  }

  private advanceCursorAfterInsert(track: TrackId, insertedIndex: number): void {
    const arr = this.getTrackArray(track);
    for (let i = insertedIndex + 1; i < arr.length; i++) {
      if (arr[i] === null) {
        this.selectedSlot = { track, index: i };
        return;
      }
    }
    for (let i = 0; i < insertedIndex; i++) {
      if (arr[i] === null) {
        this.selectedSlot = { track, index: i };
        return;
      }
    }
    // When finishing a Totem track (r1 / r2), automatically hop up to the first empty slot in Main Path!
    if (track !== 'main') {
      const mainEmpty = this.program.main.findIndex((s) => s === null);
      if (mainEmpty !== -1) {
        this.selectedSlot = { track: 'main', index: mainEmpty };
        return;
      }
    }
    this.selectedSlot = {
      track,
      index: Math.min(insertedIndex + 1, Math.max(0, arr.length - 1)),
    };
  }

  private insertAction(action: ActionKind): void {
    const { track, index } = this.selectedSlot;
    if (
      (action === 'call1' || action === 'call2') &&
      track !== 'main' &&
      !this.isNestedTotemAllowed()
    ) {
      return;
    }
    const arr = this.getTrackArray(track);
    if (index < 0 || index >= arr.length) return;

    const existing = arr[index];
    const condition = this.pendingSignal ?? existing?.condition;
    arr[index] = condition ? { action, condition } : { action };
    this.pendingSignal = null;

    this.sound.playActionInsert(index);
    const tut = this.currentLevel.tutorial;
    if (
      tut &&
      !this.isGuidedSpotlightLevel() &&
      tut.highlightPalette === action
    ) {
      this.tutorialDismissed = true;
    }

    this.advanceCursorAfterInsert(track, index);
    this.syncGuidedCursor();
    this.onProgramEdited();
  }

  private toggleSignalOnSelection(signal: SignalColor): void {
    const { track, index } = this.selectedSlot;
    const arr = this.getTrackArray(track);
    const existing = arr[index];
    this.sound.playRuneToggle();
    const tut = this.currentLevel.tutorial;
    if (
      tut &&
      !tut.spotlightSteps &&
      !tut.guidedStages?.length &&
      tut.highlightPalette === signal
    ) {
      this.tutorialDismissed = true;
    }
    if (existing) {
      if (existing.condition === signal) {
        arr[index] = { action: existing.action };
      } else {
        arr[index] = { action: existing.action, condition: signal };
      }
      this.pendingSignal = null;
      this.onProgramEdited();
    } else {
      this.pendingSignal = this.pendingSignal === signal ? null : signal;
      this.renderDock();
    }
  }

  private clearSlot(track: TrackId, index: number): void {
    const arr = this.getTrackArray(track);
    if (index < 0 || index >= arr.length) return;
    if (arr[index] === null) return;
    arr[index] = null;
    this.selectedSlot = { track, index };
    this.pendingSignal = null;
    this.sound.playDeleteSwoosh(false);
    this.onProgramEdited();
  }

  private clearAllSlots(): void {
    this.program = createEmptyProgram(this.currentLevel.slotLimits);
    this.selectedSlot = { track: 'main', index: 0 };
    this.pendingSignal = null;
    this.syncGuidedCursor();
    this.sound.playDeleteSwoosh(true);
    this.onProgramEdited();
  }

  private ensureSimulated(): SimulationResult {
    if (!this.simulationResult) {
      this.simulationResult = simulateProgram(this.currentLevel, this.program);
      this.snapshotIndex = 0;
    }
    return this.simulationResult;
  }

  private togglePlayPause(): void {
    if (this.isPlaying) {
      this.sound.playMenuClick();
      this.stopPlayback();
      this.renderGameplayZones();
      return;
    }

    const result = this.ensureSimulated();
    if (result.snapshots.length <= 1) {
      this.snapshotIndex = 0;
      this.renderGameplayZones();
      return;
    }

    this.sound.playRunStart();
    this.showVictoryToast = false;
    this.clearVictoryDelay();

    if (this.snapshotIndex >= result.snapshots.length - 1) {
      this.snapshotIndex = 0;
      this.renderer.applySnapshot(result.snapshots[0], 140);
    }

    if (this.currentLevel.tutorial && !this.isGuidedSpotlightLevel()) {
      this.tutorialDismissed = true;
    }

    this.isPlaying = true;
    this.renderGameplayZones();
    this.scheduleNextTick();
  }

  private scheduleNextTick(): void {
    if (!this.isPlaying || !this.simulationResult) return;
    const tickMs = Math.round(520 / this.speed);
    this.playTimerId = window.setTimeout(() => {
      this.playTimerId = null;
      if (!this.isPlaying || !this.simulationResult) return;

      if (this.snapshotIndex < this.simulationResult.snapshots.length - 1) {
        const prevSnap = this.simulationResult.snapshots[this.snapshotIndex];
        this.snapshotIndex++;
        const snap = this.simulationResult.snapshots[this.snapshotIndex];

        const prevGemCount = prevSnap.bonusCollectedMask
          ? prevSnap.bonusCollectedMask.filter(Boolean).length
          : prevSnap.bonusCollected
            ? 1
            : 0;
        const nextGemCount = snap.bonusCollectedMask
          ? snap.bonusCollectedMask.filter(Boolean).length
          : snap.bonusCollected
            ? 1
            : 0;
        if (nextGemCount > prevGemCount) {
          this.sound.playGemPickup();
          const newTotal = this.storage.addGems(nextGemCount - prevGemCount);
          this.animateGemCounter(newTotal);
        }
        if (
          prevSnap.bridgeOpen[1] !== snap.bridgeOpen[1] ||
          prevSnap.bridgeOpen[2] !== snap.bridgeOpen[2]
        ) {
          window.setTimeout(() => this.sound.playSwitchClick(), 95);
        }
        if (snap.status === 'failed_hazard') {
          this.sound.playWaterSplash();
        } else if (snap.player.leaped || snap.twin?.leaped) {
          this.sound.playBouncePad();
        } else if (snap.player.bonkedWall || snap.twin?.bonkedWall) {
          this.sound.playWallBump();
        } else if (
          snap.player.x !== prevSnap.player.x ||
          snap.player.y !== prevSnap.player.y ||
          snap.player.dir !== prevSnap.player.dir
        ) {
          this.sound.playStepMove();
        }

        this.renderer.applySnapshot(snap, Math.max(85, Math.round(tickMs * 0.85)));
        this.renderGameplayZones();

        if (this.snapshotIndex >= this.simulationResult.snapshots.length - 1) {
          this.handleReachedSimulationEnd();
        } else {
          this.scheduleNextTick();
        }
      } else {
        this.handleReachedSimulationEnd();
      }
    }, tickMs);
  }

  private resetPlayback(recenterCamera = false): void {
    this.stopPlayback();
    this.clearVictoryDelay();
    this.showVictoryToast = false;
    this.simulationResult = null;
    this.snapshotIndex = 0;
    if (this.dragState?.ghostEl) {
      this.dragState.ghostEl.remove();
    }
    this.dragState = null;

    const freshInitial = createInitialSnapshot(this.currentLevel);
    this.renderer.applySnapshot(freshInitial, 0);
    if (recenterCamera) {
      this.renderer.recenterOnPlayer?.();
    }
    this.renderGameplayZones();
  }

  private cycleSpeed(): void {
    this.speed = this.speed === 1 ? 2 : this.speed === 2 ? 4 : 1;
    this.renderDock();
  }

  private stopPlayback(): void {
    this.isPlaying = false;
    if (this.playTimerId !== null) {
      window.clearTimeout(this.playTimerId);
      this.playTimerId = null;
    }
  }

  private clearVictoryDelay(): void {
    if (this.victoryDelayId !== null) {
      window.clearTimeout(this.victoryDelayId);
      this.victoryDelayId = null;
    }
  }

  private handleReachedSimulationEnd(): void {
    this.stopPlayback();
    if (!this.simulationResult) return;

    if (this.simulationResult.finalStatus === 'won') {
      this.tutorialDismissed = true;
      this.lastWinElapsedSec = Math.max(
        1,
        Math.round((Date.now() - this.levelStartedAtMs) / 1000),
      );
      this.sound.playVictory(this.simulationResult.starsEarned as 1 | 2 | 3);
      const nextLevel = this.getNextStoryLevel();
      this.storage.recordStars(
        this.currentLevel.id,
        this.simulationResult.starsEarned,
        nextLevel?.id ?? null,
      );
      const expectedIndex = this.snapshotIndex;
      this.victoryDelayId = window.setTimeout(() => {
        this.victoryDelayId = null;
        if (this.snapshotIndex === expectedIndex && this.simulationResult?.finalStatus === 'won') {
          this.showVictoryToast = true;
          this.renderStageOverlay();
          this.renderHud();
        }
      }, 300);
    } else if (
      this.simulationResult.finalStatus === 'failed_loop' ||
      this.simulationResult.finalStatus === 'finished_incomplete'
    ) {
      this.sound.playOops();
    }
    this.renderGameplayZones();
  }

  private getNextStoryLevel(): LevelDef | null {
    const idx = this.allLevels.findIndex((l) => l.id === this.currentLevel.id);
    if (idx >= 0 && idx + 1 < this.allLevels.length) {
      return this.allLevels[idx + 1];
    }
    return null;
  }

  private toggleLanguage(): void {
    const nextLocale: Locale = this.locale === 'en' ? 'es' : 'en';
    this.storage.setLocale(nextLocale);
    this.renderAll();
  }

  private toggleCamera(): void {
    const current = this.renderer.getCameraMode();
    const next = current === 'angled' ? 'straight' : 'angled';
    this.renderer.setCameraMode(next);
    this.storage.setCameraMode(next);
    const camBtn = this.modalRootEl.querySelector<HTMLButtonElement>('[data-action="toggle-camera"]');
    if (camBtn) {
      camBtn.textContent = next === 'angled' ? this.t.camera3D : this.t.cameraTop;
    } else if (this.openModal === 'options') {
      this.renderModal();
    }
  }

  private formatHeroModalTitle(explorerName: string): string {
    const trimmed = explorerName.trim();
    if (!trimmed) return this.t.characterShort;
    return this.locale === 'es' ? `Héroe de ${trimmed}` : `${trimmed}'s Hero`;
  }

  private getActiveCustomizerProfile(): {
    explorerName: string;
    appearance: CharacterAppearance;
  } {
    if (this.openModal === 'new-game' && this.newGameDraft) {
      return this.newGameDraft;
    }
    const save = this.storage.getSave();
    return {
      explorerName: save.explorerName,
      appearance: save.appearance,
    };
  }

  private applyAppearance(next: CharacterAppearance): void {
    if (this.openModal === 'new-game' && this.newGameDraft) {
      this.newGameDraft = {
        ...this.newGameDraft,
        appearance: { ...next },
      };
      this.turntablePreview?.setAppearance(this.newGameDraft.appearance);
      this.renderCustomizerControls();
      return;
    }

    this.storage.updateAppearance(next);
    const updated = this.storage.getSave().appearance;
    this.renderer.setPlayerAppearance(updated);
    this.turntablePreview?.setAppearance(updated);
    if (!this.showStartScreen) {
      this.renderHud();
      const bustHtml = renderCharacterBustSvg(updated);
      const bustSig = `${updated.species}|${updated.furPaletteId}|${updated.headbandColor}|${updated.vestColor}`;
      const tutorialBust = this.tutorialHostEl.querySelector<HTMLElement>('.bust-portrait-frame');
      if (tutorialBust) {
        tutorialBust.innerHTML = bustHtml;
        this.lastBustSignature = bustSig;
      }
      const hintBannerAvatar = this.stageOverlayEl.querySelector<HTMLElement>('.hint-banner-avatar');
      if (hintBannerAvatar) {
        hintBannerAvatar.innerHTML = bustHtml;
      }
      const pathAvatar = this.dockContentEl.querySelector<HTMLElement>('[data-path-avatar]');
      if (pathAvatar) {
        pathAvatar.innerHTML = renderSpeciesBadgeSvg(updated, 19);
      }
    }
    if (this.openModal === 'wardrobe') {
      this.renderCustomizerControls();
    }
  }

  // =========================================================
  // RENDERING
  // =========================================================
  private renderAll(): void {
    this.syncMusicContext();
    this.renderGameplayZones();
    this.renderModal();
  }

  private isHintBannerActive(): boolean {
    return (
      !this.showStartScreen &&
      Boolean(this.currentLevel.tutorial) &&
      !this.isGuidedSpotlightLevel() &&
      !this.tutorialDismissed &&
      !this.isPlaying &&
      !this.showVictoryToast &&
      this.snapshotIndex === 0
    );
  }

  private syncCameraFraming(): void {
    const isWonHold =
      this.showVictoryToast ||
      (!this.isPlaying && this.simulationResult?.finalStatus === 'won');
    if (this.showStartScreen || isWonHold) {
      this.renderer.setVerticalOffsetRatio?.(0);
      return;
    }
    if (this.isHintBannerActive()) {
      // Keep the island framed cleanly above the bottom Hint bar (smooth transition into the dock)
      const isPortraitMobile =
        window.innerWidth <= 640 && window.innerHeight > window.innerWidth;
      this.renderer.setVerticalOffsetRatio?.(isPortraitMobile ? 0.16 : 0.10);
      return;
    }
    const isPortraitMobile =
      window.innerWidth <= 640 && window.innerHeight > window.innerWidth;
    // Compensate for the bottom controls dock so the maze is centered in the visible play space!
    this.renderer.setVerticalOffsetRatio?.(isPortraitMobile ? 0.24 : 0.15);
  }

  private stopHintArrowSync(): void {
    if (this.hintArrowRafId !== null) {
      cancelAnimationFrame(this.hintArrowRafId);
      this.hintArrowRafId = null;
    }
  }

  private startHintArrowSync(): void {
    this.stopHintArrowSync();
    const updatePos = () => {
      if (!this.isHintBannerActive()) {
        this.hintArrowRafId = null;
        return;
      }
      const arrowEl = this.stageOverlayEl.querySelector<HTMLElement>('.hint-hero-arrow');
      const pos = this.renderer.getPlayerScreenPosition?.();
      if (arrowEl && pos) {
        arrowEl.style.left = `${Math.round(pos.x)}px`;
        arrowEl.style.top = `${Math.round(pos.y)}px`;
        arrowEl.style.opacity = '1';
      }
      this.hintArrowRafId = requestAnimationFrame(updatePos);
    };
    this.hintArrowRafId = requestAnimationFrame(updatePos);
  }

  private renderGameplayZones(): void {
    const isWonHold =
      this.showVictoryToast ||
      (!this.isPlaying && this.simulationResult?.finalStatus === 'won');
    const isHintBanner = this.isHintBannerActive();
    this.hudEl.style.display = this.showStartScreen || this.showVictoryToast ? 'none' : '';
    this.dockWrapEl.style.display =
      this.showStartScreen || isWonHold || isHintBanner ? 'none' : '';
    this.syncCameraFraming();
    if (this.showStartScreen) {
      this.stopHintArrowSync();
      this.stageOverlayEl.classList.remove('is-spotlighting', 'is-victory-open');
      this.renderStartScreenOverlay();
      return;
    }
    this.renderHud();
    this.renderStageOverlay();
    if (!isWonHold && !isHintBanner) {
      this.renderDock();
    }
  }

  private renderStartScreenOverlay(): void {
    const t = this.t;
    const hasSaves = this.storage.hasSavedGames();
    const musicOn = this.storage.getSave().musicEnabled;

    const existingOverlay = this.stageOverlayEl.querySelector<HTMLElement>('.start-screen-overlay');
    if (existingOverlay && existingOverlay.dataset.hasSaves === String(hasSaves)) {
      const logoImg = existingOverlay.querySelector<HTMLImageElement>('.title-logo-img');
      if (logoImg) logoImg.alt = t.appTitle;
      const continueLabel = existingOverlay.querySelector<HTMLElement>(
        '[data-action="title-continue"] .ctr-pill-label',
      );
      if (continueLabel) continueLabel.textContent = t.continueGame;
      const newGameLabel = existingOverlay.querySelector<HTMLElement>(
        '[data-action="title-new-game"] .ctr-pill-label',
      );
      if (newGameLabel) newGameLabel.textContent = t.newGame;
      const optionsLabel = existingOverlay.querySelector<HTMLElement>(
        '[data-action="title-options"] .ctr-pill-label',
      );
      if (optionsLabel) optionsLabel.textContent = t.options;
      this.updateTitleMusicButton(musicOn);
      return;
    }

    const pillsHtml = hasSaves
      ? `
        <button type="button" class="ctr-pill-btn" data-action="title-continue">
          <span class="ctr-pill-label">${escapeHtml(t.continueGame)}</span>
        </button>
        <button type="button" class="ctr-pill-btn" data-action="title-new-game">
          <span class="ctr-pill-label">${escapeHtml(t.newGame)}</span>
        </button>
        <button type="button" class="ctr-pill-btn" data-action="title-options">
          <span class="ctr-pill-label">${escapeHtml(t.options)}</span>
        </button>
      `
      : `
        <button type="button" class="ctr-pill-btn" data-action="title-new-game">
          <span class="ctr-pill-label">${escapeHtml(t.newGame)}</span>
        </button>
        <button type="button" class="ctr-pill-btn" data-action="title-options">
          <span class="ctr-pill-label">${escapeHtml(t.options)}</span>
        </button>
      `;

    const musicIconSvg = this.renderTitleMusicIconSvg(musicOn);

    this.stageOverlayEl.innerHTML = `
      <div class="start-screen-overlay" data-has-saves="${hasSaves}">
        <button
          type="button"
          class="title-music-btn ${musicOn ? '' : 'is-off'}"
          data-action="toggle-music"
          aria-pressed="${musicOn}"
          aria-label="${escapeHtml(t.musicLabel)}: ${escapeHtml(musicOn ? t.onLabel : t.offLabel)}"
          title="${escapeHtml(t.musicLabel)}: ${escapeHtml(musicOn ? t.onLabel : t.offLabel)}"
        >
          ${musicIconSvg}
        </button>
        <div class="title-logo-wrap">
          <img class="title-logo-img" src="/images/logo-island-steps.png?v=2" alt="${escapeHtml(t.appTitle)}" />
        </div>
        <div class="title-pill-stack">
          ${pillsHtml}
        </div>
      </div>
    `;
  }

  private renderTitleMusicIconSvg(musicOn: boolean): string {
    return musicOn
      ? `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 18V5l12-2v13"/>
          <circle cx="6" cy="18" r="3"/>
          <circle cx="18" cy="16" r="3"/>
        </svg>`
      : `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M9 18V5l12-2v13" opacity="0.55"/>
          <circle cx="6" cy="18" r="3" opacity="0.55"/>
          <circle cx="18" cy="16" r="3" opacity="0.55"/>
          <line x1="3" y1="3" x2="21" y2="21" stroke-width="2.7"/>
        </svg>`;
  }

  private updateTitleMusicButton(musicOn: boolean): void {
    const btn = this.stageOverlayEl.querySelector<HTMLButtonElement>('.title-music-btn');
    if (!btn) {
      this.renderStartScreenOverlay();
      return;
    }
    const t = this.t;
    const label = `${t.musicLabel}: ${musicOn ? t.onLabel : t.offLabel}`;
    btn.classList.toggle('is-off', !musicOn);
    btn.setAttribute('aria-pressed', String(musicOn));
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
    btn.innerHTML = this.renderTitleMusicIconSvg(musicOn);
  }

  private animateGemCounter(newTotal: number): void {
    const pill = this.hudEl.querySelector<HTMLElement>('.hud-gem-pill');
    const numEl = this.hudEl.querySelector<HTMLElement>('.hud-gem-num');
    if (!pill || !numEl) return;
    numEl.textContent = String(newTotal);
    pill.classList.remove('is-gem-glow');
    numEl.classList.remove('is-num-roll');
    // Force reflow so rapid consecutive pickups re-trigger the smooth glow cleanly
    void pill.offsetWidth;
    pill.classList.add('is-gem-glow');
    numEl.classList.add('is-num-roll');
  }

  private renderHud(): void {
    const t = this.t;
    const lvl = this.currentLevel;
    const save = this.storage.getSave();
    const bestStars = this.storage.getBestStars(lvl.id);
    const totalGems = this.storage.getTotalGems();

    const starsHtml = [1, 2, 3]
      .map((n) => renderStarSvg(n <= bestStars, 'hud-star'))
      .join('');

    this.hudEl.innerHTML = `
      <div class="hud-left-group">
        <button type="button" class="hud-round-btn hud-hero-btn glossy-3d" data-action="open-wardrobe" aria-label="${escapeHtml(t.customizeCharacter)}" title="${escapeHtml(save.explorerName)}">
          ${renderSpeciesBadgeSvg(save.appearance, 24)}
        </button>

        <button type="button" class="hud-round-btn glossy-3d" data-action="reset-recenter" aria-label="${escapeHtml(t.reset)}" title="${escapeHtml(t.reset)}">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M4 12a8 8 0 1 0 2.6-5.8L4 8.5"/>
            <path d="M4 3.5V8.5H9"/>
          </svg>
        </button>
      </div>

      <button type="button" class="hud-island-badge glossy-3d" data-action="open-levels" aria-label="${escapeHtml(t.islands)}">
        <span class="hud-island-code">${lvl.chapterId}-${lvl.orderInChapter}</span>
        <span class="hud-stars">${starsHtml}</span>
      </button>

      <div class="hud-right-col">
        <button type="button" class="hud-round-btn glossy-3d" data-action="open-menu" aria-label="${escapeHtml(t.menu)}" title="${escapeHtml(t.menu)}">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">
            <line x1="4.5" y1="6.5" x2="19.5" y2="6.5"/>
            <line x1="4.5" y1="12" x2="19.5" y2="12"/>
            <line x1="4.5" y1="17.5" x2="19.5" y2="17.5"/>
          </svg>
        </button>

        <div class="hud-gem-pill" aria-label="Gems: ${totalGems}">
          <span class="hud-gem-3d-stage" aria-hidden="true">
            <span class="hud-gem-3d-body">
              <svg class="hud-gem-layer hud-gem-layer-back" width="28" height="28" viewBox="0 0 32 32" fill="none">
                <polygon points="16,2 28,16 16,30 4,16" fill="#7c0b44"/>
              </svg>
              <svg class="hud-gem-layer hud-gem-layer-mid" width="28" height="28" viewBox="0 0 32 32" fill="none">
                <polygon points="16,2 28,16 16,30 4,16" fill="#be1668"/>
              </svg>
              <svg class="hud-gem-layer hud-gem-layer-front" width="28" height="28" viewBox="0 0 32 32" fill="none">
                <!-- Top-left bright facet -->
                <polygon points="16,2 4,16 11,15" fill="#ff9ed2"/>
                <!-- Top-center crown facet -->
                <polygon points="16,2 11,15 21,15" fill="#ff52ab"/>
                <!-- Top-right facet -->
                <polygon points="16,2 21,15 28,16" fill="#e62583"/>
                <!-- Bottom-left facet -->
                <polygon points="4,16 11,15 16,30" fill="#d91e7a"/>
                <!-- Bottom-center facet -->
                <polygon points="11,15 21,15 16,30" fill="#b41262"/>
                <!-- Bottom-right deep shadow facet -->
                <polygon points="21,15 28,16 16,30" fill="#8d0c4c"/>
                <!-- Crisp inner specular table -->
                <polygon points="16,6 12,15 16,13.5 20,15" fill="rgba(255,255,255,0.45)"/>
                <!-- Facet ridges & outer rim -->
                <polygon points="16,2 28,16 16,30 4,16" fill="none" stroke="#ffd8ee" stroke-width="1.35" stroke-linejoin="round"/>
                <polyline points="4,16 11,15 21,15 28,16" fill="none" stroke="rgba(255,235,247,0.55)" stroke-width="0.9"/>
              </svg>
              <span class="hud-gem-glint"></span>
            </span>
          </span>
          <span class="hud-gem-num">${totalGems}</span>
        </div>
      </div>
    `;
  }

  private getActiveGuidedState():
    | { mode: 'none' }
    | { mode: 'select-actions' }
    | { mode: 'press-play' }
    | {
        mode: 'guided-stage';
        stage: GuidedTutorialStage;
        firstMissingIndex: number;
      } {
    const tutorial = this.currentLevel.tutorial;
    const isGuided = this.isGuidedSpotlightLevel();
    if (
      !tutorial ||
      (!isGuided && this.tutorialDismissed) ||
      this.isPlaying ||
      this.showVictoryToast ||
      this.snapshotIndex > 0
    ) {
      return { mode: 'none' };
    }

    if (tutorial.guidedStages?.length) {
      for (const stage of tutorial.guidedStages) {
        const arr = this.getTrackArray(stage.track);
        const firstMissingIndex = stage.expectedActions.findIndex((expected, i) => {
          const reqCond = stage.expectedConditions?.[i];
          return (
            arr[i]?.action !== expected ||
            (reqCond !== undefined && arr[i]?.condition !== reqCond)
          );
        });
        if (firstMissingIndex !== -1) {
          return { mode: 'guided-stage', stage, firstMissingIndex };
        }
      }
      return { mode: 'press-play' };
    }

    if (!tutorial.spotlightSteps) {
      return { mode: 'none' };
    }
    const filled = countProgramBlocks(this.program);
    return filled < tutorial.spotlightSteps
      ? { mode: 'select-actions' }
      : { mode: 'press-play' };
  }

  private renderStageOverlay(): void {
    if (this.showStartScreen) {
      this.renderStartScreenOverlay();
      return;
    }
    const t = this.t;
    const parts: string[] = [];
    const guided = this.getActiveGuidedState();
    const isSpotlighting = guided.mode !== 'none';

    const isVictoryOpen =
      this.showVictoryToast && this.simulationResult?.finalStatus === 'won';
    this.stageOverlayEl.classList.toggle('is-spotlighting', isSpotlighting);
    this.stageOverlayEl.classList.toggle('is-victory-open', isVictoryOpen);
    if (isVictoryOpen) {
      this.hudEl.style.display = 'none';
      this.dockWrapEl.style.display = 'none';
    }

    if (this.showVictoryToast && this.simulationResult?.finalStatus === 'won') {
      const stars = this.simulationResult.starsEarned;
      const starPositions = ['is-left', 'is-center', 'is-right'] as const;
      const praiseText =
        stars >= 3 ? t.praise3Stars : stars === 2 ? t.praise2Stars : t.praise1Star;
      const timeFormatted = formatElapsedTime(this.lastWinElapsedSec);

      parts.push(`
        <div class="victory-overlay">
          ${renderConfettiHtml()}
          <div class="victory-card" role="dialog" aria-modal="true" aria-label="${escapeHtml(praiseText)}">
            <h2 class="victory-praise-title">${escapeHtml(praiseText)}</h2>

            <div class="victory-stars-arc">
              ${[1, 2, 3]
                .map((n, idx) => {
                  const earned = n <= stars;
                  return `<span class="victory-star-slot ${starPositions[idx]} ${earned ? `is-pop-${n}` : ''}">${renderStarSvg(earned, 'victory-star')}</span>`;
                })
                .join('')}
            </div>

            <div class="victory-time-block">
              <div class="victory-time-row">
                <span class="victory-time-label">${escapeHtml(t.timeLabel)}</span>
                <span class="victory-time-val">${escapeHtml(timeFormatted)}</span>
              </div>
              <div class="victory-dotted-rule" aria-hidden="true"></div>
            </div>

            <div class="victory-btns-group">
              <div class="victory-actions-row">
                <button type="button" class="victory-btn is-replay glossy-3d" data-action="victory-replay">
                  <svg class="victory-btn-icon" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M4 12a8 8 0 1 0 2.6-5.8L4 8.5"/>
                    <path d="M4 3.5V8.5H9"/>
                  </svg>
                  <span>${escapeHtml(t.replay)}</span>
                </button>

                <button type="button" class="victory-btn is-next glossy-3d" data-action="victory-next">
                  <span>${escapeHtml(t.next)}</span>
                  <svg class="victory-btn-icon" width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M6.5 4.2C6.5 3.3 7.5 2.7 8.3 3.2L19.6 10.7C20.3 11.2 20.3 12.2 19.6 12.7L8.3 20.2C7.5 20.7 6.5 20.1 6.5 19.2V4.2Z"/>
                  </svg>
                </button>
              </div>

              <button type="button" class="victory-btn is-menu glossy-3d" data-action="victory-menu">
                <svg class="victory-btn-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linecap="round" aria-hidden="true">
                  <line x1="4.5" y1="6.5" x2="19.5" y2="6.5"/>
                  <line x1="4.5" y1="12" x2="19.5" y2="12"/>
                  <line x1="4.5" y1="17.5" x2="19.5" y2="17.5"/>
                </svg>
                <span>${escapeHtml(t.menu)}</span>
              </button>
            </div>
          </div>
        </div>
      `);
    }

    if (this.isHintBannerActive() && this.currentLevel.tutorial) {
      const save = this.storage.getSave();
      const hintText = this.currentLevel.tutorial[this.locale];
      parts.push(`
        <div class="hint-top-banner" role="status">
          <div class="hint-banner-avatar">${renderCharacterBustSvg(save.appearance)}</div>
          <div class="hint-banner-copy">
            <span class="hint-banner-tag">${escapeHtml(t.hintLabel)}</span>
            <span class="hint-banner-text">${escapeHtml(hintText)}</span>
          </div>
          <button type="button" class="hint-got-it-btn glossy-3d" data-action="dismiss-tutorial">
            ${escapeHtml(t.tutorialDismiss)}
          </button>
        </div>
        <div class="hint-hero-arrow" aria-hidden="true" style="opacity: 0;">
          <svg width="34" height="34" viewBox="0 0 32 32" fill="none">
            <path d="M16 4V23M16 23L8.5 15.5M16 23L23.5 15.5" stroke="#fff7d6" stroke-width="5.6" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M16 4V23M16 23L8.5 15.5M16 23L23.5 15.5" stroke="#fbbf24" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
      `);
    }

    this.stageOverlayEl.innerHTML = parts.join('');
    if (this.isHintBannerActive()) {
      this.startHintArrowSync();
    } else {
      this.stopHintArrowSync();
    }
  }

  private renderDock(): void {
    const t = this.t;
    const lvl = this.currentLevel;
    const snap = this.getCurrentSnapshot();
    const execPtr = snap.executedPointer;
    const activeCallers = snap.activeCallers ?? [];
    const totalBlocks = countProgramBlocks(this.program);
    const hasSteps = totalBlocks > 0;
    const hasRoutines = lvl.slotLimits.r1 > 0 || lvl.slotLimits.r2 > 0;
    const canShowHintHighlight =
      !this.tutorialDismissed &&
      !this.isGuidedSpotlightLevel() &&
      !this.isPlaying &&
      !this.showVictoryToast &&
      this.snapshotIndex === 0;
    const tutorialHighlight = canShowHintHighlight ? lvl.tutorial?.highlightPalette : undefined;
    const guided = this.getActiveGuidedState();

    let failurePillHtml = '';
    if (!this.isPlaying && !this.showVictoryToast) {
      if (snap.status === 'failed_hazard') {
        failurePillHtml = `
          <div class="failure-pill" role="status">
            <span class="failure-badge-text">${escapeHtml(t.splash)}</span>
            <button type="button" class="failure-reset-btn glossy-3d" data-action="reset-run">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 12a8 8 0 1 0 2.6-5.8L4 8.5"/>
                <path d="M4 3.5V8.5H9"/>
              </svg>
              <span>${escapeHtml(t.reset)}</span>
            </button>
          </div>
        `;
      } else if (snap.status === 'failed_loop' || snap.status === 'finished_incomplete') {
        failurePillHtml = `
          <div class="failure-pill" role="status">
            <span class="failure-badge-text">${escapeHtml(t.oops)}</span>
            <button type="button" class="failure-reset-btn glossy-3d" data-action="reset-run">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M4 12a8 8 0 1 0 2.6-5.8L4 8.5"/>
                <path d="M4 3.5V8.5H9"/>
              </svg>
              <span>${escapeHtml(t.reset)}</span>
            </button>
          </div>
        `;
      }
    }

    const save = this.storage.getSave();
    const callStack = execPtr !== null ? (snap.callStack ?? []) : [];
    const trackDepth: Record<TrackId, number> = { main: 0, r1: 0, r2: 0 };
    for (const frame of callStack) {
      trackDepth[frame.track]++;
    }
    const pausedFrames = callStack.length > 1 ? callStack.slice(0, -1) : [];

    const renderTrack = (track: TrackId, limit: number): string => {
      if (limit <= 0) return '';
      const arr = this.getTrackArray(track);
      const depthBadge =
        track !== 'main' && trackDepth[track] > 1
          ? `<span class="track-echo-depth-pill" aria-label="Echo depth ${trackDepth[track]}">×${trackDepth[track]}</span>`
          : '';

      let badgeHtml = '';
      if (track === 'main' && hasRoutines) {
        badgeHtml = `<div class="track-label-pill is-main glossy-3d" title="${escapeHtml(t.tracks.main)}">
          <span data-path-avatar style="display:inline-flex;align-items:center">${renderSpeciesBadgeSvg(save.appearance, 19)}</span>
          <span>${escapeHtml(t.tracks.main)}</span>
        </div>`;
      } else if (track === 'r1') {
        badgeHtml = `<div class="track-label-pill is-r1 glossy-3d" title="${escapeHtml(t.tracks.r1)}">
          ${renderActionSvg('call1', 17)}
          <span>${escapeHtml(t.tracks.r1)}</span>
          ${depthBadge}
        </div>`;
      } else if (track === 'r2') {
        badgeHtml = `<div class="track-label-pill is-r2 glossy-3d" title="${escapeHtml(t.tracks.r2)}">
          ${renderActionSvg('call2', 17)}
          <span>${escapeHtml(t.tracks.r2)}</span>
          ${depthBadge}
        </div>`;
      }

      const slotsHtml = arr
        .slice(0, limit)
        .map((instr, idx) => {
          const isSelected =
            guided.mode !== 'press-play' &&
            this.selectedSlot.track === track &&
            this.selectedSlot.index === idx;
          const isExecuting =
            execPtr !== null && execPtr.track === track && execPtr.slotIndex === idx;
          const isCallingTotem =
            !isExecuting &&
            activeCallers.some((c) => c.track === track && c.slotIndex === idx);
          let queuedReturnCount = 0;
          if (instr && pausedFrames.length > 0) {
            for (const pf of pausedFrames) {
              if (pf.track === track && idx >= pf.pc) {
                queuedReturnCount++;
              }
            }
          }
          const isQueuedReturn = !isExecuting && !isCallingTotem && queuedReturnCount > 0;
          const activeRune =
            instr?.condition ?? (isSelected && this.pendingSignal ? this.pendingSignal : undefined);
          const classes = [
            'prog-slot',
            instr ? `is-occupied glossy-3d tile-${instr.action}` : 'is-empty',
            activeRune ? `has-rune-${activeRune}` : '',
            isSelected ? 'is-selected' : '',
            isExecuting ? 'is-executing' : '',
            isCallingTotem ? 'is-calling-totem' : '',
            isQueuedReturn ? 'is-queued-return' : '',
          ]
            .filter(Boolean)
            .join(' ');

          let inner = '';
          if (instr) {
            const runePlate = instr.condition
              ? `<span class="slot-rune-plate is-${instr.condition}">${renderSignalShapeSvg(instr.condition, 8)}</span>`
              : '';
            const queuedBadge =
              isQueuedReturn && queuedReturnCount > 0
                ? `<span class="slot-queued-badge" aria-hidden="true">×${queuedReturnCount}</span>`
                : '';
            const removeChip = isSelected
              ? `<button type="button" class="slot-remove-chip" data-action="remove-slot" data-track="${track}" data-slot-index="${idx}" aria-label="${escapeHtml(t.clearTrack)}">×</button>`
              : '';
            inner = `
              ${renderActionSvg(instr.action, 19)}
              ${runePlate}
              ${queuedBadge}
              ${removeChip}
            `;
          } else if (isSelected && this.pendingSignal) {
            inner = `
              <span class="slot-plus-cue">+</span>
              <span class="slot-rune-plate is-${this.pendingSignal} is-preview">${renderSignalShapeSvg(this.pendingSignal, 8)}</span>
            `;
          } else if (isSelected) {
            inner = `<span class="slot-plus-cue">+</span>`;
          }

          const neonRing = activeRune
            ? `<span class="slot-rune-neon" aria-hidden="true"></span>`
            : '';

          return `
            <div class="${classes}" data-track="${track}" data-slot-index="${idx}" role="button" tabindex="0" aria-label="${escapeHtml(t.tracks[track])} ${idx + 1}">
              ${neonRing}
              ${inner}
            </div>
          `;
        })
        .join('');

      const isRunningTotemRow =
        track !== 'main' && execPtr !== null && execPtr.track === track;
      const rowClasses = [
        'track-row',
        hasRoutines && track === 'main' ? 'is-main-track' : '',
        hasRoutines && track !== 'main' ? 'is-totem-track' : '',
        isRunningTotemRow ? 'is-running-totem-row' : '',
        guided.mode === 'guided-stage'
          ? guided.stage.track === track
            ? 'is-guided-active-row'
            : 'is-guided-inactive-row'
          : '',
      ]
        .filter(Boolean)
        .join(' ');

      return `
        <div class="${rowClasses}" data-track-row="${track}">
          ${badgeHtml}
          <div class="track-slots">${slotsHtml}</div>
        </div>
      `;
    };

    const selectedInstr = this.getSelectedInstruction();
    const activeSignal = selectedInstr ? selectedInstr.condition ?? null : this.pendingSignal;

    const runeBarHtml =
      lvl.allowedSignals.length > 0
        ? `
          <div class="rune-bar">
            <span class="rune-bar-label">${escapeHtml(t.runeFilterLabel)}</span>
            ${lvl.allowedSignals
              .map((sig) => {
                const isActive = activeSignal === sig;
                const isSpotSignal =
                  guided.mode === 'guided-stage' &&
                  guided.stage.highlightSignal === sig &&
                  !isActive;
                const isTut = tutorialHighlight === sig && guided.mode === 'none';
                const showPointer = isSpotSignal || isTut;
                return `
                  <button type="button" class="rune-pill glossy-3d is-${sig} ${isActive ? 'is-active' : ''} ${isTut ? 'is-tutorial-highlight' : ''} ${isSpotSignal ? 'is-spotlight-target' : ''}" data-signal="${sig}">
                    ${showPointer ? renderFloatingPointerSvg() : ''}
                    ${renderSignalShapeSvg(sig, 11)}
                    <span>${escapeHtml(t.signals[sig])}</span>
                  </button>
                `;
              })
              .join('')}
          </div>
        `
        : '';

    this.dockWrapEl.classList.toggle('is-spotlighting', guided.mode !== 'none');
    this.dockWrapEl.dataset.spotlight =
      guided.mode === 'none'
        ? 'none'
        : guided.mode === 'press-play'
          ? 'press-play'
          : 'select-actions';

    const allowNestedTotems = this.isNestedTotemAllowed();
    const editingTotemTrack = this.selectedSlot.track !== 'main';

    const paletteButtonsHtml = lvl.allowedActions
      .map((action) => {
        const isTotemCall = action === 'call1' || action === 'call2';
        const isBlockedNested = isTotemCall && editingTotemTrack && !allowNestedTotems;
        const isTut = !isBlockedNested && tutorialHighlight === action && guided.mode === 'none';
        const waitingForSignal =
          guided.mode === 'guided-stage' &&
          Boolean(guided.stage.highlightSignal) &&
          activeSignal !== guided.stage.highlightSignal;
        const isSpotTarget =
          !isBlockedNested &&
          !waitingForSignal &&
          ((guided.mode === 'select-actions' && action === (tutorialHighlight ?? 'forward')) ||
            (guided.mode === 'guided-stage' && action === guided.stage.highlightAction));
        const showPointer = isSpotTarget || isTut;
        return `
          <button type="button" class="palette-btn glossy-3d tile-${action} ${isTut ? 'is-tutorial-highlight' : ''} ${isSpotTarget ? 'is-spotlight-target' : ''}" data-palette-action="${action}" title="${escapeHtml(t.actions[action])}" aria-label="${escapeHtml(t.actions[action])}" ${isBlockedNested ? 'disabled' : ''}>
            ${showPointer ? renderFloatingPointerSvg() : ''}
            ${renderActionSvg(action, 24)}
          </button>
        `;
      })
      .join('');

    const playIcon = this.isPlaying
      ? `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="3"/></svg>`
      : `<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.5 4.4C7.5 3.4 8.6 2.8 9.4 3.3L19.9 10.9C20.6 11.4 20.6 12.5 19.9 13L9.4 20.6C8.6 21.1 7.5 20.5 7.5 19.5V4.4Z"/></svg>`;

    const trashBtnHtml = `
      <button type="button" class="dock-trash-btn glossy-3d" data-action="clear-all" title="${escapeHtml(t.clearTrack)}" aria-label="${escapeHtml(t.clearTrack)}" ${!hasSteps || this.isPlaying ? 'disabled' : ''}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="3 6 5 6 21 6"/>
          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
        </svg>
      </button>
    `;

    const shouldShowTutorial =
      Boolean(lvl.tutorial) &&
      this.isGuidedSpotlightLevel() &&
      !this.showVictoryToast &&
      !this.isPlaying &&
      this.snapshotIndex === 0;

    this.syncPersistentTutorialBubble(shouldShowTutorial, guided);

    const isPlaySpotTarget = guided.mode === 'press-play';
    const tracksDividerHtml = hasRoutines ? `<div class="tracks-divider" aria-hidden="true"></div>` : '';

    this.dockContentEl.innerHTML = `
      ${failurePillHtml}
      <div class="sequence-card">
        ${trashBtnHtml}
        <div class="program-dock ${hasRoutines ? 'has-routines' : ''}">
          ${renderTrack('main', lvl.slotLimits.main)}
          ${tracksDividerHtml}
          ${renderTrack('r1', lvl.slotLimits.r1)}
          ${renderTrack('r2', lvl.slotLimits.r2)}
        </div>
      </div>
      <div class="palette-card">
        ${runeBarHtml}
        <div class="palette-actions">${paletteButtonsHtml}</div>
      </div>
      <div class="playback-hero-bar">
        <span class="playback-side-spacer" aria-hidden="true"></span>
        <button type="button" class="play-hero-btn glossy-3d ${this.isPlaying ? 'is-playing' : ''} ${isPlaySpotTarget ? 'is-spotlight-target' : ''}" data-action="play-pause" aria-label="${escapeHtml(this.isPlaying ? t.pause : t.play)}" ${!hasSteps ? 'disabled' : ''}>
          ${isPlaySpotTarget ? renderFloatingPointerSvg() : ''}
          ${playIcon}
          <span>${escapeHtml(this.isPlaying ? t.pause : t.play)}</span>
        </button>
        <button type="button" class="speed-pill-btn glossy-3d ${this.speed > 1 ? 'is-fast' : ''}" data-action="cycle-speed" aria-label="${this.speed}x" title="${this.speed}x">
          <span>${this.speed}x</span>
        </button>
      </div>
    `;
  }

  private syncPersistentTutorialBubble(
    visible: boolean,
    guided: ReturnType<GameApp['getActiveGuidedState']>,
  ): void {
    if (!visible || !this.currentLevel.tutorial) {
      if (this.tutorialHostEl.childElementCount > 0) {
        this.tutorialHostEl.innerHTML = '';
        this.lastBustSignature = '';
      }
      return;
    }

    const hintText =
      guided.mode === 'press-play'
        ? this.t.tutorialTapPlay
        : guided.mode === 'guided-stage'
          ? guided.stage[this.locale]
          : this.currentLevel.tutorial[this.locale];
    const appearance = this.storage.getSave().appearance;
    const bustSig = `${appearance.species}|${appearance.furPaletteId}|${appearance.headbandColor}|${appearance.vestColor}`;
    let dialogEl = this.tutorialHostEl.querySelector<HTMLElement>('.tutorial-bust-dialog');
    if (!dialogEl) {
      this.tutorialHostEl.innerHTML = `
        <div class="tutorial-bust-dialog" role="status">
          <div class="bust-portrait-frame">${renderCharacterBustSvg(appearance)}</div>
          <div class="tutorial-speech-bubble">
            <span class="tutorial-cloud-text"></span>
          </div>
        </div>
      `;
      dialogEl = this.tutorialHostEl.querySelector<HTMLElement>('.tutorial-bust-dialog');
      this.lastBustSignature = bustSig;
    } else {
      if (this.lastBustSignature !== bustSig) {
        const bustFrame = dialogEl.querySelector<HTMLElement>('.bust-portrait-frame');
        if (bustFrame) bustFrame.innerHTML = renderCharacterBustSvg(appearance);
        this.lastBustSignature = bustSig;
      }
    }

    const textEl = dialogEl?.querySelector<HTMLElement>('.tutorial-cloud-text');
    if (textEl && textEl.textContent !== hintText) {
      textEl.textContent = hintText;
    }
  }

  private mountOrUpdateModalSheet(opts: {
    backdropClass?: string;
    sheetClass?: string;
    ariaLabel: string;
    headerHtml: string;
    bodyHtml: string;
    bodyClass?: string;
    customizerMode?: string;
    includeCustomizerFooter?: boolean;
  }): void {
    const backdropCls = opts.backdropClass
      ? `modal-backdrop ${opts.backdropClass}`
      : 'modal-backdrop';
    const sheetCls = opts.sheetClass ? `modal-sheet ${opts.sheetClass}` : 'modal-sheet';
    const bodyCls = opts.bodyClass ? `modal-body ${opts.bodyClass}` : 'modal-body';

    const existingBackdrop = this.modalRootEl.querySelector<HTMLElement>('.modal-backdrop');
    const existingSheet = existingBackdrop?.querySelector<HTMLElement>('.modal-sheet');

    if (!existingBackdrop || !existingSheet) {
      const modeAttr = opts.customizerMode
        ? ` data-customizer-mode="${escapeHtml(opts.customizerMode)}"`
        : '';
      const footerHtml = opts.includeCustomizerFooter
        ? `<div class="customizer-footer-sticky" data-customizer-footer-host></div>`
        : '';
      this.modalRootEl.innerHTML = `
        <div class="${backdropCls}" data-action="close-modal-backdrop">
          <div class="${sheetCls}"${modeAttr} role="dialog" aria-modal="true" aria-label="${escapeHtml(opts.ariaLabel)}">
            <div class="modal-header">${opts.headerHtml}</div>
            <div class="${bodyCls}">${opts.bodyHtml}</div>
            ${footerHtml}
          </div>
        </div>
      `;
      return;
    }

    // Reuse existing backdrop & sheet in place so modal transitions/updates never flash or replay popIn/fadeIn
    existingBackdrop.className = backdropCls;
    existingSheet.className = sheetCls;
    existingSheet.setAttribute('aria-label', opts.ariaLabel);
    if (opts.customizerMode) {
      existingSheet.dataset.customizerMode = opts.customizerMode;
    } else {
      delete existingSheet.dataset.customizerMode;
    }

    const headerEl = existingSheet.querySelector<HTMLElement>('.modal-header');
    if (headerEl) {
      headerEl.innerHTML = opts.headerHtml;
    }
    const bodyEl = existingSheet.querySelector<HTMLElement>('.modal-body');
    if (bodyEl) {
      bodyEl.className = bodyCls;
      bodyEl.innerHTML = opts.bodyHtml;
    }

    const existingFooter = existingSheet.querySelector<HTMLElement>('[data-customizer-footer-host]');
    if (opts.includeCustomizerFooter) {
      if (!existingFooter) {
        const footerEl = document.createElement('div');
        footerEl.className = 'customizer-footer-sticky';
        footerEl.setAttribute('data-customizer-footer-host', '');
        existingSheet.appendChild(footerEl);
      }
    } else if (existingFooter) {
      existingFooter.remove();
    }
  }

  private renderMenuSfxIconSvg(enabled: boolean): string {
    return enabled
      ? `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`
      : `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
  }

  private renderMenuMusicIconSvg(enabled: boolean): string {
    return enabled
      ? `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>`
      : `<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/><line x1="3" y1="3" x2="21" y2="21"/></svg>`;
  }

  private updateMenuAudioButton(kind: 'sfx' | 'music', enabled: boolean): boolean {
    const action = kind === 'sfx' ? 'toggle-sfx' : 'toggle-music';
    const btn = this.modalRootEl.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
    if (!btn) return false;
    btn.classList.toggle('is-off', !enabled);
    btn.setAttribute('aria-pressed', String(enabled));
    const iconEl = btn.querySelector<HTMLElement>('.menu-audio-icon');
    if (iconEl) {
      iconEl.innerHTML =
        kind === 'sfx'
          ? this.renderMenuSfxIconSvg(enabled)
          : this.renderMenuMusicIconSvg(enabled);
    }
    return true;
  }

  private renderModal(): void {
    this.syncMusicContext();
    const isCustomizerModal = this.openModal === 'wardrobe' || this.openModal === 'new-game';
    if (!isCustomizerModal) {
      this.disposeTurntable();
    }

    if (this.openModal === 'none') {
      this.modalRootEl.innerHTML = '';
      return;
    }

    if (this.openModal === 'menu') {
      this.mountOrUpdateModalSheet(this.buildMenuModalContent());
      return;
    }

    if (this.openModal === 'saves') {
      this.mountOrUpdateModalSheet(this.buildSavesModalContent());
      return;
    }

    if (this.openModal === 'options') {
      this.mountOrUpdateModalSheet(this.buildOptionsModalContent());
      return;
    }

    if (this.openModal === 'levels') {
      this.mountOrUpdateModalSheet(this.buildLevelsModalContent());
      return;
    }

    if (isCustomizerModal) {
      const isNewGame = this.openModal === 'new-game';
      const profile = this.getActiveCustomizerProfile();
      const existingHost = this.modalRootEl.querySelector<HTMLElement>(
        `[data-customizer-mode="${this.openModal}"] .turntable-canvas-host`,
      );
      if (existingHost && this.turntablePreview) {
        const titleEl = this.modalRootEl.querySelector<HTMLElement>('[data-customizer-title]');
        if (titleEl) {
          titleEl.textContent = isNewGame
            ? this.t.welcomeTitle
            : this.formatHeroModalTitle(profile.explorerName);
        }
        this.renderCustomizerControls();
        return;
      }

      this.disposeTurntable();
      const titleText = isNewGame
        ? this.t.welcomeTitle
        : this.formatHeroModalTitle(profile.explorerName);
      this.mountOrUpdateModalSheet({
        backdropClass: 'is-customizer-backdrop',
        sheetClass: 'is-customizer-sheet',
        bodyClass: 'is-customizer-body',
        customizerMode: isNewGame ? 'new-game' : 'wardrobe',
        ariaLabel: titleText,
        includeCustomizerFooter: true,
        headerHtml: `
          <div class="modal-title-group">
            <h2 class="modal-title" data-customizer-title>${escapeHtml(titleText)}</h2>
          </div>
          <button type="button" class="modal-close-btn glossy-3d" data-action="close-modal" aria-label="${escapeHtml(this.t.close)}">×</button>
        `,
        bodyHtml: `
          <div class="turntable-stage-card">
            <div class="turntable-canvas-host"></div>
          </div>
          <div class="customizer-controls-host" data-customizer-controls-host></div>
        `,
      });
      const previewHost = this.modalRootEl.querySelector<HTMLElement>('.turntable-canvas-host');
      if (previewHost) {
        this.turntablePreview = new CharacterTurntablePreview(
          previewHost,
          profile.appearance,
          (tappedSpecies) => {
            this.sound.playAnimalVoice(tappedSpecies);
          },
        );
        if (typeof ResizeObserver !== 'undefined') {
          this.turntableResizeObserver = new ResizeObserver(() => {
            this.turntablePreview?.resize();
          });
          this.turntableResizeObserver.observe(previewHost);
        }
      }
      this.renderCustomizerControls();
    }
  }

  private buildMenuModalContent() {
    const t = this.t;
    const save = this.storage.getSave();
    const allIds = this.allLevels.map((l) => l.id);
    const totalStars = this.storage.getTotalStars(allIds);
    const maxStars = allIds.length * 3;

    return {
      sheetClass: 'is-menu-sheet',
      ariaLabel: t.menu,
      headerHtml: `
        <div class="modal-title-group">
          <h2 class="modal-title">${escapeHtml(t.appTitle)}</h2>
        </div>
        <button type="button" class="modal-close-btn glossy-3d" data-action="close-modal" aria-label="${escapeHtml(t.close)}">×</button>
      `,
      bodyHtml: `
        <div class="menu-actions-stack">
          <button type="button" class="menu-big-btn glossy-3d is-primary" data-action="open-levels">
            <span class="menu-btn-left">
              <span class="menu-btn-icon" aria-hidden="true">
                <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round">
                  <polygon points="3 6 9 3 15 6 21 3 21 18 15 21 9 18 3 21"/>
                  <line x1="9" y1="3" x2="9" y2="18"/>
                  <line x1="15" y1="6" x2="15" y2="21"/>
                </svg>
              </span>
              <span class="menu-btn-label">${escapeHtml(t.storyMap)}</span>
            </span>
            <span class="menu-btn-badge is-stars">★ ${totalStars}/${maxStars}</span>
          </button>

          <button type="button" class="menu-big-btn glossy-3d is-secondary" data-action="open-options">
            <span class="menu-btn-left">
              <span class="menu-btn-icon" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="3"/>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                </svg>
              </span>
              <span class="menu-btn-label">${escapeHtml(t.options)}</span>
            </span>
          </button>

          <div class="menu-audio-row">
            <button type="button" class="menu-audio-btn glossy-3d ${save.sfxEnabled ? '' : 'is-off'}" data-action="toggle-sfx" aria-pressed="${save.sfxEnabled}">
              <span class="menu-audio-icon" aria-hidden="true">
                ${this.renderMenuSfxIconSvg(save.sfxEnabled)}
              </span>
              <span>${escapeHtml(t.soundLabel)}</span>
            </button>
            <button type="button" class="menu-audio-btn glossy-3d ${save.musicEnabled ? '' : 'is-off'}" data-action="toggle-music" aria-pressed="${save.musicEnabled}">
              <span class="menu-audio-icon" aria-hidden="true">
                ${this.renderMenuMusicIconSvg(save.musicEnabled)}
              </span>
              <span>${escapeHtml(t.musicLabel)}</span>
            </button>
          </div>

          <div class="menu-divider" aria-hidden="true"></div>

          <button type="button" class="menu-home-btn" data-action="go-start-screen">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 10.5L12 3l9 7.5"/>
              <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/>
            </svg>
            <span>${escapeHtml(t.homeScreen)}</span>
          </button>
        </div>
      `,
    };
  }

  private buildSavesModalContent() {
    const t = this.t;
    const saves = this.storage.getSavedGames();
    const activeId = this.storage.getActiveSaveId();

    const rowsHtml = saves
      .map((slot) => {
        const lvl = this.allLevels.find((l) => l.id === slot.lastLevelId) ?? this.allLevels[0];
        const slotStars = Object.values(slot.bestStars).reduce<number>((sum, val) => sum + val, 0);
        const isActive = !this.showStartScreen && activeId === slot.id;
        return `
          <div class="save-slot-row">
            <button type="button" class="save-slot-card glossy-3d ${isActive ? 'is-active' : ''}" data-action="pick-save" data-save-id="${escapeHtml(slot.id)}">
              <span class="save-slot-left">
                <span class="save-avatar-medallion">
                  ${renderSpeciesBadgeSvg(slot.appearance, 28)}
                </span>
                <span class="save-slot-info">
                  <span class="save-slot-name">${escapeHtml(slot.explorerName)}</span>
                  <span class="save-slot-sub">${escapeHtml(t.islandLabel)} ${lvl.chapterId}-${lvl.orderInChapter}</span>
                </span>
              </span>
              <span class="save-slot-stars">
                ${renderStarSvg(true, 'save-star-svg')}
                <span>${slotStars}</span>
              </span>
            </button>
            <button type="button" class="save-delete-btn glossy-3d" data-action="delete-save" data-save-id="${escapeHtml(slot.id)}" aria-label="${escapeHtml(t.deleteSave)}" title="${escapeHtml(t.deleteSave)}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6"/>
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                <path d="M10 11v6M14 11v6"/>
              </svg>
            </button>
          </div>
        `;
      })
      .join('');

    return {
      sheetClass: 'is-menu-sheet',
      ariaLabel: t.savedGames,
      headerHtml: `
        <div class="modal-title-group">
          <h2 class="modal-title">${escapeHtml(t.savedGames)}</h2>
        </div>
        <button type="button" class="modal-close-btn glossy-3d" data-action="close-modal" aria-label="${escapeHtml(t.close)}">×</button>
      `,
      bodyHtml: `
        <div class="saves-list-stack">
          ${rowsHtml}
        </div>
      `,
    };
  }

  private buildOptionsModalContent() {
    const t = this.t;
    const camLabel = this.renderer.getCameraMode() === 'angled' ? t.camera3D : t.cameraTop;

    return {
      sheetClass: 'is-menu-sheet',
      ariaLabel: t.options,
      headerHtml: `
        <div class="modal-title-group">
          <h2 class="modal-title">${escapeHtml(t.options)}</h2>
        </div>
        <button type="button" class="modal-close-btn glossy-3d" data-action="close-modal" aria-label="${escapeHtml(t.close)}">×</button>
      `,
      bodyHtml: `
        <div class="menu-actions-stack">
          <div class="menu-sub-row">
            <span>${escapeHtml(t.languageLabel)}</span>
            <button type="button" class="menu-cam-pill glossy-3d" data-action="toggle-lang">${escapeHtml(t.langDisplayName)}</button>
          </div>

          <div class="menu-sub-row">
            <span>${escapeHtml(t.cameraLabel)}</span>
            <button type="button" class="menu-cam-pill glossy-3d" data-action="toggle-camera">${escapeHtml(camLabel)}</button>
          </div>
        </div>
      `,
    };
  }

  private openLevelsForCurrentChapter(): void {
    this.viewingChapterId = this.currentLevel?.chapterId ?? 1;
    this.levelsModalView = 'chapter';
    this.openModal = 'levels';
    this.syncMusicContext();
    this.renderModal();
  }

  private buildLevelsModalContent() {
    const t = this.t;
    const save = this.storage.getSave();
    const allIds = this.allLevels.map((l) => l.id);
    const totalStars = this.storage.getTotalStars(allIds);
    const maxStars = allIds.length * 3;

    if (this.levelsModalView === 'chapters') {
      const chapterCardsHtml = CHAPTERS.map((chap) => {
        const chapLevels = this.allLevels
          .filter((l) => l.chapterId === chap.id)
          .sort((a, b) => a.orderInChapter - b.orderInChapter);
        if (chapLevels.length === 0) return '';

        const chapStars = this.storage.getTotalStars(chapLevels.map((l) => l.id));
        const chapMax = chapLevels.length * 3;
        const chapUnlocked = chapLevels.some((l) => this.storage.isLevelUnlocked(l.id));
        const chapCompletedCount = chapLevels.filter(
          (l) => this.storage.getBestStars(l.id) > 0,
        ).length;
        const isCurrentChap = this.currentLevel.chapterId === chap.id;

        return `
          <button type="button" class="chapter-box-card glossy-3d biome-${chap.biome} ${isCurrentChap ? 'is-current-chap' : ''} ${!chapUnlocked ? 'is-grayed' : ''}" data-action="pick-chapter" data-chapter-id="${chap.id}">
            <span class="chapter-box-left">
              <span class="chapter-num-badge">${chap.id}</span>
              <span class="chapter-box-text">
                <span class="chapter-box-title">${escapeHtml(chap.title[this.locale])}</span>
                <span class="chapter-box-sub">${chapCompletedCount}/${chapLevels.length} &bull; ${escapeHtml(chap.subtitle[this.locale])}</span>
              </span>
            </span>
            <span class="chapter-box-right">
              <span class="chapter-box-stars">
                ${renderStarSvg(chapStars > 0, 'save-star-svg')}
                <span>${chapStars}/${chapMax}</span>
              </span>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="9 6 15 12 9 18"/>
              </svg>
            </span>
          </button>
        `;
      }).join('');

      return {
        ariaLabel: t.chaptersLabel,
        headerHtml: `
          <div class="modal-title-group">
            <h2 class="modal-title">${escapeHtml(t.chaptersLabel)}</h2>
            <span class="star-total-pill">
              ${renderStarSvg(true, 'header-pill-star')}
              <span>${totalStars}/${maxStars}</span>
            </span>
          </div>
          <button type="button" class="modal-close-btn glossy-3d" data-action="close-modal" aria-label="${escapeHtml(t.close)}">×</button>
        `,
        bodyHtml: `
          <div class="chapters-overview-stack">
            ${chapterCardsHtml}
          </div>
          <div class="unlock-all-row">
            <span>${escapeHtml(t.unlockAllLabel)}</span>
            <button type="button" class="toggle-switch ${save.unlockAll ? 'is-on' : ''}" data-action="toggle-unlock-all" role="switch" aria-checked="${save.unlockAll}">
              <span class="toggle-knob"></span>
            </button>
          </div>
        `,
      };
    }

    // Single Chapter Levels View (Cut the Rope Box Levels Screen)
    const activeChap =
      CHAPTERS.find((c) => c.id === this.viewingChapterId) ??
      CHAPTERS.find((c) => c.id === this.currentLevel.chapterId) ??
      CHAPTERS[0];
    const chapLevels = this.allLevels
      .filter((l) => l.chapterId === activeChap.id)
      .sort((a, b) => a.orderInChapter - b.orderInChapter);
    const chapStars = this.storage.getTotalStars(chapLevels.map((l) => l.id));
    const chapMax = chapLevels.length * 3;

    const nodesHtml = chapLevels
      .map((lvl) => {
        const unlocked = this.storage.isLevelUnlocked(lvl.id);
        const stars = this.storage.getBestStars(lvl.id);
        const completed = stars > 0;
        const isCurrent = this.currentLevel.id === lvl.id;

        const tileStateClass = !unlocked
          ? 'is-locked'
          : completed
            ? 'is-completed'
            : 'is-unfinished';

        const bottomIndicatorHtml = unlocked
          ? `<div class="ctr-level-stars">
              ${[1, 2, 3].map((n) => renderStarSvg(n <= stars, 'ctr-tile-star')).join('')}
             </div>`
          : `<div class="ctr-level-lock" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <rect x="4" y="11" width="16" height="10" rx="2.5"/>
                <path d="M8 11V7a4 4 0 0 1 8 0v4"/>
              </svg>
             </div>`;

        return `
          <button type="button" class="ctr-level-tile glossy-3d ${tileStateClass} ${isCurrent ? 'is-current' : ''}" data-action="select-level" data-level-id="${escapeHtml(lvl.id)}" ${!unlocked ? `disabled title="${escapeHtml(t.lockedIsland)}"` : ''}>
            <span class="ctr-level-num">${lvl.orderInChapter}</span>
            ${bottomIndicatorHtml}
          </button>
        `;
      })
      .join('');

    return {
      ariaLabel: activeChap.title[this.locale],
      headerHtml: `
        <button type="button" class="chapters-back-btn glossy-3d" data-action="show-all-chapters">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="15 18 9 12 15 6"/>
          </svg>
          <span>${escapeHtml(t.chaptersLabel)}</span>
        </button>

        <div class="modal-header-right">
          <span class="star-total-pill">
            ${renderStarSvg(true, 'header-pill-star')}
            <span>${chapStars}/${chapMax}</span>
          </span>
          <button type="button" class="modal-close-btn glossy-3d" data-action="close-modal" aria-label="${escapeHtml(t.close)}">×</button>
        </div>
      `,
      bodyHtml: `
        <div class="active-chapter-banner">
          <span class="active-chapter-kicker">${escapeHtml(t.chapterPrefix)} ${activeChap.id}</span>
          <h3 class="active-chapter-heading">${escapeHtml(activeChap.title[this.locale])}</h3>
        </div>

        <div class="ctr-level-grid">
          ${nodesHtml}
        </div>
      `,
    };
  }

  private renderCustomizerControls(): void {
    const host = this.modalRootEl.querySelector<HTMLElement>('[data-customizer-controls-host]');
    if (!host) return;

    const t = this.t;
    const isNewGame = this.openModal === 'new-game';
    const profile = this.getActiveCustomizerProfile();
    const app = profile.appearance;

    const existingCard = host.querySelector<HTMLElement>('.customizer-card');
    if (
      existingCard &&
      existingCard.dataset.species === app.species &&
      existingCard.dataset.locale === this.locale &&
      existingCard.dataset.mode === (isNewGame ? 'new-game' : 'wardrobe')
    ) {
      // Update active swatches in place without rebuilding the DOM or resetting input focus
      existingCard.querySelectorAll<HTMLElement>('[data-action="pick-species"]').forEach((el) => {
        el.classList.toggle('is-active', el.dataset.species === app.species);
      });
      existingCard.querySelectorAll<HTMLElement>('[data-action="pick-fur"]').forEach((el) => {
        el.classList.toggle('is-active', el.dataset.furId === app.furPaletteId);
      });
      existingCard.querySelectorAll<HTMLElement>('[data-action="pick-headband"]').forEach((el) => {
        el.classList.toggle('is-active', el.dataset.color === app.headbandColor);
      });
      existingCard.querySelectorAll<HTMLElement>('[data-action="pick-vest"]').forEach((el) => {
        el.classList.toggle('is-active', el.dataset.color === app.vestColor);
      });
      return;
    }

    const speciesList: readonly AnimalSpecies[] = ['fox', 'cat', 'capybara'];
    const furPalettes = FUR_PALETTES[app.species];

    const speciesHtml = speciesList
      .map((sp) => {
        const isActive = app.species === sp;
        return `
          <button type="button" class="species-pill-btn glossy-3d ${isActive ? 'is-active' : ''}" data-action="pick-species" data-species="${sp}" aria-label="${escapeHtml(t.species[sp])}" title="${escapeHtml(t.species[sp])}">
            ${renderSpeciesIconSvg(sp, 36)}
          </button>
        `;
      })
      .join('');

    const furSwatchesHtml = furPalettes
      .map((pal) => {
        const isActive = app.furPaletteId === pal.id;
        return `
          <button type="button" class="color-swatch ${isActive ? 'is-active' : ''}" data-action="pick-fur" data-fur-id="${escapeHtml(pal.id)}" style="background: linear-gradient(135deg, ${escapeHtml(pal.main)} 52%, ${escapeHtml(pal.accent)} 52%)" title="${escapeHtml(pal.label[this.locale])}" aria-label="${escapeHtml(pal.label[this.locale])}"></button>
        `;
      })
      .join('');

    const headbandSwatchesHtml = HEADBAND_COLORS.map((hb) => {
      const isActive = app.headbandColor === hb.color;
      if (hb.color === 'none') {
        return `
          <button type="button" class="color-swatch is-none ${isActive ? 'is-active' : ''}" data-action="pick-headband" data-color="none" title="${escapeHtml(hb.label[this.locale])}" aria-label="${escapeHtml(hb.label[this.locale])}">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="8"/>
              <line x1="6.5" y1="17.5" x2="17.5" y2="6.5"/>
            </svg>
          </button>
        `;
      }
      return `
        <button type="button" class="color-swatch ${isActive ? 'is-active' : ''}" data-action="pick-headband" data-color="${escapeHtml(hb.color)}" style="background: ${escapeHtml(hb.color)}" title="${escapeHtml(hb.label[this.locale])}" aria-label="${escapeHtml(hb.label[this.locale])}"></button>
      `;
    }).join('');

    const vestSwatchesHtml = VEST_COLORS.map((vs) => {
      const isActive = app.vestColor === vs.color;
      return `
        <button type="button" class="color-swatch ${isActive ? 'is-active' : ''}" data-action="pick-vest" data-color="${escapeHtml(vs.color)}" style="background: ${escapeHtml(vs.color)}" title="${escapeHtml(vs.label[this.locale])}" aria-label="${escapeHtml(vs.label[this.locale])}"></button>
      `;
    }).join('');

    const hasValidNewName = profile.explorerName.trim().length > 0;
    const ctaHtml = isNewGame
      ? `
        <button type="button" class="customizer-done-btn is-begin-adventure glossy-3d" data-action="confirm-new-game" data-confirm-new-game ${hasValidNewName ? '' : 'disabled'}>
          <span>${escapeHtml(t.beginLevel1)}</span>
          <svg width="19" height="19" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M6.5 4.2C6.5 3.3 7.5 2.7 8.3 3.2L19.6 10.7C20.3 11.2 20.3 12.2 19.6 12.7L8.3 20.2C7.5 20.7 6.5 20.1 6.5 19.2V4.2Z"/>
          </svg>
        </button>
      `
      : `
        <button type="button" class="customizer-done-btn glossy-3d" data-action="close-modal">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="20 6 9 17 4 12"/>
          </svg>
          <span>${escapeHtml(t.done)}</span>
        </button>
      `;

    host.innerHTML = `
      <div class="customizer-card" data-species="${app.species}" data-locale="${this.locale}" data-mode="${isNewGame ? 'new-game' : 'wardrobe'}">
        <div class="customizer-field-row">
          <label class="customizer-label" for="explorer-name-input">${escapeHtml(t.nameLabel)}</label>
          <input id="explorer-name-input" type="text" class="customizer-name-input" data-customizer-name-input value="${escapeHtml(profile.explorerName)}" placeholder="${escapeHtml(t.namePlaceholder)}" maxlength="18" autocomplete="off" />
        </div>

        <div class="customizer-field-row">
          <span class="customizer-label">${escapeHtml(t.animalLabel)}</span>
          <div class="species-pills-row">${speciesHtml}</div>
        </div>

        <div class="customizer-field-row">
          <span class="customizer-label">${escapeHtml(t.furLabel)}</span>
          <div class="swatch-list">${furSwatchesHtml}</div>
        </div>

        <div class="customizer-field-row">
          <span class="customizer-label">${escapeHtml(t.headbandLabel)}</span>
          <div class="swatch-list">${headbandSwatchesHtml}</div>
        </div>

        <div class="customizer-field-row">
          <span class="customizer-label">${escapeHtml(t.vestLabel)}</span>
          <div class="swatch-list">${vestSwatchesHtml}</div>
        </div>
      </div>
    `;

    const footerHost = this.modalRootEl.querySelector<HTMLElement>('[data-customizer-footer-host]');
    if (footerHost) {
      footerHost.innerHTML = ctaHtml;
    }
  }

  // =========================================================
  // EVENT HANDLERS
  // =========================================================
  private handleHudClick = (e: MouseEvent): void => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'open-menu') {
      this.sound.playMenuClick();
      this.openModal = 'menu';
      this.renderModal();
    } else if (action === 'open-wardrobe') {
      this.sound.playMenuClick();
      this.openModal = 'wardrobe';
      this.renderModal();
    } else if (action === 'open-levels') {
      this.sound.playMenuClick();
      this.openLevelsForCurrentChapter();
    } else if (action === 'reset-recenter') {
      this.sound.playDeleteSwoosh(true);
      this.storage.savePlan(
        this.currentLevel.id,
        createEmptyProgram(this.currentLevel.slotLimits),
      );
      this.loadLevel(this.currentLevel);
      this.renderer.recenterOnPlayer?.();
    }
  };

  private handleStageOverlayClick = (e: MouseEvent): void => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'dismiss-tutorial') {
      this.sound.playMenuClick();
      this.tutorialDismissed = true;
      this.renderGameplayZones();
    } else if (action === 'title-new-game') {
      this.sound.playMenuClick();
      const nextDefault = this.storage.getNextDefaultProfileDraft();
      this.newGameDraft = {
        explorerName: '',
        appearance: nextDefault.appearance,
      };
      this.openModal = 'new-game';
      this.renderModal();
    } else if (action === 'title-continue') {
      const saves = this.storage.getSavedGames();
      if (saves.length >= 1) {
        this.sound.playMenuClick();
        this.openModal = 'saves';
        this.renderModal();
      }
    } else if (action === 'title-options') {
      this.sound.playMenuClick();
      this.openModal = 'options';
      this.renderModal();
    } else if (action === 'toggle-music') {
      e.stopPropagation();
      const next = !this.storage.getSave().musicEnabled;
      this.storage.setMusicEnabled(next);
      this.sound.setMusicEnabled(next);
      this.sound.playMenuClick();
      this.syncMusicContext();
      if (this.showStartScreen) {
        this.updateTitleMusicButton(next);
      } else {
        this.renderStageOverlay();
      }
      if (this.openModal !== 'none') {
        this.renderModal();
      }
    } else if (action === 'victory-replay') {
      this.sound.playMenuClick();
      this.levelStartedAtMs = Date.now();
      this.resetPlayback(false);
    } else if (action === 'victory-menu') {
      this.sound.playMenuClick();
      this.stopPlayback();
      this.clearVictoryDelay();
      this.showVictoryToast = false;
      this.simulationResult = null;
      this.snapshotIndex = 0;
      this.runScreenTransition(() => {
        this.openModal = 'none';
        this.showStartScreen = true;
        this.renderer.applySnapshot(createInitialSnapshot(this.currentLevel), 0);
        this.syncMusicContext();
        this.renderAll();
      });
    } else if (action === 'victory-next') {
      const next = this.getNextStoryLevel();
      if (next) {
        this.sound.playLevelEnter();
        this.loadLevel(next);
      } else {
        this.sound.playMenuClick();
        this.stopPlayback();
        this.clearVictoryDelay();
        this.showVictoryToast = false;
        this.simulationResult = null;
        this.snapshotIndex = 0;
        this.renderer.applySnapshot(createInitialSnapshot(this.currentLevel), 0);
        this.renderGameplayZones();
        this.openLevelsForCurrentChapter();
      }
    }
  };

  private handleDockClick = (e: MouseEvent): void => {
    const target = e.target as HTMLElement;

    const actionBtn = target.closest<HTMLElement>('[data-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.action;
      if (action === 'play-pause') {
        this.togglePlayPause();
      } else if (action === 'cycle-speed') {
        this.sound.playMenuClick();
        this.cycleSpeed();
      } else if (action === 'reset-run') {
        this.sound.playMenuClick();
        this.resetPlayback(false);
      } else if (action === 'clear-all') {
        this.clearAllSlots();
      } else if (action === 'remove-slot') {
        const track = actionBtn.dataset.track as TrackId;
        const idx = Number(actionBtn.dataset.slotIndex);
        this.clearSlot(track, idx);
      }
      return;
    }

    const paletteBtn = target.closest<HTMLElement>('[data-palette-action]');
    if (paletteBtn) {
      const action = paletteBtn.dataset.paletteAction as ActionKind;
      this.insertAction(action);
      return;
    }

    const signalBtn = target.closest<HTMLElement>('[data-signal]');
    if (signalBtn) {
      const signal = signalBtn.dataset.signal as SignalColor;
      this.toggleSignalOnSelection(signal);
    }
  };

  private handleDockPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-action="remove-slot"]')) return;
    const slotEl = target.closest<HTMLElement>('.prog-slot[data-track][data-slot-index]');
    if (!slotEl) return;

    const track = slotEl.dataset.track as TrackId;
    const index = Number(slotEl.dataset.slotIndex);
    this.dragState = {
      src: { track, index },
      startX: e.clientX,
      startY: e.clientY,
      active: false,
      ghostEl: null,
      target: null,
    };
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const drag = this.dragState;
    if (!drag) return;

    const srcInstr = this.getTrackArray(drag.src.track)[drag.src.index];
    if (!srcInstr) return;

    const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    if (!drag.active && dist > 8) {
      drag.active = true;
      const srcEl = this.dockWrapEl.querySelector<HTMLElement>(
        `.prog-slot[data-track="${drag.src.track}"][data-slot-index="${drag.src.index}"]`,
      );
      srcEl?.classList.add('is-dragging-source');

      const ghost = document.createElement('div');
      ghost.className = `drag-ghost glossy-3d tile-${srcInstr.action}`;
      ghost.innerHTML = renderActionSvg(srcInstr.action, 22);
      document.body.appendChild(ghost);
      drag.ghostEl = ghost;
    }

    if (!drag.active) return;

    if (drag.ghostEl) {
      drag.ghostEl.style.left = `${e.clientX}px`;
      drag.ghostEl.style.top = `${e.clientY}px`;
    }

    this.dockWrapEl
      .querySelectorAll('.prog-slot.is-drag-target')
      .forEach((el) => el.classList.remove('is-drag-target'));

    const elem = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const hoverSlot = elem?.closest<HTMLElement>('.prog-slot[data-track][data-slot-index]');
    if (hoverSlot) {
      const tTrack = hoverSlot.dataset.track as TrackId;
      const tIndex = Number(hoverSlot.dataset.slotIndex);
      drag.target = { track: tTrack, index: tIndex };
      if (tTrack !== drag.src.track || tIndex !== drag.src.index) {
        hoverSlot.classList.add('is-drag-target');
      }
    } else {
      drag.target = null;
    }
  };

  private handlePointerUp = (): void => {
    const drag = this.dragState;
    if (!drag) return;
    this.dragState = null;

    this.cleanupDragGhost();
    this.dockWrapEl
      .querySelectorAll('.prog-slot.is-dragging-source, .prog-slot.is-drag-target')
      .forEach((el) => el.classList.remove('is-dragging-source', 'is-drag-target'));

    if (drag.active && drag.target) {
      const { src, target } = drag;
      if (src.track !== target.track || src.index !== target.index) {
        const srcArr = this.getTrackArray(src.track);
        const tgtArr = this.getTrackArray(target.track);
        const srcItem = srcArr[src.index];
        const tgtItem = tgtArr[target.index];
        if (!this.isNestedTotemAllowed()) {
          const srcIsTotem = srcItem?.action === 'call1' || srcItem?.action === 'call2';
          const tgtIsTotem = tgtItem?.action === 'call1' || tgtItem?.action === 'call2';
          if ((target.track !== 'main' && srcIsTotem) || (src.track !== 'main' && tgtIsTotem)) {
            this.renderDock();
            return;
          }
        }
        srcArr[src.index] = tgtItem;
        tgtArr[target.index] = srcItem;
        this.selectedSlot = { track: target.track, index: target.index };
        this.pendingSignal = null;
        this.sound.playSlotSelect();
        this.onProgramEdited();
        return;
      }
    }

    // Simple tap on slot:
    // - Always SELECTS the slot (never auto-deletes!)
    // - Tapping a command in the palette overrides the selected slot
    // - If a rune filter was pending, apply/toggle it on the tapped occupied slot
    const { track, index } = drag.src;
    const existing = this.getTrackArray(track)[index];
    this.selectedSlot = { track, index };
    if (existing && this.pendingSignal !== null) {
      const nextSignal = this.pendingSignal;
      this.pendingSignal = null;
      this.getTrackArray(track)[index] =
        existing.condition === nextSignal
          ? { action: existing.action }
          : { action: existing.action, condition: nextSignal };
      this.sound.playRuneToggle();
      this.onProgramEdited();
      return;
    }

    this.sound.playSlotSelect();
    this.renderDock();
  };

  private handlePointerCancel = (): void => {
    if (!this.dragState) return;
    this.dragState = null;
    this.cleanupDragGhost();
    this.dockWrapEl
      .querySelectorAll('.prog-slot.is-dragging-source, .prog-slot.is-drag-target')
      .forEach((el) => el.classList.remove('is-dragging-source', 'is-drag-target'));
  };

  private cleanupDragGhost(): void {
    const ghosts = document.querySelectorAll('.drag-ghost');
    ghosts.forEach((g) => g.remove());
  }

  private handleDockKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const slotEl = (e.target as HTMLElement).closest<HTMLElement>(
      '.prog-slot[data-track][data-slot-index]',
    );
    if (!slotEl) return;
    e.preventDefault();
    const track = slotEl.dataset.track as TrackId;
    const index = Number(slotEl.dataset.slotIndex);
    const existing = this.getTrackArray(track)[index];
    this.selectedSlot = { track, index };
    if (existing && this.pendingSignal !== null) {
      const nextSignal = this.pendingSignal;
      this.pendingSignal = null;
      this.getTrackArray(track)[index] = { action: existing.action, condition: nextSignal };
      this.sound.playRuneToggle();
      this.onProgramEdited();
      return;
    }
    this.sound.playSlotSelect();
    this.renderDock();
  };

  private handleModalClick = (e: MouseEvent): void => {
    const target = e.target as HTMLElement;
    if (target.dataset.action === 'close-modal-backdrop') {
      this.sound.playMenuClick();
      this.openModal = 'none';
      if (!this.showStartScreen && this.simulationResult?.finalStatus === 'won') {
        this.resetPlayback(false);
      }
      this.syncMusicContext();
      this.renderModal();
      return;
    }

    if (target.closest('[data-customizer-name-input]')) return;

    const btn = target.closest<HTMLElement>('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === 'close-modal') {
      this.sound.playMenuClick();
      this.newGameDraft = null;
      this.openModal = 'none';
      if (!this.showStartScreen && this.simulationResult?.finalStatus === 'won') {
        this.resetPlayback(false);
      }
      this.syncMusicContext();
      this.renderModal();
    } else if (action === 'confirm-new-game') {
      const trimmedName = this.newGameDraft?.explorerName.trim() ?? '';
      if (trimmedName.length === 0) {
        const nameInput = this.modalRootEl.querySelector<HTMLInputElement>(
          '[data-customizer-name-input]',
        );
        nameInput?.focus();
        return;
      }
      const draft = {
        explorerName: trimmedName,
        appearance:
          this.newGameDraft?.appearance ?? this.storage.getNextDefaultProfileDraft().appearance,
      };
      this.newGameDraft = null;
      const save = this.storage.createNewGame(draft);
      this.sound.playLevelEnter();
      this.runScreenTransition(() => {
        this.renderer.setPlayerAppearance(save.appearance);
        this.openModal = 'none';
        this.showStartScreen = false;
        this.loadLevel(this.allLevels[0]);
      });
    } else if (action === 'open-levels') {
      this.sound.playMenuClick();
      this.openLevelsForCurrentChapter();
    } else if (action === 'show-all-chapters') {
      this.sound.playMenuClick();
      this.levelsModalView = 'chapters';
      this.renderModal();
    } else if (action === 'pick-chapter') {
      const chapId = Number(btn.dataset.chapterId);
      if (Number.isFinite(chapId) && chapId > 0) {
        this.sound.playMenuClick();
        this.viewingChapterId = chapId;
        this.levelsModalView = 'chapter';
        this.renderModal();
      }
    } else if (action === 'open-wardrobe') {
      this.sound.playMenuClick();
      this.openModal = 'wardrobe';
      this.renderModal();
    } else if (action === 'open-saves') {
      this.sound.playMenuClick();
      this.openModal = 'saves';
      this.syncMusicContext();
      this.renderModal();
    } else if (action === 'open-options') {
      this.sound.playMenuClick();
      this.openModal = 'options';
      this.renderModal();
    } else if (action === 'pick-save') {
      const saveId = btn.dataset.saveId;
      if (saveId && this.storage.selectSave(saveId)) {
        const save = this.storage.getSave();
        const targetLevel = this.resolveInitialLevel();
        const fromStart = this.showStartScreen;
        this.sound.playLevelEnter();
        if (fromStart) {
          this.runScreenTransition(() => {
            this.renderer.setPlayerAppearance(save.appearance);
            this.openModal = 'none';
            this.showStartScreen = false;
            this.loadLevel(targetLevel);
          });
        } else {
          this.renderer.setPlayerAppearance(save.appearance);
          this.openModal = 'none';
          this.showStartScreen = false;
          this.loadLevel(targetLevel);
        }
      }
    } else if (action === 'delete-save') {
      const saveId = btn.dataset.saveId;
      if (!saveId) return;
      const wasActive = this.storage.getActiveSaveId() === saveId;
      this.storage.deleteSave(saveId);
      this.sound.playDeleteSwoosh(false);
      if (this.storage.getSavedGames().length === 0) {
        this.stopPlayback();
        if (!this.showStartScreen) {
          this.runScreenTransition(() => {
            this.openModal = 'none';
            this.showStartScreen = true;
            this.renderAll();
          });
        } else {
          this.openModal = 'none';
          this.showStartScreen = true;
          this.renderAll();
        }
      } else if (!this.showStartScreen && wasActive) {
        const save = this.storage.getSave();
        this.renderer.setPlayerAppearance(save.appearance);
        this.loadLevel(this.resolveInitialLevel());
      } else {
        this.renderModal();
      }
    } else if (action === 'toggle-lang') {
      this.sound.playMenuClick();
      this.toggleLanguage();
    } else if (action === 'toggle-camera') {
      this.sound.playMenuClick();
      this.toggleCamera();
    } else if (action === 'toggle-sfx') {
      const next = !this.storage.getSave().sfxEnabled;
      this.storage.setSfxEnabled(next);
      this.sound.setSfxEnabled(next);
      if (next) {
        this.sound.playMenuClick();
      }
      if (!this.updateMenuAudioButton('sfx', next)) {
        this.renderModal();
      }
    } else if (action === 'toggle-music') {
      const next = !this.storage.getSave().musicEnabled;
      this.storage.setMusicEnabled(next);
      this.sound.setMusicEnabled(next);
      this.sound.playMenuClick();
      this.syncMusicContext();
      if (this.showStartScreen) {
        this.updateTitleMusicButton(next);
      }
      if (!this.updateMenuAudioButton('music', next)) {
        this.renderModal();
      }
    } else if (action === 'select-level') {
      const levelId = btn.dataset.levelId;
      const lvl = this.allLevels.find((l) => l.id === levelId);
      if (lvl && this.storage.isLevelUnlocked(lvl.id)) {
        this.showStartScreen = false;
        this.sound.playLevelEnter();
        this.openModal = 'none';
        this.syncMusicContext();
        this.loadLevel(lvl);
        this.renderModal();
      }
    } else if (action === 'go-start-screen') {
      this.sound.playMenuClick();
      this.stopPlayback();
      this.clearVictoryDelay();
      this.showVictoryToast = false;
      this.simulationResult = null;
      this.snapshotIndex = 0;
      this.runScreenTransition(() => {
        this.openModal = 'none';
        this.showStartScreen = true;
        this.renderer.applySnapshot(createInitialSnapshot(this.currentLevel), 0);
        this.syncMusicContext();
        this.renderAll();
      });
    } else if (action === 'pick-species') {
      const species = btn.dataset.species as AnimalSpecies;
      const preset = DEFAULT_APPEARANCES.find((a) => a.species === species);
      const nextAppearance: CharacterAppearance = preset
        ? { ...preset }
        : { ...this.getActiveCustomizerProfile().appearance, species, furPaletteId: FUR_PALETTES[species][0].id };
      this.sound.playAnimalVoice(species);
      this.applyAppearance(nextAppearance);
    } else if (action === 'pick-fur') {
      const furPaletteId = btn.dataset.furId;
      if (!furPaletteId) return;
      const current = this.getActiveCustomizerProfile().appearance;
      this.sound.playMenuClick();
      this.applyAppearance({ ...current, furPaletteId });
    } else if (action === 'pick-headband') {
      const headbandColor = btn.dataset.color;
      if (!headbandColor) return;
      const current = this.getActiveCustomizerProfile().appearance;
      this.sound.playMenuClick();
      this.applyAppearance({ ...current, headbandColor });
    } else if (action === 'pick-vest') {
      const vestColor = btn.dataset.color;
      if (!vestColor) return;
      const current = this.getActiveCustomizerProfile().appearance;
      this.sound.playMenuClick();
      this.applyAppearance({ ...current, vestColor });
    } else if (action === 'toggle-unlock-all') {
      this.sound.playMenuClick();
      const next = !this.storage.getSave().unlockAll;
      this.storage.setUnlockAll(next);
      const toggleBtn = this.modalRootEl.querySelector<HTMLButtonElement>(
        '[data-action="toggle-unlock-all"]',
      );
      if (toggleBtn) {
        toggleBtn.classList.toggle('is-on', next);
        toggleBtn.setAttribute('aria-checked', String(next));
        this.modalRootEl
          .querySelectorAll<HTMLElement>('.chapter-box-card[data-chapter-id]')
          .forEach((card) => {
            const chapId = Number(card.dataset.chapterId);
            const chapLevels = this.allLevels.filter((l) => l.chapterId === chapId);
            const unlocked = chapLevels.some((l) => this.storage.isLevelUnlocked(l.id));
            card.classList.toggle('is-grayed', !unlocked);
          });
      } else {
        this.renderModal();
      }
    }
  };

  private handleModalInput = (e: Event): void => {
    const input = (e.target as HTMLElement).closest<HTMLInputElement>(
      '[data-customizer-name-input]',
    );
    if (!input) return;
    if (this.openModal === 'new-game' && this.newGameDraft) {
      this.newGameDraft.explorerName = input.value;
      const beginBtn = this.modalRootEl.querySelector<HTMLButtonElement>(
        '[data-confirm-new-game]',
      );
      if (beginBtn) {
        beginBtn.disabled = input.value.trim().length === 0;
      }
      return;
    }
    this.storage.setExplorerName(input.value);
    const titleEl = this.modalRootEl.querySelector<HTMLElement>('[data-customizer-title]');
    if (titleEl) {
      titleEl.textContent = this.formatHeroModalTitle(this.storage.getSave().explorerName);
    }
  };

  private handleWindowKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape') return;
    const activeEl = document.activeElement as HTMLElement | null;
    if (activeEl?.matches?.('[data-customizer-name-input]')) {
      activeEl.blur();
      return;
    }
    e.preventDefault();
    this.sound.playMenuClick();
    if (this.openModal !== 'none') {
      this.openModal = 'none';
      this.syncMusicContext();
      this.renderModal();
    } else if (!this.showStartScreen) {
      this.stopPlayback();
      this.openModal = 'menu';
      this.syncMusicContext();
      this.renderGameplayZones();
      this.renderModal();
    } else {
      this.openModal = 'options';
      this.renderModal();
    }
  };

  private handleModalKeyDown = (e: KeyboardEvent): void => {
    const input = (e.target as HTMLElement).closest<HTMLInputElement>(
      '[data-customizer-name-input]',
    );
    if (input && e.key === 'Enter') {
      e.preventDefault();
      if (this.openModal === 'new-game' && input.value.trim().length > 0) {
        const beginBtn = this.modalRootEl.querySelector<HTMLButtonElement>(
          '[data-confirm-new-game]',
        );
        beginBtn?.click();
        return;
      }
      input.blur();
    }
  };
}
