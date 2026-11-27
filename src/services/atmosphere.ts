export type StudyAtmosphereId = 'clean' | 'alpine' | 'library' | 'aurora';

export interface StudyAtmospherePreset {
  id: StudyAtmosphereId;
  name: string;
  subtitle: string;
  swatchLight: string;
  swatchDark: string;
  recommendedSound: {
    track: 'rain' | 'lofi' | 'coffee' | 'white' | null;
    label: string;
  };
}

export const STUDY_ATMOSPHERES: StudyAtmospherePreset[] = [
  {
    id: 'clean',
    name: 'Studio Clean',
    subtitle: 'Crisp distraction-free paper & obsidian',
    swatchLight: 'linear-gradient(135deg, #F8FAFC 0%, #E6EEF8 100%)',
    swatchDark: 'linear-gradient(135deg, #0B0F17 0%, #151F30 100%)',
    recommendedSound: { track: null, label: 'Quiet room' },
  },
  {
    id: 'alpine',
    name: 'Alpine Horizon',
    subtitle: 'Sunlit mountain sky & fresh meadow mist',
    swatchLight: 'linear-gradient(135deg, #DDF2FE 0%, #E7F9E0 100%)',
    swatchDark: 'linear-gradient(135deg, #091826 0%, #0B2118 100%)',
    recommendedSound: { track: 'rain', label: 'Soft Rain' },
  },
  {
    id: 'library',
    name: 'Warm Library',
    subtitle: 'Soft golden desk-lamp parchment glow',
    swatchLight: 'linear-gradient(135deg, #FCF3DF 0%, #F4E6CE 100%)',
    swatchDark: 'linear-gradient(135deg, #1A140D 0%, #221B12 100%)',
    recommendedSound: { track: 'coffee', label: 'Library Murmur' },
  },
  {
    id: 'aurora',
    name: 'Midnight Aurora',
    subtitle: 'Tranquil emerald & polar-night zenith',
    swatchLight: 'linear-gradient(135deg, #DFF6EE 0%, #E2EEFC 100%)',
    swatchDark: 'linear-gradient(135deg, #061A1E 0%, #0C1B2E 100%)',
    recommendedSound: { track: 'lofi', label: 'Lo-Fi Chords' },
  },
];

const ATMOSPHERE_STORAGE_KEY = 'be_study_atmosphere_v1';

export function isValidAtmosphere(value: string | null | undefined): value is StudyAtmosphereId {
  return STUDY_ATMOSPHERES.some((a) => a.id === value);
}

export function loadStudyAtmosphere(): StudyAtmosphereId {
  if (typeof window === 'undefined') return 'alpine';
  try {
    const raw = window.localStorage.getItem(ATMOSPHERE_STORAGE_KEY);
    return isValidAtmosphere(raw) ? raw : 'alpine';
  } catch {
    return 'alpine';
  }
}

export function saveStudyAtmosphere(id: StudyAtmosphereId): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ATMOSPHERE_STORAGE_KEY, id);
  } catch {
    // ignore storage quota
  }
}
