export type GlassTheme = 'system' | 'light' | 'dark';
export type GlassVariant = 'clear' | 'tinted';

/** Called after the active item changes, with its index and element: -1 and null when none is active. */
export type ChangeHandler = (index: number, item: HTMLElement | null) => void;

/**
 * Called when an item of a menu is chosen, once the menu is closed, with its index and element. `context` is the
 * element that was held or right-clicked, or null when a button opened the menu.
 */
export type SelectHandler = (index: number, item: HTMLElement, context: HTMLElement | null) => void;

export interface TabBarOptions {
  /**
   * Defaults to `data-index`, then to the item already marked active in the markup, then to 0. -1 is no active tab,
   * which is also where a bar of links starts when none of them is marked.
   */
  initialIndex?: number;
  /** Length of the lens trip in milliseconds. Default: 400. */
  duration?: number;
  /** How wide the lens gets on the way. Default: 1.04. */
  bubbleWidthScale?: number;
  /** How tall the lens gets on the way. Default: 1.1. */
  bubbleHeightScale?: number;
  /** Let people press and slide the lens from tab to tab. Default: true. */
  drag?: boolean;
  /**
   * Leave only the active tab while people scroll down, and bring the bar back when they scroll up or press it.
   * `true` follows the page; an element follows its own scroll. Not for `.lg-tabbar-inline`. Default: false.
   * `setIndex` and `moveTo` change the tab and leave the bar as it is, small or whole.
   */
  minimize?: boolean | HTMLElement;
  onChange?: ChangeHandler;
}

export interface TabBarController {
  /** Select without animation and without calling `onChange`. -1 leaves no active tab. Returns the index actually selected. */
  setIndex(index: number): number;
  /** Select with the lens animation, and call `onChange` if the index changed. -1 leaves no active tab. */
  moveTo(index: number): Animation[];
  /** Measure again. Resizes and added or removed tabs are already followed on their own. */
  refresh(): void;
  /** Remove listeners and observers. */
  destroy(): void;
}

export interface HideOptions {
  /** The element that scrolls, if it is not the page. */
  scroller?: HTMLElement | null;
  /** The edge of the screen that the piece leaves through. Default: 'bottom'. */
  edge?: 'bottom' | 'top';
  /** Called when the piece is out of sight, and when it starts to come back. */
  onChange?: (hidden: boolean) => void;
}

export interface HideController {
  /** Bring it back now, for example when the page changes its view. */
  show(): void;
  /** Leave the piece in its place and remove listeners. */
  destroy(): void;
}

export interface SegmentedOptions {
  /**
   * Defaults to the native radio button that is checked, to `data-index`, to the item already marked active in the
   * markup, then to 0. -1 is no active segment.
   */
  initialIndex?: number;
  /** Let people press and slide the lens from segment to segment. A control that scrolls keeps its swipe. Default: true. */
  drag?: boolean;
  onChange?: ChangeHandler;
}

export interface SegmentedController {
  /** Select, and call `onChange` if the index changed. -1 leaves none active. Returns the index actually selected. */
  setIndex(index: number): number;
  /** Measure again, and follow a native radio button that your code checked. The rest is already followed on its own. */
  refresh(): void;
  /** Remove listeners and observers. */
  destroy(): void;
}

export interface MenuOptions {
  onSelect?: SelectHandler;
  /**
   * What also opens the menu, at that point, with a right click, the menu key or a finger that stays on it. While the
   * menu is open for one of them, it carries `data-lg-held`.
   */
  context?: HTMLElement | Iterable<HTMLElement> | ArrayLike<HTMLElement>;
}

export interface MenuController {
  /** Remove listeners. */
  destroy(): void;
}

/** Half of the screen, all of it, or a share of it, from 0 to 1. */
export type SheetDetent = 'medium' | 'large' | number;

export interface SheetOptions {
  /**
   * The heights where the sheet stops, on a phone. It opens at the lowest one. With none, `[]`, it is as tall as its
   * content. Default: `['medium', 'large']`.
   */
  detents?: SheetDetent[];
  /** Called after the sheet stops at another height, with its place from the lowest one, 0. */
  onChange?: (index: number) => void;
}

export interface SheetController {
  /** Go to a height, by its place from the lowest one, 0. Returns the place it went to. */
  setDetent(index: number): number;
  /** Remove listeners. The dialog still opens and closes. */
  destroy(): void;
}

export interface DrawerController {
  /** Remove listeners. The dialog still opens and closes. */
  destroy(): void;
}

