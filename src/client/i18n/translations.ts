import { ActionKind, SignalColor } from '../../core/types';
import { AnimalSpecies } from '../types';

export type Locale = 'en' | 'es';

export interface TranslationBundle {
  appTitle: string;
  startTitleTop: string;
  startTitleBottom: string;
  homeScreen: string;
  characterShort: string;
  menu: string;
  storyMap: string;
  customizeCharacter: string;
  languageLabel: string;
  langDisplayName: string;
  islands: string;
  chaptersLabel: string;
  chapterPrefix: string;
  close: string;
  cameraLabel: string;
  camera3D: string;
  cameraTop: string;
  soundLabel: string;
  musicLabel: string;
  onLabel: string;
  offLabel: string;
  explorerLook: string;
  nameLabel: string;
  animalLabel: string;
  species: Record<AnimalSpecies, string>;
  furLabel: string;
  headbandLabel: string;
  vestLabel: string;
  done: string;
  dragToSpin: string;
  defaultExplorerName: string;
  unlockAllLabel: string;
  play: string;
  pause: string;
  reset: string;
  clear: string;
  clearTrack: string;
  splash: string;
  oops: string;
  replay: string;
  next: string;
  timeLabel: string;
  praise3Stars: string;
  praise2Stars: string;
  praise1Star: string;
  lockedIsland: string;
  tracks: {
    main: string;
    r1: string;
    r2: string;
  };
  actions: Record<ActionKind, string>;
  signals: Record<SignalColor, string>;
  runeFilterLabel: string;
  hintLabel: string;
  tutorialDismiss: string;
  tutorialTapPlay: string;
  continueGame: string;
  newGame: string;
  options: string;
  savedGames: string;
  deleteSave: string;
  islandLabel: string;
  welcomeTitle: string;
  welcomeSubtitle: string;
  namePlaceholder: string;
  beginLevel1: string;
}

const en: TranslationBundle = {
  appTitle: 'Island Steps',
  startTitleTop: 'ISLAND',
  startTitleBottom: 'STEPS',
  homeScreen: 'Title Screen',
  characterShort: 'Hero',
  menu: 'Menu',
  storyMap: 'Story Map',
  customizeCharacter: 'Customize Hero',
  languageLabel: 'Language',
  langDisplayName: 'English',
  islands: 'Story Islands',
  chaptersLabel: 'Chapters',
  chapterPrefix: 'Chapter',
  close: 'Close',
  cameraLabel: 'View',
  camera3D: '3D',
  cameraTop: 'Top',
  soundLabel: 'Sound',
  musicLabel: 'Music',
  onLabel: 'On',
  offLabel: 'Off',
  explorerLook: 'Explorer Wardrobe',
  nameLabel: 'Name',
  animalLabel: 'Hero',
  species: {
    fox: 'Fox',
    cat: 'Cat',
    capybara: 'Capy',
  },
  furLabel: 'Fur',
  headbandLabel: 'Head Gear',
  vestLabel: 'Vest',
  done: 'Done',
  dragToSpin: 'Drag to spin',
  defaultExplorerName: 'Explorer',
  unlockAllLabel: 'Open all islands',
  play: 'Go!',
  pause: 'Pause',
  reset: 'Reset',
  clear: 'Clear',
  clearTrack: 'Clear all',
  splash: 'Splash!',
  oops: 'Oops!',
  replay: 'Replay',
  next: 'Next',
  timeLabel: 'Time',
  praise3Stars: 'Excellent!',
  praise2Stars: 'Great!',
  praise1Star: 'Well Done!',
  lockedIsland: 'Complete earlier islands to unlock',
  tracks: {
    main: 'Path',
    r1: 'Totem 1',
    r2: 'Totem 2',
  },
  actions: {
    forward: 'Forward',
    left: 'Turn Left',
    right: 'Turn Right',
    call1: 'Totem 1',
    call2: 'Totem 2',
    flip: 'Flip Rune',
    return: 'Recall',
  },
  signals: {
    amber: 'Amber',
    coral: 'Coral',
    sky: 'Sky',
  },
  runeFilterLabel: 'Rune',
  hintLabel: 'Hint',
  tutorialDismiss: 'Got it',
  tutorialTapPlay: 'Ready! Tap Go! to grab the chest!',
  continueGame: 'Continue',
  newGame: 'New Game',
  options: 'Options',
  savedGames: 'Saved Games',
  deleteSave: 'Delete',
  islandLabel: 'Island',
  welcomeTitle: 'Welcome to Island Steps!',
  welcomeSubtitle: 'Enter your name and customize your explorer to begin.',
  namePlaceholder: 'Enter your name',
  beginLevel1: 'Begin Level 1',
};

