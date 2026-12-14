export type V3 = [number, number, number];
export type Q4 = [number, number, number, number];
export const materialIds = ['concrete', 'brick', 'wood', 'metal', 'glass', 'stone', 'ceramic'] as const;
export type MaterialId = typeof materialIds[number];
export const shapeIds = ['block', 'cube', 'beam', 'sphere', 'cylinder', 'panel', 'ramp', 'brick', 'glass', 'metal', 'rock', 'module'] as const;
export type Shape = typeof shapeIds[number];
export const environments = ['industrial', 'outdoor', 'white', 'night'] as const;
export type Environment = typeof environments[number];
export const qualities = ['economy','balanced','high','ultra'] as const;
export type Quality = typeof qualities[number];
export type Tool = 'select' | 'grab' | 'push' | 'drop' | 'impact' | 'wind' | 'build' | 'delete';
export type Mode = 'sandbox' | 'build' | 'cinema' | 'lab' | 'free';
export type CameraMode = 'orbit' | 'free' | 'fixed' | 'cinema' | 'debris';
export type BodyKind = 'dynamic' | 'fixed' | 'kinematic';

export interface Piece {
  id: string;
  name: string;
  shape: Shape;
  material: MaterialId;
  size: V3;
  position: V3;
  rotation: Q4;
  linear: V3;
  angular: V3;
  kind: BodyKind;
  breakable: boolean;
  style?: 'accent' | 'charcoal' | 'light';
  fragment?: { source: string; index: number; shape: Shape; size: V3 };
  sleeping?: boolean;
}
export interface Bond { a: string; b: string; threshold: number }
export interface LightSettings { key: number; ambient: number; temperature: number; angle: number }
export interface Shot { position: V3; target: V3; mode: CameraMode }
export interface SceneFile {
  version: 1;
  id: string;
  name: string;
  pieces: Piece[];
  bonds: Bond[];
  camera: Shot;
  environment: Environment;
  light: LightSettings;
  gravity: number;
  speed: number;
}
export interface Preferences {
  language: 'tr' | 'en';
  quality: Quality;
  fps: 0 | 30 | 60;
  master: number; physics: number; ambient: number; ui: number;
  dust: number; particles: number; shadows: number;
  shake: boolean; reduced: boolean; sensitivity: number;
  autoSave: boolean; autoSlow: boolean;
  slow: number;
}
export const defaultPrefs: Preferences = {
  language: 'tr', quality: 'high', fps: 60, master: .45, physics: .62, ambient: .21, ui: .22,
  dust: .74, particles: .75, shadows: 1, shake: false, reduced: false, sensitivity: .8,
  autoSave: true, autoSlow: false, slow: .25,
};
export const materialData = {
  concrete: {density: 2.35, friction: .83, rebound: .08, threshold: 9, dust: '#b2a28c', tint: '#d2ccbe'},
  brick: {density: 1.65, friction: .77, rebound: .10, threshold: 7, dust: '#b07756', tint: '#bd775b'},
  wood: {density: .62, friction: .62, rebound: .22, threshold: 9, dust: '#b3936e', tint: '#bc956f'},
  metal: {density: 4.8, friction: .43, rebound: .29, threshold: 30, dust: '#8b8c83', tint: '#aeb0aa'},
  glass: {density: 1.9, friction: .34, rebound: .11, threshold: 2.6, dust: '#bec7bf', tint: '#dbeee6'},
  stone: {density: 2.75, friction: .81, rebound: .16, threshold: 14, dust: '#9c9687', tint: '#a6a396'},
  ceramic: {density: 1.38, friction: .47, rebound: .17, threshold: 3.8, dust: '#bcb3a3', tint: '#e5dbc8'},
} satisfies Record<MaterialId, Record<string, string | number>>;
export const zero = (): V3 => [0, 0, 0];
export const stableRotation = (): Q4 => [0, 0, 0, 1];
export const dayLight: LightSettings = { key: 3.15, ambient: .72, temperature: 5300, angle: 42 };
export const defaultShot = (): Shot => ({position: [10.2, 6.5, 15.5], target: [0, 2.42, 0], mode: 'orbit'});
export const uid = () => crypto.randomUUID();
export const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
export const fmt = (n: number, digits = 2) => n.toFixed(digits);
