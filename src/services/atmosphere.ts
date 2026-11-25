export type StudyAtmosphereId = 'clean' | 'alpine' | 'library' | 'aurora';

export interface StudyAtmospherePreset {
  id: StudyAtmosphereId;
  name: string;
  subtitle: string;
  swatchLight: string;
  swatchDark: string;
}

export const STUDY_ATMOSPHERES: StudyAtmospherePreset[] = [
  {
    id: 'clean',
    name: 'Studio Clean',
    subtitle: 'Crisp distraction-free paper & obsidian',
    swatchLight: 'linear-gradient(135deg, #F8FAFC 0%, #EEF4FA 100%)',
    swatchDark: 'linear-gradient(135deg, #0B0F17 0%, #131B29 100%)',
  },
  {
    id: 'alpine',
    name: 'Alpine Horizon',
    subtitle: 'Sunlit mountain sky & fresh meadow mist',
    swatchLight: 'linear-gradient(135deg, #E8F6FE 0%, #EFFAE8 100%)',
    swatchDark: 'linear-gradient(135deg, #0B1622 0%, #0D1F18 100%)',
  },
  {
    id: 'library',
    name: 'Warm Library',
    subtitle: 'Soft golden desk-lamp parchment glow',
    swatchLight: 'linear-gradient(135deg, #FDF8EE 0%, #F7EFE0 100%)',
    swatchDark: 'linear-gradient(135deg, #16120D 0%, #1A1612 100%)',
  },
  {
    id: 'aurora',
    name: 'Midnight Aurora',
    subtitle: 'Tranquil emerald & polar-night zenith',
    swatchLight: 'linear-gradient(135deg, #EAF7F2 0%, #EDF2FC 100%)',
    swatchDark: 'linear-gradient(135deg, #07151A 0%, #0D1829 100%)',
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