const es: TranslationBundle = {
  appTitle: 'Island Steps',
  startTitleTop: 'ISLAND',
  startTitleBottom: 'STEPS',
  homeScreen: 'Pantalla de Título',
  characterShort: 'Héroe',
  menu: 'Menú',
  storyMap: 'Mapa de Islas',
  customizeCharacter: 'Personalizar',
  languageLabel: 'Idioma',
  langDisplayName: 'Español',
  islands: 'Islas',
  chaptersLabel: 'Capítulos',
  chapterPrefix: 'Capítulo',
  close: 'Cerrar',
  cameraLabel: 'Vista',
  camera3D: '3D',
  cameraTop: 'Plana',
  soundLabel: 'Sonido',
  musicLabel: 'Música',
  onLabel: 'Sí',
  offLabel: 'No',
  explorerLook: 'Tu Explorador',
  nameLabel: 'Nombre',
  animalLabel: 'Héroe',
  species: {
    fox: 'Zorro',
    cat: 'Gato',
    capybara: 'Capy',
  },
  furLabel: 'Pelaje',
  headbandLabel: 'Cabeza',
  vestLabel: 'Chaleco',
  done: 'Listo',
  dragToSpin: 'Arrastra para girar',
  defaultExplorerName: 'Explorador',
  unlockAllLabel: 'Abrir todas las islas',
  play: '¡Vamos!',
  pause: 'Pausa',
  reset: 'Reiniciar',
  clear: 'Borrar',
  clearTrack: 'Vaciar',
  splash: '¡Splash!',
  oops: '¡Uy!',
  replay: 'Repetir',
  next: 'Siguiente',
  timeLabel: 'Tiempo',
  praise3Stars: '¡Excelente!',
  praise2Stars: '¡Muy bien!',
  praise1Star: '¡Bien hecho!',
  lockedIsland: 'Completa las islas anteriores para abrirla',
  tracks: {
    main: 'Camino',
    r1: 'Tótem 1',
    r2: 'Tótem 2',
  },
  actions: {
    forward: 'Avanzar',
    left: 'Girar Izq.',
    right: 'Girar Der.',
    call1: 'Tótem 1',
    call2: 'Tótem 2',
    flip: 'Cambiar Runa',
    return: 'Salir',
  },
  signals: {
    amber: 'Ámbar',
    coral: 'Coral',
    sky: 'Cielo',
  },
  runeFilterLabel: 'Runa',
  hintLabel: 'Pista',
  tutorialDismiss: 'Entendido',
  tutorialTapPlay: '¡Listo! Toca ¡Vamos! para ir por el cofre.',
  continueGame: 'Continuar',
  newGame: 'Nueva Partida',
  options: 'Opciones',
  savedGames: 'Partidas Guardadas',
  deleteSave: 'Borrar',
  islandLabel: 'Isla',
  welcomeTitle: '¡Bienvenido a Island Steps!',
  welcomeSubtitle: 'Escribe tu nombre y personaliza a tu explorador para comenzar.',
  namePlaceholder: 'Ingresa tu nombre',
  beginLevel1: 'Comenzar Nivel 1',
};

export const TRANSLATIONS: Record<Locale, TranslationBundle> = { en, es };

export function detectBrowserLocale(): Locale {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    return navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
  }
  return 'en';
}
