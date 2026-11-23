export type NavSectionId = 'device' | 'real-stories' | 'science' | 'plans' | 'reach-us';

/**
 * Swap-in character configuration prop for the Hero3DCanvas.
 *
 * Replace the default procedural 3D Yeti mascot with any of the following:
 * - `{ type: 'yeti' }` -> Built-in procedural rigged 3D fluffy yeti mascot
 * - `{ type: 'glb', url: '/models/my-character.glb' }` -> Custom 3D GLTF/GLB model
 * - `{ type: 'video', url: '/assets/...' }` -> Video texture on 3D plane with white-backdrop chroma-key
 * - `{ type: 'image', url: '/images/mascot.png', depthMapUrl?: '/images/mascot-depth.png' }` -> Transparent PNG (with optional 2.5D depth map)
 * - `{ type: 'spline', url: 'https://my.spline.design/...' }` -> Embedded Spline 3D scene
 */
export type CharacterSource =
  | {
      type: 'yeti';
      label?: string;
    }
  | {
      type: 'video';
      url: string;
      label?: string;
    }
  | {
      type: 'glb';
      url: string;
      label?: string;
      scale?: number;
    }
  | {
      type: 'image';
      url: string;
      depthMapUrl?: string;
      label?: string;
    }
  | {
      type: 'spline';
      url: string;
      label?: string;
    };

export interface PointerFrameData {
  /** Smoothly lerped normalized pointer X in [-1, 1] */
  lerpX: number;
  /** Smoothly lerped normalized pointer Y in [-1, 1] */
  lerpY: number;
  /** Raw viewport pointer position in pixels */
  rawClientX: number;
  rawClientY: number;
  /** True when pointer is hovering near/over the midground character */
  hoveringCharacter: boolean;
  /** True when pointer is actively inside the viewport */
  pointerActive: boolean;
}

export const ATTACHED_CORSAIR_VIDEO_URL =
  '/assets/aistudio/magichour_image_to_video-2026-11-22-686x598-cmws1pnsi04erku01ytw0d2uz_1316a5d1.mp4';
