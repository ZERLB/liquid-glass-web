export type GlassTheme = 'system' | 'light' | 'dark';
export type GlassVariant = 'clear' | 'tinted';

/** Called after the active item changes, with its index and element. */
export type ChangeHandler = (index: number, item: HTMLElement | null) => void;

export interface TabBarOptions {
  /** Defaults to `data-index`, then to the item already marked active in the markup, then to 0. */
  initialIndex?: number;
  /** Length of the lens trip in milliseconds. Default: 400. */
  duration?: number;
  /** How wide the lens gets on the way. Default: 1.18. */
  bubbleWidthScale?: number;
  /** How tall the lens gets on the way. Default: 1.3. */
  bubbleHeightScale?: number;
  onChange?: ChangeHandler;
}

export interface TabBarController {
  /** Select without animation and without calling `onChange`. Returns the index actually selected. */
  setIndex(index: number): number;
  /** Select with the lens animation, and call `onChange` if the index changed. */
  moveTo(index: number): Animation[];
  /** Measure again. Resizes and added or removed tabs are already followed on their own. */
  refresh(): void;
  /** Remove listeners and observers. */
  destroy(): void;
}

export interface SegmentedOptions {
  /** Defaults to `data-index`, then to the item already marked active in the markup, then to 0. */
  initialIndex?: number;
  onChange?: ChangeHandler;
}

export interface SegmentedController {
  /** Select, and call `onChange` if the index changed. Returns the index actually selected. */
  setIndex(index: number): number;
  /** Measure again. Resizes and added or removed segments are already followed on their own. */
  refresh(): void;
  /** Remove listeners and observers. */
  destroy(): void;
}

export const DURATION: number;

export function setTabBarIndex(bar: HTMLElement | null, index: number): number;
export function moveTabBarTo(
  bar: HTMLElement | null,
  targetIndex: number,
  options?: TabBarOptions & { force?: boolean }
): Animation[];
export function initTabBar(bar: HTMLElement | null, options?: TabBarOptions | ChangeHandler): TabBarController;

export function setSegmentedIndex(track: HTMLElement | null, index: number): number;
export function initSegmented(track: HTMLElement | null, options?: SegmentedOptions | ChangeHandler): SegmentedController;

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
