export type GlassTheme = 'system' | 'light' | 'dark';
export type GlassVariant = 'clear' | 'tinted';

export interface TabBarOptions {
  initialIndex?: number;
  duration?: number;
  bubbleWidthScale?: number;
  bubbleHeightScale?: number;
  onChange?: (index: number, tabEl: HTMLElement | null) => void;
}

export interface TabBarController {
  setIndex(index: number): number;
  moveTo(index: number): Animation[];
  refresh(): void;
  destroy(): void;
}

export interface SegmentedOptions {
  initialIndex?: number;
  onChange?: (index: number, tabEl: HTMLElement | null) => void;
}

export interface SegmentedController {
  setIndex(index: number): number;
  refresh(): void;
  destroy(): void;
}

export const DURATION: number;

export function setTabBarIndex(bar: HTMLElement | null, index: number): number;
export function moveTabBarTo(
  bar: HTMLElement | null,
  targetIndex: number,
  options?: TabBarOptions & { force?: boolean }
): Animation[];
export function initTabBar(
  bar: HTMLElement | null,
  optionsOrCallback?: TabBarOptions | ((index: number, tabEl: HTMLElement | null) => void)
): TabBarController;

export function setSegmentedIndex(track: HTMLElement | null, index: number): number;
export function initSegmented(
  track: HTMLElement | null,
  optionsOrCallback?: SegmentedOptions | ((index: number, tabEl: HTMLElement | null) => void)
): SegmentedController;

export function setTheme(theme: GlassTheme): void;
export function setVariant(variant: GlassVariant): void;

export const LiquidGlass: {
  DURATION: number;
  initTabBar: typeof initTabBar;
  moveTabBarTo: typeof moveTabBarTo;
  setTabBarIndex: typeof setTabBarIndex;
  initSegmented: typeof initSegmented;
  setSegmentedIndex: typeof setSegmentedIndex;
  setTheme: typeof setTheme;
  setVariant: typeof setVariant;
};

export default LiquidGlass;