export interface ToastOptions {
  /**
   * Milliseconds that the notice stays. Default: 4000, and 8000 when it has a button. It waits while a pointer is over
   * it or the focus is inside it. With `0` it stays until `dismiss()`, its button or a finger sends it away.
   */
  duration?: number;
  /** The edge of the screen it comes from. Default: `'top'`. */
  edge?: 'top' | 'bottom';
  /** An icon to show before the words, such as an `<svg>` element. */
  icon?: Element;
  /** One button, such as Undo. Pressing it also sends the notice away. */
  action?: { label: string; onSelect?: () => void };
}

export interface ToastController {
  /** The notice, to add a class of yours to it. */
  element: HTMLElement;
  /** Send it away now. */
  dismiss(): void;
}

export interface StepperController {
  /** Turn the buttons on or off again after your code changes the value. Your changes to its limits are followed. */
  refresh(): void;
  /** Remove listeners. */
  destroy(): void;
}

export interface SearchOptions {
  /** Called with the text of the field each time it changes, also when the search is closed and it is empty again. */
  onChange?: (text: string) => void;
}

export interface SearchController {
  /** Remove listeners. */
  destroy(): void;
}

export interface RefractionOptions {
  /** How far from the edge the light starts to bend, in pixels. Default: 12. */
  depth?: number;
  /** How far the picture moves right at the edge, in pixels. Default: 24. */
  strength?: number;
}

export interface RefractionController {
  /** Measure again. Resizes are already followed on their own. */
  refresh(): void;
  /** Go back to plain glass and remove the filter. */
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

/**
 * Hides one piece, or several together, while people scroll down, and brings them back when they scroll up. For a tab
 * bar that leaves whole, instead of the `minimize` option of `initTabBar`.
 */
export function initHide(
  target: HTMLElement | Iterable<HTMLElement> | ArrayLike<HTMLElement> | null,
  options?: HideOptions | ((hidden: boolean) => void)
): HideController;

export function setSegmentedIndex(track: HTMLElement | null, index: number): number;
export function initSegmented(track: HTMLElement | null, options?: SegmentedOptions | ChangeHandler): SegmentedController;

/**
 * Arrow keys and roles for a `.lg-menu`, which is a native popover: the browser opens it from any button with
 * `popovertarget`, and closes it.
 */
export function initMenu(menu: HTMLElement | null, options?: MenuOptions | SelectHandler): MenuController;

/** Lets people pull a `.lg-sheet`, which is a native dialog, to make it taller, shorter or send it away. */
export function initSheet(sheet: HTMLDialogElement | null, options?: SheetOptions | ((index: number) => void)): SheetController;

/**
 * Lets a finger send a `.lg-drawer`, which is a native dialog, back to its side, and closes it when a link inside it
 * is followed.
 */
export function initDrawer(drawer: HTMLDialogElement | null): DrawerController;

/**
 * Shows a short notice at an edge of the screen, over an open dialog too, and takes it away after a while. A screen
 * reader says it. A string is shown as text, never as HTML.
 */
export function toast(message: string | Node, options?: ToastOptions): ToastController;

/**
 * Starts the two buttons of a `.lg-stepper`: the first one goes down and the last one goes up. The number input tells
 * its changes with its own `input` and `change` events.
 */
export function initStepper(stepper: HTMLElement | null): StepperController;

/** Escape and the reset button of a `.lg-search` leave the field, and its text arrives at one function. */
export function initSearch(form: HTMLFormElement | null, options?: SearchOptions | ((text: string) => void)): SearchController;

/** True where the browser can bend the light at the edges: Chrome, Edge and others based on Chromium, on https. */
export function canRefract(): boolean;
/** Bend the light at the edges of a `.lg-glass` element. Does nothing where `canRefract()` is false. */
export function refract(el: HTMLElement | null, options?: RefractionOptions): RefractionController;

export function setTheme(theme: GlassTheme): void;
export function setVariant(variant: GlassVariant): void;

export const LiquidGlass: {
  DURATION: number;
  initTabBar: typeof initTabBar;
  moveTabBarTo: typeof moveTabBarTo;
  setTabBarIndex: typeof setTabBarIndex;
  initHide: typeof initHide;
  initSegmented: typeof initSegmented;
  setSegmentedIndex: typeof setSegmentedIndex;
  initMenu: typeof initMenu;
  initSheet: typeof initSheet;
  initDrawer: typeof initDrawer;
  toast: typeof toast;
  initStepper: typeof initStepper;
  initSearch: typeof initSearch;
  canRefract: typeof canRefract;
  refract: typeof refract;
  setTheme: typeof setTheme;
  setVariant: typeof setVariant;
};

export default LiquidGlass;
