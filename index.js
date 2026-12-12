// -----------------------------------------
// Utilies for Wildfire Resilience
// -----------------------------------------

gsap.registerPlugin(...[CustomEase, window.ScrollTrigger, window.SplitText, window.DrawSVGPlugin].filter(Boolean));

// ScrollTrigger remembers the browser's own scrollRestoration setting ("auto")
// and writes it back when the page unloads, so later reloads would be restored
// by the browser anyway. clearScrollMemory("manual") makes the setting stick.
history.scrollRestoration = "manual";
if (window.ScrollTrigger) ScrollTrigger.clearScrollMemory("manual");

// -----------------------------------------
// Build tag
// -----------------------------------------
// Bumped on every change, so the console shows which version of this file a page is running.
// Two digits (09, 10 … 99), then 100 onwards.
const BUILD = '357';

// -----------------------------------------
// Form test mode: SET TO false BEFORE GO-LIVE
// -----------------------------------------
// true = forms act as if they sent (button state, success popup) but nothing is posted to Webflow, so no
// submission is used and no email goes out. Only on the .webflow.io address: the real domain always sends.
// Add ?form-error to the URL to see the error message instead of the success.
const FORM_TEST_MODE = true;

// -----------------------------------------
// Cookie consent settings (see COOKIE CONSENT). The key and version must match the site head code.
// -----------------------------------------
const COOKIE_CONSENT_KEY = "uwr-cookie-consent";
const COOKIE_CONSENT_VERSION = 1; // bump to ask everyone again (e.g. a new category)
const COOKIE_CONSENT_DAYS = 365;

// -----------------------------------------
// Console signature
// -----------------------------------------
function addConsoleBrand() {
  console.log(
    `\n%c ✦ Site by Jory&Co ✦ %c %c ✦ Build ${BUILD} ✦ %c\n\nhttps://joryand.co/\n\n%c ✦ Lead Developer — Justin Corbett ✦ %c\n\nhttps://www.justincorbett.co.nz/\n\n`,
    'background: #000; color: #fff; padding: 5px 0;',
    '',
    'background: #000; color: #fff; padding: 5px 0;',
    '',
    'background: #000; color: #fff; padding: 5px 0;',
    ''
  );
}
addConsoleBrand();

let lenis = null;
const splitText = new WeakMap(); // split element -> its text before the split (createSplit, read by fillModal)
let modalOpener = null;          // what had focus when a modal opened, so closing it can give focus back
const liveSplits = new Set(); // every SplitText made (createSplit), declared up here as the nav splits at load

// Every real page load starts at the top. The browser's restore can still land
// late on a refresh, and Lenis keeps its own position, so reset at every stage
// of a first load: now, on DOM ready, on pageshow (reload / bfcache) and at load.
function resetScrollToTop() {
  window.scrollTo(0, 0);
  if (lenis && typeof lenis.scrollTo === "function") {
    lenis.scrollTo(0, { immediate: true, force: true });
  }
}

resetScrollToTop();
document.addEventListener("DOMContentLoaded", resetScrollToTop);
window.addEventListener("pageshow", resetScrollToTop);
window.addEventListener("load", () => {
  resetScrollToTop();
  if (window.ScrollTrigger) ScrollTrigger.refresh();
});
let nextPage = document;
let onceFunctionsInitialized = false;
let animatedGridInitialized = false;
const imageCycles = new Map(); // [data-image-cycle] element -> destroy()
const heroIntros = new Map();  // [data-hero-intro] element -> destroy()
const navClosers = new Set();  // close() per [data-nav-status] nav
let checkSectionTheme = () => {}; // set by initCheckSectionThemeScroll
let setNavCollapsed = () => {};   // set by initNavScrollCollapse
const arrowButtons = new Map(); // [data-arrow-btn] element -> destroy()
const logoDraws = new Map();    // [data-logo-draw] wrapper -> destroy()
const logoTexts = new Map();    // [data-logo-text] element -> destroy()
const logoTextControls = new Map(); // [data-logo-text] element -> { show(delay), hide() } (the nav plays its own)
const logoDrawTimelines = new Map(); // [data-logo-draw] wrapper -> its draw timeline (the nav replays its own)
const NAV_ICON_DRAW = 1.4; // seconds the nav logo icon takes to draw in (its natural draw is ~1.9s)
// Plays the nav icon's draw timeline over NAV_ICON_DRAW seconds, linearly: each line carries its own "draw" ease
const drawNavIcon = (iconTl, duration = NAV_ICON_DRAW) => gsap.fromTo(iconTl.pause(), { progress: 0 }, { progress: 1, duration, ease: 'none', overwrite: true });
let navInTl = null;               // the nav's running play-in (playNavIn)
let preloadGate = null;           // while the first-visit preloader is up: resolves as it swipes away (initPreloader)
const PRELOADER_KEY = "uwr-preloaded";
const PRELOADER_MIN = 2.24;  // s it shows at least: the icon draw, the wordmark opening, then a short beat
const PRELOADER_MAX = 6;    // s at most waiting on the page's load event
let releasePreload = null;
// How the preloader clears: "panels" lifts its two layers away at the page transition's speeds (the dark one
// as its panels come up, then the light one as its reveal); "smoke" clears them as smoke
const PRELOADER_EXIT = "panels";
const PRELOADER_LAYER_GAP = 0.1;      // smoke: s the light layer trails the dark one by (the width of the light edge)
const PRELOADER_RELEASE_AT = 0.5;     // smoke: s into it (1.1s in all) that the page's intros are let go
const PRELOADER_LOGO_SMOKE = 1.6;      // panels: s the logo's smoke runs (its fill eases out, cleared about halfway)
const PRELOADER_PANEL_RELEASE = 0.3;  // panels: s into the light layer's lift the intros are let go (as the page transition's reveal)
let logoTextRows = null;          // the wordmark's lines, measured once from the nav's SVG (initLogoText)
let logoDrawCount = 0;          // unique ids for the logo draw masks
const arrowHovers = new Map();  // arrow <svg> with [data-arrow-draw] paths -> destroy()
const scrollAways = new Map();  // [data-scroll-away] element -> destroy()
const scrollFades = new Map();  // [data-scroll-fade] element -> destroy()
const tabCycles = new Map();    // [data-tab-cycle] element -> destroy()
const imageCaptions = new Map(); // [data-caption] element -> destroy()
const scrollReveals = new Map(); // [data-reveal] element -> destroy()
const borderReveals = new Map(); // [data-reveal-rule] element -> destroy()
const revealQueue = [];          // scroll reveals waiting their turn (initScrollReveals)
let revealRunning = false;
let lastRevealAt = -Infinity; // when the queue last played one (s), for data-reveal-wait
const pendingReveals = new Set(); // scroll reveals whose trigger hasn't fired yet
const lateSplits = [];             // text below the first screen still to be split into lines (splitLater)
let lateSplitsRunning = false;
const playingIntros = new Set();  // hero texts still animating in (holdForIntro)
const afterIntroQueue = [];       // background work waiting for them (afterIntro)
let introScrollBound = false;
let revealSafetyBound = false;    // initRevealSafety() binds its listeners once
const REVEAL_STAGGER = 0.075;     // seconds between one reveal starting and the next
const UNDERLINE_STAGGER = 0.15;   // seconds between alt underlines drawing in after their text (releaseUnderlines)
let underlineReleaseAt = 0;        // when the last held underline was let go
const NAV_MOBILE_MQ = "(max-width: 991px)"; // tablet and down: the mobile menu timeline (initBasicNavigationBar)
const NAV_PHONE_MQ = "(max-width: 767px)"; // mobile landscape and down: data-hide="mobile" (rebuilds the menu timeline)
const countClassRE = /^is__\d+$/;     // count layout combo classes (initCountLayouts)
const COUNT_DISABLE_MQ = {               // data-count-disable sizes (initCountLayouts)
  tablet: "(max-width: 991px)",
  mobileLandscape: "(max-width: 767px)",
  mobile: "(max-width: 479px)",
};
let countLayoutsWatching = false;       // initCountLayouts' breakpoint listeners are set up once
const TAB_CYCLE_RULE_LEAD = 0.7;         // s after the first rule starts drawing before the tab cycle timer runs
const marqueeSliders = new Map(); // [data-marquee-slider] element -> destroy()
const cardSliders = new Map();    // [data-card-slider] element -> destroy()
const resourceLibraries = new Map(); // [data-resource-library] element -> destroy()
const RESOURCE_PAGE_SIZE = 12;       // cards per page in the resource library
const formValidators = new Map(); // [data-form-validate] element -> destroy()
const TURNSTILE_FIELD = "cf-turnstile-response"; // the bot check's token field in each form (setupTurnstile)
const TURNSTILE_REST = 400;       // ms without scrolling before the bot check starts (setupTurnstile)
const customSelects = new Map();  // [data-select] element -> destroy()
let formSendingStateBound = false; // initFormSendingState() binds its delegated listener once
let hoverFadeBound = false;         // initHoverFade() binds its delegated listeners once
// Swapped in for the arrow while a form sends (see FORM SENDING STATE)
// A faint disc (white at 10%) with a white quarter arc inside it; the whole SVG spins (forms embed CSS)
const SPINNER_SVG = '<svg class="btn__spinner" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="8" fill="currentColor" fill-opacity="0.1"/><path d="M8 3A5 5 0 0 1 13 8" stroke="currentColor" stroke-linecap="round"/></svg>';
const odometerGroups = new Map(); // [data-odometer-group] element -> destroy()
let odometerResizeBound = false;  // window resize listener added (initNumberOdometer)
let flipCardsInitialized = false; // delegated [data-flip-card-toggle] listeners added (initFlipCards)
let hoverCardsInitialized = false; // delegated [data-hover-card] listeners added (initHoverCards)
const hoverCardParts = new WeakMap(); // [data-hover-card] -> { title, text, icon, back, iconColor, titleEl, titleColor, tl }
const canHover = window.matchMedia("(hover: hover) and (pointer: fine)");
let modalsInitialized = false;   // delegated modal listeners added (initModals)
let globalParallaxMM = null;    // gsap.matchMedia() for [data-parallax] on the current page
const SMOKE_FRAMES = 56;          // frames in each smoke sprite (MODAL SMOKE); up here because initModals runs before that section
let smokeCount = 0;  // smoke sprites ready so far (MODAL SMOKE); up here because the preloader checks it first
let lastSmoke = -1;
let imageSmokeCount = 0; // the image swaps' set (SMOKE_IMAGE_FROM), counted apart from the overlays'
let lastImageSmoke = -1;

const hasLenis = typeof window.Lenis !== "undefined";
const hasScrollTrigger = typeof window.ScrollTrigger !== "undefined";

const rmMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
let reducedMotion = rmMQ.matches;
rmMQ.addEventListener?.("change", e => (reducedMotion = e.matches));
rmMQ.addListener?.(e => (reducedMotion = e.matches)); 

const has = (s) => !!nextPage.querySelector(s);

let staggerDefault = 0.05;
let durationDefault = 0.6;

CustomEase.create("osmo", "0.625, 0.05, 0, 1");
// Line draws (logos, arrows, the success icon): a soft start, a fast middle and a long, slow finish, so
// the head of each line whips round and then glides into place
CustomEase.create("draw", "0.55, 0, 0.1, 1");
gsap.defaults({ ease: "osmo", duration: durationDefault });



// -----------------------------------------
// FUNCTION REGISTRY
// -----------------------------------------

function initOnceFunctions() {
  initLenis();
  resetScrollToTop();
  if (onceFunctionsInitialized) return;
  onceFunctionsInitialized = true;
  initNavPhoneButtons();
  
  // Runs once on first load
  // if (has('[data-something]')) initSomething();
}

function initBeforeEnterFunctions(next) {
  nextPage = next || document;

  // Drop the incoming page's copy of the grid overlay; the persistent one lives on <body>
  removeDuplicateAnimatedGrids(next);

  if (has('[data-image-cycle]')) initImageCycle(nextPage);
  if (has('[data-current-year]')) initCurrentYear(nextPage); // before the reveals split the footer text
  if (has(`a[href$="${LATEST_RESOURCE_HASH}"]`)) initLatestResourceLinks(nextPage);
  // Layout first, so line splits and parallax measure the final card sizes
  if (has('[data-count-list]')) initCountLayouts(nextPage);
  if (has('[data-variant], [data-cover]')) initVariants(nextPage);
  if (has('[data-underline-lines]')) initUnderlineLines(nextPage);

  // Runs before the enter animation
  // if (has('[data-something]')) initSomething();
}

// Page modules, in the order they're set up. Each takes a scope and finds its own elements in it.
const PAGE_MODULES = [
  ["[data-hero-intro]", scope => { hideHeroItems(scope); afterPreload(() => initHeroIntro(scope)); }], // the hero plays in once the preloader has cleared
  ["[data-arrow-btn]", initArrowButtons],
  ["[data-arrow-draw]", initArrowHovers],
  ["[data-scroll-away]", initScrollAway],
  ["[data-scroll-fade]", initScrollFades],
  ["[data-tab-cycle]", initTabCycle],
  ["[data-caption]", initImageCaptions],
  ["[data-marquee-slider]", initMarqueeSliders],
  ["[data-card-slider]", initCardSliders],
  // Before the reveals, so only the first page of resources gets them
  ["[data-resource-library]", initResourceLibrary],
  // Selects first, so validation sees the native <select> the custom one drives
  ["[data-select]", initCustomSelects],
  ["[data-form-validate]", initFormValidation],
  ["[data-odometer-group]", initNumberOdometer],
  // Before the reveals, so the first item is already open when they measure the page
  ["[data-accordion-css-init]", initAccordions],
  // Before the reveals, so they don't measure the hidden CTA bars or the dropped related card
  // Before the resource template, so a copied download bar is hidden too when there's no file
  ["[data-rich-insert], [data-rich-slot], .w-richtext", initRichSlots],
  ["[data-resource-slug], [data-list-join], [data-date-format], [data-resource-cta], [data-related-list]", initResourceTemplate],
  [".footer__legal", initLegalLinks],
  ["[data-social-share]", initSocialShare],
  ["[data-reveal], [data-reveal-rule]", initScrollReveals],
  ["[data-logo-draw]", initLogoDraw],
  ["[data-hover-card]", initPrincipleIcons], // after the reveals (an icon waits for its card's)
  ["[data-logo-text]", initLogoText],
];

// staged: after a page transition. Only the sections in the first screen are set up while the panels
// cover it; the rest wait until they come near the viewport, or for an idle moment once the page's
// opening animations have played (queueSectionSetup). First load sets everything up at once.
function initAfterEnterFunctions(next, staged = false) {
  nextPage = next || document;
  cancelSectionSetup();

  if (staged) {
    const sections = [...nextPage.children];
    const firstScreen = sections.filter(section => section.getBoundingClientRect().top < window.innerHeight);
    firstScreen.forEach(initSection);
    queueSectionSetup(sections.filter(section => !firstScreen.includes(section)));
  } else {
    // Reveals across the whole document (anything outside the container comes along too)
    PAGE_MODULES.forEach(([selector, init]) => {
      if (has(selector)) init(init === initScrollReveals ? document : nextPage);
    });
  }

  // Whole document, not just the container: images outside it (e.g. a persistent hero) keep their parallax
  if (has('[data-parallax="trigger"]')) initGlobalParallax(document);

  if(hasLenis){
    lenis.resize();
  }
  
  if (hasScrollTrigger) {
    ScrollTrigger.refresh();
  }
}

// A section as a scope: the modules search inside their scope, and a section can carry a module's
// attribute itself (the hero's data-hero-intro, the resource library), so it's included in the search
function sectionScope(section) {
  return {
    querySelectorAll: (selector) => section.matches(selector)
      ? [section, ...section.querySelectorAll(selector)]
      : [...section.querySelectorAll(selector)],
    querySelector: (selector) => section.matches(selector) ? section : section.querySelector(selector),
    contains: (el) => section.contains(el),
  };
}

function initSection(section) {
  const scope = sectionScope(section);
  PAGE_MODULES.forEach(([selector, init]) => {
    if (scope.querySelector(selector)) init(scope);
  });
}

// The sections below the first screen. Each is set up when it comes within half a screen of the
// viewport (straight away while scrolling), and the rest one at a time in idle moments from
// SECTION_SETUP_DELAY on, after the panels have lifted and the hero's text has animated in (whenQuiet).
const SECTION_SETUP_DELAY = 1.65; // from the swap, which is 0.25s before the panels start to lift
let sectionQueue = [];
let sectionObserver = null;
let sectionTimer = null;

function queueSectionSetup(sections) {
  sectionQueue = sections.slice();
  if (!sectionQueue.length) return;

  const setUp = (section) => {
    const i = sectionQueue.indexOf(section);
    if (i === -1) return;
    sectionQueue.splice(i, 1);
    sectionObserver?.unobserve(section);
    initSection(section);
    if (!sectionQueue.length) finishSectionSetup();
  };

  // The observer reports every section once as it starts: one already near the viewport waits for an
  // idle moment (the page is still uncovering), later reports come from scrolling and run at once
  const reported = new Set();
  sectionObserver = new IntersectionObserver(entries => entries.forEach(entry => {
    const first = !reported.has(entry.target);
    reported.add(entry.target);
    if (!entry.isIntersecting) return;
    if (first) whenIdle(() => setUp(entry.target), { timeout: 600 });
    else setUp(entry.target);
  }), { rootMargin: "0px 0px 50% 0px" });
  sectionQueue.forEach(section => sectionObserver.observe(section));

  sectionTimer = gsap.delayedCall(SECTION_SETUP_DELAY, () => {
    sectionTimer = null;
    const step = () => {
      if (!sectionQueue.length) return;
      setUp(sectionQueue[0]);
      whenQuiet(step);
    };
    whenQuiet(step);
  });
}

// Everything's set up: measure the page once more, in case a section's setup moved anything below it
function finishSectionSetup() {
  cancelSectionSetup();
  whenQuiet(() => {
    if (hasLenis) lenis.resize();
    if (hasScrollTrigger) ScrollTrigger.refresh();
  });
}

function cancelSectionSetup() {
  sectionObserver?.disconnect();
  sectionObserver = null;
  sectionTimer?.kill();
  sectionTimer = null;
  sectionQueue = [];
}

const whenIdle = window.requestIdleCallback
  ? (fn, options) => window.requestIdleCallback(fn, options)
  : (fn) => setTimeout(fn, 16);

// Background work (setting up the sections further down, building the flip cards, tidying the old page away,
// re-measuring) waits while a hero's text is animating in. An "idle moment" isn't enough on its own: on a phone
// each piece takes longer than the gap between two frames, so the text stuttered. Scrolling lets it all go
// early, as the sections below are then needed.
// holdForIntro returns the function that ends the hold; it ends by itself after 5s in case that's never called.
function holdForIntro() {
  const release = () => {
    if (!playingIntros.delete(release)) return;
    clearTimeout(timer);
    if (!playingIntros.size) afterIntroQueue.splice(0).forEach(fn => fn());
  };
  const timer = setTimeout(release, 5000);
  playingIntros.add(release);
  if (!introScrollBound) {
    introScrollBound = true;
    window.addEventListener("scroll", () => {
      if (playingIntros.size && window.scrollY > 4) [...playingIntros].forEach(end => end());
    }, { passive: true });
  }
  return release;
}
function afterIntro(fn) {
  if (playingIntros.size) afterIntroQueue.push(fn);
  else fn();
}
const whenQuiet = (fn, options) => afterIntro(() => whenIdle(fn, options));



// Slideshow photos held back until the page has loaded (releaseSlides). Up here as the init calls below use them
const SLIDE_WAITING = "is__waiting";
const slideReady = (el) => !el.classList.contains(SLIDE_WAITING) && (el.tagName !== "IMG" || el.complete);

// Logo draw lines, keyed by guide path's d -> { d, length }. Declared above the init calls below,
// which use it straight away (a const further down isn't initialised yet when they run)
// The UWR logo's own lines are saved here, as measuring them was over half the work done on page load. If the
// logo's paths change they're measured live again (the d won't match), so it still draws, just more slowly:
// to save the new ones, run copy(JSON.stringify([...logoDrawLineCache])) in the console and paste them in.
const logoDrawLineCache = new Map([
  ["c|M28.9426 2.3558A38.3182 38.3182 0 0 1 0.5076 38.4791A41.6322 41.6322 0 0 1 2.9095 27.5635A28.8502 28.8502 0 0 0 18.8963 7.2541A41.6322 41.6322 0 0 1 28.9426 2.3558Z",{"d":"M36.08 -7.29 L28.94 2.36 L28.53 2.91 L28.12 3.47 L27.70 4.03 L27.27 4.61 L26.84 5.19 L26.40 5.77 L25.96 6.37 L25.51 6.96 L25.05 7.57 L24.59 8.18 L24.13 8.79 L23.66 9.41 L23.19 10.04 L22.85 10.77 L22.62 11.57 L22.36 12.36 L22.08 13.15 L21.79 13.93 L21.47 14.70 L21.14 15.46 L20.78 16.22 L20.41 16.96 L20.02 17.70 L19.61 18.42 L19.18 19.14 L18.73 19.84 L18.27 20.54 L17.79 21.22 L17.29 21.89 L16.77 22.54 L16.24 23.18 L15.69 23.81 L15.13 24.43 L14.55 25.03 L13.96 25.61 L13.35 26.18 L12.72 26.74 L12.09 27.27 L11.44 27.80 L10.78 28.30 L10.10 28.79 L9.41 29.26 L8.71 29.71 L8.00 30.15 L7.28 30.57 L6.64 31.07 L6.15 31.67 L5.66 32.27 L5.17 32.87 L4.68 33.46 L4.20 34.04 L3.73 34.62 L3.25 35.19 L2.79 35.76 L2.32 36.31 L1.87 36.86 L1.42 37.41 L0.97 37.94 L0.55 38.47 L-6.93 47.85","length":70.646}],
  ["c|M46.7347 0.5252A56.1075 56.1075 0 0 1 2.9068 56.2036A41.6322 41.6322 0 0 1 0.6828 46.9989A46.6395 46.6395 0 0 0 37.2652 0.5252A41.6322 41.6322 0 0 1 46.7347 0.5252Z",{"d":"M32.95 -7.53 L42.09 0.26 L42.11 0.28 L42.14 0.34 L42.16 0.45 L42.01 1.24 L42.00 2.59 L41.95 3.94 L41.87 5.29 L41.75 6.64 L41.59 7.98 L41.41 9.32 L41.18 10.65 L40.92 11.97 L40.63 13.29 L40.30 14.60 L39.93 15.90 L39.53 17.19 L39.10 18.47 L38.64 19.73 L38.14 20.99 L37.60 22.23 L37.04 23.45 L36.44 24.66 L35.81 25.86 L35.15 27.03 L34.46 28.19 L33.74 29.33 L32.99 30.45 L32.21 31.55 L31.40 32.63 L30.56 33.69 L29.70 34.73 L28.81 35.74 L27.89 36.73 L26.94 37.69 L25.98 38.63 L24.98 39.54 L23.97 40.42 L22.93 41.28 L21.87 42.11 L20.79 42.92 L19.68 43.69 L18.56 44.43 L17.42 45.14 L16.26 45.83 L15.08 46.48 L13.88 47.10 L12.67 47.69 L11.45 48.24 L10.21 48.76 L8.95 49.25 L7.69 49.71 L6.49 50.26 L5.93 51.16 L5.40 52.06 L4.89 52.93 L4.39 53.78 L3.91 54.61 L3.44 55.42 L3.06 56.17 L-2.41 66.85","length":96.56}],
  ["c|M64.3412 6.7574A73.8968 73.8968 0 0 1 13.0996 71.854A41.6322 41.6322 0 0 1 6.6408 63.8636A64.4288 64.4288 0 0 0 55.0575 2.3558A41.6322 41.6322 0 0 1 64.3412 6.7574Z",{"d":"M47.77 -7.05 L55.06 2.49 L55.83 3.50 L56.56 4.61 L57.25 5.74 L57.91 6.91 L58.54 8.09 L59.13 9.31 L59.07 10.85 L58.83 12.45 L58.55 14.05 L58.23 15.65 L57.87 17.23 L57.48 18.81 L57.05 20.38 L56.58 21.93 L56.07 23.48 L55.53 25.01 L54.95 26.53 L54.34 28.03 L53.69 29.52 L53.01 31.00 L52.29 32.46 L51.54 33.89 L50.75 35.32 L49.94 36.72 L49.08 38.10 L48.20 39.46 L47.28 40.80 L46.34 42.12 L45.36 43.42 L44.35 44.69 L43.32 45.94 L42.25 47.16 L41.15 48.36 L40.03 49.53 L38.88 50.68 L37.71 51.79 L36.50 52.88 L35.28 53.94 L34.02 54.97 L32.75 55.97 L31.45 56.94 L30.13 57.88 L28.79 58.79 L27.42 59.67 L26.04 60.51 L24.63 61.32 L23.21 62.10 L21.77 62.84 L20.31 63.55 L18.84 64.22 L17.35 64.86 L15.85 65.46 L14.97 66.37 L14.67 67.39 L14.39 68.36 L14.12 69.30 L13.87 70.21 L13.64 71.07 L13.52 71.72 L11.24 83.50","length":113.338}],
  ["c|M37.2653 0.5252A56.1075 56.1075 0 0 0 81.0932 56.2036A41.6322 41.6322 0 0 0 83.3172 46.9989A46.6395 46.6395 0 0 1 46.7348 0.5252A41.6322 41.6322 0 0 0 37.2653 0.5252Z",{"d":"M51.05 -7.53 L41.91 0.26 L41.89 0.28 L41.86 0.34 L41.84 0.45 L41.99 1.24 L42.00 2.59 L42.05 3.94 L42.13 5.29 L42.25 6.64 L42.41 7.98 L42.59 9.32 L42.82 10.65 L43.08 11.97 L43.37 13.29 L43.70 14.60 L44.07 15.90 L44.47 17.19 L44.90 18.47 L45.36 19.73 L45.86 20.99 L46.40 22.23 L46.96 23.45 L47.56 24.66 L48.19 25.86 L48.85 27.03 L49.54 28.19 L50.26 29.33 L51.01 30.45 L51.79 31.55 L52.60 32.63 L53.44 33.69 L54.30 34.73 L55.19 35.74 L56.11 36.73 L57.06 37.69 L58.02 38.63 L59.02 39.54 L60.03 40.42 L61.07 41.28 L62.13 42.11 L63.21 42.92 L64.32 43.69 L65.44 44.43 L66.58 45.14 L67.74 45.83 L68.92 46.48 L70.12 47.10 L71.33 47.69 L72.55 48.24 L73.79 48.76 L75.05 49.25 L76.31 49.71 L77.51 50.26 L78.07 51.16 L78.60 52.06 L79.11 52.93 L79.61 53.78 L80.09 54.61 L80.56 55.42 L80.94 56.17 L86.41 66.85","length":96.56}],
  ["c|M55.0574 2.3558A38.3182 38.3182 0 0 0 83.4924 38.4791A41.6322 41.6322 0 0 0 81.0905 27.5635A28.8502 28.8502 0 0 1 65.1037 7.2541A41.6322 41.6322 0 0 0 55.0574 2.3558Z",{"d":"M47.92 -7.29 L55.06 2.36 L55.47 2.91 L55.88 3.47 L56.30 4.03 L56.73 4.61 L57.16 5.19 L57.60 5.77 L58.04 6.37 L58.49 6.96 L58.95 7.57 L59.41 8.18 L59.87 8.79 L60.34 9.41 L60.81 10.04 L61.15 10.77 L61.38 11.57 L61.64 12.36 L61.92 13.15 L62.21 13.93 L62.53 14.70 L62.86 15.46 L63.22 16.22 L63.59 16.96 L63.98 17.70 L64.39 18.42 L64.82 19.14 L65.27 19.84 L65.73 20.54 L66.21 21.22 L66.71 21.89 L67.23 22.54 L67.76 23.18 L68.31 23.81 L68.87 24.43 L69.45 25.03 L70.04 25.61 L70.65 26.18 L71.28 26.74 L71.91 27.27 L72.56 27.80 L73.22 28.30 L73.90 28.79 L74.59 29.26 L75.29 29.71 L76.00 30.15 L76.72 30.57 L77.36 31.07 L77.85 31.67 L78.34 32.27 L78.83 32.87 L79.32 33.46 L79.80 34.04 L80.27 34.62 L80.75 35.19 L81.21 35.76 L81.68 36.31 L82.13 36.86 L82.58 37.41 L83.03 37.94 L83.45 38.47 L90.93 47.85","length":70.646}],
  ["c|M19.6588 6.7574A73.8968 73.8968 0 0 0 70.9004 71.854A41.6322 41.6322 0 0 0 77.3592 63.8636A64.4288 64.4288 0 0 1 28.9425 2.3558A41.6322 41.6322 0 0 0 19.6588 6.7574Z",{"d":"M36.23 -7.05 L28.94 2.49 L28.17 3.50 L27.44 4.61 L26.75 5.74 L26.09 6.91 L25.46 8.09 L24.87 9.31 L24.93 10.85 L25.17 12.45 L25.45 14.05 L25.77 15.65 L26.13 17.23 L26.52 18.81 L26.95 20.38 L27.42 21.93 L27.93 23.48 L28.47 25.01 L29.05 26.53 L29.66 28.03 L30.31 29.52 L30.99 31.00 L31.71 32.46 L32.46 33.89 L33.25 35.32 L34.06 36.72 L34.92 38.10 L35.80 39.46 L36.72 40.80 L37.66 42.12 L38.64 43.42 L39.65 44.69 L40.68 45.94 L41.75 47.16 L42.85 48.36 L43.97 49.53 L45.12 50.68 L46.29 51.79 L47.50 52.88 L48.72 53.94 L49.98 54.97 L51.25 55.97 L52.55 56.94 L53.87 57.88 L55.21 58.79 L56.58 59.67 L57.96 60.51 L59.37 61.32 L60.79 62.10 L62.23 62.84 L63.69 63.55 L65.16 64.22 L66.65 64.86 L68.15 65.46 L69.03 66.37 L69.33 67.39 L69.61 68.36 L69.88 69.30 L70.13 70.21 L70.36 71.07 L70.48 71.72 L72.76 83.50","length":113.337}],
  ["s|M46.1779 58.3239A73.8968 73.8968 0 0 0 55.6459 64.9999V81.2195A41.6322 41.6322 0 0 1 46.1779 83.3092Z",{"d":"M50.91 57.32 V84.31","length":26.985}],
  ["s|M37.8221 58.3239A73.8968 73.8968 0 0 1 28.3541 64.9999V81.2195A41.6322 41.6322 0 0 0 37.8221 83.3092Z",{"d":"M33.09 57.32 V84.31","length":26.985}]
]);

// Lenis + grid overlay run independently of Barba so they work on every page,
// even if Barba fails to start (e.g. no [data-barba="wrapper"] on the page).
// Both are guarded, so Barba's once() calling initLenis() again is a no-op.
initLenis();
initAnimatedGrid();
initCountLayouts(document); // before the reveals and parallax, which measure the cards
initVariants(document);     // CMS style options → combo classes, before anything measures or reveals
initPreloader();           // first visit this session: holds the intros below until it swipes away
initImageCycle(document); // guarded per element, so Barba re-running it is a no-op; held while the preloader is up
afterPreload(() => initHeroIntro(document)); // guarded per element too
initScrollDown();
initScrollTop();
initAnchorLinks();
initBasicNavigationBar(); // nav sits outside the Barba container, so it's set up once
initCheckSectionThemeScroll(); // nav colour follows the section under it, also set up once
initNavScrollCollapse();       // scrolling down fades the nav out, scrolling up fades it back in
initCookieConsent();           // cookie banner sits outside the Barba container too, so it's set up once
initArrowButtons(document); // guarded per button
initArrowHovers(document);   // guarded per arrow
initScrollAway(document);   // guarded per section
initTabCycle(document);     // guarded per cycle
initImageCaptions(document); // guarded per caption
initGlobalParallax(document); // reverts any previous run first
initModals();                // delegated, runs once
initLightboxes();            // delegated, runs once
initMarqueeSliders(document); // guarded per slider
initCardSliders(document);    // guarded per slider
initResourceLibrary(document); // guarded per library; before the reveals (only page 1's cards are in the list)
initScrollReveals(document); // guarded per element; after the sliders (their hidden pages are skipped)
initRevealSafety();           // once: re-measures on height changes, catches reveals stuck past the bottom
initLogoDraw(document);       // guarded per logo; after the reveals (it waits for its item's)
queueMicrotask(() => initPrincipleIcons(document)); // guarded per icon; after the reveals. Its tables are
                              // declared further down, so it waits for the script to finish loading
initLogoText(document);       // guarded per element
afterPreload(initNavIntro);   // first load: nav logo draws, its text rises, links then button fade in
playPreloader();              // after the logo setup above: the preloader plays its own logo
initCustomSelects(document);  // guarded per select
initFormValidation(document); // guarded per form
initLegalLinks(document);     // the footer is part of each page
initTurnstile();               // once: the forms' bot check, before Webflow binds them
initFormSendingState();       // delegated, runs once
initHoverFade();              // delegated, runs once
initUnderlineLines(document);  // guarded per heading
initNumberOdometer(document); // guarded per group
initFlipCards();              // delegated, runs once
initHoverCards();             // delegated, runs once



// -----------------------------------------
// PRELOADER
// -----------------------------------------
// The first page of a visit (once per browser session, or every load with ?preloader) opens behind
// [data-preloader] (Global / Preloader, in the global elements): the start page's transition colours, the
// dark one in front, with the logo icon in the middle, drawing in like the nav's, then the wordmark opening
// beside it and pushing it across so the whole logo stays centred. Once the page has loaded the logo fades,
// and the screen clears the way a modal's overlay closes, in two layers like the transition's two panels:
// clear space rises through the dark front layer as smoke, then the same smoke a moment later through the
// light one behind it, a thin light edge under the dark (MODAL
// SMOKE, [data-preloader-status="leaving"]). The page's first-load intros (nav, hero, reveals) are let
// go partway through, so their first movement lands as it clears. Without the smoke (not drawn yet, or reduced motion forced with ?preloader) it fades instead.
// After that every page change is the normal transition. Styled in the Designer: .preloader, the light
// layer (+ is__olive / is__stone), .preloader__front ([data-preloader="front"], the dark layer, + the same
// combos), .preloader__logo, .preloader__icon ([data-logo-draw]), and .preloader__text-wrap
// ([data-preloader="text-wrap"], width 0 until it opens) around .preloader__text ([data-logo-text]). It's display: none in the
// Designer: an inline script in the component shows it before first paint when this session hasn't seen it, and picks the colours for both layers (its map
// follows TRANSITION_PANEL_THEMES). Reduced motion skips it.

// Runs fn now, or when the preloader starts to clear
function afterPreload(fn) {
  if (preloadGate) preloadGate.then(fn);
  else fn();
}

function initPreloader() {
  const el = document.querySelector("[data-preloader]");
  if (!el) return;
  // ?preloader in the URL plays it every load, for testing
  const forced = new URLSearchParams(location.search).has("preloader");
  let seen = false;
  try {
    seen = !!sessionStorage.getItem(PRELOADER_KEY);
    sessionStorage.setItem(PRELOADER_KEY, "1");
  } catch (e) { seen = true; } // no storage: don't risk showing it on every page load
  if (forced && typeof DrawSVGPlugin !== "undefined") {
    seen = false;
    el.style.display = "flex";
  }
  // Hidden in the Designer: it's only up if the inline script in its component showed it
  if (seen || getComputedStyle(el).display === "none" || (reducedMotion && !forced) || typeof DrawSVGPlugin === "undefined") {
    el.style.display = "none";
    return;
  }
  preloadGate = new Promise(resolve => (releasePreload = resolve));
  // Nothing scrolls underneath while it's up
  const block = e => { e.preventDefault(); e.stopPropagation(); };
  el.addEventListener("wheel", block, { passive: false });
  el.addEventListener("touchmove", block, { passive: false });
}

function playPreloader() {
  const el = document.querySelector("[data-preloader]");
  if (!el || !preloadGate) return;
  const icon = el.querySelector("[data-logo-draw]");
  const text = el.querySelector("[data-logo-text]");
  const wrap = el.querySelector('[data-preloader="text-wrap"]');
  const iconTl = icon && logoDrawTimelines.get(icon);
  const textControls = text && logoTextControls.get(text);
  textControls?.hide(true);
  [icon, text].forEach(part => part?.removeAttribute("data-prevent-flicker"));

  // The icon draws in alone in the middle (the same draw as the nav logo's). Just before the wordmark's lines
  // start to rise in beside it, its wrapper opens from nothing to the wordmark's width (its margin plus width, in
  // the logo's ems), pushing the icon across so the pair stays centred. The icon holds still until then.
  // It starts on the next frame, and partway in: each mask line begins outside its stripe, so the first
  // stretch of the draw shows nothing and only read as a pause on the empty screen.
  const SKIP = 0.15; // of the draw, all of it still out of sight
  const OPEN_AT = NAV_ICON_DRAW * (0.8 - SKIP);
  const PUSH_LEAD = 0.18; // s the push sets off before the wordmark: its ease starts slowly, so together it looked late
  // Everything is timed from that first frame: timers set now would lose whatever the rest of the page's
  // setup takes, and on a slow device the wordmark would open before the icon had drawn.
  const shown = new Promise(resolve => gsap.delayedCall(0, () => {
    if (iconTl) {
      gsap.fromTo(iconTl.pause(), { progress: SKIP },
        { progress: 1, duration: NAV_ICON_DRAW * (1 - SKIP), ease: "none", overwrite: true });
    }
    if (wrap && text) {
      gsap.to(wrap, { width: "6.318em", duration: 1.1, ease: "draw", delay: OPEN_AT - PUSH_LEAD }); // the line draws' ease: a quick whip, then a long glide in
      gsap.delayedCall(OPEN_AT, () => textControls?.show());
    }
    gsap.delayedCall(PRELOADER_MIN, resolve);
  }));
  const loaded = document.readyState === "complete" ? null : Promise.race([
    new Promise(resolve => window.addEventListener("load", resolve, { once: true })),
    new Promise(resolve => setTimeout(resolve, PRELOADER_MAX * 1000)),
  ]);
  // The smoke sprites are drawn in the background (buildSmokeVariants): give them a moment if they're late
  const smokeReady = new Promise(resolve => {
    const start = performance.now();
    const check = () => (smokeCount > 0 || rmMQ.matches || performance.now() - start > 1500 ? resolve() : setTimeout(check, 100));
    check();
  });
  const layers = [el.querySelector('[data-preloader="front"]'), el].filter(Boolean);
  if (PRELOADER_EXIT === "panels") {
    // The logo leaves as smoke (the image swaps' set): wait a moment for it if it's late, warm it early
    const logo = el.querySelector(".preloader__logo");
    const logoSmokeReady = new Promise(resolve => {
      const start = performance.now();
      const check = () => (imageSmokeCount > 0 || rmMQ.matches || performance.now() - start > PRELOADER_MIN * 1000 + 1500 ? resolve() : setTimeout(check, 50));
      check();
    });
    logoSmokeReady.then(() => warmLogoSmoke(el, logo));
    Promise.all([shown, loaded]).then(() => logoSmokeReady).then(() => primeLogoSmoke(logo)).then(() => leavePreloader(el));
    return;
  }
  smokeReady.then(() => warmSmoke(el, layers)); // while the logo is still playing
  Promise.all([shown, loaded]).then(() => smokeReady).then(() => primeSmoke(layers)).then(() => leavePreloader(el));
}

// Chrome skips painting a masked element until its mask image has loaded, so the frame a fresh mask went
// on showed the page straight through the preloader. So the smoke is picked early, while the logo plays,
// and put on a 1px stand-in tucked behind the dark layer (its own [data-preloader-status="ready"] mask):
// by the time the layers take the same mask it has loaded. Both layers share the one smoke, so the light
// one's clear space never runs ahead of the dark one's (which would show the page through gaps in the
// dark): it trails just behind, a thin light edge under it.
let smokeWarmer = null;
function warmSmoke(el, layers) {
  if (!(smokeCount > 0) || rmMQ.matches || smokeWarmer) return;
  pickSmoke(layers[0]);
  const smoke = layers[0].style.getPropertyValue("--smoke");
  layers.forEach(layer => layer.style.setProperty("--smoke", smoke));
  smokeWarmer = document.createElement("div");
  smokeWarmer.setAttribute("aria-hidden", "true");
  smokeWarmer.style.cssText = `position:absolute;left:0;top:0;width:1px;height:1px;--smoke:${smoke}`;
  smokeWarmer.setAttribute("data-preloader-status", "ready");
  el.prepend(smokeWarmer); // first, so the dark layer paints over it
}

// Then the layers go to the smoke's solid first frame ([data-preloader-status="ready"]) a couple of
// frames before it starts to clear
async function primeSmoke(layers) {
  if (!(smokeCount > 0) || rmMQ.matches) return;
  if (!smokeWarmer) {
    warmSmoke(layers.at(-1), layers);
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  const name = layers[0].style.getPropertyValue("--smoke").match(/--smoke-\d+/)?.[0] || "--smoke-0";
  const url = getComputedStyle(document.documentElement).getPropertyValue(name).match(/url\(["']?([^"')]+)/)?.[1];
  if (url) {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch (e) {}
  }
  layers.forEach(layer => layer.setAttribute("data-preloader-status", "ready"));
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

// Panels exit: the logo clears as smoke, right to left, the way an image swap smokes in but inverted (the
// smoke is the gap). Its mask is warmed on a 1px stand-in tucked behind the dark layer while the logo
// plays (see warmSmoke), then put on at its first, solid frame ([data-preloader-logo="ready"]) a couple of
// frames before "leaving" plays it.
function warmLogoSmoke(el, logo) {
  if (!logo || !(imageSmokeCount > 0) || rmMQ.matches || smokeWarmer) return;
  pickSmoke(logo, "image");
  smokeWarmer = document.createElement("div");
  smokeWarmer.setAttribute("aria-hidden", "true");
  smokeWarmer.style.cssText = `position:absolute;left:0;top:0;width:1px;height:1px;--smoke:${logo.style.getPropertyValue("--smoke")}`;
  smokeWarmer.setAttribute("data-preloader-logo", "ready");
  el.prepend(smokeWarmer);
}
async function primeLogoSmoke(logo) {
  if (!logo || !smokeWarmer) return;
  logo.setAttribute("data-preloader-logo", "ready");
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

// The logo fades, then the screen clears as smoke in two layers, like the page transition's two panels:
// the dark front layer first, then the light one behind it (the preloader itself) just after, on the same
// smoke, so the light shows as a thin edge under the dark. Without the smoke it fades (the intros then start once it has).

function leavePreloader(el) {
  const front = el.querySelector('[data-preloader="front"]');
  const layers = [front, el].filter(Boolean);
  let finished = false;
  const done = () => {
    if (finished) return;
    finished = true;
    el.style.display = "none";
    layers.forEach(layer => layer.removeAttribute("data-preloader-status"));
    logo?.removeAttribute("data-preloader-logo");
    if (logo) gsap.killTweensOf(logo);
    smokeWarmer?.remove();
    smokeWarmer = null;
    // Its parts keep their last styles: it never shows again, and clearing them (GSAP measures every line of
    // the logo) froze the page for a moment just as the hero's title started to rise
    release();
  };
  // The page's intros are let go partway through the smoke: their own opening delays (the hero's rule at
  // 0.5s, its title at 0.6s) then land their first movement as the last of the smoke clears, with no pause
  const release = () => {
    releasePreload?.();
    releasePreload = null;
    preloadGate = null;
  };
  const logo = el.querySelector(".preloader__logo");
  let panelsAt = 0.2;
  if (logo?.getAttribute("data-preloader-logo") === "ready") {
    logo.setAttribute("data-preloader-logo", "leaving"); // smokes away, done about halfway through
    // The shrink eases in from rest and is at its quickest about halfway, just as the last of the logo goes
    // (~0.85s in), so there's no jolt at the start and the slow-down is never seen
    gsap.to(logo, { scale: 0.5, duration: PRELOADER_LOGO_SMOKE, ease: "sine.inOut" });
    gsap.to(logo, { opacity: 0, duration: PRELOADER_LOGO_SMOKE * 0.55, ease: "none" }); // fading from the start too
    panelsAt = PRELOADER_LOGO_SMOKE * 0.2; // the panels set off while it's still smoking out
  } else {
    gsap.to(logo, { opacity: 0, scale: 0.9, duration: 0.4, ease: "power2.in" });
  }
  if (PRELOADER_EXIT === "panels" && !rmMQ.matches) {
    // The page transition's motions, as CSS animations (off the main thread, so the intros starting
    // underneath don't catch them): the dark layer goes up and off the way its panels come up (0.6s,
    // power4.in), then the light one lifts the way the reveal does (1.2s, power4.out). The light one is the
    // preloader itself, so the dark one, already gone, rides up inside it. They set off while the logo is
    // still smoking out.
    gsap.delayedCall(panelsAt, () => {
      resetScrollToTop();
      const lift = (layer, duration, delay, easing) => layer.animate(
        [{ transform: "translateY(0%)" }, { transform: "translateY(-100%)" }],
        { duration: duration * 1000, delay: delay * 1000, easing, fill: "forwards" }).finished.catch(() => {});
      const lifts = front
        ? [lift(front, 0.6, 0, POWER4_IN_CSS), lift(el, 1.2, 0.6, POWER4_OUT_CSS)]
        : [lift(el, 1.2, 0, POWER4_OUT_CSS)];
      gsap.delayedCall((front ? 0.6 : 0) + PRELOADER_PANEL_RELEASE, release);
      Promise.all(lifts).then(() => {
        done();
        layers.forEach(layer => layer.getAnimations().forEach(a => a.cancel()));
      });
    });
    return;
  }
  gsap.delayedCall(0.3, () => {
    resetScrollToTop();
    if (el.getAttribute("data-preloader-status") === "ready") {
      // Only the preloader's own smoke ends it (the front layer's animationend bubbles up to it too)
      el.addEventListener("animationend", e => { if (e.target === el) done(); });
      setTimeout(done, 2500); // in case the animation never reports back
      front?.setAttribute("data-preloader-status", "leaving");
      gsap.delayedCall(PRELOADER_RELEASE_AT, release);
      gsap.delayedCall(front ? PRELOADER_LAYER_GAP : 0, () => el.setAttribute("data-preloader-status", "leaving"));
    } else {
      gsap.to(el, { opacity: 0, duration: 0.6, ease: "power2.out", onComplete: () => { done(); gsap.set(el, { clearProps: "opacity" }); } });
    }
  });
}

// -----------------------------------------
// PAGE TRANSITIONS
// -----------------------------------------

function runPageOnceAnimation(next) {
  const tl = gsap.timeline();

  tl.call(() => {
    resetPage(next)
  }, null, 0);

  return tl;
}

// Double wipe: two panels ([data-transition-wrap] > [data-transition-panel="1" | "2"], outside the
// Barba container) slide up in turn to cover the screen; panel 1 then jumps away and panel 2 carries on
// up to reveal the new page. Optional [data-transition-title] on the new page rises in with the reveal.
function runPageLeaveAnimation(current, next, data) {
  cancelPageReveal();
  setTransitionPanelTheme(data?.next?.url?.path, data?.next?.url?.href); // right before the panels move
  const transitionWrap = document.querySelector("[data-transition-wrap]");
  const transitionPanel1 = transitionWrap.querySelector("[data-transition-panel='1']");
  const transitionPanel2 = transitionWrap.querySelector("[data-transition-panel='2']");
  
  if (reducedMotion) {
    // Immediate swap behavior if user prefers reduced motion
    return gsap.timeline({ onComplete: () => current.remove() }).set(current, { autoAlpha: 0 });
  }

  gsap.set(next, { autoAlpha: 0 });
  gsap.set([transitionPanel1, transitionPanel2], { yPercent: 0, rotate: 0 });

  // Both panels rise over the screen, 0.6s each with power4.in, panel 2 starting 0.25s after panel 1. As
  // CSS animations (like the reveal), so they run off the main thread: the new page is swapped in and set
  // up the moment panel 1 covers the screen (0.6s), while panel 2 is still on its way, without the work
  // catching its movement. Then each is left where GSAP expects it.
  const cover = (panel, delay) => {
    const animation = panel.animate(
      [{ transform: "translateY(0%)" }, { transform: "translateY(-100%)" }],
      { duration: 600, delay, easing: POWER4_IN_CSS, fill: "both" });
    revealAnimations.push(animation);
    return animation.finished.then(() => {
      gsap.set(panel, { yPercent: -100 });
      animation.cancel();
    }, () => {});
  };
  const panel1Covered = cover(transitionPanel1, 0);
  screenCovered = panel1Covered; // the new page goes in on this (runPageEnterAnimation)
  pageCover = cover(transitionPanel2, 250); // the reveal waits for this (playPageReveal)
  return panel1Covered.then(() => current.remove());
}

// The nav sits outside the container and stays on screen, so its changes for the new page (button
// variant, current link, theme under the bar) wait until the panels cover the screen.
function updateNavForPage(data) {
  syncNavVariants(data);
  initBarbaNavUpdate(data);
  updateCurrentNavLinks(data.next.url.path);
  checkSectionTheme();
}

// GSAP's power4.out (1 - (1 - t)^5) as a CSS easing: linear() joins points sampled along the curve, close
// enough that the panel sits within a pixel of where GSAP would put it. Browsers without linear() get
// the nearest cubic-bezier.
// The cover's power4.in (t^5), the same way
const POWER4_IN_CSS = (() => {
  const points = [];
  for (let i = 0; i <= 100; i++) points.push(`${Math.pow(i / 100, 5).toFixed(4)} ${i}%`);
  const curve = `linear(${points.join(", ")})`;
  return CSS.supports?.("animation-timing-function", curve) ? curve : "cubic-bezier(0.755, 0.05, 0.855, 0.06)";
})();

const POWER4_OUT_CSS = (() => {
  const points = [];
  for (let i = 0; i <= 100; i++) {
    const t = i / 100;
    points.push(`${(1 - Math.pow(1 - t, 5)).toFixed(4)} ${i}%`);
  }
  const curve = `linear(${points.join(", ")})`;
  return CSS.supports?.("animation-timing-function", curve) ? curve : "cubic-bezier(0.23, 1, 0.32, 1)";
})();

// "startEnter": the panels cover the screen and the old page is gone. The new page is shown underneath and
// the promise resolves there, so Barba's afterEnter sets up the sections in the first screen while it's
// still covered (the rest wait, see queueSectionSetup). Then the second panel lifts (pageReveal).
// The lift is a CSS animation rather than a GSAP tween: the browser runs it off the main thread, so it
// keeps moving smoothly while the page's own animations and the remaining setup run underneath.
let pageReveal = null;
let pageCover = null; // resolves once panel 2 covers the screen (runPageLeaveAnimation)
let screenCovered = null; // resolves once panel 1 covers it, the first moment the page can be swapped
let revealAnimations = [];
let revealImages = [];

function runPageEnterAnimation(next, data){
  const transitionWrap = document.querySelector("[data-transition-wrap]");
  const transitionPanel1 = transitionWrap.querySelector("[data-transition-panel='1']");
  const transitionPanel2 = transitionWrap.querySelector("[data-transition-panel='2']");
  
  const tl = gsap.timeline();
  pageReveal = null;
  
  if (reducedMotion) {
    // Immediate swap behavior if user prefers reduced motion
    tl.set(next, { autoAlpha: 1 });
    tl.add("pageReady")
    tl.call(resetPage, [next], "pageReady");
    tl.call(updateNavForPage, [data], "pageReady");
    return new Promise(resolve => tl.call(resolve, null, "pageReady"));
  }
  
  // The moment panel 1 covers the screen (its animation finishing, about 0.6s in): the new page goes in and
  // is set up under it while panel 2 finishes covering (0.85s); the reveal waits for that (playPageReveal).
  // Waiting on the animation itself rather than a 0.6s timer: the timer can fire a frame early, with a strip
  // of the screen still uncovered.
  const covered = screenCovered || new Promise(resolve => gsap.delayedCall(0.6, resolve));
  screenCovered = null;
  const swap = () => {
    gsap.set(next, { autoAlpha: 1 });
    window.scrollTo(0, 0); // back to the top, then match the nav to the new page
    updateNavForPage(data);
    resetPage(next);
  };

  // Same as the GSAP version: panel 2 from -100% to -200% over 1.2s, power4.out, and the optional
  // [data-transition-title] rising from 20vh alongside it
  const reveal = pageReveal = () => {
    gsap.set(transitionPanel1, { yPercent: -200 }); // out of the way now that panel 2 covers it
    const timing = { duration: 1200, easing: POWER4_OUT_CSS, fill: "forwards" };
    const panel = transitionPanel2.animate(
      [{ transform: "translateY(-100%)" }, { transform: "translateY(-200%)" }], timing);
    revealAnimations = [panel];
    panel.finished.then(() => {
      gsap.set(transitionPanel2, { yPercent: -200 }); // where GSAP expects it for the next leave
      panel.cancel();
    }, () => {});

    const title = next.querySelector("[data-transition-title]");
    if (title) {
      const rise = title.animate([{ transform: "translateY(20vh)" }, { transform: "none" }], timing);
      revealAnimations.push(rise);
      rise.finished.then(() => rise.cancel(), () => {});
    }
  };

  return covered.then(() => {
    swap();
    // Safety net: if the page's setup throws and afterEnter never plays it, uncover anyway
    gsap.delayedCall(3, () => { if (pageReveal === reveal) playPageReveal(); });
  });
}

// A lift still running when the next transition starts would hold the panel where it is
function cancelPageReveal() {
  revealAnimations.forEach(animation => animation.cancel());
  revealAnimations = [];
}

// Lifts the panel once the first screen's images are ready to draw (decoded), so none of them pop in as
// it's uncovered. A slow image doesn't hold it for more than REVEAL_IMAGE_WAIT.
const REVEAL_IMAGE_WAIT = 250;
function playPageReveal() {
  const reveal = pageReveal;
  pageReveal = null;
  if (!reveal) return;
  const images = revealImages;
  revealImages = [];
  const imagesReady = images.length ? Promise.race([
    Promise.all(images.map(img => img.decode().catch(() => {}))),
    new Promise(resolve => setTimeout(resolve, REVEAL_IMAGE_WAIT)),
  ]) : null;
  const covered = pageCover;
  pageCover = null;
  // What's already on screen plays in as the panel clears it (0.3s into its 1.2s lift)
  const lift = () => { reveal(); queueRevealsInView(0.3); };
  // Not before panel 2 has finished covering the screen
  if (!imagesReady && !covered) return lift();
  Promise.all([imagesReady, covered]).then(lift);
}

// The new page's first-screen images (its first section) start loading on the click, not when they're
// first shown, so they've usually arrived and decoded by the time the panels lift. Not a slideshow's later
// slides, which are held back on purpose (releaseSlides)
function prepareRevealImages(container) {
  const first = container.firstElementChild;
  revealImages = first ? [...first.querySelectorAll("img")].filter(img => !img.classList.contains(SLIDE_WAITING)) : [];
  revealImages.forEach(img => { if (img.loading === "lazy") img.loading = "eager"; });
}

// Hovering a link: Barba fetches the page then (its prefetch). Its hero image is fetched as well, so
// the click starts with it already downloaded.
const preloadedHeroes = new Set();
function initHeroPreload() {
  if (!window.barba?.cache) return;
  const preload = (e) => {
    const link = e.target.closest?.("a[href]");
    if (!link || link.target === "_blank" || preloadedHeroes.has(link.href)) return;
    let url;
    try { url = new URL(link.href); } catch { return; }
    if (url.origin !== location.origin || url.pathname === location.pathname) return;
    const entry = barba.cache.get(link.href);
    if (!entry?.request) return;
    preloadedHeroes.add(link.href);
    Promise.resolve(entry.request).then(response => {
      const html = typeof response === "string" ? response : response?.html;
      if (!html) return;
      const doc = new DOMParser().parseFromString(html, "text/html");
      const first = doc.querySelector('[data-barba="container"]')?.firstElementChild;
      first?.querySelectorAll("img").forEach(source => {
        const img = new Image();
        if (source.sizes) img.sizes = source.sizes;
        if (source.srcset) img.srcset = source.srcset;
        img.src = source.src;
      });
    }).catch(() => preloadedHeroes.delete(link.href));
  };
  // mouseover, not pointerover: Barba prefetches on mouseover, and this listener runs after its one.
  // touchstart too: on a phone there's no hover, but the page is usually in the cache already
  // (initPagePrefetch), so its hero images still get a head start of the panels' cover time
  document.addEventListener("mouseover", preload, { passive: true });
  document.addEventListener("touchstart", preload, { passive: true });
}

// Every page a visible link points to is fetched ahead of time, one per idle moment, so a click (or a tap,
// where there's no hover to prefetch on) finds it in Barba's cache and the panels never wait on the
// network. Only the HTML: the hero images follow on hover or touch (initHeroPreload). Skipped on a
// data-saver or 2G connection.
function initPagePrefetch() {
  if (!window.barba?.prefetch || !("IntersectionObserver" in window)) return;
  const connection = navigator.connection;
  if (connection && (connection.saveData || /2g/.test(connection.effectiveType || ""))) return;

  const seen = new Set();
  const queue = [];
  let running = false;
  const pageUrl = (link) => {
    if (link.target === "_blank" || link.hasAttribute("download") || link.closest("[data-barba-prevent]")) return null;
    let url;
    try { url = new URL(link.href); } catch { return null; }
    if (url.origin !== location.origin || url.pathname === location.pathname) return null;
    if (/\.[a-z0-9]{2,5}$/i.test(url.pathname)) return null; // a file (a PDF), not a page
    url.hash = "";
    return url.href;
  };
  const pump = () => {
    const href = queue.shift();
    if (!href) { running = false; return; }
    try { barba.prefetch(href); } catch {}
    whenIdle(pump, { timeout: 3000 });
  };
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    observer.unobserve(entry.target);
    const href = pageUrl(entry.target);
    if (!href || seen.has(href) || barba.cache.has(href)) return;
    seen.add(href);
    queue.push(href);
    if (!running) { running = true; whenIdle(pump, { timeout: 3000 }); }
  }));
  const watch = () => document.querySelectorAll("a[href]").forEach(link => observer.observe(link));
  // Not before the first page has finished loading its own images
  const start = () => whenIdle(watch, { timeout: 3000 });
  if (document.readyState === "complete") start();
  else window.addEventListener("load", start, { once: true });
  // The new page's links (and the nav's again: the old page's links go with it)
  barba.hooks.after(() => whenIdle(() => { observer.disconnect(); watch(); }, { timeout: 3000 }));
}


// -----------------------------------------
// BARBA HOOKS + INIT
// -----------------------------------------

barba.hooks.beforeEnter(data => {
  // Position new container on top
  gsap.set(data.next.container, {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
  });
  
  if (lenis && typeof lenis.stop === "function") {
    lenis.stop();
  }
  
  initBeforeEnterFunctions(data.next.container);
  applyThemeFrom(data.next.container);
  prepareRevealImages(data.next.container);
});

// Transition panel colours per destination page: a combo class on both panels (styled in the Designer,
// e.g. .transition__panel-1.is__olive). Set in the leave animation, the moment before the panels move.
// Remove a line (or this whole block and its call below) to go back to the default colours.
// The default (no class) is a touch darker than the brand blues on every page: navy #0B2032 panel 1, blue
// #A5CADF panel 2, so the panels read apart from the dark sections and light blue heroes they wipe over.
const TRANSITION_PANEL_THEMES = {
  "/resources": "is__olive", // testing: dark olive panel 1, light olive panel 2
  "/resources/*": "is__stone", // resource template pages: #D9C9BF panel 1, #F3E9E2 panel 2
  "/legal/*": "is__stone", // the policy pages: same as the resource template pages
  "/contact": "is__olive", // same as /resources
  "404": "is__stone", // the 404 page (any missing URL): same as the resource template pages
};

function setTransitionPanelTheme(path, href) {
  const key = (path || "/").replace(/\/+$/, "") || "/";
  // A missing page wins; then an exact path; then "/parent/*" matches any page one level under it (CMS template pages)
  const theme = (notFoundUrls.has(href) && TRANSITION_PANEL_THEMES["404"])
    || TRANSITION_PANEL_THEMES[key] || TRANSITION_PANEL_THEMES[key.replace(/\/[^/]+$/, "/*")];
  const all = Object.values(TRANSITION_PANEL_THEMES);
  document.querySelectorAll("[data-transition-panel]").forEach(panel => {
    panel.classList.remove(...all);
    if (theme) panel.classList.add(theme);
  });
}

barba.hooks.beforeLeave(() => {
  // Close the mobile menu (and any open dropdown) as soon as a transition starts
  closeNavigations();
  closeLightbox(true); // an open gallery lightbox sits on <body>, outside the page being swapped
  cancelSectionSetup(); // sections of this page still waiting to be set up won't be needed
});

// The old page's own cleanup. Its container is already off the page by now, so this doesn't have to
// happen while the panels cover the screen: it waits until the new page is uncovered, then runs one step
// per idle moment, keeping the covered setup short so the reveal starts on time. The destroy functions
// only kill animations, observers and listeners on detached elements and skip putting their styles back:
// GSAP reading a detached element (an SVG's box, a computed style) forces a layout of the new page, which
// is still animating in (75ms a step on the home page, a visible stutter).
const oldPageCleanups = [
  destroyImageCycles, destroyHeroIntros, destroyArrowButtons, destroyArrowHovers, destroyScrollAways,
  destroyScrollFades, destroyTabCycles, destroyImageCaptions, destroyScrollReveals, destroyLogoDraws, destroyPrincipleIcons,
  destroyLogoTexts, destroyMarqueeSliders, destroyCardSliders, destroyResourceLibraries,
  destroyCustomSelects, destroyFormValidation, destroyNumberOdometers,
];
let oldPageQueue = [];
let oldPageTimer = null;

function queueOldPageCleanup(container) {
  oldPageCleanups.forEach(fn => oldPageQueue.push(() => fn(container)));
}

function runOldPageCleanup(delay = 0) {
  oldPageTimer?.kill();
  oldPageTimer = gsap.delayedCall(delay, () => {
    oldPageTimer = null;
    const step = () => {
      const next = oldPageQueue.shift();
      if (!next) return;
      next();
      whenQuiet(step);
    };
    whenQuiet(step);
  });
}

// Anything still waiting from the page before runs now, before a new page is set up
function flushOldPageCleanup() {
  oldPageTimer?.kill();
  oldPageTimer = null;
  while (oldPageQueue.length) oldPageQueue.shift()();
}

// Every SplitText goes through createSplit, so a page's splits can be told to stop watching their size
// when the page leaves. An autoSplit split re-splits when its width changes, and a removed page's text
// drops to 0 wide: left watching, every split on the old page re-split 200ms after the swap (40 on the
// home page, each a style pass over the whole document) while the new page was animating in.
// Line splits leave the text readable as it is (aria: "none"): each line holds whole words. SplitText's own way
// hides the lines and puts the text in an aria-label, which isn't allowed on a <p> or <div> and hides any links.
function createSplit(target, vars) {
  gsap.utils.toArray(target).forEach(el => splitText.set(el, el.textContent));
  const split = SplitText.create(target, vars.type === "lines" ? { aria: "none", ...vars } : vars);
  liveSplits.add(split);
  return split;
}
function stopSplits(container) {
  liveSplits.forEach(split => {
    // (and any split whose text has already left the page some other way)
    if (!split.elements.some(el => container.contains(el) || !el.isConnected)) return;
    split.kill(); // only stops the watching (and the font listener); the cleanup still reverts it later
    liveSplits.delete(split);
  });
}

barba.hooks.afterLeave(data => {
  stopSplits(data.current.container);
  removeTurnstile(data.current.container);
  flushOldPageCleanup();
  queueOldPageCleanup(data.current.container);
  closeModals(true);
  destroyGlobalParallax(); // global, so it can't wait: the new page's parallax would be reverted with it

  if(hasScrollTrigger){
    ScrollTrigger.getAll().forEach(trigger => trigger.kill());
  }
});

// The nav is updated for the new page in runPageEnterAnimation, once the panels cover the screen

barba.hooks.afterEnter(data => {
  // After a transition only (no current container on first load): rebind Webflow's forms
  if (data.current.container) initWebflowForms(data.next.container);

  // First load has no enter hook, so mark the current nav link here too
  if (!data.current.container) {
    updateCurrentNavLinks();
  }

  // Run page functions: after a transition, only the first screen now (the rest as it's needed)
  initAfterEnterFunctions(data.next.container, !!data.current.container && !reducedMotion);
  // First load: no panels to wait for (after the preloader, what's on screen plays in as it lifts off)
  if (!data.current.container) {
    if (preloadGate) afterPreload(() => queueRevealsInView(0.3));
    else queueRevealsInView(0.1);
  }
  checkSectionTheme();
  
  // Settle (initAfterEnterFunctions has already resized Lenis and refreshed ScrollTrigger)
  if(hasLenis){
    lenis.start();    
  }

  // The page is set up under the panels: uncover it, then tidy the old page away once it's in view
  playPageReveal();
  runOldPageCleanup(reducedMotion ? 0 : 1.55); // 1.3s after the panels start to lift
});

// A missing URL answers 404, which Barba treats as a failed request and answers with a full reload, so
// the 404 page came in with no transition. Its HTML is still the site's 404 page (a full Barba container),
// so a 404 is handed to Barba as a normal page, and its URL noted for the panel colours above.
const notFoundUrls = new Set();
const barbaRequest = barba.request;
barba.request = (url, ttl, requestError, cache, headers) =>
  barbaRequest(url, ttl, (u, err) => { if (err?.status !== 404) requestError(u, err); }, cache, headers)
    .catch(async err => {
      if (err?.status !== 404) throw err;
      const res = await fetch(url, { headers: { Accept: "text/html", "x-barba": "yes" } });
      const html = await res.text();
      notFoundUrls.add(url);
      cache.update(url, { status: "fulfilled", target: url });
      return { html, url: { href: url, ...barba.url.parse(url) } };
    });

barba.init({
  debug: false, // true logs every transition step to the console (for debugging only)
  timeout: 7000,
  preventRunning: true,
  transitions: [
    {
      name: "default",
      sync: true,
      
      // First load
      async once(data) {
        initOnceFunctions();

        return runPageOnceAnimation(data.next.container);
      },

      // Current page leaves
      async leave(data) {
        return runPageLeaveAnimation(data.current.container, data.next.container, data);
      },

      // New page enters
      async enter(data) {
        return runPageEnterAnimation(data.next.container, data);
      }
    }
  ],
});

initHeroPreload(); // after barba.init, which sets up the prefetch this reads
initPagePrefetch(); // after barba.init too



// -----------------------------------------
// GENERIC + HELPERS
// -----------------------------------------

const themeConfig = {
  light: {
    nav: "dark",
    transition: "light"
  },
  dark: {
    nav: "light",
    transition: "dark"
  }
};

function applyThemeFrom(container) {
  const pageTheme = container?.dataset?.pageTheme || "light";
  const config = themeConfig[pageTheme] || themeConfig.light;
  
  document.body.dataset.pageTheme = pageTheme;
  const transitionEl = document.querySelector('[data-theme-transition]');
  if (transitionEl) {
    transitionEl.dataset.themeTransition = config.transition;
  }

  // The nav's theme follows the section under it (initCheckSectionThemeScroll), not the page
}

function initLenis() {
  if (lenis) return; // already created
  if (!hasLenis) return;

  // Phones resize the viewport as the address bar shows and hides while scrolling. Re-measuring every
  // trigger then makes scrubbed effects (the hero) jump, so height-only resizes on touch are ignored.
  if (hasScrollTrigger) ScrollTrigger.config({ ignoreMobileResize: true });

  lenis = new Lenis({
    lerp: 0.165,
    wheelMultiplier: 1.25,
  });

  if (hasScrollTrigger) {
    lenis.on("scroll", ScrollTrigger.update);
  }

  gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
  });

  gsap.ticker.lagSmoothing(0);
}

function resetPage(container){
  window.scrollTo(0, 0);
  gsap.set(container, { clearProps: "position,top,left,right" });
  
  if(hasLenis){
    lenis.resize();
    lenis.start();    
  }
}

function debounceOnWidthChange(fn, ms) {
  let last = innerWidth,
    timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (innerWidth !== last) {
        last = innerWidth;
        fn.apply(this, args);
      }
    }, ms);
  };
}

// Nav links pointing at the current page get the is__current combo (faded, styled in Webflow) and
// aria-current="page". The nav sits outside the Barba container, so this runs on every page change.
function updateCurrentNavLinks(path = location.pathname) {
  const clean = p => (p || "/").replace(/\/+$/, "") || "/";
  const current = clean(path);
  document.querySelectorAll("nav a[href]").forEach(link => {
    const href = link.getAttribute("href");
    if (!href || href.startsWith("#")) return; // placeholder links aren't pages
    const url = new URL(href, location.origin);
    if (url.origin !== location.origin || url.hash) return;
    const isCurrent = clean(url.pathname) === current;
    // is__current also turns off pointer events (no hover or click); out of the tab order for keyboards too
    link.classList.toggle("is__current", isCurrent);
    if (isCurrent) {
      link.setAttribute("aria-current", "page");
      link.setAttribute("tabindex", "-1");
    } else {
      link.removeAttribute("aria-current");
      link.removeAttribute("tabindex");
    }
  });
}

// The nav sits outside the Barba container, so it keeps the first page's markup. Each page can give the
// nav's buttons their own Button variant (e.g. Blue on home, Olive Light on resources), so on a page change
// the incoming page's variant (its w-variant-… classes and data-wf--…--variant attribute, on the button and
// everything in it) is copied onto the live nav's buttons. Runtime classes like is__dark are left alone.
// The incoming page's HTML, parsed once per transition and shared (syncNavVariants, initBarbaNavUpdate)
function nextPageDoc(data) {
  if (!data.__nextDoc) {
    const tpl = document.createElement('template');
    tpl.innerHTML = data.next.html.trim();
    data.__nextDoc = tpl.content;
  }
  return data.__nextDoc;
}

function syncNavVariants(data) {
  const currNav = document.querySelector('[data-theme-nav]');
  const nextNav = nextPageDoc(data).querySelector('[data-theme-nav]');
  if (!currNav || !nextNav) return;
  const isVariantAttr = (a) => a.name.startsWith('data-wf--') && a.name.endsWith('--variant');
  const copyVariant = (to, from) => {
    if (!to || !from) return;
    [...to.classList].filter(c => c.startsWith('w-variant-')).forEach(c => to.classList.remove(c));
    [...from.classList].filter(c => c.startsWith('w-variant-')).forEach(c => to.classList.add(c));
    [...to.attributes].filter(isVariantAttr).forEach(a => to.removeAttribute(a.name));
    [...from.attributes].filter(isVariantAttr).forEach(a => to.setAttribute(a.name, a.value));
  };
  const nextBtns = nextNav.querySelectorAll('.btn');
  currNav.querySelectorAll('.btn').forEach((btn, i) => {
    const from = nextBtns[i];
    if (!from) return;
    [btn, ...btn.querySelectorAll('*')].forEach(el => (el._navVariants = undefined)); // the new page's variant counts now
    copyVariant(btn, from);
    const fromKids = from.querySelectorAll('*');
    btn.querySelectorAll('*').forEach((kid, k) => copyVariant(kid, fromKids[k]));
  });
  setNavPhoneButtons();
}

// At mobile landscape and down the nav's button only shows in the open menu, on its dark blue panel, so it
// is always the default light blue: the page's Button variant (Dark Blue, Olive Light...) is taken off the
// button and everything in it, kept aside, and put back once the screen is wider again
function setNavPhoneButtons() {
  const phone = window.matchMedia(NAV_PHONE_MQ).matches;
  document.querySelectorAll('[data-theme-nav] .nav__btn-wrap .btn').forEach(btn => {
    [btn, ...btn.querySelectorAll('*')].forEach(el => {
      if (phone) {
        if (el._navVariants !== undefined) return; // already taken off
        el._navVariants = [...el.classList].filter(c => c.startsWith('w-variant-'));
        el.classList.remove(...el._navVariants);
      } else if (el._navVariants !== undefined) {
        el.classList.add(...el._navVariants);
        el._navVariants = undefined;
      }
    });
  });
}

function initNavPhoneButtons() {
  setNavPhoneButtons();
  window.matchMedia(NAV_PHONE_MQ).addEventListener?.("change", setNavPhoneButtons);
}

function initBarbaNavUpdate(data) {
  var nextNodes = nextPageDoc(data).querySelectorAll('[data-barba-update]');
  var currentNodes = document.querySelectorAll('nav [data-barba-update]');

  currentNodes.forEach(function (curr, index) {
    var next = nextNodes[index];
    if (!next) return;

    // Aria-current sync
    var newStatus = next.getAttribute('aria-current');
    if (newStatus !== null) {
      curr.setAttribute('aria-current', newStatus);
    } else {
      curr.removeAttribute('aria-current');
    }

    // Class list sync
    var newClassList = next.getAttribute('class') || '';
    curr.setAttribute('class', newClassList);
  });
}



// -----------------------------------------
// FUNCTIONS
// -----------------------------------------

// Animated Grid Overlay (Columns) by Osmo – toggle with Shift + G
// Built once and kept on <body>, outside the Barba container, so it
// persists across page transitions. Open/closed state is kept in localStorage.

function removeDuplicateAnimatedGrids(scope) {
  if (!scope || !scope.querySelectorAll) return;
  scope.querySelectorAll("[data-animated-grid]").forEach((el) => el.remove());
}

function buildAnimatedGrid(colCount = 12) {
  const grid = document.createElement("div");
  grid.className = "animated-grid";
  grid.setAttribute("data-animated-grid", "");
  grid.setAttribute("aria-hidden", "true");

  const container = document.createElement("div");
  container.className = "container is__full-height";
  container.style.height = "100%";

  const row = document.createElement("div");
  row.className = "animated-grid__row";

  for (let i = 0; i < colCount; i++) {
    const col = document.createElement("div");
    col.className = "animated-grid__col";
    col.setAttribute("data-animated-grid-col", "");
    row.appendChild(col);
  }

  container.appendChild(row);
  grid.appendChild(container);
  document.body.appendChild(grid);
  return grid;
}

function initAnimatedGrid() {
  if (animatedGridInitialized) return;
  animatedGridInitialized = true;

  // Use the grid placed in Webflow (Global / Styles) if there is one, otherwise build it
  const grid = document.querySelector("[data-animated-grid]") || buildAnimatedGrid();
  const cols = grid.querySelectorAll("[data-animated-grid-col]");

  if (!grid || !cols.length) return;

  // Move it to <body> so Barba never swaps it out
  if (grid.parentElement !== document.body) document.body.appendChild(grid);

  const storageKey = "animatedGridState";
  let isOpen = localStorage.getItem(storageKey) === "open";

  gsap.set(grid, { display: "block" });

  // y: 0 drops the CSS starting offset (global embed: columns tucked below until opened) so GSAP's
  // yPercent is the only thing moving them; otherwise it reads that offset as y and adds to it
  gsap.set(cols, { y: 0, yPercent: isOpen ? 0 : 100 });

  function openGrid() {
    isOpen = true;
    localStorage.setItem(storageKey, "open");

    gsap.fromTo(cols, {
      yPercent: 100,
    }, {
      yPercent: 0,
      duration: 1,
      ease: "expo.inOut",
      stagger: { each: 0.03, from: "start" },
      overwrite: true
    });
  }

  function closeGrid() {
    isOpen = false;
    localStorage.setItem(storageKey, "closed");

    gsap.fromTo(cols, {
      yPercent: 0,
    }, {
      yPercent: -100,
      duration: 1,
      ease: "expo.inOut",
      stagger: { each: 0.03, from: "start" },
      overwrite: true
    });
  }

  function toggleGrid() {
    if (isOpen) closeGrid();
    else openGrid();
  }

  function isTypingContext(e) {
    const el = e.target;
    if (!el) return false;
    const tag = (el.tagName || "").toLowerCase();
    return tag === "input" || tag === "textarea" || tag === "select" || el.isContentEditable;
  }

  // Delegated so toggles inside newly loaded Barba pages also work
  document.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-animated-grid-toggle]");
    if (!btn) return;
    e.preventDefault();
    toggleGrid();
  });

  window.addEventListener("keydown", (e) => {
    if (isTypingContext(e)) return;
    if (!(e.shiftKey && (e.key || "").toLowerCase() === "g")) return;
    e.preventDefault();
    toggleGrid();
  });
}


// Auto Image Cycle (Slideshow) by Osmo
// Scoped to the current Barba container. Each cycle keeps its interval,
// timeouts and observer so they can be cleaned up when the page leaves.


// Slides after the first carry the image__full combo is__waiting (display: none, Style panel) and load lazily,
// so the browser doesn't download them with the page. They're let go once the preloader and the hero's intro
// are done. A slide that still hasn't arrived when its turn comes is waited for (slideReady).
function releaseSlides(slides) {
  const waiting = [...slides].filter(el => el.classList.contains(SLIDE_WAITING));
  if (!waiting.length) return;
  // The frame's wait lets the hero intro start first, so whenQuiet has something to wait for
  afterPreload(() => requestAnimationFrame(() => whenQuiet(() => {
    waiting.forEach(el => el.classList.remove(SLIDE_WAITING));
  }, { timeout: 1000 })));
}

function initImageCycle(scope = document) {
  scope.querySelectorAll("[data-image-cycle]").forEach(cycleElement => {
    if (imageCycles.has(cycleElement)) return; // already running

    const items = cycleElement.querySelectorAll("[data-image-cycle-item]");
    if (items.length < 2) return;

    let currentIndex = 0;
    let intervalId;
    const timeouts = new Set();

    // Get optional custom duration (in seconds), fallback to 2000ms
    const attrValue = cycleElement.getAttribute("data-image-cycle");
    const duration = attrValue && !isNaN(attrValue) ? parseFloat(attrValue) * 1000 : 2000;
    const isTwoItems = items.length === 2;

    // Initial state
    items.forEach((item, i) => {
      item.setAttribute("data-image-cycle-item", i === 0 ? "active" : "not-active");
    });

    releaseSlides(items);

    function cycleImages() {
      if (!slideReady(items[(currentIndex + 1) % items.length])) return; // not downloaded yet: stay on this one
      const prevIndex = currentIndex;
      currentIndex = (currentIndex + 1) % items.length;

      items[prevIndex].setAttribute("data-image-cycle-item", "previous");

      if (!isTwoItems) {
        const t = setTimeout(() => {
          timeouts.delete(t);
          items[prevIndex].setAttribute("data-image-cycle-item", "not-active");
        }, duration);
        timeouts.add(t);
      }

      // Tablet and down the new image rises bottom to top (the overlays' smoke: same frames and easing);
      // on desktop it sweeps in from the right. If the rising set isn't drawn yet, it sweeps in as on desktop.
      const rises = window.matchMedia(NAV_MOBILE_MQ).matches && smokeCount > 0;
      pickSmoke(items[currentIndex], rises ? "overlay" : "image");
      items[currentIndex].setAttribute("data-image-cycle-item", "active");
    }

    // Holds on the first image while the preloader is up, so the page is revealed on it rather than
    // partway through the cycle (a swap straight after the reveal)
    let visible = false;
    let held = !!preloadGate;
    const start = () => {
      if (visible && !held && !intervalId) intervalId = setInterval(cycleImages, duration);
    };
    if (held) afterPreload(() => { held = false; start(); });

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else {
        clearInterval(intervalId);
        intervalId = null;
      }
    }, { threshold: 0 });

    observer.observe(cycleElement);

    imageCycles.set(cycleElement, () => {
      observer.disconnect();
      clearInterval(intervalId);
      timeouts.forEach(clearTimeout);
    });
  });
}

function destroyImageCycles(scope) {
  imageCycles.forEach((destroy, el) => {
    if (!scope || scope.contains(el)) {
      destroy();
      imageCycles.delete(el);
    }
  });
}

// Tab Cycle – numbered items with a timer bar on their top rule, paired with images.
// [data-tab-cycle="6"] (seconds per item) wraps both the [data-tab-cycle-item]s (each holding a
// [data-tab-cycle-bar]) and the [data-image-cycle-item] images, matched by order. The active bar
// fills left to right; when it ends, the next item and its image take over. Clicking an item jumps
// to it. Pauses offscreen. Images reuse the hero's active / previous / not-active crossfade CSS.
// The first timer waits for the first item's rule ([data-reveal="rule"]) to start drawing in, then starts
// TAB_CYCLE_RULE_LEAD seconds later, so the rule always leads the bar (on phones the list scrolls in well
// after the section does).

function initTabCycle(scope = document) {
  scope.querySelectorAll("[data-tab-cycle]").forEach(cycle => {
    if (tabCycles.has(cycle)) return; // already running

    const items = [...cycle.querySelectorAll("[data-tab-cycle-item]")];
    const bars = items.map(item => item.querySelector("[data-tab-cycle-bar]"));
    const images = [...cycle.querySelectorAll("[data-image-cycle-item]")];
    const captionTexts = [...cycle.querySelectorAll("[data-caption] [data-caption-text]")];
    if (items.length < 2) return;

    const attr = parseFloat(cycle.getAttribute("data-tab-cycle"));
    const duration = attr > 0 ? attr : 6;
    let current = 0;
    let barTween = null;
    let visible = false;
    const timeouts = new Set();

    // Held until the first rule has started drawing (see above); straight away if it won't be revealed
    const firstRule = items[0].querySelector('[data-reveal="rule"]');
    let ready = !firstRule || !hasScrollTrigger || reducedMotion || firstRule.getAttribute("aria-hidden") === "true";
    let readyCall = null;
    const onRuleReveal = () => {
      readyCall = gsap.delayedCall(TAB_CYCLE_RULE_LEAD, () => {
        ready = true;
        if (visible) barTween?.play();
      });
    };
    if (!ready) firstRule.addEventListener("reveal:play", onRuleReveal, { once: true });

    // One caption text per image: mark the matching one current and let the caption resize if it's open
    function setCaption(index) {
      if (captionTexts.length < 2) return;
      captionTexts.forEach((text, i) => text.toggleAttribute("data-caption-current", i === index));
      cycle.querySelectorAll("[data-caption]").forEach(caption => caption.dispatchEvent(new CustomEvent("caption:change")));
    }

    releaseSlides(images);

    function setImage(next, prev) {
      setCaption(next);
      images[next]?.classList.remove(SLIDE_WAITING); // clicked before it was let go
      if (prev != null) pickSmoke(images[next], "image");
      images.forEach((img, i) => {
        if (i === next) img.setAttribute("data-image-cycle-item", "active");
        else if (i === prev) img.setAttribute("data-image-cycle-item", "previous");
        else img.setAttribute("data-image-cycle-item", "not-active");
      });
      // Drop the outgoing image to not-active once the crossfade is done
      if (prev != null && images[prev]) {
        const t = setTimeout(() => {
          timeouts.delete(t);
          if (images[prev].getAttribute("data-image-cycle-item") === "previous") {
            images[prev].setAttribute("data-image-cycle-item", "not-active");
          }
        }, SMOKE_IMAGE_DURATION * 1000 + 300);
        timeouts.add(t);
      }
    }

    function runBar() {
      barTween?.kill();
      const bar = bars[current];
      if (!bar) return;
      gsap.killTweensOf(bar); // in case it was still emptying from a quick click back
      barTween = gsap.fromTo(bar, { scaleX: 0, transformOrigin: "left center" }, {
        scaleX: 1,
        duration,
        ease: "none",
        paused: !visible || !ready,
        onComplete: () => goTo((current + 1) % items.length),
      });
    }

    const markActive = () => items.forEach((item, i) => {
      item.toggleAttribute("data-tab-cycle-active", i === current);
      item.setAttribute("aria-pressed", i === current ? "true" : "false");
    });

    function goTo(index) {
      if (index === current && barTween) return;
      const prev = current;
      current = index;
      markActive();
      // Empty the finished bar; with reduced motion just snap it rather than fade it out
      if (bars[prev] && prev !== current) {
        gsap.to(bars[prev], { scaleX: 0, transformOrigin: "right center", duration: reducedMotion ? 0 : 0.4, ease: "osmo",
          onComplete: () => gsap.set(bars[prev], { transformOrigin: "left center" }) });
      }
      setImage(current, prev !== current ? prev : null);
      runBar();
    }

    const onClick = e => {
      const i = items.indexOf(e.currentTarget);
      if (i > -1 && i !== current) goTo(i);
    };
    const onKey = e => {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      onClick(e);
    };
    items.forEach(item => {
      item.setAttribute("role", "button");
      item.setAttribute("tabindex", "0");
      item.addEventListener("click", onClick);
      item.addEventListener("keydown", onKey);
    });

    // Initial state
    gsap.set(bars.filter(Boolean), { scaleX: 0, transformOrigin: "left center" });
    markActive();
    setImage(0, null);
    runBar();

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible && ready) barTween?.play();
      else barTween?.pause();
    }, { threshold: 0 });
    observer.observe(cycle);

    tabCycles.set(cycle, () => {
      observer.disconnect();
      readyCall?.kill();
      firstRule?.removeEventListener("reveal:play", onRuleReveal);
      barTween?.kill();
      gsap.killTweensOf(bars.filter(Boolean));
      timeouts.forEach(clearTimeout);
      items.forEach(item => {
        item.removeEventListener("click", onClick);
        item.removeEventListener("keydown", onKey);
      });
    });
  });
}

function destroyTabCycles(scope) {
  tabCycles.forEach((destroy, el) => {
    if (!scope || scope.contains(el)) {
      destroy();
      tabCycles.delete(el);
    }
  });
}

// Global Parallax by Osmo, Whitehall version, tweaked for UWR.
// [data-parallax="trigger"] goes on an overflow-hidden image wrapper; every [data-parallax="target"]
// inside it moves (several targets are allowed, e.g. the stacked images of an image cycle). With no
// target, the trigger itself moves.
// By default the drift fits the image exactly: the target is taller than its wrapper (110% via the
// global embed), so it travels from its top edge flush with the wrapper to its bottom edge flush,
// never exposing a gap. Measured from layout, so it holds at any size.
// Optional on the trigger: data-parallax-start / -end (% of the target), -direction ("horizontal"),
// -scrub (seconds), -scroll-start / -scroll-end (ScrollTrigger positions), -scale-start / -scale-end
// (default 1.05 -> 1, a slow zoom-out; set both to 1 for none),
// -disable ("mobile" | "mobileLandscape" | "tablet").
// data-parallax="follow" on a sibling of the trigger (the hero logo) moves it by exactly the same amount
// as the trigger's first target, over the same scroll, and is switched off at the same sizes.
// A pinned (sticky) image never actually scrolls through the screen, so its own position can't drive the
// effect: put data-parallax="scroll" on an element inside the trigger that does scroll (Impact: its content)
// and the timing follows that element instead.

function initGlobalParallax(scope = document) {
  // Revert the previous page's run first so Barba transitions don't stack ScrollTriggers
  destroyGlobalParallax();
  if (reducedMotion || !hasScrollTrigger) return;

  const mm = gsap.matchMedia();
  globalParallaxMM = mm;

  mm.add({
    isMobile: "(max-width: 479px)",
    isMobileLandscape: "(max-width: 767px)",
    isTablet: "(max-width: 991px)",
    isDesktop: "(min-width: 992px)"
  }, (context) => {
    const { isMobile, isMobileLandscape, isTablet } = context.conditions;

    const ctx = gsap.context(() => {
      scope.querySelectorAll('[data-parallax="trigger"]').forEach((trigger) => {
        const disable = trigger.getAttribute("data-parallax-disable");
        if (
          (disable === "mobile" && isMobile) ||
          (disable === "mobileLandscape" && isMobileLandscape) ||
          (disable === "tablet" && isTablet)
        ) return;

        const found = trigger.querySelectorAll('[data-parallax="target"]');
        if (!found.length && trigger.querySelector("[data-cover]")) return; // a document cover stays still
        const targets = found.length ? [...found] : [trigger];
        const horizontal = trigger.getAttribute("data-parallax-direction") === "horizontal";
        const prop = horizontal ? "x" : "y";

        const scrubAttr = trigger.getAttribute("data-parallax-scrub");
        const startAttr = trigger.getAttribute("data-parallax-start");
        const endAttr = trigger.getAttribute("data-parallax-end");
        const scrub = scrubAttr !== null ? parseFloat(scrubAttr) : true;

        // Travel that keeps the image filling its wrapper, per target, with its transform cleared
        // (a slide still waiting to load has no size yet, so it goes by one that's showing: they're stacked alike)
        const sized = (target) => target.classList.contains(SLIDE_WAITING)
          ? targets.find(el => !el.classList.contains(SLIDE_WAITING)) || target
          : target;
        const fitTravel = (el) => {
          const target = sized(el);
          const previous = target.style.transform;
          target.style.transform = "none";
          const t = target.getBoundingClientRect();
          const b = trigger.getBoundingClientRect();
          target.style.transform = previous;
          const size = horizontal ? t.width : t.height;
          const box = horizontal ? b.width : b.height;
          const offset = horizontal ? t.left - b.left : t.top - b.top;
          return { from: -offset, to: box - size - offset };
        };
        const percentOf = (value, target) =>
          (parseFloat(value) / 100) * (horizontal ? sized(target).offsetWidth : sized(target).offsetHeight);
        const startVal = (i, target) => startAttr !== null ? percentOf(startAttr, target) : fitTravel(target).from;
        const endVal = (i, target) => endAttr !== null ? percentOf(endAttr, target) : fitTravel(target).to;

        const scrollEl = trigger.querySelector('[data-parallax="scroll"]') || trigger;
        const scrollStart = `clamp(${trigger.getAttribute("data-parallax-scroll-start") || "top bottom"})`;
        const scrollEnd = `clamp(${trigger.getAttribute("data-parallax-scroll-end") || "bottom top"})`;

        const scaleStartAttr = trigger.getAttribute("data-parallax-scale-start");
        const scaleEndAttr = trigger.getAttribute("data-parallax-scale-end");
        const scaleStart = scaleStartAttr !== null ? parseFloat(scaleStartAttr) : 1.05; // subtle zoom-out by default
        const scaleEnd = scaleEndAttr !== null ? parseFloat(scaleEndAttr) : 1;

        const scrollTrigger = { trigger: scrollEl, start: scrollStart, end: scrollEnd, scrub, invalidateOnRefresh: true };

        gsap.fromTo(targets, {
          [prop]: startVal,
          scale: scaleStart
        }, {
          [prop]: endVal,
          scale: scaleEnd,
          ease: "none",
          scrollTrigger: { ...scrollTrigger }
        });

        // Siblings marked data-parallax="follow" travel with the first target
        const followers = [...(trigger.parentElement?.children || [])].filter((el) => el.matches('[data-parallax="follow"]'));
        if (followers.length) {
          gsap.fromTo(followers, {
            [prop]: () => startVal(0, targets[0]),
            scale: scaleStart
          }, {
            [prop]: () => endVal(0, targets[0]),
            scale: scaleEnd,
            ease: "none",
            scrollTrigger: { ...scrollTrigger }
          });
        }

      });
    });

    return () => ctx.revert();
  });
}

function destroyGlobalParallax() {
  if (globalParallaxMM) {
    globalParallaxMM.revert();
    globalParallaxMM = null;
  }
}

// Latest Resource link – a link to "/resources#latest-resource" (Intro Media's second button by default)
// goes to the newest resource instead. The Resources page is fetched once per visit: its library cards
// carry their CMS Date ([data-resource-item][data-resource-date]) and slug ([data-resource-slug]), and the
// latest Date wins. Until that's back, or if it fails, the link still opens the Resources page.
const LATEST_RESOURCE_HASH = "#latest-resource";
let latestResourcePath = null; // a promise of "/resources/<slug>" (or null)

function findLatestResource() {
  latestResourcePath ||= fetch("/resources", { credentials: "same-origin" })
    .then(res => (res.ok ? res.text() : Promise.reject(new Error(`Resources page: ${res.status}`))))
    .then(html => {
      const doc = new DOMParser().parseFromString(html, "text/html");
      let latest = null;
      doc.querySelectorAll("[data-resource-item][data-resource-date]").forEach(item => {
        const time = Date.parse(item.getAttribute("data-resource-date"));
        const slug = (item.matches("[data-resource-slug]") ? item : item.querySelector("[data-resource-slug]"))
          ?.getAttribute("data-resource-slug");
        if (slug && !Number.isNaN(time) && (!latest || time > latest.time)) latest = { time, slug };
      });
      return latest ? `/resources/${latest.slug}` : null;
    })
    .catch(() => { latestResourcePath = null; return null; }); // try again on the next page
  return latestResourcePath;
}

function initLatestResourceLinks(scope = document) {
  const links = [...scope.querySelectorAll(`a[href$="${LATEST_RESOURCE_HASH}"]`)];
  if (!links.length) return;
  // After the hero has played in (whenQuiet), so the fetch doesn't compete with the page itself
  afterPreload(() => requestAnimationFrame(() => whenQuiet(() => findLatestResource().then(path => {
    if (path) links.forEach(link => { if (link.isConnected) link.setAttribute("href", path); });
  }), { timeout: 2000 })));
}

// Image Caption – icon only until hovered, then grows to the right to reveal the text (same feel as
// the arrow button). [data-caption] wraps an icon and one or more [data-caption-text]. With several
// texts (one per image in a [data-tab-cycle]), the cycle marks the current one and fires
// "caption:change" so an open caption resizes to the new text. Touch: tap to toggle.

function initImageCaptions(scope = document) {
  scope.querySelectorAll("[data-caption]").forEach(caption => {
    if (imageCaptions.has(caption)) return;

    // Fit the icon's viewBox to its glyph, so padding baked into an embed's viewBox can't push it off-centre
    caption.querySelectorAll("svg").forEach(svg => {
      try {
        const box = svg.getBBox();
        if (box.width && box.height) svg.setAttribute("viewBox", `${box.x} ${box.y} ${box.width} ${box.height}`);
      } catch {}
    });

    const texts = [...caption.querySelectorAll("[data-caption-text]")];
    if (!texts.length) return;

    let open = false;
    const duration = () => (reducedMotion ? 0 : 0.6);
    const gap = () => parseFloat(getComputedStyle(caption).columnGap) || 0;
    const current = () => texts.find(t => t.hasAttribute("data-caption-current")) || texts[0];
    // A caption longer than the image wraps instead of being cut short. Its words sit in an inner span that
    // is given the final width up front, so the lines don't reflow while the text's max-width grows; the
    // text's height grows with it, from one line to all of them, and shrinks back as it closes.
    const linesOf = text => {
      let span = text.querySelector(":scope > [data-caption-lines]");
      if (!span) {
        span = document.createElement("span");
        span.setAttribute("data-caption-lines", "");
        span.append(...text.childNodes);
        text.append(span);
      }
      return span;
    };
    const unwrap = text => {
      const span = text.querySelector(":scope > [data-caption-lines]");
      if (span) { span.style.display = span.style.width = span.style.whiteSpace = ""; }
      gsap.set(text, { clearProps: "height" });
    };
    // Natural (one line) width of a text, and the width it has room for inside the caption's max-width,
    // measured with its max-width lifted and the closed state's negative margin off
    const measure = text => {
      const { maxWidth, marginLeft } = text.style;
      text.style.maxWidth = "none";
      text.style.marginLeft = "0px";
      const natural = Math.ceil(text.scrollWidth) + 1;
      const room = Math.floor(text.getBoundingClientRect().width);
      const fits = text.scrollWidth <= text.clientWidth + 1; // compared unrounded, so text that just fits isn't wrapped
      text.style.maxWidth = maxWidth;
      text.style.marginLeft = marginLeft;
      return { natural, room, fits };
    };

    // The text's ellipsis (image__caption__text) would show "…" while the width animates, then swap to the
    // words. Clip while it moves.
    const clip = targets => gsap.set(targets, { textOverflow: "clip" });
    const unclip = function () { gsap.set(this.targets(), { clearProps: "textOverflow" }); };

    const collapse = targets => {
      clip(targets);
      targets.forEach(text => {
        const span = text.querySelector(":scope > [data-caption-lines]");
        const wrapped = span && span.style.whiteSpace === "normal";
        gsap.to(text, {
          maxWidth: 0, marginLeft: -gap(), opacity: 0, duration: duration(), ease: "osmo", overwrite: true,
          // A wrapped caption shrinks back to one line's height, then its words go back on one line
          ...(wrapped ? { height: oneLineHeight(text), onComplete: () => unwrap(text) } : {}),
        });
      });
    };

    // Height of the text on one line (its padding included), read with the inner span unwrapped
    const oneLineHeight = text => {
      const span = text.querySelector(":scope > [data-caption-lines]");
      const saved = span && [span.style.display, span.style.width, span.style.whiteSpace];
      const height = text.style.height;
      if (span) span.style.display = span.style.width = span.style.whiteSpace = "";
      text.style.height = "";
      const h = text.offsetHeight;
      if (span) [span.style.display, span.style.width, span.style.whiteSpace] = saved;
      text.style.height = height;
      return h;
    };

    function show() {
      open = true;
      const text = current();
      const others = texts.filter(t => t !== text);
      if (others.length) { gsap.set(others, { maxWidth: 0, marginLeft: -gap(), opacity: 0, overwrite: true }); others.forEach(unwrap); }
      clip(text);
      const from = text.offsetHeight; // whatever it is now (closed, or part way through closing)
      unwrap(text);
      const { natural, room, fits } = measure(text);
      if (fits) {
        // Fits on one line: grow sideways only (from a wrapped height part way through closing, settle back)
        gsap.set(text, { height: from });
        gsap.to(text, { maxWidth: natural, marginLeft: 0, opacity: 1, height: oneLineHeight(text), duration: duration(), ease: "osmo", overwrite: true,
          onComplete: function () { unclip.call(this); gsap.set(text, { clearProps: "height" }); } });
        return;
      }
      const span = linesOf(text);
      Object.assign(span.style, { display: "block", width: `${room}px`, whiteSpace: "normal" });
      gsap.set(text, { height: "auto" });
      const to = text.offsetHeight;
      gsap.set(text, { height: from });
      gsap.to(text, { maxWidth: room, marginLeft: 0, opacity: 1, height: to, duration: duration(), ease: "osmo", overwrite: true,
        onComplete: () => gsap.set(text, { height: "auto" }) });
    }

    function hide() {
      open = false;
      collapse(texts);
    }

    const onEnter = e => { if (e.pointerType === "mouse") show(); };
    const onLeave = e => { if (e.pointerType === "mouse") hide(); };
    const onClick = () => { if (!window.matchMedia("(hover: hover)").matches) open ? hide() : show(); };
    const onChange = () => { if (open) show(); };

    // Closed state in px: the CSS -0.5em is relative to the smaller caption text, not the caption's gap
    gsap.set(texts, { maxWidth: 0, marginLeft: -gap(), opacity: 0, textOverflow: "clip" });

    caption.addEventListener("pointerenter", onEnter);
    caption.addEventListener("pointerleave", onLeave);
    caption.addEventListener("click", onClick);
    caption.addEventListener("caption:change", onChange);

    imageCaptions.set(caption, () => {
      caption.removeEventListener("pointerenter", onEnter);
      caption.removeEventListener("pointerleave", onLeave);
      caption.removeEventListener("click", onClick);
      caption.removeEventListener("caption:change", onChange);
      gsap.killTweensOf(texts);
      texts.forEach(unwrap);
    });
  });
}

function destroyImageCaptions(scope) {
  imageCaptions.forEach((destroy, el) => {
    if (!scope || scope.contains(el)) {
      destroy();
      imageCaptions.delete(el);
    }
  });
}

// Scroll Reveal – the hero's intro, played as elements scroll into view (once each).
// [data-reveal="lines"]: SplitText masked lines rise in, like the hero H1.
// [data-reveal="rule"]:  a horizontal rule draws in from the left, like the hero rule.
// Optional data-reveal-delay (seconds) to offset one element against its neighbours.

// Modals – Osmo "Basic Modal" attributes, delegated so it works across Barba swaps.
// [data-modal-target="name"] opens the [data-modal-name="name"] card inside a [data-modal-group-status]
// group; [data-modal-close] or Escape closes. One modal can serve a whole CMS list: elements in the
// clicked target marked [data-modal-copy] are copied into the modal's [data-modal-slot], and a form in
// the modal gets a hidden "Event" field (the target's data-modal-event, else the first copied text), so
// every submission says which item it was for.

// -----------------------------------------
// BLANK LINES IN SPLIT TEXT
// -----------------------------------------
// A blank line typed in a Webflow paragraph (Shift+Enter twice) is two <br>s. SplitText's line split drops
// the empty line between them, so the paragraphs ran together. keepBlankLines() runs once before the split:
// each run of <br>s becomes one <br> plus an empty [data-line-gap="n"] marker (n = lines lost) at the start
// of the next line. applyLineGaps() runs in every onSplit (re-splits too) and pushes the mask of the line
// holding a marker down by n line heights, so the gap looks the same as before.
function keepBlankLines(el) {
  if (!el || el.hasAttribute("data-blank-lines")) return;
  el.setAttribute("data-blank-lines", "");
  const kids = [...el.childNodes];
  for (let i = 0; i < kids.length; i++) {
    if (kids[i].nodeName !== "BR") continue;
    let j = i + 1, count = 1;
    const extra = [];
    while (j < kids.length) {
      const n = kids[j];
      if (n.nodeType === 3 && !n.textContent.trim()) { extra.push(n); j++; continue; }
      if (n.nodeName === "BR") { count++; extra.push(n); j++; continue; }
      break;
    }
    if (count > 1) {
      extra.forEach(n => n.remove());
      const marker = document.createElement("span");
      marker.setAttribute("data-line-gap", String(count - 1));
      kids[i].after(marker);
    }
    i = j - 1;
  }
}

function applyLineGaps(el, split) {
  const markers = el.querySelectorAll("[data-line-gap]");
  if (!markers.length) return;
  const cs = getComputedStyle(el);
  const lh = parseFloat(cs.lineHeight) / parseFloat(cs.fontSize) || 1.2; // "normal" line height falls back to 1.2
  markers.forEach(marker => {
    const line = split.lines.find(l => l.contains(marker));
    const box = (line && split.masks?.length ? line.parentElement : line);
    if (box) box.style.marginTop = `${parseFloat(marker.getAttribute("data-line-gap")) * lh}em`;
  });
}

// -----------------------------------------
// MARQUEE SLIDER
// -----------------------------------------
// An endless row that drifts slowly (the members logos), with prev/next controls and dragging.
//   [data-marquee-slider]  data-marquee-direction="right" | "left", data-marquee-speed = px per second
//                          data-marquee-drag="false" = drift only: no dragging, throwing or hover slowing
//                          data-marquee-loop="false" = a plain row with ends: no copies, no drift. It moves only
//                          when dragged, thrown (momentum that slows to a stop) or stepped one card by the
//                          arrows, springs back if pulled past an end, and the arrow at an end gets
//                          aria-disabled="true" plus the is__disabled combo class (styled in the Style panel)
//     [data-marquee-control="prev" | "next"]
//     [data-marquee-collection] > [data-marquee-list] > [data-marquee-item]
// The items are cloned until there are enough to cover the screen plus a card, and each item is moved
// on its own: when one slides fully off one end it wraps round to the other. So it loops with no seam,
// and a card is never swapped for its copy while it's on screen (or under the mouse). Prev/next glide one card.
// Motion is one velocity (px/s) that always eases towards a target: the drift speed, a tenth of it while
// a card is open (hoverCrawl), or 0 while paused (off screen, reduced motion). So a throw slows
// smoothly into the drift with no stop in between, and pausing and resuming ease too. After a drag it
// drifts the way it was dragged.
// Hover: a mouse over a card opens it (initFlipCards). While the row moves under a still mouse the card
// under it is checked every frame, so the open card always matches the pointer. After a drag the hover
// waits until the mouse moves again (data-marquee-status="thrown"), so the throw isn't stopped dead by
// the card under the pointer.
function initMarqueeSliders(scope = document) {
  scope.querySelectorAll("[data-marquee-slider]").forEach(root => {
    if (marqueeSliders.has(root)) return;
    const collection = root.querySelector("[data-marquee-collection]") || root;
    const list = root.querySelector("[data-marquee-list]");
    const originals = list ? [...list.children].filter(el => el.matches("[data-marquee-item]")) : [];
    if (!originals.length) return;

    // data-reveal="item" on the slider itself (Media Logos, whose markup sits in the Theme slot) reveals each
    // item's content instead, rising up one after another like the member cards. Set before the copies are
    // made so they carry it too.
    if (root.getAttribute("data-reveal") === "item") {
      root.removeAttribute("data-reveal");
      originals.forEach(item => {
        const target = item.firstElementChild || item;
        if (target.hasAttribute("data-reveal")) return;
        target.setAttribute("data-reveal", "item");
      });
    }

    let dir = root.getAttribute("data-marquee-direction") === "left" ? -1 : 1; // a drag flips it (onUp)
    const speed = parseFloat(root.getAttribute("data-marquee-speed")) || 40;
    const draggable = root.getAttribute("data-marquee-drag") !== "false";
    const loop = root.getAttribute("data-marquee-loop") !== "false";
    const controls = [...root.querySelectorAll("[data-marquee-control]")];
    const ease = 0.45; // seconds for the velocity to close ~63% of the gap to its target (higher = longer glide)
    const hoverCrawl = 0.1; // share of the drift speed kept while a card is open (0 would stop it)
    const state = { offset: 0, v: 0, step: 0, setWidth: 0, dragging: false, visible: true, min: 0, target: null };
    const glides = new Set(); // running prev/next glides (go)
    const pointer = { inside: false, x: 0, y: 0, lockX: 0, lockY: 0, locked: false };
    let items = [], setters = [], wrapFrom = 0, wrapTo = 0;

    // Each item sits at its own place in the row plus the shared offset, wrapped into [wrapFrom, wrapTo):
    // a range that starts one card off the left edge and ends at least one card off the right edge
    const render = () => {
      if (!state.setWidth) return;
      if (!loop) { // one row with ends: every card moves by the same offset
        for (let i = 0; i < items.length; i++) setters[i](state.offset);
        controls.forEach(el => {
          const atEnd = el.getAttribute("data-marquee-control") === "next" ? state.offset <= state.min + 1 : state.offset >= -1;
          if (atEnd === (el.getAttribute("aria-disabled") === "true")) return;
          el.setAttribute("aria-disabled", atEnd ? "true" : "false");
          el.classList.toggle("is__disabled", atEnd); // the disabled look is the is__disabled combo in the Style panel
        });
        return;
      }
      for (let i = 0; i < items.length; i++) {
        const home = i * state.step;
        setters[i](gsap.utils.wrap(wrapFrom, wrapTo, home + state.offset) - home);
      }
    };

    const makeClone = (item) => {
      const clone = item.cloneNode(true);
      clone.setAttribute("data-marquee-clone", "");
      clone.setAttribute("aria-hidden", "true");
      clone.querySelectorAll("[data-flip-card]").forEach(card => card.setAttribute("data-flip-card-status", "not-active"));
      clone.querySelectorAll("[tabindex], a, button, input").forEach(el => el.setAttribute("tabindex", "-1"));
      return clone;
    };

    const build = () => {
      list.querySelectorAll("[data-marquee-clone]").forEach(el => el.remove());
      originals.forEach(el => el.style.removeProperty("translate"));
      const first = originals[0];
      const oldStep = state.step;
      // Computed layout sizes, not getBoundingClientRect: that includes transforms, so measuring while a card
      // is pressed (scale .94) or the section is scaled gave a short step and the wrapped cards overlapped.
      // (Not offsetLeft either: it rounds to whole px, and the rounding adds up across the row.)
      const itemCS = getComputedStyle(first);
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      state.step = parseFloat(itemCS.width) + (parseFloat(itemCS.marginLeft) || 0) + (parseFloat(itemCS.marginRight) || 0) + gap;
      state.setWidth = state.step * originals.length;
      if (!state.setWidth) return;
      if (oldStep && oldStep !== state.step) { // keep the position through a resize (and mid-drag)
        state.offset *= state.step / oldStep;
        startOffset *= state.step / oldStep;
        if (state.target !== null) state.target *= state.step / oldStep;
      }

      if (!loop) {
        // Scrolls until the last card's right edge meets the collection's content edge (its padding is the
        // bleed the fade mask sits in, set in the Style panel)
        const cs = getComputedStyle(collection);
        const visible = collection.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0);
        const content = state.setWidth - (parseFloat(itemCS.marginRight) || 0) - gap;
        state.min = Math.min(0, visible - content);
        state.offset = gsap.utils.clamp(state.min, 0, state.offset);
        if (state.target !== null) state.target = gsap.utils.clamp(state.min, 0, Math.round(state.target / state.step) * state.step);
        items = originals;
        setters = items.map(el => (x) => { el.style.translate = `${x}px 0`; });
        render();
        return;
      }

      // Enough sets to cover the screen plus a card off each end
      let listLeft = 0; // the list's left edge on the page, in layout px
      for (let el = list; el; el = el.offsetParent) listLeft += el.offsetLeft;
      listLeft -= window.scrollX;
      const sets = Math.max(2, Math.ceil((window.innerWidth + state.step * 2) / state.setWidth));
      for (let i = 1; i < sets; i++) list.append(...originals.map(makeClone));

      items = [...list.children].filter(el => el.matches("[data-marquee-item]"));
      // Move with the CSS translate property, not transform: CSS applies the scale property (the press/drag
      // scale) before transform, so a transform x got shrunk by .94 too and cards wrapped far along the row
      // were drawn short, overlapping at the seam. translate is applied outside the scale, so it stays exact.
      setters = items.map(el => (x) => { el.style.translate = `${x}px 0`; });
      wrapFrom = -listLeft - state.step;
      wrapTo = wrapFrom + items.length * state.step;
      render();
    };


    const isPaused = () => reducedMotion || !state.visible;
    // A card open under the mouse slows the row to a crawl rather than stopping it
    const isSlowed = () => !!root.querySelector('[data-flip-card-status="active"]');

    // Open the card under a still mouse as the row slides beneath it (and close the one that slid away)
    // Not while the page scrolls: the cards would slide under a still mouse and flip open one after another
    // mid-scroll (and a card's first flip builds its timeline, a SplitText split). The drift's next tick after
    // the scroll stops opens the card the mouse came to rest on.
    const syncHover = () => {
      if (!pointer.inside || pointer.locked || state.dragging || !canHover.matches || pageScrolling()) return;
      const card = document.elementFromPoint(pointer.x, pointer.y)?.closest("[data-flip-card]");
      const open = root.querySelector('[data-flip-card-status="active"]');
      if (card === open) return;
      if (open) setFlipCard(open, false);
      if (card && root.contains(card)) { closeFlipCards(card); setFlipCard(card, true); }
    };

    const tick = (time, deltaTime) => {
      const dt = Math.min(deltaTime, 100) / 1000;
      if (!loop) {
        if (!state.dragging && state.target !== null) {
          // Arrow glide: a critically damped spring towards the target card. It picks up speed, coasts and
          // settles with no bounce, and keeps its speed when a repeat click moves the target on
          const omega = 7; // higher = quicker (settles in about 6.6 / omega seconds)
          for (let left = dt; left > 0; left -= 1 / 120) { // small steps, so a long frame stays stable
            const h = Math.min(left, 1 / 120);
            state.v += (omega * omega * (state.target - state.offset) - 2 * omega * state.v) * h;
            state.offset += state.v * h;
          }
          if (Math.abs(state.target - state.offset) < 0.3 && Math.abs(state.v) < 5) {
            state.offset = state.target;
            state.v = 0;
            state.target = null;
          }
        } else if (!state.dragging && !glides.size) {
          // A throw slows to a stop; past an end it springs back instead
          state.v *= Math.exp(-dt / 0.3);
          if (Math.abs(state.v) < 2) state.v = 0;
          state.offset += state.v * dt;
          const bound = gsap.utils.clamp(state.min, 0, state.offset);
          if (bound !== state.offset) {
            state.v *= Math.exp(-dt / 0.05);
            state.offset += (bound - state.offset) * (1 - Math.exp(-dt / 0.12));
            if (Math.abs(bound - state.offset) < 0.5) state.offset = bound;
          }
        }
        render();
        return;
      }
      if (state.dragging) {
        state.v = 0; // the drag sets the offset itself; the drift eases back in afterwards
      } else {
        const target = isPaused() ? 0 : dir * speed * (isSlowed() ? hoverCrawl : 1);
        state.v += (target - state.v) * (1 - Math.exp(-dt / ease));
        if (Math.abs(state.v) < 0.01 && target === 0) state.v = 0;
        state.offset += state.v * dt;
      }
      render();
      if (state.v || glides.size) syncHover();
    };

    // Arrows: the row moves the way the arrow points ("prev" = left arrow = cards slide left, "next" =
    // right) by one card, and the drift carries on that way. The glide is added on top of the drift rather
    // than replacing it, so the row never stops; quick repeat clicks stack up.
    const go = (d) => {
      if (!loop) {
        // One card along, snapped to a card edge, stopping at the ends. The row springs there (tick) with
        // momentum, like the members row: a click mid-glide moves the target on from where it was heading,
        // so quick clicks carry through instead of restarting from a standstill
        const from = state.target ?? state.offset;
        const target = gsap.utils.clamp(state.min, 0, Math.round(from / state.step) * state.step + d * state.step);
        if (reducedMotion) { state.offset = target; state.v = 0; render(); return; }
        state.target = target;
        return;
      }
      dir = d;
      const glide = { p: 0 };
      let last = 0;
      const tween = gsap.to(glide, {
        p: d * state.step,
        duration: 0.9,
        ease: "power2.inOut", // starts and ends at the drift speed, so it blends in and out
        onUpdate: () => {
          state.offset += glide.p - last;
          last = glide.p;
        },
        onComplete: () => glides.delete(tween)
      });
      glides.add(tween);
    };
    const killGlides = () => {
      glides.forEach(t => t.kill());
      glides.clear();
    };
    const onControl = (e) => {
      const control = e.target.closest("[data-marquee-control]");
      if (!control || !root.contains(control)) return;
      if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      // Next (the right arrow) brings in the card from the right, so the row moves left; prev moves it right
      go(control.getAttribute("data-marquee-control") === "next" ? -1 : 1);
    };

    // Where the mouse is over the row (for syncHover), and unlocking the hover after a throw
    const onEnter = (e) => {
      if (e.pointerType !== "mouse") return;
      pointer.inside = true;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    };
    const onLeave = (e) => {
      if (e.pointerType === "mouse") pointer.inside = false;
    };
    const onHoverMove = (e) => {
      if (e.pointerType !== "mouse") return;
      pointer.inside = true;
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      if (pointer.locked && Math.hypot(e.clientX - pointer.lockX, e.clientY - pointer.lockY) > 4) {
        pointer.locked = false;
        if (root.getAttribute("data-marquee-status") === "thrown") root.removeAttribute("data-marquee-status");
        syncHover();
      }
    };

    // Drag: pointer events, so no Draggable plugin needed. Pressing sets data-marquee-status="pressed"
    // (the cards scale down a touch, see the embed), a move of more than 5px makes it "dragging" and
    // cancels the click, and letting go hands the release speed to the velocity, which eases into the drift.
    let startX = 0, startOffset = 0, moved = false, lastX = 0, lastT = 0, velocity = 0;
    const onDown = (e) => {
      if (e.button !== 0) return;
      state.dragging = true;
      moved = false;
      startX = lastX = e.clientX;
      lastT = performance.now();
      velocity = 0;
      startOffset = state.offset;
      state.target = null; // a drag takes over from an arrow glide
      killGlides();
      root.setAttribute("data-marquee-status", "pressed");
    };
    const onMove = (e) => {
      if (!state.dragging) return;
      const dx = e.clientX - startX;
      if (!moved && Math.abs(dx) > 5) {
        moved = true;
        list.setPointerCapture?.(e.pointerId);
        root.setAttribute("data-marquee-status", "dragging");
        closeFlipCards(); // don't drag an open card around
      }
      if (!moved) return;
      state.offset = startOffset + dx;
      if (!loop) { // past an end the row only gives a third of the pull
        const bound = gsap.utils.clamp(state.min, 0, state.offset);
        state.offset = bound + (state.offset - bound) / 3;
      }
      // Release speed in px/s, smoothed over the last few moves
      const now = performance.now();
      const dt = Math.max(now - lastT, 1);
      velocity = velocity * 0.6 + ((e.clientX - lastX) / dt) * 1000 * 0.4;
      lastX = e.clientX;
      lastT = now;
    };
    const onUp = (e) => {
      if (!state.dragging) return;
      state.dragging = false;
      if (!moved) {
        root.removeAttribute("data-marquee-status");
        return;
      }
      // Keep drifting the way it was dragged: the throw direction, else the overall drag direction
      const dragDir = Math.abs(velocity) > 50 ? Math.sign(velocity) : Math.sign(e.clientX - startX);
      if (dragDir && loop) dir = dragDir;
      // Momentum: start from the release speed (a pause before letting go means no throw, just the drift)
      if (performance.now() - lastT > 80) velocity = 0;
      state.v = reducedMotion ? 0 : gsap.utils.clamp(-5000, 5000, velocity);
      // Hold the hover until the mouse moves, so the card under it doesn't stop the throw
      if (e.pointerType === "mouse") {
        pointer.locked = true;
        pointer.lockX = e.clientX;
        pointer.lockY = e.clientY;
        root.setAttribute("data-marquee-status", "thrown");
      } else {
        root.removeAttribute("data-marquee-status");
      }
    };
    const onClickCapture = (e) => {
      if (!moved) return;
      e.preventDefault();
      e.stopPropagation();
      moved = false;
    };
    const onDragStart = (e) => e.preventDefault(); // stop the browser dragging the logo images

    const observer = new IntersectionObserver(([entry]) => { state.visible = entry.isIntersecting; });
    const onResize = debounceOnWidthChange(build, 200);
    // Re-measure whenever a card's own size changes too (a scrollbar appearing, fonts or the fluid scale
    // settling after load): the window width stays the same then, so onResize never fires, and a stale step
    // leaves every card slightly off, which adds up to an overlap at the wrap seam
    let lastSize = 0, sizeTimer;
    const sizeObserver = new ResizeObserver(([entry]) => {
      const size = entry.contentRect.width;
      if (Math.abs(size - lastSize) < 0.5) return;
      const first = !lastSize;
      lastSize = size;
      if (first) return; // the initial report; build() has just measured
      clearTimeout(sizeTimer);
      sizeTimer = setTimeout(build, 100);
    });

    root.addEventListener("click", onControl);
    root.addEventListener("keydown", onControl);
    collection.addEventListener("pointerenter", onEnter);
    collection.addEventListener("pointerleave", onLeave);
    collection.addEventListener("pointermove", onHoverMove);
    if (draggable) {
      list.addEventListener("pointerdown", onDown);
      list.addEventListener("pointermove", onMove);
      list.addEventListener("pointerup", onUp);
      list.addEventListener("pointercancel", onUp);
      list.addEventListener("click", onClickCapture, true);
      list.addEventListener("dragstart", onDragStart);
    }
    window.addEventListener("resize", onResize);
    observer.observe(root);

    build();
    sizeObserver.observe(originals[0]);
    gsap.ticker.add(tick);
    prebuildFlipCards(root);

    marqueeSliders.set(root, () => {
      gsap.ticker.remove(tick);
      killGlides();
      observer.disconnect();
      sizeObserver.disconnect();
      clearTimeout(sizeTimer);
      root.removeEventListener("click", onControl);
      root.removeEventListener("keydown", onControl);
      collection.removeEventListener("pointerenter", onEnter);
      collection.removeEventListener("pointerleave", onLeave);
      collection.removeEventListener("pointermove", onHoverMove);
      list.removeEventListener("pointerdown", onDown);
      list.removeEventListener("pointermove", onMove);
      list.removeEventListener("pointerup", onUp);
      list.removeEventListener("pointercancel", onUp);
      list.removeEventListener("click", onClickCapture, true);
      list.removeEventListener("dragstart", onDragStart);
      window.removeEventListener("resize", onResize);
      list.querySelectorAll("[data-marquee-clone]").forEach(el => el.remove());
      originals.forEach(el => el.style.removeProperty("translate"));
      if (!loop) controls.forEach(el => { el.removeAttribute("aria-disabled"); el.classList.remove("is__disabled"); });
    });
  });
}

function destroyMarqueeSliders(scope) {
  marqueeSliders.forEach((destroy, root) => {
    if (scope && !scope.contains(root)) return;
    destroy();
    marqueeSliders.delete(root);
  });
}

// -----------------------------------------
// CARD SLIDER
// -----------------------------------------
// The featured resources, shown a page at a time (as many cards as fit the row: 3 on desktop).
// Prev/next stagger the current cards out, then stagger the next set in (the Osmo Queued Scroll
// Reveal motion: fade and rise from 4em). Nothing slides or sits off screen.
//   [data-card-slider]
//     [data-card-slider-control="prev" | "next"]   (anywhere inside, e.g. up in the header)
//     [data-card-slider-list] > [data-card-slider-item]
// Cards on other pages get aria-hidden="true" and are display: none (global embed). Cards per page
// is read from the layout (row width / card width), so the Style panel's card width sets it per
// breakpoint. A control that can't go further gets aria-disabled="true"; with one page both are
// disabled (data-card-slider-status="static"). A horizontal swipe on the cards also changes page;
// the click straight after a swipe is swallowed so letting go over a card doesn't open it.
function initCardSliders(scope = document) {
  scope.querySelectorAll("[data-card-slider]").forEach(root => {
    if (cardSliders.has(root)) return;
    const list = root.querySelector("[data-card-slider-list]");
    if (!list) return;
    const controls = [...root.querySelectorAll("[data-card-slider-control]")];
    const items = [...list.children].filter(el => el.matches("[data-card-slider-item]"));
    if (!items.length) return;

    let page = 0, perPage = 1, pageCount = 1, tl = null;
    const swipe = { pointerId: null, startX: 0, startY: 0, swiped: false };

    const measure = () => {
      // Any card that's showing; widths come from the Style panel, so a hidden page doesn't matter
      const shown = items.find(el => el.getAttribute("aria-hidden") !== "true") || items[0];
      const width = parseFloat(getComputedStyle(shown).width) || 0;
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      perPage = width ? Math.max(1, Math.round((list.clientWidth + gap) / (width + gap))) : 1;
      pageCount = Math.ceil(items.length / perPage);
    };

    const pageItems = (p) => items.slice(p * perPage, (p + 1) * perPage);

    const show = (p) => {
      items.forEach((el, i) => {
        if (Math.floor(i / perPage) === p) el.removeAttribute("aria-hidden");
        else el.setAttribute("aria-hidden", "true");
      });
    };

    const updateControls = () => {
      const isStatic = pageCount <= 1;
      root.setAttribute("data-card-slider-status", isStatic ? "static" : "ready");
      controls.forEach(control => {
        const dir = control.getAttribute("data-card-slider-control");
        const off = isStatic || (dir === "prev" ? page <= 0 : page >= pageCount - 1);
        control.setAttribute("aria-disabled", off ? "true" : "false");
        control.setAttribute("tabindex", off ? "-1" : "0");
      });
    };

    const goTo = (target) => {
      target = gsap.utils.clamp(0, pageCount - 1, target);
      if (target === page) return;
      tl?.progress(1); // a click mid-change finishes that change first
      const dir = target > page ? 1 : -1;
      const outgoing = pageItems(page);
      const incoming = pageItems(target);
      page = target;
      updateControls();

      if (reducedMotion) { show(page); return; }

      // Next: left to right. Prev: right to left.
      const stagger = { each: REVEAL_STAGGER, from: dir > 0 ? "start" : "end" }; // same gap as the scroll reveals
      tl = gsap.timeline({ onComplete: () => { tl = null; } });
      tl.to(outgoing, { autoAlpha: 0, y: "-1.5em", duration: 0.45, ease: "power2.in", stagger });
      tl.add(() => {
        gsap.set(outgoing, { clearProps: "opacity,visibility,transform" });
        show(page);
        gsap.set(incoming, { autoAlpha: 0, y: "4em" });
      });
      // Same fade and rise as a scroll-reveal item
      tl.to(incoming, { autoAlpha: 1, duration: 0.8, ease: "power2.out", stagger, clearProps: "opacity,visibility" }, "+=0.1");
      tl.to(incoming, { y: "0em", duration: 1.2, ease: "expo.out", stagger, clearProps: "transform" }, "<");
    };

    // Controls: click, Enter or Space
    const onControl = (e) => {
      const control = e.target.closest("[data-card-slider-control]");
      if (!control || !root.contains(control)) return;
      if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
      if (control.getAttribute("aria-disabled") === "true") return;
      goTo(page + (control.getAttribute("data-card-slider-control") === "prev" ? -1 : 1));
    };

    // Swipe: a mostly-horizontal move of 40px or more changes page (vertical swipes scroll the page)
    const onDown = (e) => {
      if (pageCount <= 1 || (e.pointerType === "mouse" && e.button !== 0)) return;
      swipe.pointerId = e.pointerId;
      swipe.startX = e.clientX;
      swipe.startY = e.clientY;
      swipe.swiped = false;
    };

    const onUp = (e) => {
      if (e.pointerId !== swipe.pointerId) return;
      swipe.pointerId = null;
      const dx = e.clientX - swipe.startX;
      const dy = e.clientY - swipe.startY;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
      swipe.swiped = true;
      goTo(page + (dx < 0 ? 1 : -1));
    };

    const onClickCapture = (e) => {
      if (!swipe.swiped) return;
      e.preventDefault();
      e.stopPropagation();
      swipe.swiped = false;
    };

    const onDragStart = (e) => e.preventDefault(); // no native image / link dragging

    // Re-measure on resize; if the cards per page changes, stay on the page with the first card shown
    let sizeTimer = null;
    const refresh = () => {
      clearTimeout(sizeTimer);
      sizeTimer = setTimeout(() => {
        const first = page * perPage;
        const before = perPage;
        measure();
        if (perPage !== before) {
          tl?.progress(1);
          page = Math.min(Math.floor(first / perPage), pageCount - 1);
          show(page);
        }
        updateControls();
      }, 100);
    };
    const sizeObserver = new ResizeObserver(refresh);

    root.addEventListener("click", onControl);
    root.addEventListener("keydown", onControl);
    list.addEventListener("pointerdown", onDown);
    list.addEventListener("pointerup", onUp);
    list.addEventListener("pointercancel", onUp);
    list.addEventListener("click", onClickCapture, true);
    list.addEventListener("dragstart", onDragStart);

    measure();
    show(0);
    updateControls();
    sizeObserver.observe(list);

    cardSliders.set(root, () => {
      clearTimeout(sizeTimer);
      sizeObserver.disconnect();
      tl?.kill();
      if (root.isConnected) gsap.set(items, { clearProps: "opacity,visibility,transform" });
      items.forEach(el => el.removeAttribute("aria-hidden"));
      root.removeEventListener("click", onControl);
      root.removeEventListener("keydown", onControl);
      list.removeEventListener("pointerdown", onDown);
      list.removeEventListener("pointerup", onUp);
      list.removeEventListener("pointercancel", onUp);
      list.removeEventListener("click", onClickCapture, true);
      list.removeEventListener("dragstart", onDragStart);
      root.removeAttribute("data-card-slider-status");
    });
  });
}

function destroyCardSliders(scope) {
  cardSliders.forEach((destroy, root) => {
    if (scope && !scope.contains(root)) return;
    destroy();
    cardSliders.delete(root);
  });
}


// -----------------------------------------
// RESOURCE LIBRARY (filter tags + pagination)
// -----------------------------------------
// Drag-to-scroll row: a sideways-scrolling row (the resource tag row, the lightbox thumbnails) that a mouse
// can drag (touch and trackpads already scroll it natively). A drag past a few pixels doesn't count as a
// click, and letting go throws it on with a little glide: the release speed (px/s, smoothed over the last
// few moves) carries on and decays by e^(-t / 0.3s), like the members row (initMarqueeSliders), stopping at
// either end. The row gets is__draggable when it overflows (grab cursor) and is__dragging mid-drag; its
// mask gets is__fade-start / is__fade-end / is__fade-both for whichever ends have more past them (the
// gradients are Designer combos on the mask). Returns { update, stop, destroy }.
function dragScroll(scroller, mask) {
  const update = () => {
    const max = scroller.scrollWidth - scroller.clientWidth;
    scroller.classList.toggle("is__draggable", max > 2);
    if (!mask) return;
    const before = max > 2 && scroller.scrollLeft > 2;
    const after = max > 2 && scroller.scrollLeft < max - 2;
    mask.classList.toggle("is__fade-both", before && after);
    mask.classList.toggle("is__fade-start", before && !after);
    mask.classList.toggle("is__fade-end", !before && after);
  };

  let drag = null;
  let dragged = false;
  let glide = null; // { kill() } while a throw is running
  const throwRow = (v) => {
    let pos = scroller.scrollLeft; // kept as a float: scrollLeft rounds
    const step = (time, deltaTime) => {
      const dt = Math.min(deltaTime, 100) / 1000;
      v *= Math.exp(-dt / 0.3);
      pos -= v * dt;
      const max = scroller.scrollWidth - scroller.clientWidth;
      if (pos <= 0 || pos >= max) { pos = Math.max(0, Math.min(max, pos)); v = 0; }
      scroller.scrollLeft = pos;
      if (Math.abs(v) < 2) stop();
    };
    const stop = () => { gsap.ticker.remove(step); glide = null; };
    gsap.ticker.add(step);
    glide = { kill: stop };
  };
  const onDown = (e) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    if (scroller.scrollWidth <= scroller.clientWidth) return;
    glide?.kill(); // grabbing the row catches a throw
    drag = { x: e.clientX, left: scroller.scrollLeft, lastX: e.clientX, lastT: performance.now(), v: 0, id: e.pointerId };
    dragged = false;
  };
  const onMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!dragged) {
      if (Math.abs(dx) < 5) return;
      dragged = true;
      scroller.setPointerCapture?.(e.pointerId);
      scroller.classList.add("is__dragging");
    }
    e.preventDefault();
    scroller.scrollLeft = drag.left - dx;
    const now = performance.now();
    const dt = Math.max(1, now - drag.lastT);
    drag.v = drag.v * 0.6 + ((e.clientX - drag.lastX) / dt) * 1000 * 0.4; // px per second, smoothed
    drag.lastX = e.clientX;
    drag.lastT = now;
  };
  const onUp = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (dragged) {
      scroller.releasePointerCapture?.(e.pointerId);
      scroller.classList.remove("is__dragging");
      // A mouse held still before letting go doesn't throw
      const v = performance.now() - drag.lastT > 80 ? 0 : gsap.utils.clamp(-5000, 5000, drag.v);
      if (!reducedMotion && Math.abs(v) > 2) throwRow(v);
    }
    drag = null;
  };
  // The click at the end of a drag isn't a click: caught on the way down, before the tag or thumb sees it
  const onClick = (e) => {
    if (!dragged) return;
    dragged = false;
    e.preventDefault();
    e.stopPropagation();
  };
  const stop = () => glide?.kill();
  const onDragStart = (e) => e.preventDefault(); // no ghost-image drag of the text or thumbnails

  scroller.addEventListener("scroll", update, { passive: true });
  scroller.addEventListener("pointerdown", onDown);
  scroller.addEventListener("pointermove", onMove);
  scroller.addEventListener("pointerup", onUp);
  scroller.addEventListener("pointercancel", onUp);
  scroller.addEventListener("click", onClick, true);
  scroller.addEventListener("dragstart", onDragStart);
  scroller.addEventListener("wheel", stop, { passive: true }); // a wheel or trackpad scroll takes over from a throw
  const ro = new ResizeObserver(update);
  ro.observe(scroller);
  update();

  return {
    update,
    stop,
    destroy() {
      scroller.removeEventListener("scroll", update);
      scroller.removeEventListener("pointerdown", onDown);
      scroller.removeEventListener("pointermove", onMove);
      scroller.removeEventListener("pointerup", onUp);
      scroller.removeEventListener("pointercancel", onUp);
      scroller.removeEventListener("click", onClick, true);
      scroller.removeEventListener("dragstart", onDragStart);
      scroller.removeEventListener("wheel", stop);
      stop();
      ro.disconnect();
    },
  };
}

// -----------------------------------------
// Section / Resource Library: every resource in one CMS list, filtered by category and paged 12 at a time
// in place, with no reload. Only the current page's cards stay in the DOM (the rest wait in memory), so the
// scroll reveals only see those. Changing the filter or page staggers the cards out, scrolls back to the top
// of the section with Lenis, swaps them, then staggers the new ones in the same way a reveal does.
//   [data-resource-library]            the section
//   [data-resource-list]               the Resources Collection List: items are [data-resource-item] with
//                                      data-resource-category = the category slug
//   [data-resource-filter="all"|slug]  a tag (the All tag, and each Categories Collection List item)
//   [data-resource-filter-scroll]      the tag row, scrolls sideways when the tags don't fit, inside
//   [data-resource-filter-mask]        which gets is__fade-start / is__fade-end / is__fade-both (Designer masks)
//                                      (the scroll row gets is__draggable when it overflows, is__dragging mid-drag)
//   [data-resource-pages]              the page numbers, cloned from its first [data-resource-page]
//   [data-resource-prev] / [data-resource-next]  arrows, is__disabled at either end
//   [data-resource-pagination]         hidden when everything fits on one page
//   [data-resource-show-empty]         on the section: keep tags for categories with no resources
// Tags and page numbers get is__active (Designer: light blue on hover, dark blue when active).
function initResourceLibrary(scope = document) {
  scope.querySelectorAll("[data-resource-library]").forEach(root => {
    if (resourceLibraries.has(root)) return;
    const list = root.querySelector("[data-resource-list]");
    if (!list) return;
    initUnderlineLines(root); // the cards waiting off the page still need their title spans

    const items = [...list.querySelectorAll(":scope > [data-resource-item]")];
    const tags = [...root.querySelectorAll("[data-resource-filter]")];
    const scroller = root.querySelector("[data-resource-filter-scroll]");
    const mask = root.querySelector("[data-resource-filter-mask]");
    const pagesWrap = root.querySelector("[data-resource-pages]");
    const pageTemplate = pagesWrap?.querySelector("[data-resource-page]");
    const prev = root.querySelector("[data-resource-prev]");
    const next = root.querySelector("[data-resource-next]");
    const pagination = root.querySelector("[data-resource-pagination]");
    pageTemplate?.remove();

    const key = (el, attr) => (el.getAttribute(attr) || "").trim().toLowerCase();
    const counts = {};
    items.forEach(el => { const c = key(el, "data-resource-category"); counts[c] = (counts[c] || 0) + 1; });

    // A category with no resources yet would only open an empty grid, so its tag is hidden
    // (unless the section has data-resource-show-empty, e.g. to test the tag row with extra categories)
    const showEmpty = root.hasAttribute("data-resource-show-empty");
    tags.forEach(tag => {
      const k = key(tag, "data-resource-filter");
      if (!showEmpty && k !== "all" && !counts[k]) (tag.closest(".w-dyn-item") || tag).style.display = "none";
      tag.setAttribute("role", "button");
      tag.setAttribute("tabindex", "0");
    });
    [prev, next].forEach((el, i) => {
      if (!el) return;
      el.setAttribute("role", "button");
      el.setAttribute("tabindex", "0");
      el.setAttribute("aria-label", i ? "Next page" : "Previous page");
    });

    let filter = "all";
    let page = 1;
    let shown = [];
    let busy = false;
    let queued = null;
    const calls = [];

    const matching = () => filter === "all" ? items : items.filter(el => key(el, "data-resource-category") === filter);
    const pageCount = () => Math.max(1, Math.ceil(matching().length / RESOURCE_PAGE_SIZE));

    // The current page's cards go in the list (in CMS order); the rest come out
    const place = () => {
      const start = (page - 1) * RESOURCE_PAGE_SIZE;
      shown = matching().slice(start, start + RESOURCE_PAGE_SIZE);
      items.forEach(el => { if (!shown.includes(el)) el.remove(); });
      shown.forEach(el => list.appendChild(el));
    };

    const renderTags = () => {
      tags.forEach(tag => {
        const on = key(tag, "data-resource-filter") === filter;
        tag.classList.toggle("is__active", on);
        tag.setAttribute("aria-pressed", on ? "true" : "false");
      });
    };

    const renderPages = () => {
      const total = pageCount();
      if (pagesWrap && pageTemplate) {
        pagesWrap.replaceChildren(...Array.from({ length: total }, (_, i) => {
          const n = i + 1;
          const btn = pageTemplate.cloneNode(true);
          btn.textContent = String(n);
          btn.setAttribute("data-resource-page", String(n));
          btn.setAttribute("role", "button");
          btn.setAttribute("tabindex", "0");
          btn.setAttribute("aria-label", `Page ${n}`);
          btn.classList.toggle("is__active", n === page);
          if (n === page) btn.setAttribute("aria-current", "page");
          return btn;
        }));
      }
      prev?.classList.toggle("is__disabled", page <= 1);
      next?.classList.toggle("is__disabled", page >= total);
      if (pagination) pagination.style.display = total > 1 ? "" : "none";
    };

    const renderControls = () => { renderTags(); renderPages(); };
    const paginationShown = () => !!pagination && pagination.style.display !== "none";

    // The tag row drags, throws and fades out at whichever end has more tags past it (dragScroll)
    const row = scroller ? dragScroll(scroller, mask) : null;

    // A tag picked near the faded edge slides to the middle of the row
    const centreTag = (tag) => {
      if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return;
      const s = scroller.getBoundingClientRect();
      const t = tag.getBoundingClientRect();
      const left = scroller.scrollLeft + (t.left - s.left) - (s.width - t.width) / 2;
      scroller.scrollTo({ left, behavior: reducedMotion ? "auto" : "smooth" });
    };

    // The first change takes the cards off the scroll reveals; from then on this animates them
    // The pagination's parts, in order: prev arrow, page numbers, next arrow (each a reveal item in the Designer,
    // so they stagger in on scroll; on a filter or page change they go out with the cards and reveal again)
    const pagerParts = () => [prev, ...(pagesWrap ? pagesWrap.children : []), next].filter(Boolean);

    // Takes elements off the scroll reveals (their trigger and any queued turn), so they can be animated here
    // or handed back to the reveals afresh. One still waiting for its turn stays hidden rather than popping in.
    const dropReveals = (els) => els.forEach(el => {
      const destroy = scrollReveals.get(el);
      if (!destroy) return;
      const waiting = gsap.getProperty(el, "opacity") < 0.01;
      destroy();
      scrollReveals.delete(el);
      if (waiting) gsap.set(el, { autoAlpha: 0 });
    });

    // Back to the top of the section (just under the nav). Returns how long the scroll takes.
    const scrollToTop = (always) => {
      const bar = document.querySelector("[data-nav-status] .nav__bar");
      const gap = (bar ? bar.offsetHeight : 0) + parseFloat(getComputedStyle(root).fontSize) * 2;
      const top = root.getBoundingClientRect().top - gap;
      if (!always && top >= 0) return 0;
      const duration = reducedMotion ? 0 : Math.min(1.4, 0.6 + Math.abs(top) / 2500);
      const target = window.scrollY + top;
      if (lenis && typeof lenis.scrollTo === "function") {
        lenis.scrollTo(target, { duration, easing: gsap.parseEase("expo.inOut"), immediate: reducedMotion, force: true });
      } else {
        window.scrollTo({ top: target, behavior: reducedMotion ? "auto" : "smooth" });
      }
      return duration;
    };

    const finish = () => {
      busy = false;
      if (!queued) return;
      const [f, p, always] = queued;
      queued = null;
      go(f, p, always);
    };

    const go = (nextFilter, nextPage, scrollAlways) => {
      if (nextFilter === filter && nextPage === page) return;
      if (busy) { queued = [nextFilter, nextPage, scrollAlways]; return; }
      busy = true;
      const outgoing = shown.slice();
      dropReveals(outgoing);
      const filterChanged = nextFilter !== filter;
      // Next page: the cards on screen go out left to right. Previous: right to left (like the featured slider)
      const from = !filterChanged && nextPage < page ? "end" : "start";
      filter = nextFilter;
      page = nextPage;
      renderTags();
      // The pagination goes out with the cards and comes back with the new ones (re-counted for a filter,
      // the new page marked for a page change), rising in again as it's scrolled to
      const scrollTime = scrollToTop(scrollAlways);

      if (reducedMotion) {
        renderPages();
        place();
        finish();
        return;
      }

      // Out: the featured slider's motion (0.45s up and away, a reveal's gap between cards). Only the cards
      // on screen take turns; the rest go with the first, so a full page doesn't take a second to clear.
      // (The pagination goes with them.)
      const inView = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < window.innerHeight; };
      const order = from === "end" ? outgoing.slice().reverse() : outgoing;
      const seen = order.filter(inView);
      const unseen = order.filter(el => !seen.includes(el));
      const outTime = 0.45 + Math.max(0, seen.length - 1) * REVEAL_STAGGER;
      gsap.to(seen, { autoAlpha: 0, y: "-1.5em", duration: 0.45, ease: "power2.in", stagger: REVEAL_STAGGER, overwrite: true });
      gsap.to(unseen, { autoAlpha: 0, y: "-1.5em", duration: 0.45, ease: "power2.in", overwrite: true });
      const paginationOut = paginationShown();
      // (their CSS hover/disabled transition is held off meanwhile, or it would ease GSAP's opacity changes)
      if (paginationOut) {
        gsap.set(pagerParts(), { transition: "none" });
        gsap.to(pagerParts(), { autoAlpha: 0, y: "-1.5em", duration: 0.35, ease: "power2.in", stagger: 0.03, overwrite: true });
      }

      // In: once they're gone, the new cards go in the grid, hidden. They're handed back to the scroll reveals
      // once the scroll has (all but) landed, so it's the cards on screen then that stagger in, in turn, and
      // the rest rise in as they're scrolled to, like on first load. (Handing them over mid-scroll would let
      // cards the scroll is about to carry off screen take their turns too.)
      const placeTime = Math.max(outTime + 0.1, scrollTime * 0.6);
      calls.push(gsap.delayedCall(placeTime, () => {
        gsap.set(outgoing, { clearProps: "opacity,visibility,transform" });
        place();
        gsap.set(shown, { autoAlpha: 0 });
        let parts = [];
        if (pagination) {
          dropReveals(pagerParts());
          renderPages();
          parts = paginationShown() ? pagerParts() : [];
          if (parts.length) gsap.set(parts, { autoAlpha: 0, transition: "none" });
          else gsap.set(pagerParts(), { clearProps: "opacity,visibility,transform,transition" });
        }
        calls.push(gsap.delayedCall(Math.max(0, scrollTime * 0.85 - placeTime), () => {
          dropReveals(shown);
          // The reveals take the pagination back too (after the cards, in page order). Its CSS
          // hover/disabled transition stays off until it has risen in, or it would ease GSAP's opacity
          parts.forEach(el => {
            dropReveals([el]);
            el.addEventListener("reveal:play", () => gsap.delayedCall(1.3, () => gsap.set(el, { clearProps: "transition" })), { once: true });
          });
          initScrollReveals(root);
          // Ready for the next change once the first cards have started in
          calls.push(gsap.delayedCall(0.4, finish));
        }));
      }));
    };

    const onClick = (e) => {
      const tag = e.target.closest("[data-resource-filter]");
      if (tag && root.contains(tag)) {
        centreTag(tag);
        go(key(tag, "data-resource-filter"), 1, false);
        return;
      }
      const num = e.target.closest("[data-resource-page]");
      if (num && root.contains(num)) {
        go(filter, parseInt(num.getAttribute("data-resource-page"), 10) || 1, true);
        return;
      }
      if (e.target.closest("[data-resource-prev]") && page > 1) go(filter, page - 1, true);
      else if (e.target.closest("[data-resource-next]") && page < pageCount()) go(filter, page + 1, true);
    };
    const onKey = (e) => {
      if (e.key !== "Enter" && e.key !== " ") return;
      if (!e.target.closest?.("[data-resource-filter], [data-resource-page], [data-resource-prev], [data-resource-next]")) return;
      e.preventDefault();
      onClick(e);
    };

    root.addEventListener("click", onClick);
    root.addEventListener("keydown", onKey);

    place();
    renderControls();
    row?.update();

    resourceLibraries.set(root, () => {
      root.removeEventListener("click", onClick);
      root.removeEventListener("keydown", onKey);
      row?.destroy();
      calls.forEach(c => c.kill());
      gsap.killTweensOf(items);
      gsap.killTweensOf(pagerParts());
    });
  });
}

function destroyResourceLibraries(scope) {
  resourceLibraries.forEach((destroy, root) => {
    if (scope && !scope.contains(root)) return;
    destroy();
    resourceLibraries.delete(root);
  });
}


// -----------------------------------------
// CUSTOM SELECT (Osmo Custom Select, single/multiple)
// -----------------------------------------
// The native <select> [data-select-input] stays the source of truth (values, required, form data);
// the custom list is built from its <option>s by cloning the one [data-select-option] blueprint.
// Changes from the Osmo resource: scoped and destroyable for Barba, and the toggle is forced to
// type="button", since Webflow can't set it and a plain <button> inside a form would submit it.
// Keyboard: Enter/Space opens the list on the chosen (or first) option, Tab and the arrows move through it,
// Enter/Space picks, Escape closes. Tab past either end closes the list and carries on through the form.
function initCustomSelects(scope = document) {
  scope.querySelectorAll('[data-select]').forEach((wrap, wrapIndex) => {
    if (customSelects.has(wrap)) return;

    const select = wrap.querySelector(':scope > [data-select-input]');
    const custom = wrap.querySelector(':scope > .select__custom');
    const toggle = custom?.querySelector('[data-select-toggle]');
    const text = custom?.querySelector('[data-select-text]');
    const list = custom?.querySelector('[data-select-list]');
    const template = list?.querySelector('[data-select-option]');
    if (!select || !toggle || !text || !list || !template) return;

    const ac = new AbortController();
    const { signal } = ac;
    customSelects.set(wrap, () => ac.abort());

    if (toggle.tagName === 'BUTTON') toggle.type = 'button';

    const nativeOptions = [...select.options];
    const multiple = select.multiple;
    const defaultText = text.textContent;
    const uniqueId = `${select.id || select.name || 'select'}-${wrapIndex}`;
    const listId = `${uniqueId}-listbox`;

    toggle.setAttribute('role', 'combobox');
    toggle.setAttribute('aria-haspopup', 'listbox');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', listId);

    list.id = listId;
    list.setAttribute('role', 'listbox');
    if (multiple) list.setAttribute('aria-multiselectable', 'true');
    list.replaceChildren();

    const items = nativeOptions
      .map((option, i) => {
        if (option.disabled) return;

        const item = template.cloneNode(true);
        const itemText = item.querySelector('[data-select-option-text]');

        if (itemText) itemText.textContent = option.text;

        item._option = option;
        item.id = `${uniqueId}-option-${i}`;
        item.setAttribute('role', 'option');
        item.setAttribute('aria-selected', option.selected);

        if (option.hasAttribute('data-select-default')) {
          item.setAttribute('data-select-default', '');
        }

        list.append(item);
        return item;
      })
      .filter(Boolean);

    let active = -1;

    const update = () => {
      const selected = [...select.selectedOptions].filter((option) => !option.hasAttribute('data-select-default'));

      toggle.toggleAttribute('data-default', !selected.length);
      text.textContent = multiple && selected.length > 1 ? `${selected.length} Selected` : selected[0]?.text || defaultText;

      items.forEach((item) => {
        item.setAttribute('aria-selected', item._option.selected);
      });
    };

    // The field's label names the button too (a combobox isn't named by the text inside it)
    const label = select.labels?.[0];
    if (label) {
      if (!label.id) label.id = `${select.id}-label`;
      toggle.setAttribute('aria-labelledby', label.id);
      if (select.required) toggle.setAttribute('aria-required', 'true');
      label.addEventListener('click', (e) => { e.preventDefault(); toggle.focus(); }, { signal });
    }

    const open = () => toggle.setAttribute('aria-expanded', 'true');

    const close = () => {
      toggle.setAttribute('aria-expanded', 'false');
      toggle.removeAttribute('aria-activedescendant');
      items.forEach((item) => item.removeAttribute('data-active'));
      active = -1;
    };

    const setActive = (index) => {
      if (!items.length) return;

      active = (index + items.length) % items.length;
      items.forEach((item, i) => item.toggleAttribute('data-active', i === active));
      toggle.setAttribute('aria-activedescendant', items[active].id);
    };

    const choose = (item) => {
      const option = item._option;

      if (multiple) {
        if (option.hasAttribute('data-select-default')) {
          nativeOptions.forEach((option) => option.selected = false);
          option.selected = true;
        } else {
          option.selected = !option.selected;
          nativeOptions.forEach((option) => {
            if (option.hasAttribute('data-select-default')) option.selected = false;
          });
        }
      } else {
        select.value = option.value;
      }

      update();
      select.dispatchEvent(new Event('change', { bubbles: true }));
      if (!multiple) close();
    };

    items.forEach((item) => {
      item.addEventListener('click', () => choose(item), { signal });
    });

    toggle.addEventListener('click', (e) => {
      if (toggle.getAttribute('aria-expanded') === 'true') return close();
      open();
      // detail is 0 when the click came from Enter/Space: start on an option, so the next press can pick it
      if (e.detail === 0) setActive(Math.max(0, items.findIndex((item) => item._option.selected)));
    }, { signal });

    toggle.addEventListener('keydown', (e) => {
      const isOpen = toggle.getAttribute('aria-expanded') === 'true';
      const direction = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;

      if (direction) {
        e.preventDefault();
        if (!isOpen) open();
        setActive(active < 0 ? (direction > 0 ? 0 : items.length - 1) : active + direction);
      }

      if (e.key === 'Tab' && isOpen) {
        const next = e.shiftKey ? active - 1 : active + 1;
        if (next >= 0 && next < items.length) {
          e.preventDefault();
          setActive(next);
        } else {
          close();
        }
      }

      if ((e.key === 'Enter' || e.key === ' ') && isOpen && active >= 0) {
        e.preventDefault();
        choose(items[active]);
      }

      if (e.key === 'Escape' && isOpen) {
        e.preventDefault();
        close();
      }
    }, { signal });

    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target)) close();
    }, { signal });

    // form.reset() puts the native <select> back after the event, so sync the label a frame later
    select.form?.addEventListener('reset', () => requestAnimationFrame(update), { signal });

    update();
  });
}

function destroyCustomSelects(scope) {
  customSelects.forEach((destroy, wrap) => {
    if (scope && !scope.contains(wrap)) return;
    destroy();
    customSelects.delete(wrap);
  });
}


// -----------------------------------------
// FORM VALIDATION (Osmo Live Form Validation, Basic)
// -----------------------------------------
// [data-form-validate] wraps the Webflow form block; each [data-validate] group holds one field.
// A field is checked on blur, then live as you type; [data-submit] validates everything, focuses the
// first bad field and only then submits through the hidden real submit input (Webflow's handler).
// Groups get .is__error / .is__success / .is__filled. Forms submitted within 5s of load are refused.
// A group's [data-validate-error] text is never shown: it's only read out with the field by screen readers.
// Added to the Osmo resource: required fields must be filled, <select>s and checkboxes count as
// fields (checked on change), and a custom select's button takes focus in place of its hidden <select>.
function initFormValidation(scope = document) {
  scope.querySelectorAll('[data-form-validate]').forEach((formContainer) => {
    if (formValidators.has(formContainer)) return;

    const form = formContainer.querySelector('form');
    const dataSubmit = form?.querySelector('[data-submit]');
    const realSubmitInput = dataSubmit?.querySelector('input[type="submit"]');
    if (!form || !dataSubmit || !realSubmitInput) return;

    const ac = new AbortController();
    const { signal } = ac;
    formValidators.set(formContainer, () => ac.abort());

    const startTime = Date.now();
    const validateFields = form.querySelectorAll('[data-validate]');
    const fieldOf = (group) => group.querySelector('input, textarea, select');
    const isSpam = () => Date.now() - startTime < 5000;

    function isValid(group) {
      const input = fieldOf(group);
      if (!input) return false;
      if (input.type === 'checkbox') return !input.required || input.checked;

      const value = input.value.trim();
      const length = value.length;
      if (input.required && !length) return false;
      if (input.tagName === 'SELECT') return true;
      if (input.type === 'email') return !length || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

      const min = parseInt(input.getAttribute('min')) || 0;
      const max = parseInt(input.getAttribute('max')) || Infinity;
      if (input.hasAttribute('min') && length < min) return false;
      if (input.hasAttribute('max') && length > max) return false;
      return true;
    }

    // The red border, and the same state for screen readers (on the custom select's button, if it has one)
    function setError(group, on) {
      const input = fieldOf(group);
      const control = group.querySelector('[data-select-toggle]') || input;
      const message = group.querySelector('[data-validate-error]');
      group.classList.toggle('is__error', on);
      if (message && !message.id) message.id = `${input.id || input.name}-error`;
      if (on) {
        control.setAttribute('aria-invalid', 'true');
        if (message) control.setAttribute('aria-describedby', message.id);
      } else {
        control.removeAttribute('aria-invalid');
        if (message) control.removeAttribute('aria-describedby');
      }
    }

    function updateFieldStatus(group) {
      const input = fieldOf(group);
      if (!input) return;

      const filled = input.type === 'checkbox' ? input.checked : !!input.value.trim();
      group.classList.toggle('is__filled', filled);

      const valid = isValid(group);
      group.classList.toggle('is__success', valid);
      setError(group, !valid && !!input.__validationStarted);
    }

    function validateAndStartLiveValidationForAll() {
      let firstInvalidField = null;

      validateFields.forEach((group) => {
        const input = fieldOf(group);
        if (!input) return;

        input.__validationStarted = true;
        updateFieldStatus(group);
        if (!isValid(group) && !firstInvalidField) firstInvalidField = input;
      });

      if (firstInvalidField) {
        const customToggle = firstInvalidField.closest('[data-select]')?.querySelector('[data-select-toggle]');
        (customToggle || firstInvalidField).focus();
      }

      return !firstInvalidField;
    }

    validateFields.forEach((group) => {
      const input = fieldOf(group);
      if (!input) return;

      input.__validationStarted = false;

      // A choice is complete as soon as it's made
      if (input.type === 'checkbox' || input.tagName === 'SELECT') {
        input.addEventListener('change', () => {
          input.__validationStarted = true;
          updateFieldStatus(group);
        }, { signal });
        return;
      }

      input.addEventListener('input', () => {
        if (!input.__validationStarted && input.value.trim() && isValid(group)) input.__validationStarted = true;
        if (input.__validationStarted) updateFieldStatus(group);
      }, { signal });

      input.addEventListener('blur', () => {
        input.__validationStarted = true;
        updateFieldStatus(group);
      }, { signal });
    });

    // Webflow's bot check (Turnstile) keeps the real submit disabled until it has a token, and fetches a
    // new one after each send (data-wf-turnstile-reset on the form). Sending again straight after a
    // success waits for that token, so the post isn't refused. One send at a time: clicks while one is
    // waiting or posting are ignored.
    let queued = false;
    const whenReady = (go, waited = 0) => {
      if (!realSubmitInput?.disabled || waited >= 10000) return go();
      setTimeout(() => whenReady(go, waited + 100), 100);
    };
    const submit = () => {
      if (queued || form.querySelector('[data-btn-status="sending"]')) return;
      if (!validateAndStartLiveValidationForAll()) return;
      if (isSpam()) {
        alert('Form submitted too quickly. Please try again.');
        return;
      }
      queued = true;
      whenReady(() => {
        queued = false;
        if (form.isConnected) form.requestSubmit(realSubmitInput);
      });
    };

    // A cleared form (e.g. after a success modal) starts fresh: no error/success states
    form.addEventListener('reset', () => {
      validateFields.forEach((group) => {
        group.classList.remove('is__success', 'is__filled');
        const input = fieldOf(group);
        if (!input) return;
        input.__validationStarted = false;
        setError(group, false);
      });
    }, { signal });

    dataSubmit.addEventListener('click', (e) => {
      e.preventDefault(); // the arrow Button is a "#" link
      submit();
    }, { signal });

    form.addEventListener('keydown', (e) => {
      // Enter in a textarea is a new line; on a custom select it opens/picks an option
      if (e.key !== 'Enter' || e.target.tagName === 'TEXTAREA' || e.target.closest('[data-select]')) return;
      e.preventDefault();
      submit();
    }, { signal });
  });
}

function destroyFormValidation(scope) {
  formValidators.forEach((destroy, formContainer) => {
    if (scope && !scope.contains(formContainer)) return;
    destroy();
    formValidators.delete(formContainer);
  });
}


// -----------------------------------------
// FORM SENDING STATE
// -----------------------------------------
// While a form posts, its arrow Button ([data-arrow-btn]) reads "Sending" and the arrow is swapped
// for a spinning loader. Optional: data-sending-text="…" on the button sets other text.
// Listens for "submit" in the capture phase, so it only runs once validation has passed (invalid
// forms never fire submit) and before Webflow's own handler. It's done when Webflow shows its
// success/fail block or hides the form, or after 20s; the button then goes back to normal.
// The look (open button, spinner, spin) is in the forms embed CSS under [data-btn-status="sending"].
function initFormSendingState() {
  if (formSendingStateBound) return;
  formSendingStateBound = true;

  document.addEventListener("submit", (e) => {
    const form = e.target;
    if (!form?.querySelector) return;
    addPageUrl(form);
    prepareFormSuccess(form);
    const testing = isFormTest(form);
    if (testing) {
      e.preventDefault();
      e.stopImmediatePropagation(); // Webflow's handler never sees it, so nothing is posted
    }
    // Webflow reads the token while this submit is handled, so renew it just after (a test doesn't use it)
    if (form.__renewTurnstile && !testing) setTimeout(form.__renewTurnstile, 0);
    const btn = form.querySelector("[data-arrow-btn]");
    if (btn && btn.getAttribute("data-btn-status") !== "sending") watchFormSending(form, btn);
    if (testing) fakeFormResult(form);
  }, true);
}

// FORM_TEST_MODE (top of the file)
function isFormTest(form) {
  return FORM_TEST_MODE && location.hostname.endsWith(".webflow.io") && !!form.closest(".w-form");
}

// Shows what Webflow would after a send: the success block (form hidden) or the error block (form kept)
function fakeFormResult(form) {
  const fail = new URLSearchParams(location.search).has("form-error");
  console.info("Form test mode: nothing was sent.");
  clearTimeout(form.__testTimer);
  form.__testTimer = setTimeout(() => {
    const block = form.closest(".w-form");
    const done = block?.querySelector(".w-form-done");
    const error = block?.querySelector(".w-form-fail");
    if (error) error.style.display = fail ? "block" : "none";
    if (done) done.style.display = fail ? "none" : "block";
    form.style.display = fail ? "" : "none";
  }, 1000);
}

// Sends the page the form was submitted from as a "Page URL" field, so it's in the submission and the
// notification email. Set on submit, as page changes don't reload. Leaves out any ?query or #hash.
function addPageUrl(form) {
  if (!form.closest(".w-form")) return;
  let field = form.querySelector('input[name="Page-URL"]');
  if (!field) {
    field = document.createElement("input");
    field.type = "hidden";
    field.name = "Page-URL";
    field.setAttribute("data-name", "Page URL");
    form.append(field);
  }
  field.value = location.origin + location.pathname;
}

// FORM SUCCESS
// Runs on submit, before Webflow shows its success block (.w-form-done).
// - [data-form-insert="field-id"] gets that field's value (matched by id or name), e.g. the first
//   name. Left as its default text ("there") if the field is empty.
// - data-form-success-modal="name" on the form block (.w-form): on success the form stays, is cleared,
//   and the [data-modal-name="name"] modal opens instead of Webflow's success block. Without it,
//   Webflow's default (form hidden, success block shown) is kept.
function prepareFormSuccess(form) {
  const block = form.closest(".w-form");
  const done = block?.querySelector(".w-form-done");
  const modalName = block?.getAttribute("data-form-success-modal");
  const modal = modalName && document.querySelector(`[data-modal-name="${modalName}"]`);

  (modal || done)?.querySelectorAll("[data-form-insert]").forEach((el) => {
    const field = form.elements.namedItem(el.getAttribute("data-form-insert"));
    const value = field?.value?.trim();
    if (el.dataset.formInsertDefault === undefined) el.dataset.formInsertDefault = el.textContent;
    el.textContent = value || el.dataset.formInsertDefault;
  });

  if (!modal || !done) return;

  // Undo Webflow's swap the moment it happens, then clear the form and open the modal
  form.__successObserver?.disconnect();
  const observer = new MutationObserver(() => {
    if (getComputedStyle(done).display === "none") return;
    observer.disconnect();
    done.style.display = "none";
    form.style.display = "";
    form.__sent = true; // watchFormSending: the send is finished though no block is showing
    // reset() would also blank the Turnstile token field, which may already hold the next token
    const tokens = [...form.querySelectorAll(`[name="${TURNSTILE_FIELD}"]`)].map((input) => [input, input.value]);
    form.reset();
    tokens.forEach(([input, value]) => { input.value = value; });
    openModal(modalName);
  });
  form.__successObserver = observer;
  observer.observe(done, { attributes: true, attributeFilter: ["style"] });
  setTimeout(() => observer.disconnect(), 20000);
}

function watchFormSending(form, btn) {
  const label = btn.querySelector(".btn__span");
  const icon = btn.querySelector(".btn__icon__svg");
  const root = form.closest(".w-form") || form.parentElement;
  const originalText = label?.textContent;
  const started = performance.now();
  form.__sent = false;

  if (icon && !icon.querySelector(".btn__spinner")) icon.insertAdjacentHTML("beforeend", SPINNER_SVG);
  if (label) label.textContent = btn.getAttribute("data-sending-text") || "Sending";
  btn.setAttribute("data-btn-status", "sending");
  btn.setAttribute("aria-disabled", "true");

  const visible = (el) => !!el && getComputedStyle(el).display !== "none";

  const finish = () => {
    if (label) label.textContent = originalText;
    btn.removeAttribute("data-btn-status");
    btn.removeAttribute("aria-disabled");
  };

  const check = () => {
    if (!btn.isConnected) return; // page changed mid-send
    const done = visible(root?.querySelector(".w-form-done")) || visible(root?.querySelector(".w-form-fail"));
    if (done || form.__sent || !visible(form) || performance.now() - started > 20000) return finish();
    setTimeout(check, 150);
  };
  setTimeout(check, 150);
}


// -----------------------------------------
// MULTI-LINE UNDERLINE
// -----------------------------------------
// For headings that can wrap (resource card titles). Put data-underline-lines on the heading: its
// text is wrapped in an inline <span data-underline-lines-text>, and the custom embed CSS draws
// the underline as that span's background. An inline background runs through the lines in order,
// so on hover it draws along line 1, then carries on along line 2, and each line's underline is
// only as wide as the text on that line. Hover comes from the card ([data-hover]) or the heading.
function initUnderlineLines(scope = document) {
  scope.querySelectorAll("[data-underline-lines]").forEach((el) => {
    if (el.querySelector(":scope > [data-underline-lines-text]")) return;
    const span = document.createElement("span");
    span.setAttribute("data-underline-lines-text", "");
    span.append(...el.childNodes);
    el.append(span);
  });
}


// -----------------------------------------
// HOVER FADE STAGGER
// -----------------------------------------
// In a [data-hover-fade] group (the footer nav), hovering one link fades the others to 50% (the
// fade itself is CSS, in the custom embed). This staggers it: each link's transition-delay is set
// from its distance to the hovered link, so the nearest links change first and the furthest last,
// a ripple outwards. Leaving the group ripples back out from the link that was last hovered.
// Delegated on document, so it also works for groups that arrive with a Barba page swap.
const HOVER_FADE_MAX_DELAY = 0.3; // seconds, for the furthest link

function initHoverFade() {
  if (hoverFadeBound) return;
  hoverFadeBound = true;
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

  const stagger = (group, from) => {
    const links = [...group.querySelectorAll("a")];
    const r = from.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dists = links.map((link) => {
      const b = link.getBoundingClientRect();
      return Math.hypot(b.left + b.width / 2 - cx, b.top + b.height / 2 - cy);
    });
    const max = Math.max(...dists) || 1;
    links.forEach((link, i) => {
      // Square root spreads the near links out (columns are far apart, rows are close together)
      link.style.transitionDelay = link === from ? "0s" : `${(Math.sqrt(dists[i] / max) * HOVER_FADE_MAX_DELAY).toFixed(3)}s`;
    });
  };

  // mouseover, not pointerover: Barba prefetches on mouseover, and this listener runs after its one
  document.addEventListener("mouseover", (e) => {
    const link = e.target.closest?.("[data-hover-fade] a");
    if (!link || link.contains(e.relatedTarget)) return;
    stagger(link.closest("[data-hover-fade]"), link);
  });

  document.addEventListener("pointerout", (e) => {
    const link = e.target.closest?.("[data-hover-fade] a");
    if (!link || link.contains(e.relatedTarget)) return;
    const group = link.closest("[data-hover-fade]");
    // Moving to another link in the group is handled by pointerover; only ripple back on leaving
    if (e.relatedTarget?.closest?.("[data-hover-fade] a") && group.contains(e.relatedTarget)) return;
    stagger(group, link);
  });
}


// -----------------------------------------
// WEBFLOW SPA FORMS + TURNSTILE RESET
// -----------------------------------------
// Webflow's form JS and Cloudflare Turnstile only initialise on a full page load. After a Barba
// swap the new page's submit stays locked (w-form-loading / disabled), no AJAX handler is bound
// (submit falls through to a native GET) and the Turnstile token is stale or missing. So after
// every transition, re-initialise Webflow's forms and re-render Turnstile (same fix as Whitehall,
// Ross Anderson's approach). Turnstile needs enabling in Site Settings -> Apps & Integrations ->
// Form integrations; its runtime only loads on pages with a Webflow form.
function initWebflowForms(container) {
  claimTurnstileForms(container); // before Webflow re-binds them, so it leaves the bot check to us
  requestAnimationFrame(() => {
    resetWebflowForms();
    setupTurnstile(container);
    // resetWebflowForms re-enables every submit: one still waiting for its first token stays locked
    document.querySelectorAll(".w-form form").forEach(form => form.__turnstile && !form.__turnstile.ready && form.__turnstile.lock(true));
  });
}

function resetWebflowForms() {
  const w = window.Webflow;
  if (!w) return;
  w.destroy();
  w.ready();
  if (w.require) {
    const forms = w.require("forms");
    if (forms && forms.preview) forms.preview();
  }
  document.querySelectorAll(".w-form").forEach((wrapper) => {
    wrapper.classList.remove("w-form-loading");
    wrapper.querySelectorAll('[type="submit"]').forEach((btn) => {
      btn.classList.remove("w-form-loading");
      btn.removeAttribute("disabled");
    });
  });
}

// Webflow's bot check (Cloudflare Turnstile) on the forms. Each widget runs a Cloudflare challenge (network,
// CPU, and the "%c%d NaN" lines it prints to the console from its own frame), so there's one per form, made
// once. It starts when the form is within 200px of the screen (the event one: its modal opening) and the page
// has been still for TURNSTILE_REST: starting mid-scroll dropped frames on phones. Never on focus: the browser
// closes its autofill list when a form's fields change, so the token field (TURNSTILE_FIELD, which Webflow
// posts) is in the form from the start and Cloudflare's widget sits after the form, not in it. If a field is
// focused before the check has started, it starts once something is entered.
// The forms outside the page (the footer's email form, the event registration modal) keep theirs across
// page changes. Webflow's own widget is turned off (data-wf-no-turnstile, set before Webflow binds the
// forms) because it can't be renewed after a send: ours is, after each one (__renewTurnstile, from the
// submit listener). A token is single use, so the form's real submit stays disabled until one arrives and
// a second send waits for it (initFormValidation) rather than posting the spent token.
function initTurnstile() {
  // Webflow appends Cloudflare's api.js on every forms init (three times on load, twice more on every
  // page change), and each copy loads and runs again: only the first is let through
  const head = document.head;
  const append = head.appendChild;
  head.appendChild = function (node) {
    if (node?.tagName === "SCRIPT" && /turnstile\/v0\/api\.js/.test(node.src || "")
      && head.querySelector('script[src*="turnstile/v0/api.js"]')) return node;
    return append.call(this, node);
  };
  claimTurnstileForms(document);
  setupTurnstile(document);
}

function claimTurnstileForms(scope) {
  scope.querySelectorAll("form[data-turnstile-sitekey]").forEach(form => form.setAttribute("data-wf-no-turnstile", ""));
}

// A page's forms go with it: their widgets are removed from Turnstile too, or it keeps working on them
// ("Cannot find Widget" warnings, and a challenge left running)
function removeTurnstile(container) {
  container.querySelectorAll(".w-form form").forEach((form) => {
    form.__turnstile?.stop();
    const id = form.__turnstile?.id;
    if (id !== null && id !== undefined && window.turnstile) {
      try { window.turnstile.remove(id); } catch {}
    }
  });
}

function whenTurnstile(fn, waited = 0) {
  if (window.turnstile) return fn();
  if (waited >= 20000) return;
  setTimeout(() => whenTurnstile(fn, waited + 200), 200);
}

function setupTurnstile(scope) {
  scope.querySelectorAll(".w-form form[data-turnstile-sitekey]").forEach((form) => {
    if (form.__turnstile) return; // already has one (a form outside the page)
    const sitekey = form.getAttribute("data-turnstile-sitekey");
    const lock = (locked) => form.querySelectorAll('[type="submit"]').forEach((btn) => { btn.disabled = locked; });
    const state = form.__turnstile = { id: null, ready: false, lock, stop: () => stop() };
    lock(true);
    const token = document.createElement("input");
    token.type = "hidden";
    token.name = TURNSTILE_FIELD;
    form.appendChild(token);

    let started = false;
    let near = false;
    let timer;
    const render = () => {
      if (started) return;
      started = true;
      stop();
      whenTurnstile(() => {
        if (!form.isConnected) return;
        const box = document.createElement("div");
        form.after(box);
        state.id = window.turnstile.render(box, {
          sitekey,
          "response-field": false, // ours, above
          callback: (value) => { token.value = value; state.ready = true; lock(false); },
          "expired-callback": () => { token.value = ""; state.ready = false; lock(true); window.turnstile.reset(state.id); },
          "error-callback": () => { state.ready = true; lock(false); }, // don't trap the form; the send reports its own failure
        });
      });
    };
    const settle = () => {
      clearTimeout(timer);
      if (near) timer = setTimeout(() => { if (!form.contains(document.activeElement)) render(); }, TURNSTILE_REST);
    };
    const observer = new IntersectionObserver(([entry]) => { near = entry.isIntersecting; settle(); }, { rootMargin: "200px" });
    const USED = ["input", "change"];
    const stop = () => {
      clearTimeout(timer);
      observer.disconnect();
      window.removeEventListener("scroll", settle);
      USED.forEach(type => form.removeEventListener(type, render));
    };
    observer.observe(form);
    window.addEventListener("scroll", settle, { passive: true });
    USED.forEach(type => form.addEventListener(type, render));
    form.__renewTurnstile = () => {
      if (state.id === null) return;
      token.value = "";
      state.ready = false;
      lock(true);
      window.turnstile.reset(state.id);
    };
  });
}


// -----------------------------------------
// FLIP CARDS
// -----------------------------------------
// A [data-flip-card] swaps between the front (logo) and the back (description). Each card has one paused
// GSAP timeline (flipTimeline): its [data-flip-card-bg] layer fades in (the member cards' blue), the front
// fades and shrinks a touch, the back shows and its lines rise behind masks (SplitText), and the toggle's +
// turns into an x on a darker circle. Opening plays it, closing reverses it a little faster, from wherever
// it is, so a quick out-and-in just turns it round (no jumps). data-flip-card-status="active" /
// "not-active" still marks the open card (the marquee slows for it). The closed look is the Style panel's
// (members__card__bg at opacity 0, members__card__description hidden). With a mouse the card opens on hover; on
// touch, or with the keyboard, its [data-flip-card-toggle] button opens and closes it. Opening one card
// closes the others. Delegated, so cloned marquee cards work too.
const flipTimelines = new WeakMap(); // [data-flip-card] -> its open/close timeline

function buildFlipTimeline(card, split) {
  const bg = card.querySelector("[data-flip-card-bg]");
  const front = card.querySelector("[data-flip-card-front]");
  const back = card.querySelector("[data-flip-card-back]");
  const toggle = card.querySelector("[data-flip-card-toggle]");
  const icon = toggle?.querySelector("svg");
  const parts = [bg, front, back, toggle, icon].filter(Boolean);
  // Start from the Style panel's closed look (a marquee clone may have copied an open card's inline styles)
  gsap.set(parts, { clearProps: "opacity,visibility,transform,scale,rotate,backgroundColor,color" });
  // The open toggle takes the back's text colour (navy on member cards, dark olive on partner cards)
  const dark = (back && getComputedStyle(back).color) || getComputedStyle(document.documentElement).getPropertyValue("--brand--uwr-blue-dark").trim() || "#0d263c";
  const [dr, dg, db] = gsap.utils.splitColor(dark);
  const tl = gsap.timeline({ paused: true, defaults: { ease: "power2.out" } });
  if (bg) tl.to(bg, { opacity: 1, duration: 0.5, ease: "power1.inOut" }, 0);
  if (front) tl.to(front, { opacity: 0, scale: 0.9, duration: 0.5 }, 0);
  if (back) tl.to(back, { autoAlpha: 1, duration: 0.3 }, 0.05);
  // The open circle is 20% of that colour. Over a bg layer, mix it into the layer's colour so the circle goes
  // straight from its own colour to the darker one (see-through would show grey while the layer fades in)
  let toggleBg = `rgba(${dr}, ${dg}, ${db}, 0.2)`;
  if (bg) {
    const [r, g, b] = gsap.utils.splitColor(getComputedStyle(bg).backgroundColor);
    const mix = (c, n) => Math.round(c * 0.8 + n * 0.2);
    toggleBg = `rgb(${mix(r, dr)}, ${mix(g, dg)}, ${mix(b, db)})`;
  }
  if (toggle) tl.to(toggle, { backgroundColor: toggleBg, color: dark, duration: 0.5, ease: "power1.inOut" }, 0);
  if (icon) tl.to(icon, { rotation: 45, duration: 0.6, ease: "expo.out" }, 0);
  if (split) tl.fromTo(split.lines, { yPercent: 110 }, { yPercent: 0, duration: 0.9, stagger: 0.06, ease: "expo.out" }, 0.1);
  return tl;
}

function flipTimeline(card) {
  let tl = flipTimelines.get(card);
  if (tl) return tl;
  const back = card.querySelector("[data-flip-card-back]");
  let split = null;
  if (back && !reducedMotion && typeof SplitText !== "undefined") {
    // A marquee clone copies an already split original: flatten it back to its text first
    if (back.querySelector(".flip__line")) back.textContent = back.textContent;
    split = createSplit(back, {
      type: "lines",
      mask: "lines",
      linesClass: "flip__line",
      autoSplit: true,
      onSplit(self) {
        self.masks.forEach(m => m.className = "flip__line__mask"); // SplitText would name them flip__line-mask
        gsap.set(self.masks, { paddingBottom: "0.15em", marginBottom: "-0.15em" }); // descender room
        // Re-split (a resize): rebuild the timeline on the new lines, at the same point and direction
        const old = flipTimelines.get(card);
        if (!old) return;
        const progress = old.progress();
        const reversed = old.reversed();
        old.kill();
        const tl = buildFlipTimeline(card, self).progress(progress);
        flipTimelines.set(card, tl);
        if (progress > 0 && progress < 1) reversed ? tl.reverse() : tl.play();
      }
    });
  }
  tl = buildFlipTimeline(card, split);
  flipTimelines.set(card, tl);
  return tl;
}

// Build every flip card's timeline (and its SplitText split) ahead of time, one card per idle moment, so the
// first hover costs nothing. Cards made later (marquee clones after a resize) still build on first hover.
function prebuildFlipCards(scope) {
  const cards = [...scope.querySelectorAll("[data-flip-card]")];
  const next = () => {
    const card = cards.shift();
    if (!card) return;
    if (card.isConnected) flipTimeline(card);
    whenQuiet(next, { timeout: 2000 });
  };
  whenQuiet(next, { timeout: 2000 });
}

// True while Lenis is moving the page (a wheel/trackpad scroll or a scrollTo), used to hold hover effects
const pageScrolling = () => !!lenis?.isScrolling;

function setFlipCard(card, open) {
  card.setAttribute("data-flip-card-status", open ? "active" : "not-active");
  const toggle = card.querySelector("[data-flip-card-toggle]");
  toggle?.setAttribute("aria-expanded", open ? "true" : "false");
  toggle?.setAttribute("aria-label", open ? "Hide details" : "Show details");
  const tl = flipTimeline(card);
  if (reducedMotion) { tl.progress(open ? 1 : 0); return; }
  if (open) tl.timeScale(1).play();
  else tl.timeScale(1.6).reverse();
}

function closeFlipCards(except) {
  document.querySelectorAll('[data-flip-card-status="active"]').forEach(card => card !== except && setFlipCard(card, false));
}

function initFlipCards() {
  if (flipCardsInitialized) return;
  flipCardsInitialized = true;

  // Mouse: open on hover (not mid-drag), close on leave. A card the pointer lands on while the page is still
  // gliding to a stop isn't flipped yet (cards passing under a resting pointer would flip one after another),
  // but it's remembered and opens once the scroll settles, if the pointer is still on it
  let pendingCard = null;
  const openWhenSettled = () => {
    if (!pendingCard) return;
    if (pageScrolling()) return void gsap.delayedCall(0.1, openWhenSettled);
    const card = pendingCard;
    pendingCard = null;
    if (card.isConnected && card.matches(":hover")) { closeFlipCards(card); setFlipCard(card, true); }
  };
  const onOver = (e) => {
    if (e.pointerType !== "mouse" || !canHover.matches) return;
    const card = e.target.closest("[data-flip-card]");
    if (!card || card.contains(e.relatedTarget)) return;
    if (card.closest('[data-marquee-status="dragging"], [data-marquee-status="pressed"], [data-marquee-status="thrown"]')) return;
    if (pageScrolling()) {
      if (!pendingCard) gsap.delayedCall(0.1, openWhenSettled);
      pendingCard = card;
      return;
    }
    closeFlipCards(card);
    setFlipCard(card, true);
  };
  const onOut = (e) => {
    if (e.pointerType !== "mouse" || !canHover.matches) return;
    const card = e.target.closest("[data-flip-card]");
    if (!card || card.contains(e.relatedTarget)) return;
    if (pendingCard === card) pendingCard = null;
    setFlipCard(card, false);
  };

  // Touch tap or keyboard: the toggle button. A mouse click on it does nothing (hover already opened it).
  const onToggle = (e) => {
    const toggle = e.target.closest("[data-flip-card-toggle]");
    if (!toggle) return;
    if (e.type === "keydown" && e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    if (e.type === "click" && e.pointerType === "mouse" && canHover.matches) return;
    const card = toggle.closest("[data-flip-card]");
    if (!card) return;
    const open = card.getAttribute("data-flip-card-status") !== "active";
    closeFlipCards(card);
    setFlipCard(card, open);
  };

  document.addEventListener("pointerover", onOver);
  document.addEventListener("pointerout", onOut);
  document.addEventListener("click", onToggle);
  document.addEventListener("keydown", onToggle);
}

// -----------------------------------------
// HOVER CARDS
// -----------------------------------------
// A [data-hover-card] (the Principle Cards) swaps its title for its description, the way the member flip
// cards do: the [data-hover-card-title] lines rise out of their masks, the [data-hover-card-back] fades in
// (its colours are styled in the Designer, hidden by default), the [data-hover-card-icon] takes the back's
// text colour, and the [data-hover-card-text] lines rise in. Leaving plays it back. With a mouse it opens
// on hover; on touch a tap toggles it (opening one closes the others, tapping elsewhere closes it); with the
// keyboard it opens while it has focus. data-hover-card-status="active" | "not-active" marks the state.
// Delegated, so it runs once and works after Barba swaps the page.

function hoverCardSplit(el, card, isTitle) {
  if (!el || typeof SplitText === "undefined") return null;
  keepBlankLines(el);
  return createSplit(el, {
    type: "lines",
    mask: "lines",
    autoSplit: true,
    onSplit(self) {
      gsap.set(self.masks, { paddingBottom: "0.15em", marginBottom: "-0.15em" }); // descender room
      applyLineGaps(el, self);
      // A re-split (resize) starts the lines fresh: put them back where the card's state has them
      const open = card.getAttribute("data-hover-card-status") === "active";
      gsap.set(self.lines, { yPercent: isTitle ? (open ? -110 : 0) : (open ? 0 : 110) });
    }
  });
}

function getHoverCardParts(card) {
  let parts = hoverCardParts.get(card);
  if (parts) return parts;
  const icon = card.querySelector("[data-hover-card-icon]");
  const titleEl = card.querySelector("[data-hover-card-title]");
  parts = {
    back: card.querySelector("[data-hover-card-back]"),
    icon,
    iconColor: icon ? getComputedStyle(icon).color : null,
    titleEl,
    titleColor: titleEl ? getComputedStyle(titleEl).color : null,
    title: hoverCardSplit(card.querySelector("[data-hover-card-title]"), card, true),
    text: hoverCardSplit(card.querySelector("[data-hover-card-text]"), card, false)
  };
  hoverCardParts.set(card, parts);
  return parts;
}

// Principle icons – the sparkle and the signal are built from bands about 7.4 units wide (quarter arcs),
// so they're drawn like a line (the others move instead, hoverIconAnims): every
// band gets a mask, a stroke along its centre line (in the viewBox's units) that DrawSVG draws on to
// uncover the real shape as it goes. Picked by the SVG's data-hover-card-svg name.
//   lines: [path index, centre line, start (s), mask width (default: the icon's)]
// Hover: the lines draw away (the tail chasing the head, like the marker they were drawn with) and draw
// back in. On scroll they draw in as the card reveals.
const ICON_ARC = (cx, cy, r, a0, a1) => { // a quarter arc of radius r round cx,cy, angles in degrees (y down)
  const pt = (a) => `${(cx + r * Math.cos(a * Math.PI / 180)).toFixed(2)} ${(cy + r * Math.sin(a * Math.PI / 180)).toFixed(2)}`;
  return `M${pt(a0)} A${r} ${r} 0 0 ${a1 > a0 ? 1 : 0} ${pt(a1)}`;
};
const principleIconDraws = {
  // Four corner arcs, round the icon one after another
  sparkle: { width: 9, lines: [
    [2, ICON_ARC(0, 0, 25.07, 90, 0), 0],
    [1, ICON_ARC(64.77, 0, 25.07, 180, 90), 0.1],
    [3, ICON_ARC(64.77, 64.89, 25.07, 270, 180), 0.2],
    [0, ICON_ARC(0, 64.89, 25.07, 0, -90), 0.3]
  ] },
  // The arcs pulse out from the corner, innermost first
  signal: { width: 9, lines: [
    [0, ICON_ARC(0, 56.44, 25.07, -90, 0), 0],
    [1, ICON_ARC(0, 56.44, 38.9, -90, 0), 0.1],
    [2, ICON_ARC(0, 56.44, 52.73, -90, 0), 0.2]
  ] }
};
const PRINCIPLE_LINE_DRAW = 0.9;

// The other icons move instead of drawing: pieces slide, blink or drop out of view (the SVG clips them) and
// come back in on the draw ease. "out" and "in" return a tween or timeline over the SVG's paths, in the
// viewBox's units.
const HOVER_ICON_OUT = { duration: 0.35, ease: "power3.in" };
// immediateRender off: an "in" is built before its "out" plays, so it mustn't jump to its start pose early
const HOVER_ICON_IN = { duration: 0.9, ease: "draw", immediateRender: false };
function svgCentre(svg) {
  const vb = svg.viewBox.baseVal;
  return { x: vb.x + vb.width / 2, y: vb.y + vb.height / 2 };
}
// -1 / 0 / 1 on each axis: which side of the icon's centre a path sits on (to send it out that way)
function svgSide(path, svg) {
  const b = path.getBBox(), c = svgCentre(svg);
  const side = (d) => (Math.abs(d) < 1 ? 0 : Math.sign(d));
  return { x: side(b.x + b.width / 2 - c.x), y: side(b.y + b.height / 2 - c.y) };
}
const hoverIconAnims = {
  // The arrows slide off to the right and come back in from the left. The lower arrow (path 0, further
  // right) always leads, so the upper one trails behind it and they never cross.
  arrows: {
    out: (p) => gsap.to(p, { ...HOVER_ICON_OUT, x: 90, stagger: 0.06 }),
    in: (p) => gsap.fromTo(p, { x: -90 }, { ...HOVER_ICON_IN, x: 0, stagger: 0.06 })
  },
  // The eye blinks shut, opens, and the pupil pops back
  eye: {
    out: (p) => gsap.to(p, { duration: 0.25, ease: "power2.in", scaleY: 0, svgOrigin: "43 26" }),
    in: (p) => gsap.timeline()
      .fromTo(p[0], { scaleY: 0, svgOrigin: "43 26" }, { ...HOVER_ICON_IN, scaleY: 1 })
      .fromTo(p[1], { scale: 0, svgOrigin: "43 26" }, { duration: 0.6, ease: "back.out(2)", scale: 1, immediateRender: false }, 0.1)
  },
  // Each pair of arcs slides out to its own corner and back
  waves: {
    out: (p, svg) => gsap.to(p, { ...HOVER_ICON_OUT, x: i => svgSide(p[i], svg).x * 44, y: i => svgSide(p[i], svg).y * 44, stagger: 0.04 }),
    in: (p, svg) => gsap.fromTo(p, { x: i => svgSide(p[i], svg).x * 44, y: i => svgSide(p[i], svg).y * 44 }, { ...HOVER_ICON_IN, x: 0, y: 0, stagger: 0.06 })
  },
  // The person drops out of view and rises back up
  person: {
    out: (p) => gsap.to([...p].reverse(), { ...HOVER_ICON_OUT, y: 70, stagger: 0.05 }),
    in: (p) => gsap.fromTo(p, { y: 70 }, { ...HOVER_ICON_IN, y: 0, stagger: 0.08 })
  }
};
const principleIcons = new WeakMap(); // svg -> [{ stroke, at }]

// Masks the SVG's paths (once) and returns its lines, or null when it has no draw
function principleIconLines(svg) {
  if (principleIcons.has(svg)) return principleIcons.get(svg);
  const spec = principleIconDraws[svg.getAttribute("data-hover-card-svg")];
  const paths = [...svg.querySelectorAll(":scope > path")];
  if (!spec || typeof DrawSVGPlugin === "undefined" || !paths.length) return null;
  const NS = "http://www.w3.org/2000/svg";
  const defs = svg.querySelector(":scope > defs") || svg.insertBefore(document.createElementNS(NS, "defs"), svg.firstChild);
  const masks = new Map();
  const lines = spec.lines.map(([index, d, at, width]) => {
    const path = paths[index];
    let mask = masks.get(path);
    if (!mask) {
      mask = defs.appendChild(document.createElementNS(NS, "mask"));
      mask.id = `principle-icon-${++logoDrawCount}`;
      mask.setAttribute("maskUnits", "userSpaceOnUse");
      path.setAttribute("mask", `url(#${mask.id})`);
      masks.set(path, mask);
    }
    const stroke = mask.appendChild(document.createElementNS(NS, "path"));
    Object.entries({ d, fill: "none", stroke: "#fff", "stroke-width": width || spec.width }).forEach(([k, v]) => stroke.setAttribute(k, v));
    return { stroke, at };
  });
  principleIcons.set(svg, lines);
  return lines;
}

const principleIconSvg = (icon) => [...icon.querySelectorAll("[data-hover-card-svg]")].find(el => el.getClientRects().length);

function principleIconIn(lines) {
  const tl = gsap.timeline();
  lines.forEach(({ stroke, at }) => tl.fromTo(stroke, { drawSVG: "0% 0%" }, { drawSVG: "0% 100%", duration: PRINCIPLE_LINE_DRAW, ease: "draw", immediateRender: false }, at));
  return tl;
}
function principleIconOut(lines) {
  const tl = gsap.timeline();
  lines.forEach(({ stroke, at }) => tl.to(stroke, { drawSVG: "100% 100%", duration: 0.45, ease: "power3.in" }, at * 0.3));
  return tl;
}

// Plays the card's icon out and back in when the card opens (its colour is tweened separately, with the
// card's background). On its own timeline, not the card's, so leaving the card mid-way doesn't cut it off:
// it always finishes, and a card re-entered while it's still playing just lets it carry on. Closing the
// card only changes the colour. Does nothing when the icon has no named SVG.
const hoverIconTimelines = new WeakMap(); // svg -> its out-and-in
function playHoverIcon(icon) {
  const svg = principleIconSvg(icon);
  if (!svg || hoverIconTimelines.get(svg)?.isActive()) return;
  const lines = principleIconLines(svg);
  const anim = !lines && hoverIconAnims[svg.getAttribute("data-hover-card-svg")];
  if (!lines && !anim) return;
  const tl = gsap.timeline();
  if (anim) {
    const paths = svg.querySelectorAll("path");
    gsap.killTweensOf(paths);
    const out = anim.out(paths, svg);
    tl.add(out, 0).add(anim.in(paths, svg), out.totalDuration());
  } else {
    gsap.killTweensOf(lines.map(l => l.stroke));
    principleIconReveals.get(svg)?.kill();
    const out = principleIconOut(lines);
    tl.add(out, 0).add(principleIconIn(lines), out.duration() + 0.05);
  }
  hoverIconTimelines.set(svg, tl);
}

// Scroll: an icon whose card is still waiting to reveal starts undrawn and draws in as the card plays
const principleIconReveals = new Map(); // svg -> the draw-in, or a placeholder until it plays
function initPrincipleIcons(scope = document) {
  if (reducedMotion || typeof DrawSVGPlugin === "undefined") return;
  scope.querySelectorAll("[data-hover-card]").forEach(card => {
    const icon = card.querySelector("[data-hover-card-icon]");
    const svg = icon && principleIconSvg(icon);
    if (!svg || principleIconReveals.has(svg)) return;
    const item = card.closest('[data-reveal="item"]');
    const waiting = item && gsap.getProperty(item, "opacity") === 0;
    const lines = waiting && principleIconLines(svg);
    if (!lines) return;
    const strokes = lines.map(l => l.stroke);
    gsap.set(strokes, { drawSVG: "0% 0%" });
    let draw = null;
    const play = () => { draw = principleIconIn(lines).delay(0.25); };
    item.addEventListener("reveal:play", play, { once: true });
    principleIconReveals.set(svg, {
      kill: () => { draw?.kill(); },
      destroy: () => {
        item.removeEventListener("reveal:play", play);
        draw?.kill();
        if (svg.isConnected) gsap.set(strokes, { drawSVG: "0% 100%" });
      }
    });
  });
}

function destroyPrincipleIcons(scope) {
  principleIconReveals.forEach((entry, svg) => {
    if (scope && !scope.contains(svg) && svg.isConnected) return;
    entry.destroy();
    principleIconReveals.delete(svg);
  });
}

function setHoverCard(card, open) {
  const isOpen = card.getAttribute("data-hover-card-status") === "active";
  if (open === isOpen) return;
  // Split first (on a card's first open), while the state still says closed, so the lines start in place
  const { back, icon, iconColor, title, text, titleEl, titleColor } = getHoverCardParts(card);
  card.setAttribute("data-hover-card-status", open ? "active" : "not-active");
  const titleLines = title?.lines || [];
  const textLines = text?.lines || [];
  hoverCardParts.get(card).tl?.kill(); // stop a swap still playing
  gsap.killTweensOf([back, icon, titleEl, ...titleLines, ...textLines].filter(Boolean));

  const backColor = back ? getComputedStyle(back).color : null;
  // The tablet/mobile plus ([data-hover-card-plus-line], its vertical bar) folds into a minus while open
  const plusLine = card.querySelector("[data-hover-card-plus-line]");
  if (plusLine) gsap.killTweensOf(plusLine);
  if (reducedMotion) {
    gsap.set(back, { autoAlpha: open ? 1 : 0 });
    if (plusLine) gsap.set(plusLine, { scaleY: open ? 0 : 1, transformOrigin: "50% 50%" });
    if (icon) {
      gsap.set(icon, open ? { color: backColor } : { clearProps: "color" });
      gsap.set(icon.querySelectorAll("[data-hover-card-svg] path"), { clearProps: "all" });
    }
    if (titleEl) gsap.set(titleEl, open ? { color: backColor } : { clearProps: "color" });
    gsap.set(titleLines, { yPercent: open ? -110 : 0 });
    gsap.set(textLines, { yPercent: open ? 0 : 110 });
    return;
  }

  // One timeline per card, so the steps play in order: the outgoing text leaves first, then the
  // incoming text rises in (at "swap", when the last outgoing line is gone). The icon plays out and back in
  // (playHoverIcon, opening only). The back, the icon and the title change colour while the outgoing text leaves: the
  // title goes dark as it leaves and light again before it comes back.
  const tl = hoverCardParts.get(card).tl = gsap.timeline();
  if (open) {
    tl.to(titleLines, { yPercent: -110, duration: 0.45, stagger: 0.04, ease: "power3.in" })
      .addLabel("swap")
      .to(back, { autoAlpha: 1, duration: 0.4, ease: "power2.out" }, 0);
    if (icon) {
      playHoverIcon(icon);
      tl.to(icon, { color: backColor, duration: 0.4, ease: "power2.out" }, 0);
    }
    if (titleEl) tl.to(titleEl, { color: backColor, duration: 0.3, ease: "power2.out" }, 0); // goes dark as it leaves
    if (plusLine) tl.to(plusLine, { scaleY: 0, transformOrigin: "50% 50%", duration: 0.5, ease: "expo.inOut" }, 0);
    tl.fromTo(textLines, { yPercent: 110 }, { yPercent: 0, duration: 0.9, stagger: 0.06, ease: "expo.out" }, "swap");
  } else {
    tl.to(textLines, { yPercent: 110, duration: 0.4, stagger: 0.03, ease: "power3.in" })
      .addLabel("swap")
      .to(back, { autoAlpha: 0, duration: 0.4, ease: "power2.inOut" }, 0.1);
    if (icon) { // just the colour on the way out: the icon only plays as the card opens
      tl.to(icon, {
        color: iconColor, duration: 0.4, ease: "power2.inOut",
        onComplete: () => gsap.set(icon, { clearProps: "color" })
      }, 0.1);
    }
    if (plusLine) tl.to(plusLine, { scaleY: 1, transformOrigin: "50% 50%", duration: 0.5, ease: "expo.inOut" }, 0.1);
    if (titleEl) tl.to(titleEl, { // back to light before it rises in
      color: titleColor, duration: 0.3, ease: "power2.inOut",
      onComplete: () => gsap.set(titleEl, { clearProps: "color" })
    }, 0.1);
    tl.fromTo(titleLines, { yPercent: 110 }, { yPercent: 0, duration: 0.9, stagger: 0.06, ease: "expo.out" }, "swap");
  }
}

function closeHoverCards(except) {
  document.querySelectorAll('[data-hover-card-status="active"]').forEach(card => card !== except && setHoverCard(card, false));
}

function initHoverCards() {
  if (hoverCardsInitialized) return;
  hoverCardsInitialized = true;
  // mouseover and click events carry no pointerType, so the last pointer event's type is kept (pointer
  // events fire before their mouse events) and a mouse is "mouse" from either
  let lastPointer = "mouse";
  const notePointer = (e) => { lastPointer = e.pointerType; };
  document.addEventListener("pointermove", notePointer, { passive: true });
  document.addEventListener("pointerdown", notePointer, { passive: true });
  const isMouse = (e) => (e.pointerType || lastPointer) === "mouse" && canHover.matches;

  // mouseover, not pointerover: Barba prefetches on mouseover, and this listener runs after its one
  document.addEventListener("mouseover", (e) => {
    if (!isMouse(e)) return;
    const card = e.target.closest("[data-hover-card]");
    if (!card || card.contains(e.relatedTarget)) return;
    setHoverCard(card, true);
  });
  document.addEventListener("pointerout", (e) => {
    if (!isMouse(e)) return;
    const card = e.target.closest("[data-hover-card]");
    if (!card || card.contains(e.relatedTarget) || card.contains(document.activeElement) && card.matches(":focus-visible")) return;
    setHoverCard(card, false);
  });

  // Touch: a tap toggles the card, a tap anywhere else closes it. A mouse click does nothing (hover did it).
  document.addEventListener("click", (e) => {
    if (isMouse(e)) return;
    const card = e.target.closest("[data-hover-card]");
    closeHoverCards(card);
    if (card) setHoverCard(card, card.getAttribute("data-hover-card-status") !== "active");
  });

  // Keyboard: open while focused (focus-visible only, so a tap's focus doesn't fight its click)
  document.addEventListener("focusin", (e) => {
    const card = e.target.closest?.("[data-hover-card]");
    if (!card || !card.matches(":focus-visible")) return;
    closeHoverCards(card);
    setHoverCard(card, true);
  });
  document.addEventListener("focusout", (e) => {
    const card = e.target.closest?.("[data-hover-card]");
    if (!card || card.contains(e.relatedTarget)) return;
    setHoverCard(card, false);
  });
}

// -----------------------------------------
// COUNT LAYOUTS
// -----------------------------------------
// A list with data-count-list="3" gets the combo class is__N, where N is how many children it has, capped at
// the attribute's value (2 → is__2, 3 or more → is__3). Every [data-count-target] inside it gets the same
// class, so each element can be styled per layout in the Style panel ("events__content is__3"). One child
// adds nothing and the base classes apply.
// data-count-disable="tablet" | "mobileLandscape" | "mobile" drops the count layout at that size and below
// (991 / 767 / 479px), so every item uses the base classes there (the events: one card style on tablet and
// down, however many there are). It's re-checked whenever the screen crosses that size.
// data-variant="Dark Blue" (usually bound to a CMS option) adds the combo class is__dark-blue, so each
// option is styled in the Designer as "resources__graphic is__dark-blue". No value or an unknown one adds
// nothing, and the base class applies (e.g. olive). data-cover="true" marks an overlay that replaces its
// sibling images: while it's shown (not hidden by conditional visibility) those images are hidden.
// ACCORDIONS
// [data-accordion-css-init] wraps a list of [data-accordion-status="not-active|active"] items. Each has a
// [data-accordion-toggle] (the question row) and a [data-accordion-bottom] (the answer, height 0 and
// overflow hidden in the Designer). Clicking the toggle animates the answer's height open or shut and
// turns the plus into a minus ([data-accordion-icon="v"], the vertical stroke, scales to 0).
// data-accordion-close-siblings="true" closes the open item when another opens.
// data-accordion-open-first="true" opens the first item on load, without animating. If its question is a scroll
// reveal ([data-reveal]), its answer's lines wait and rise in after it, as a "cue" in the same queue.
// On open, the answer's lines rise in one after another behind masks (SplitText), like the reveals.
function initAccordions(scope = document) {
  scope.querySelectorAll("[data-accordion-css-init]").forEach(accordion => {
    if (accordion.dataset.accordionReady) return;
    accordion.dataset.accordionReady = "true";

    const closeSiblings = accordion.getAttribute("data-accordion-close-siblings") === "true";
    const items = [...accordion.querySelectorAll("[data-accordion-status]")];
    if (!items.length) return;

    const parts = item => ({
      toggle: item.querySelector("[data-accordion-toggle]"),
      bottom: item.querySelector("[data-accordion-bottom]"),
      icon: item.querySelector('[data-accordion-icon="v"]'),
    });

    // The answer's lines, split the first time the item opens (re-split on resize, shown if it's open)
    const lineSplits = new Map();
    let waiting = null; // the item opened on load, until its answer's turn to reveal
    const linesOf = item => {
      if (reducedMotion || typeof SplitText === "undefined") return null;
      if (lineSplits.has(item)) return lineSplits.get(item).lines;
      const text = [...(item.querySelector("[data-accordion-bottom]")?.querySelectorAll("p") || [])];
      if (!text.length) return null;
      const split = createSplit(text, {
        type: "lines",
        mask: "lines",
        linesClass: "accordion-line",
        autoSplit: true,
        onSplit(self) {
          gsap.set(self.masks, { paddingBottom: "0.15em", marginBottom: "-0.15em" }); // descender room
          gsap.set(self.lines, { yPercent: item.getAttribute("data-accordion-status") === "active" && item !== waiting ? 0 : 110 });
        },
      });
      lineSplits.set(item, split);
      return split.lines;
    };

    const setState = (item, open, animate = true) => {
      const { toggle, bottom, icon } = parts(item);
      if (animate && item === waiting) waiting = null; // used before its turn: it plays as normal
      const lines = open || lineSplits.has(item) ? linesOf(item) : null;
      item.setAttribute("data-accordion-status", open ? "active" : "not-active");
      toggle?.setAttribute("aria-expanded", open ? "true" : "false");
      const duration = animate && !reducedMotion ? 0.6 : 0;
      if (bottom) {
        gsap.to(bottom, {
          height: open ? "auto" : 0, duration, ease: "osmo", overwrite: true,
          onComplete: () => {
            if (!animate && !open) return; // shut on load: nothing moved
            if (hasLenis) lenis.resize();
            if (hasScrollTrigger) ScrollTrigger.refresh();
          },
        });
      }
      if (icon) gsap.to(icon, { scaleY: open ? 0 : 1, transformOrigin: "50% 50%", duration, ease: "osmo", overwrite: true });
      if (lines?.length) {
        if (open && duration) {
          gsap.fromTo(lines, { yPercent: 110 }, { yPercent: 0, duration: 0.7, ease: "osmo", stagger: 0.06, delay: 0.1, overwrite: true });
        } else if (open) {
          gsap.set(lines, { yPercent: item === waiting ? 110 : 0, overwrite: true });
        } else {
          // Drop back below the masks once shut, ready to rise again
          gsap.to(lines, { yPercent: 110, duration: 0, delay: duration, overwrite: true });
        }
      }
    };

    items.forEach(item => {
      const { toggle } = parts(item);
      if (!toggle) return;
      const flip = () => {
        const open = item.getAttribute("data-accordion-status") !== "active";
        if (open && closeSiblings) {
          items.forEach(other => {
            if (other !== item && other.getAttribute("data-accordion-status") === "active") setState(other, false);
          });
        }
        setState(item, open);
      };
      toggle.addEventListener("click", flip);
      toggle.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); }
      });
    });

    items.forEach((item, i) => {
      const openFirst = i === 0 && accordion.getAttribute("data-accordion-open-first") === "true";
      const { toggle, bottom } = parts(item);
      if (openFirst && bottom && hasScrollTrigger && !reducedMotion && toggle?.querySelector("[data-reveal]")) {
        waiting = item;
        bottom.setAttribute("data-reveal", "cue"); // the reveals are set up after this
        bottom.addEventListener("reveal:play", () => {
          if (waiting !== item) return;
          waiting = null;
          const lines = linesOf(item);
          if (lines?.length) gsap.to(lines, { yPercent: 0, duration: 1.2, stagger: 0.12, ease: "expo.out", overwrite: true });
        }, { once: true });
      }
      setState(item, openFirst || item.getAttribute("data-accordion-status") === "active", false);
    });
  });
}

// RICH TEXT SLOTS
// Puts a designed element in the middle of CMS rich text, where Webflow only allows text, images and
// embeds. In the Designer, give the element data-rich-insert="name" and keep it in the hidden
// .resource-inserts block on the Resources template. In the rich text, mark the spot with either:
//   a paragraph that's just {{name}}, e.g. {{download}}, or
//   a Custom Code block of <div data-rich-slot="name"></div>
// and a copy of the element takes the marker's place (the original stays where it is). Names ignore
// case and spaces become hyphens, so {{Quote 1}} finds data-rich-insert="quote-1". A marker with no
// matching element (or one switched off in the CMS) is just removed, and so is one whose element has an empty [data-rich-required]
// part (a quote with no text). Runs before the resource template, so a copied download bar is still
// hidden when there's no file.
const RICH_SLOT_TEXT = /^\{\{\s*([\w -]+?)\s*\}\}$/;
// Older names still work: {{download}} is CTA 1
const RICH_SLOT_ALIASES = { download: "cta-1" };
const richSlotName = raw => {
  const name = raw.trim().toLowerCase().replace(/\s+/g, "-");
  return RICH_SLOT_ALIASES[name] || name;
};
function initRichSlots(scope = document) {
  scope.querySelectorAll(".w-richtext").forEach(rich => {
    const markers = [];
    rich.querySelectorAll("[data-rich-slot]").forEach(el => markers.push([el, el.getAttribute("data-rich-slot")]));
    rich.querySelectorAll("p").forEach(p => {
      const match = p.textContent.trim().match(RICH_SLOT_TEXT);
      if (match) markers.push([p, match[1]]);
    });
    markers.forEach(([el, raw]) => {
      const name = richSlotName(raw);
      // Replace the marker's top-level block in the rich text (the embed's wrapper, or the paragraph)
      let block = el;
      while (block.parentElement && block.parentElement !== rich) block = block.parentElement;
      // Looked for in the rich text's own page (during a Barba swap the old page is still there too)
      const page = rich.closest('[data-barba="container"]') || document;
      const source = page.querySelector(`[data-rich-insert="${CSS.escape(name)}"]`);
      // Gone when there's no element, or its Show switch is off (Webflow's conditional visibility)
      if (!source || source.classList.contains("w-condition-invisible")) return block.remove();
      if ([...source.querySelectorAll("[data-rich-required]")].some(part => !part.textContent.trim())) return block.remove();
      // A gallery (or anything with a Collection List) with no items is gone too
      const lists = source.querySelectorAll(".w-dyn-list");
      if (lists.length && ![...lists].some(list => list.querySelector(".w-dyn-item"))) return block.remove();
      const copy = source.cloneNode(true);
      copy.removeAttribute("data-rich-insert");
      copy.setAttribute("data-rich-inserted", name);
      // is__rich combo classes (styled in the Designer) on the copy and its parts: the bar's spacing
      // in the content, and no rich-text paragraph margin on its text
      [copy, ...copy.querySelectorAll("[class]")].forEach(el => {
        if (/^(resource-cta|resource-cta__text)$/.test(el.classList[0] || "")) el.classList.add("is__rich");
      });
      // Gallery columns by image count: 2 or 4 images sit two across (is__half combo, styled in the
      // Designer); everything else keeps the is__rich three across (two on mobile either way)
      copy.querySelectorAll(".resource-gallery__list").forEach(list => {
        const count = list.children.length;
        list.classList.toggle("is__half", count === 2 || count === 4);
      });
      // [data-quote-marks] text gets curly quotes round it, unless the editor typed them
      copy.querySelectorAll("[data-quote-marks]").forEach(text => {
        const t = text.textContent.trim();
        if (t && !/^["“‘']/.test(t)) text.textContent = `“${t.replace(/["”]$/, "")}”`;
      });
      block.replaceWith(copy);
      // The arrow hovers and arrow buttons were set up before this ran, so the copy's arrows (the
      // lightbox's) and buttons (the CTA bars') get theirs now
      initArrowButtons(copy);
      initArrowHovers(copy);
    });
    if (rich.classList.contains("is__resource")) tagRichReveals(rich);
  });
}

// A resource's body text reveals on scroll in the same queue as its inserts (which bring their own
// data-reveal from the Designer): paragraphs and headings rise in line by line, list items and images
// rise in one after another. Runs before initScrollReveals, which picks these up.
// It also gives the bare rich-text tags the Designer classes that space and align them like the
// inserts: resource-heading is__rich (the block spacing above a heading), resource-list on a list and
// resource-list__item on its items (+ is__ul for bullets), which line the numbers and bullets up
// with the text's left edge.
// Images placed straight in the body always go full width, whatever alignment the editor picked: the
// figure is switched to Webflow's own full-width alignment (no float, no inline max-width) and gets
// resource-figure is__rich (block spacing), resource-figure__media is__rich (rounded corners) on its image
// wrapper and resource-figure__img (stretched to the width) on the image.
// The info icon of the site's image captions (Designer: image__caption__icon__svg), for captions built here
const CAPTION_ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 10.032 10.032" fill="none" aria-hidden="true"><path d="M3.936 7.512V6.984L4.56 6.828V3.156L3.936 2.988V2.46H6.108V2.988L5.472 3.156V6.828L6.108 6.984V7.512H3.936ZM5.016 10.032C4.328 10.032 3.68 9.9 3.072 9.636C2.464 9.38 1.928 9.024 1.464 8.568C1.008 8.104 0.648 7.568 0.384 6.96C0.128 6.352 0 5.704 0 5.016C0 4.32 0.128 3.672 0.384 3.072C0.648 2.464 1.008 1.932 1.464 1.476C1.928 1.012 2.464 0.652 3.072 0.396C3.68 0.132 4.328 0 5.016 0C5.712 0 6.36 0.132 6.96 0.396C7.568 0.652 8.1 1.012 8.556 1.476C9.02 1.932 9.38 2.464 9.636 3.072C9.9 3.672 10.032 4.32 10.032 5.016C10.032 5.704 9.9 6.352 9.636 6.96C9.38 7.568 9.02 8.104 8.556 8.568C8.1 9.024 7.568 9.38 6.96 9.636C6.36 9.9 5.712 10.032 5.016 10.032ZM5.016 9.24C5.6 9.24 6.148 9.132 6.66 8.916C7.172 8.7 7.62 8.4 8.004 8.016C8.396 7.624 8.7 7.172 8.916 6.66C9.132 6.148 9.24 5.6 9.24 5.016C9.24 4.432 9.132 3.884 8.916 3.372C8.7 2.86 8.396 2.412 8.004 2.028C7.62 1.636 7.172 1.332 6.66 1.116C6.148 0.9 5.6 0.792 5.016 0.792C4.432 0.792 3.884 0.9 3.372 1.116C2.86 1.332 2.408 1.636 2.016 2.028C1.632 2.412 1.332 2.86 1.116 3.372C0.9 3.884 0.792 4.432 0.792 5.016C0.792 5.6 0.9 6.148 1.116 6.66C1.332 7.172 1.632 7.624 2.016 8.016C2.408 8.4 2.86 8.7 3.372 8.916C3.884 9.132 4.432 9.24 5.016 9.24Z" fill="currentColor"/></svg>';

function tagRichReveals(rich) {
  // Blank lines (empty paragraphs) next to a block that brings its own spacing (an insert, image, video or
  // heading) are dropped: they'd stop the margins collapsing, so a download bar then a quote would sit
  // 5em + a blank line + 5em apart instead of 5em
  const spaced = (n) => n && (n.hasAttribute("data-rich-inserted") || /^(FIGURE|H[1-6])$/.test(n.tagName));
  [...rich.children].forEach(el => {
    if (el.tagName !== "P" || el.textContent.replace(/[\s‍]/g, "") || el.querySelector("img, iframe")) return;
    if (spaced(el.previousElementSibling) || spaced(el.nextElementSibling)) el.remove();
  });
  // Buttons in inserted blocks get btn.is__rich, which restates their colour and weight so the rich text's
  // own link colour (olive, medium) doesn't win over them
  // (Component variants only style through :where(), so the Dark Blue variant, w-variant-177dca73…, also
  // gets is__dark: btn is__dark is__rich puts its white text back)
  rich.querySelectorAll(".btn").forEach(b => {
    b.classList.add("is__rich");
    if (b.classList.contains("w-variant-177dca73-3c54-c6d0-c876-6f8fe2d58efe")) b.classList.add("is__dark");
  });
  [...rich.children].forEach(el => {
    if (el.hasAttribute("data-rich-inserted")) return;
    // Text links in the copy use the alt underline
    if (/^(P|UL|OL|H[1-6]|BLOCKQUOTE)$/.test(el.tagName)) {
      el.querySelectorAll("a:not(.btn)").forEach(a => a.setAttribute("data-underline-link", "alt"));
    }
    const isList = el.tagName === "UL" || el.tagName === "OL";
    if (/^H[1-6]$/.test(el.tagName)) el.classList.add("resource-heading", "is__rich");
    // An H1 or H2 partway through starts a new section: is__section sets the space above it (the
    // rich-section variable: 8em at every size)
    if (/^H[12]$/.test(el.tagName) && el.previousElementSibling) el.classList.add("is__section");
    const isImage = el.classList.contains("w-richtext-figure-type-image");
    const isVideo = el.classList.contains("w-richtext-figure-type-video");
    if (el.tagName === "FIGURE" && (isImage || isVideo)) {
      [...el.classList].forEach(c => { if (c.startsWith("w-richtext-align-")) el.classList.remove(c); });
      el.classList.add("w-richtext-align-fullwidth", "resource-figure", "is__rich");
      el.style.removeProperty("max-width"); // a video keeps its inline padding-bottom: that's its aspect ratio
      el.style.removeProperty("width");
      const img = isImage && el.querySelector("img");
      if (img) img.classList.add("resource-figure__img");
      // The image's wrapper, or the video's (which holds the iframe). is__rich puts the font size back
      // (Webflow zeroes it on figure divs), so the 1em radius isn't 0
      const media = img ? (img.parentElement !== el ? img.parentElement : null) : el.querySelector(":scope > div");
      media?.classList.add("resource-figure__media", "is__rich");
      // A captioned image gets the site's hover caption (image__caption__link) on the image in place of
      // the caption line underneath
      const figcaption = el.querySelector("figcaption");
      const captionText = figcaption?.textContent.replace(/[\s\u200d]+/g, " ").trim();
      if (img && media && captionText && !media.querySelector("[data-caption]")) {
        const caption = document.createElement("div");
        caption.className = "image__caption__link is__rich";
        caption.setAttribute("data-caption", "");
        caption.innerHTML = `<div class="image__caption__icon__svg is__rich">${CAPTION_ICON}</div>`;
        const text = document.createElement("p");
        text.className = "image__caption__text is__rich";
        text.setAttribute("data-caption-text", "");
        text.textContent = captionText;
        caption.append(text);
        media.append(caption);
        figcaption.remove();
        initImageCaptions(media);
      }
    }
    if (isList) {
      el.classList.add("resource-list");
      if (el.tagName === "OL") el.classList.add("is__ol"); // undoes the rich text's own numbered list indent
      // Numbered and bulleted items both swap the browser's marker for a resource-list__number span (the number,
      // or a bullet), a fixed-width column, so the first line's text starts exactly where its wrapped lines do
      // (the browser's own disc is narrower than the hanging indent and its width depends on the font)
      let n = el.tagName === "OL" ? (parseInt(el.getAttribute("start"), 10) || 1) : 0;
      el.querySelectorAll(":scope > li").forEach(li => {
        li.classList.add("resource-list__item");
        if (el.tagName === "UL") {
          li.classList.add("is__ul");
          if (!li.querySelector(":scope > .resource-list__number")) {
            const dot = document.createElement("span");
            dot.className = "resource-list__number";
            dot.setAttribute("aria-hidden", "true");
            dot.textContent = "•";
            li.prepend(dot);
          }
          return;
        }
        li.classList.add("is__ol");
        if (li.value > 0 && li.hasAttribute("value")) n = li.value;
        if (!li.querySelector(":scope > .resource-list__number")) {
          const num = document.createElement("span");
          num.className = "resource-list__number";
          num.setAttribute("aria-hidden", "true");
          num.textContent = `${n}.`;
          li.prepend(num);
        }
        n++;
      });
    }
    if (el.hasAttribute("data-reveal")) return;
    if (/^(P|H[1-6]|BLOCKQUOTE)$/.test(el.tagName)) {
      if (el.textContent.replace(/[\s\u200d]/g, "")) el.setAttribute("data-reveal", "lines"); // not the blank spacer lines
    } else if (isList) {
      el.querySelectorAll(":scope > li").forEach(li => {
        li.setAttribute("data-reveal", "item");
        li.setAttribute("data-reveal-distance", "1.5");
      });
    } else if (el.tagName === "FIGURE") {
      el.setAttribute("data-reveal", "item");
    }
  });
}

// GALLERY LIGHTBOX
// A [data-gallery] holds a Collection List of images and its own lightbox. Each item is a
// [data-lightbox="trigger-parent"] with a [data-lightbox="trigger"] button round its image. Clicking one
// opens the [data-lightbox="wrapper"] full screen on that image (its [data-lightbox="bg"] backdrop smokes in):
// [data-lightbox="image"] shows it, [data-lightbox="caption"] its alt text, [data-lightbox="counter-current"]
// / [data-lightbox="counter-total"] where it is, and [data-lightbox="thumbs"] gets one copy of its
// [data-lightbox="thumb"] button per image (the active one has the is-active combo). [data-lightbox="prev"],
// "next" and "close", the arrow keys, Escape and a swipe on touch screens move through it or close it.
// All the styling is in the Designer; this only fills it in and moves between images. The wrapper sits on
// <body> while it's open (a transformed ancestor would break position: fixed) and goes back after, and
// Lenis is paused so the page underneath doesn't scroll. The galleries in the hidden .resource-inserts
// block ([data-rich-insert]) are skipped: the ones on show are their copies in the rich text.
const LIGHTBOX_EASE = "cubic-bezier(0.625, 0.05, 0, 1)";
const LIGHTBOX_SIZES = "(max-width: 767px) 100vw, 904px";
let lightbox = null; // the open one: { gallery, wrapper, home, items, index, thumbs, trigger }

function lightboxItems(gallery) {
  return [...gallery.querySelectorAll('[data-lightbox="trigger-parent"]')]
    .map(parent => {
      const trigger = parent.querySelector('[data-lightbox="trigger"]') || parent;
      const img = parent.querySelector("img");
      if (!img || !img.getAttribute("src")) return null;
      return { trigger, img, src: img.currentSrc || img.src, srcset: img.getAttribute("srcset") || "", alt: img.getAttribute("alt") || "" };
    })
    .filter(Boolean);
}

function setLightboxImage(target, item) {
  if (!target) return;
  if (item.srcset) { target.setAttribute("srcset", item.srcset); target.setAttribute("sizes", LIGHTBOX_SIZES); }
  else target.removeAttribute("srcset");
  target.setAttribute("src", item.src);
  target.setAttribute("alt", item.alt);
  target.removeAttribute("loading");
}

function buildLightboxThumbs(state) {
  const strip = state.wrapper.querySelector('[data-lightbox="thumbs"]');
  if (!strip) return [];
  // The Designer's thumb is the template: kept aside the first time, copied once per image every time
  const template = (state.wrapper._lightboxThumb ||= strip.querySelector('[data-lightbox="thumb"]'));
  if (!template) return [];
  strip.replaceChildren();
  // Lots of images: the strip drags and throws with a mouse, and its [data-lightbox="thumbs-mask"]
  // fades out at whichever end has more thumbnails past it (set up once, kept with the wrapper)
  state.wrapper._thumbScroll ||= dragScroll(strip, strip.closest('[data-lightbox="thumbs-mask"]'));
  return state.items.map((item, i) => {
    const thumb = template.cloneNode(true);
    thumb.classList.remove("is-active");
    thumb.setAttribute("aria-label", `Show image ${i + 1} of ${state.items.length}`);
    const img = thumb.querySelector("img");
    if (img) {
      img.setAttribute("src", item.src);
      img.removeAttribute("srcset");
      img.setAttribute("alt", "");
      img.setAttribute("loading", "lazy");
    }
    thumb.addEventListener("click", () => showLightboxImage(i));
    strip.appendChild(thumb);
    return thumb;
  });
}

// The lightbox is centred on the screen, so a caption with more lines than the last one made it taller and
// moved everything. The caption keeps the height of this gallery's tallest one, measured at the current width
// on a hidden copy of its row (the real one is read out by screen readers as it changes).
function holdCaptionHeight(state) {
  const caption = state.wrapper.querySelector('[data-lightbox="caption"]');
  const row = caption?.parentElement;
  if (!row) return;
  caption.style.minHeight = "";
  const copy = row.cloneNode(true);
  const text = copy.querySelector('[data-lightbox="caption"]');
  const current = copy.querySelector('[data-lightbox="counter-current"]');
  text.removeAttribute("aria-live");
  copy.setAttribute("aria-hidden", "true");
  Object.assign(copy.style, { position: "absolute", left: "0", top: "0", width: `${row.offsetWidth}px`, visibility: "hidden", pointerEvents: "none" });
  if (current) current.textContent = state.items.length; // the counter at its widest, so the caption at its narrowest
  row.after(copy);
  let tallest = 0;
  state.items.forEach(item => {
    text.textContent = item.alt;
    tallest = Math.max(tallest, text.getBoundingClientRect().height);
  });
  copy.remove();
  caption.style.minHeight = tallest ? `${Math.ceil(tallest)}px` : "";
}

function showLightboxImage(index, direction = 0, instant = false) {
  const state = lightbox;
  if (!state) return;
  const count = state.items.length;
  index = (index + count) % count;
  if (!instant && index === state.index) return;
  state.index = index;
  const item = state.items[index];
  const { wrapper } = state;
  const image = wrapper.querySelector('[data-lightbox="image"]');
  if (instant) { finishLightboxSwap(); setLightboxImage(image, item); }
  else swapLightboxImage(image, item);
  const caption = wrapper.querySelector('[data-lightbox="caption"]');
  if (caption) {
    caption.textContent = item.alt;
    caption.style.visibility = item.alt ? "" : "hidden";
  }
  const current = wrapper.querySelector('[data-lightbox="counter-current"]');
  if (current) current.textContent = index + 1;
  state.thumbs.forEach((thumb, i) => {
    const active = i === index;
    thumb.classList.toggle("is-active", active);
    thumb.setAttribute("aria-current", active ? "true" : "false");
    if (active) {
      // Keep the active thumb in view in the strip (it scrolls sideways on phones) without moving the page
      const strip = thumb.parentElement;
      state.wrapper._thumbScroll?.stop();
      const left = thumb.offsetLeft - (strip.clientWidth - thumb.offsetWidth) / 2;
      strip.scrollTo({ left: Math.max(0, left), behavior: reducedMotion ? "auto" : "smooth" });
    }
  });
}

// The new image smokes in on top of the old one, which stays solid underneath, the same as the homepage
// image cycle (a random smoke each time). The copy sits exactly over the image in its figure, and once
// the smoke has filled, the image itself takes the new picture and the copy goes. A new swap before
// that finishes the last one straight away.
let lightboxSwap = null; // { image, incoming, item }
function swapLightboxImage(image, item) {
  finishLightboxSwap();
  if (!image) return;
  if (reducedMotion || !smokeCount || !imageSmokeCount || !image.offsetWidth) return setLightboxImage(image, item);
  image.setAttribute("alt", item.alt);
  const incoming = image.cloneNode(false);
  incoming.removeAttribute("data-lightbox");
  setLightboxImage(incoming, item);
  incoming.setAttribute("alt", "");
  incoming.setAttribute("aria-hidden", "true");
  Object.assign(incoming.style, {
    position: "absolute", margin: "0", maxHeight: "none", pointerEvents: "none",
    left: `${image.offsetLeft}px`, top: `${image.offsetTop}px`,
    width: `${image.offsetWidth}px`, height: `${image.offsetHeight}px`,
  });
  const swap = (lightboxSwap = { image, incoming, item });
  const start = () => {
    if (lightboxSwap !== swap) return;
    pickSmoke(incoming, "image");
    incoming.setAttribute("data-lightbox-incoming", "");
    image.after(incoming);
    incoming.addEventListener("animationend", () => lightboxSwap === swap && finishLightboxSwap(), { once: true });
  };
  // Wait for the picture so the smoke never reveals an empty box
  (incoming.decode ? incoming.decode() : Promise.resolve()).then(start, start);
}

function finishLightboxSwap() {
  const swap = lightboxSwap;
  if (!swap) return;
  lightboxSwap = null;
  setLightboxImage(swap.image, swap.item);
  swap.incoming.remove();
}

// Everything in the lightbox but its backdrop: these fade up once the smoke has filled
function lightboxContent(wrapper) {
  return [...wrapper.children].filter(el => el.getAttribute("data-lightbox") !== "bg");
}

let lightboxClosing = null; // { finish, kill } while a close is still animating

function openLightbox(gallery, index, trigger) {
  const wrapper = gallery.querySelector('[data-lightbox="wrapper"]');
  const items = lightboxItems(gallery);
  if (!wrapper || !items.length) return;
  if (lightbox) closeLightbox(true);
  if (lightboxClosing) { lightboxClosing.kill(); lightboxClosing.finish(); }
  const state = (lightbox = { gallery, wrapper, home: wrapper.parentNode, next: wrapper.nextSibling, items, index, trigger, thumbs: [] });

  const total = wrapper.querySelector('[data-lightbox="counter-total"]');
  if (total) total.textContent = items.length;
  // One image: nothing to move between
  const single = items.length < 2;
  wrapper.querySelectorAll('[data-lightbox="prev"], [data-lightbox="next"], [data-lightbox="thumbs"], [data-lightbox="thumbs-mask"]')
    .forEach(el => (el.style.visibility = single ? "hidden" : ""));
  state.thumbs = buildLightboxThumbs(state);

  document.body.appendChild(wrapper);
  wrapper.style.display = "flex";
  showLightboxImage(index, 0, true);
  holdCaptionHeight(state); // needs its width, so once it's on show
  wrapper._thumbScroll?.update(); // the strip has its width now it's on show
  if (lenis && typeof lenis.stop === "function") lenis.stop();
  document.documentElement.style.overflow = "hidden";

  // The backdrop rolls in as smoke (a random one), like the form's success overlay, then the image and
  // its controls fade up, centred where they sit. Without the smoke (not drawn yet) the whole thing fades.
  const bg = wrapper.querySelector('[data-lightbox="bg"]');
  const content = lightboxContent(wrapper);
  const smoke = !reducedMotion && smokeCount > 0 && bg;
  gsap.killTweensOf([wrapper, ...content]);
  wrapper.removeAttribute("data-lightbox-status");
  if (reducedMotion) {
    gsap.set(wrapper, { autoAlpha: 1 });
  } else {
    if (smoke) {
      pickSmoke(bg);
      void bg.offsetWidth; // restart the smoke
      gsap.set(wrapper, { autoAlpha: 1 });
      wrapper.setAttribute("data-lightbox-status", "open");
    } else {
      gsap.fromTo(wrapper, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4, ease: "power2.out" });
    }
    gsap.fromTo(content, { opacity: 0, y: "1.5em" },
      { opacity: 1, y: 0, duration: 0.6, delay: smoke ? 0.45 : 0.2, stagger: 0.05, ease: LIGHTBOX_EASE, clearProps: "opacity,transform" });
  }
  // Focus the close button once it's on its way in
  const close = wrapper.querySelector('[data-lightbox="close"]');
  if (close) reducedMotion ? close.focus({ preventScroll: true }) : gsap.delayedCall(0.6, () => lightbox === state && close.focus({ preventScroll: true }));
}

// instant: no animation (a page transition, or another one opening)
function closeLightbox(instant = false) {
  const state = lightbox;
  if (!state) return;
  lightbox = null;
  finishLightboxSwap();
  const { wrapper, home, next, trigger } = state;
  const bg = wrapper.querySelector('[data-lightbox="bg"]');
  const content = lightboxContent(wrapper);
  const finish = () => {
    lightboxClosing = null;
    wrapper.removeAttribute("data-lightbox-status");
    wrapper.style.display = "";
    wrapper.style.pointerEvents = "";
    gsap.set(wrapper, { clearProps: "opacity,visibility" });
    gsap.set(content, { clearProps: "opacity,transform" });
    if (home?.isConnected) home.insertBefore(wrapper, next && next.parentNode === home ? next : null);
    else wrapper.remove();
  };
  document.documentElement.style.overflow = "";
  if (lenis && typeof lenis.start === "function") lenis.start();
  gsap.killTweensOf([wrapper, ...content]);
  if (instant || reducedMotion) finish();
  else {
    wrapper.style.pointerEvents = "none"; // the page is usable again straight away
    let timer;
    if (smokeCount > 0 && bg && wrapper.hasAttribute("data-lightbox-status")) {
      // The image and controls drop away, then clear space rises through the backdrop (the overlay's close)
      gsap.to(content, { opacity: 0, y: "1.5em", duration: 0.3, ease: "power2.in" });
      wrapper.setAttribute("data-lightbox-status", "closing");
      timer = gsap.delayedCall(MODAL_SMOKE_OUT_MS / 1000, finish);
    } else {
      timer = gsap.to(wrapper, { autoAlpha: 0, duration: 0.3, ease: "power2.in", onComplete: finish });
    }
    lightboxClosing = { finish, kill: () => timer.kill() };
  }
  if (!instant && trigger?.isConnected) trigger.focus({ preventScroll: true });
}

function initLightboxes() {
  // Turning the phone or resizing re-wraps the captions
  window.addEventListener("resize", () => lightbox && holdCaptionHeight(lightbox));

  document.addEventListener("click", e => {
    const trigger = e.target.closest?.('[data-lightbox="trigger"]');
    if (trigger) {
      const gallery = trigger.closest("[data-gallery]");
      if (!gallery || gallery.closest("[data-rich-insert]")) return;
      e.preventDefault();
      const items = lightboxItems(gallery);
      const index = items.findIndex(item => item.trigger === trigger);
      openLightbox(gallery, Math.max(0, index), trigger);
      return;
    }
    if (!lightbox || !lightbox.wrapper.contains(e.target)) return;
    if (e.target.closest('[data-lightbox="close"]')) closeLightbox();
    else if (e.target.closest('[data-lightbox="prev"]')) showLightboxImage(lightbox.index - 1, -1);
    else if (e.target.closest('[data-lightbox="next"]')) showLightboxImage(lightbox.index + 1, 1);
    // A click on the background (not the image, its text or a control) closes it too
    else if (e.target === lightbox.wrapper || e.target.matches('.lightbox__stage, [data-lightbox="bg"]')) closeLightbox();
  });

  document.addEventListener("keydown", e => {
    if (!lightbox) return;
    if (e.key === "Escape") { e.preventDefault(); closeLightbox(); }
    else if (e.key === "ArrowLeft") showLightboxImage(lightbox.index - 1, -1);
    else if (e.key === "ArrowRight") showLightboxImage(lightbox.index + 1, 1);
    else if (e.key === "Tab") {
      // Keep focus inside the lightbox while it's open
      const focusable = [...lightbox.wrapper.querySelectorAll("button, a[href]")].filter(el => el.offsetParent && getComputedStyle(el).visibility !== "hidden");
      if (!focusable.length) return;
      const first = focusable[0], last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  // Swipe sideways on the big image to move between images (not the backdrop: a click there closes it). Touch uses
  // touch events: a finger moving sideways is taken by the browser as a pan, which cancels the pointer
  // events before the finger lifts, so a pointer-only swipe never finished on phones. Mouse uses pointers.
  let swipe = null;
  const onStage = (target) => lightbox && target.closest?.('[data-lightbox="image"]');
  const startSwipe = (x, y) => { swipe = { x, y }; };
  const endSwipe = (x, y) => {
    if (!lightbox || !swipe) return;
    const dx = x - swipe.x, dy = y - swipe.y;
    swipe = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) showLightboxImage(lightbox.index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
  };
  document.addEventListener("touchstart", e => {
    if (e.touches.length !== 1 || !onStage(e.target)) { swipe = null; return; }
    startSwipe(e.touches[0].clientX, e.touches[0].clientY);
  }, { passive: true });
  document.addEventListener("touchend", e => {
    const t = e.changedTouches[0];
    if (t) endSwipe(t.clientX, t.clientY);
  }, { passive: true });
  document.addEventListener("touchcancel", () => (swipe = null), { passive: true });
  document.addEventListener("pointerdown", e => {
    if (e.pointerType === "touch" || !onStage(e.target)) return;
    startSwipe(e.clientX, e.clientY);
  });
  document.addEventListener("pointerup", e => {
    if (e.pointerType !== "touch") endSwipe(e.clientX, e.clientY);
  });
  document.addEventListener("pointercancel", e => { if (e.pointerType !== "touch") swipe = null; });
}

// RESOURCE TEMPLATE
// The resource page's CMS bits that Webflow can't do on its own:
// [data-list-join] on a Collection List joins its items into a sentence: "A and B" for two,
// "A, B, and C" for three or more. A link in an item (an author's website) opens in a new tab, and
// goes back to plain text if the item has no URL.
// [data-date-format="month-year"] turns Webflow's date ("July 1, 2026") into "July 2026".
// [data-resource-cta] uses [data-download-link] over the file, and is hidden when there is neither.
// [data-resource-slug] on a resource card's link points it at /resources/<slug> while Webflow leaves
// it as "#" (set the link to "Current Resource" in the Designer and this steps aside).
// [data-related-list="3"] (on the Related Resources Collection List) drops the card for the page
// you're on and keeps the first 3; the section goes if none are left or none were picked.
const RESOURCE_PATH = "/resources/";

// The footer's policy links are a Legal Collection List whose link isn't bound, so Webflow leaves them as "#".
// Each goes to its page by name ("Terms & Conditions" -> /legal/terms-conditions). Set the link to "Current
// Legal" in the Designer and this steps aside.
function initLegalLinks(scope = document) {
  scope.querySelectorAll(".footer__legal a").forEach(link => {
    if ((link.getAttribute("href") || "#") !== "#") return;
    const slug = link.textContent.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (slug) link.setAttribute("href", "/legal/" + slug);
  });
}

function initResourceTemplate(scope = document) {
  scope.querySelectorAll("a[data-resource-slug]").forEach(link => {
    const slug = link.getAttribute("data-resource-slug");
    if (slug && (link.getAttribute("href") || "#").startsWith("#")) link.setAttribute("href", RESOURCE_PATH + slug);
  });

  // The featured card's own link covers the card, so a click anywhere opens the resource. Name it after the
  // resource, and leave its Learn more button (underneath, href="#") as just a picture of one: not a second link.
  // The title comes straight after the page's h1, so it counts as level 2 (an h2 would change its size)
  scope.querySelectorAll(".featured-resources__link").forEach(link => {
    const title = link.parentElement.querySelector(".featured-resources__title");
    if (title) {
      link.setAttribute("aria-label", splitText.get(title) || title.textContent.trim());
      title.setAttribute("aria-level", "2");
    }
    const btn = link.parentElement.querySelector('[data-arrow-btn][href="#"]');
    if (btn) {
      btn.removeAttribute("href");
      btn.setAttribute("aria-hidden", "true");
      btn.setAttribute("role", "presentation");
    }
  });

  scope.querySelectorAll("[data-list-join]").forEach(list => {
    if (list.dataset.listJoinReady) return;
    list.dataset.listJoinReady = "true";
    const items = [...list.children];
    items.forEach((item, i) => {
      item.querySelectorAll("a").forEach(link => {
        const href = link.getAttribute("href");
        if (!href || href === "#") {
          link.removeAttribute("href");
        } else if (/^https?:/.test(href) && new URL(href).host !== window.location.host) {
          link.setAttribute("target", "_blank");
          link.setAttribute("rel", "noopener noreferrer");
        }
      });
      // Each item is an inline-block with white-space: nowrap (set in the Designer), so a line only
      // breaks between names, and its margin-right (0 on the last) is the space after it, which the
      // Designer shows too. The comma goes on the end of a name ("A, B, and C" — none for two), and
      // "and" on the front of the last one, so it never sits at the end of a line on its own.
      const last = i === items.length - 1;
      if (!last && items.length > 2) item.appendChild(document.createTextNode(","));
      if (last && i > 0) item.insertBefore(document.createTextNode("and "), item.firstChild);
    });
  });

  scope.querySelectorAll('[data-date-format="month-year"]').forEach(el => {
    if (el.dataset.dateReady) return;
    el.dataset.dateReady = "true";
    const date = new Date(el.textContent.trim());
    if (!isNaN(date)) el.textContent = date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  });

  // The button's Link is bound to the Download File; [data-download-link] (bound to Download Link)
  // wins when it's set. Empty button text falls back to "Download"; no file or link hides the bar.
  scope.querySelectorAll("[data-resource-cta]").forEach(cta => {
    const link = cta.querySelector("a");
    if (!link) return (cta.style.display = "none");
    const url = (cta.getAttribute("data-download-link") || "").trim();
    if (url && url !== "#") {
      link.setAttribute("href", url);
      if (/^https?:/.test(url) && new URL(url, window.location.href).host !== window.location.host) {
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener noreferrer");
      }
    }
    const href = link.getAttribute("href");
    if (!href || href === "#") return (cta.style.display = "none");
    const label = link.querySelector(".btn__span") || link;
    if (!label.textContent.trim()) {
      label.textContent = "Download";
      label.classList.remove("w-dyn-bind-empty");
    }
  });

  // On the Collection List wrapper (always rendered): with nothing picked in Related Resources,
  // Webflow leaves out the items list, and the section goes
  scope.querySelectorAll("[data-related-list]").forEach(wrap => {
    if (wrap.dataset.relatedReady) return;
    wrap.dataset.relatedReady = "true";
    const keep = parseInt(wrap.getAttribute("data-related-list"), 10) || 3;
    const list = wrap.matches(".w-dyn-items") ? wrap : wrap.querySelector(".w-dyn-items");
    const here = window.location.pathname.replace(/\/$/, "");
    [...(list ? list.children : [])].forEach(item => {
      const link = item.querySelector("a[href]");
      if (link && new URL(link.href, window.location.href).pathname.replace(/\/$/, "") === here) item.remove();
    });
    if (list) [...list.children].slice(keep).forEach(item => item.remove());
    // Nothing picked (or only this page): same-category resources instead, or the section goes
    if (!list || !list.children.length) fillRelatedByCategory(wrap, wrap.closest("section"), keep, here);
  });
}

// Related Resources left empty: the list is filled with up to `keep` other resources in the same category
// as this one (topped up with others when the category is short), taken from the Resources page (every resource is there, in its order, each card with its
// data-resource-category and data-resource-slug). Each card is copied into the related item markup
// (related__item > related__link > the card) and set up like the rest of the page.
async function fillRelatedByCategory(wrap, section, keep, here) {
  if (!section) return;
  const hide = () => { section.style.display = "none"; if (hasScrollTrigger) ScrollTrigger.refresh(); };
  const category = document.querySelector(".resource-hero__tag")?.textContent.trim().toLowerCase();
  if (!category) return hide();
  let doc;
  try {
    doc = new DOMParser().parseFromString(await (await fetch("/resources")).text(), "text/html");
  } catch (e) { return hide(); }
  if (!wrap.isConnected) return; // left the page while it loaded
  // Same category first; a category with fewer than `keep` others is topped up with the next resources
  const others = [...doc.querySelectorAll("[data-resource-item]")].filter(item => {
    const slug = item.querySelector("[data-resource-slug]")?.getAttribute("data-resource-slug");
    return slug && `/resources/${slug}` !== here;
  });
  const sameCategory = (item) => item.querySelector(".resources__tag")?.textContent.trim().toLowerCase() === category;
  const items = [...others.filter(sameCategory), ...others.filter(item => !sameCategory(item))].slice(0, keep);
  if (!items.length) return hide();

  const list = document.createElement("div");
  list.className = "related__list w-dyn-items";
  list.setAttribute("role", "list");
  list.setAttribute("data-reveal", "children");
  items.forEach(item => {
    const slug = item.querySelector("[data-resource-slug]").getAttribute("data-resource-slug");
    const card = item.querySelector(".resources__card");
    card.querySelector(".resources__card__link")?.remove(); // the related link wraps the whole card instead
    const link = document.createElement("a");
    link.className = "related__link w-inline-block";
    link.href = `/resources/${slug}`;
    link.setAttribute("data-resource-slug", slug);
    link.append(document.importNode(card, true));
    // Same image parallax as the template's own related cards (set there in the Designer)
    link.querySelector(".resources__image__wrap")?.setAttribute("data-parallax", "trigger");
    link.querySelectorAll(".resources__image__wrap > .image__full, .resources__graphic__svg")
      .forEach(el => el.setAttribute("data-parallax", "target"));
    const li = document.createElement("div");
    li.className = "related__item w-dyn-item";
    li.setAttribute("role", "listitem");
    li.append(link);
    list.append(li);
  });
  wrap.querySelector(".w-dyn-empty")?.remove();
  wrap.querySelector(".w-dyn-items")?.remove();
  wrap.append(list);

  initVariants(list);
  initUnderlineLines(list);
  initScrollReveals(sectionScope(list));
  initGlobalParallax(document); // again, now with these cards
  if (hasLenis) lenis.resize();
  if (hasScrollTrigger) ScrollTrigger.refresh();
}

// SOCIAL SHARE
// [data-social-share] wraps share buttons, each with data-social-share-type (facebook, x, linkedin,
// threads, whatsapp, messenger, reddit, pinterest, telegram, mail or clipboard). The link shared is the
// group's data-social-share-link, or this page; the text is data-social-share-title, or the page's
// og:title / h1 / title. Messenger opens the app on phones; on desktop it needs a Facebook App ID in
// data-social-share-fb-app-id on the group for Facebook's send dialog, otherwise it uses the
// browser's share sheet (or Facebook's sharer where there isn't one).
// Read at click time, so it's right after a page transition. Clipboard copies the link and swaps its
// icon for the [data-social-share-success] tick for 2s. On hover the button grows and the others shrink.
function initSocialShare(scope = document) {
  const isTouch = window.matchMedia("(pointer: coarse)").matches;
  let fbAppId = null;
  const shareHref = (type, url, title) => {
    const u = encodeURIComponent(url);
    const t = encodeURIComponent(title);
    switch (type) {
      case "facebook": return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
      case "x": return `https://twitter.com/intent/tweet?url=${u}&text=${t}`;
      // The compose box with the title and link already in the post: share-offsite only shows a link when
      // LinkedIn can fetch the page for its preview card, which often leaves the post empty
      case "linkedin": return `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(`${title} ${url}`)}`;
      case "threads": return `https://www.threads.net/intent/post?text=${t}&url=${u}`;
      case "whatsapp": return `https://wa.me/?text=${t}%20${u}`;
      case "messenger":
        if (isTouch) return `fb-messenger://share/?link=${u}`;
        if (fbAppId) return `https://www.facebook.com/dialog/send?app_id=${encodeURIComponent(fbAppId)}&link=${u}&redirect_uri=${u}`;
        return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
      case "reddit": return `https://www.reddit.com/submit?url=${u}&title=${t}`;
      case "pinterest": return `https://pinterest.com/pin/create/button/?url=${u}&description=${t}`;
      case "telegram": return `https://t.me/share/url?url=${u}&text=${t}`;
      case "mail": return `mailto:?subject=${t}&body=${u}`;
      default: return null;
    }
  };
  const canHover = window.matchMedia("(hover: hover)").matches;

  scope.querySelectorAll("[data-social-share]").forEach(group => {
    if (group.dataset.socialShareReady) return;
    group.dataset.socialShareReady = "true";
    const buttons = [...group.querySelectorAll("[data-social-share-type]")];
    const url = () => group.getAttribute("data-social-share-link") || window.location.href.split("#")[0];
    const title = () => group.getAttribute("data-social-share-title")
      || document.querySelector('meta[property="og:title"]')?.content
      || document.querySelector("h1")?.textContent.trim()
      || document.title;
    const appId = group.getAttribute("data-social-share-fb-app-id");

    buttons.forEach(button => {
      const type = button.getAttribute("data-social-share-type");
      button.setAttribute("data-barba-prevent", "self");

      if (type === "clipboard") {
        const success = button.querySelector("[data-social-share-success]");
        const icons = [...button.children].filter(el => el !== success);
        const label = button.getAttribute("aria-label") || "Copy link";
        let resetCall;
        // The link icon slides up out of the button (it clips) as the tick slides up in from below, and back
        // after 2s. The tick waits below, hidden by the Designer until this runs.
        const SLIDE = { duration: 0.4, ease: "osmo", overwrite: true };
        const showTick = (on) => {
          if (!success) return;
          if (reducedMotion) {
            gsap.set(icons, { autoAlpha: on ? 0 : 1 });
            gsap.set(success, { yPercent: 0, autoAlpha: on ? 1 : 0 });
            return;
          }
          gsap.to(icons, { yPercent: on ? -200 : 0, ...SLIDE });
          gsap.to(success, { yPercent: on ? 0 : 200, ...SLIDE });
          // The tick is the form checkbox's: as it lands its check draws in (the short leg, then the long one
          // with an overshoot) and the square jumps to 1.25x and back, like checking the privacy box
          if (!on) return;
          const box = success.querySelector("[data-share-tick-box]");
          const check = success.querySelector("[data-share-tick-check]");
          if (check && typeof DrawSVGPlugin !== "undefined") {
            gsap.timeline({ delay: 0.15 })
              .fromTo(check, { drawSVG: "0% 0%" }, { drawSVG: "0% 35%", duration: 0.2, ease: "power2.inOut" })
              .to(check, { drawSVG: "0% 100%", duration: 0.4, ease: "back.out(2)" });
          }
          if (box) {
            gsap.timeline({ delay: 0.15 })
              .fromTo(box, { scale: 1, svgOrigin: "10 10" }, { scale: 1.25, duration: 0.2, ease: "power2.out" })
              .to(box, { scale: 1, duration: 0.2, ease: "power2.in" });
          }
        };
        if (success && !reducedMotion) {
          gsap.set(success, { yPercent: 200, autoAlpha: 1 });
          const check = success.querySelector("[data-share-tick-check]");
          if (check && typeof DrawSVGPlugin !== "undefined") gsap.set(check, { drawSVG: "0% 0%" });
        }
        button.addEventListener("click", e => {
          e.preventDefault();
          if (!navigator.clipboard) return;
          navigator.clipboard.writeText(url()).then(() => {
            button.setAttribute("aria-label", "Link copied");
            showTick(true);
            if (resetCall) resetCall.kill();
            resetCall = gsap.delayedCall(2, () => {
              button.setAttribute("aria-label", label);
              showTick(false);
            });
          });
        });
        return;
      }

      // Real links, so middle-click works too; refreshed on click in case the page has changed
      const setHref = () => {
        fbAppId = appId;
        const href = shareHref(type, url(), title());
        if (href) button.setAttribute("href", href);
      };
      setHref();
      // mailto: and the Messenger app link open in place; the rest open the site in a new tab
      const opensApp = type === "mail" || (type === "messenger" && isTouch);
      if (!opensApp) {
        button.setAttribute("target", "_blank");
        button.setAttribute("rel", "noopener noreferrer");
      }
      button.addEventListener("click", e => {
        setHref();
        // Desktop Messenger with no App ID: the browser's share sheet (it lists Messenger where installed)
        if (type === "messenger" && !isTouch && !appId && navigator.share) {
          e.preventDefault();
          navigator.share({ title: title(), url: url() }).catch(() => {});
        }
      });
    });

    if (!canHover || reducedMotion) return;
    const hoverTween = { duration: 0.4, ease: "osmo", overwrite: "auto" };
    buttons.forEach(button => {
      button.addEventListener("pointerenter", () => {
        gsap.to(buttons.filter(b => b !== button), { scale: 0.9, ...hoverTween });
        gsap.to(button, { scale: 1.1, ...hoverTween });
      });
    });
    group.addEventListener("pointerleave", () => gsap.to(buttons, { scale: 1, ...hoverTween }));
  });
}

// CURRENT YEAR
// [data-current-year] (the span around the year in the footer ©) is set to this year, so it never goes stale.
function initCurrentYear(scope = document) {
  const year = String(new Date().getFullYear());
  scope.querySelectorAll("[data-current-year]").forEach(el => { el.textContent = year; });
}

function initVariants(scope = document) {
  scope.querySelectorAll("[data-variant]").forEach(el => {
    const slug = (el.getAttribute("data-variant") || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (slug) el.classList.add(`is__${slug}`);
  });
  scope.querySelectorAll('[data-cover="true"]').forEach(el => {
    if (el.classList.contains("w-condition-invisible") || getComputedStyle(el).display === "none") return;
    [...el.parentElement.children].forEach(sib => {
      if (sib !== el && sib.tagName === "IMG") sib.style.display = "none";
    });
  });
}

function initCountLayouts(scope = document) {
  scope.querySelectorAll("[data-count-list]").forEach(list => {
    const max = parseInt(list.getAttribute("data-count-list"), 10) || Infinity;
    const disableMQ = COUNT_DISABLE_MQ[list.getAttribute("data-count-disable")];
    const off = disableMQ && window.matchMedia(disableMQ).matches;
    const count = off ? 1 : Math.min(list.children.length, max);
    [list, ...list.querySelectorAll("[data-count-target]")].forEach(el => {
      [...el.classList].filter(c => countClassRE.test(c)).forEach(c => el.classList.remove(c));
      if (count > 1) el.classList.add(`is__${count}`);
    });
  });

  // Once per session: re-apply when the screen crosses a disable size (the lists are looked up fresh each
  // time, so this keeps working across Barba page changes), then let ScrollTrigger re-measure the new layout
  if (countLayoutsWatching) return;
  countLayoutsWatching = true;
  Object.values(COUNT_DISABLE_MQ).forEach(mq => {
    window.matchMedia(mq).addEventListener?.("change", () => {
      if (!document.querySelector("[data-count-disable]")) return;
      initCountLayouts(document);
      if (hasScrollTrigger) ScrollTrigger.refresh();
    });
  });
}

function initModals() {
  if (modalsInitialized) return;
  modalsInitialized = true;

  document.addEventListener("click", (e) => {
    const target = e.target.closest("[data-modal-target]");
    if (target) {
      e.preventDefault(); // the card's own "#" button shouldn't jump the page
      openModal(target);
      return;
    }
    if (e.target.closest("[data-modal-close]")) closeModals();

    // A "#" link button inside a form (e.g. the arrow Button component) submits it. A native submit
    // button can't hold the arrow icon; requestSubmit() still runs validation and Webflow's form handler.
    // Not inside [data-submit]: initFormValidation validates those forms before submitting.
    const submitLink = e.target.closest('form a[href="#"]');
    if (submitLink && !submitLink.closest("[data-submit]")) {
      e.preventDefault();
      submitLink.closest("form").requestSubmit();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") return closeModals();
    const modal = document.querySelector('[data-modal-group-status="active"]:not([data-modal-closing]) [data-modal-status="active"]');
    if (!modal) return;
    if ((e.key === "Enter" || e.key === " ") && e.target.closest?.('[data-modal-close][role="button"]')) {
      e.preventDefault();
      closeModals();
    } else if (e.key === "Tab") {
      // Keep focus inside the modal while it's open
      const focusable = [...modal.querySelectorAll('a[href], button, input, select, textarea, [tabindex="0"]')]
        .filter(el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length && getComputedStyle(el).visibility !== "hidden");
      if (!focusable.length) return e.preventDefault();
      const first = focusable[0], last = focusable[focusable.length - 1];
      const at = document.activeElement;
      const outside = !modal.contains(at) || at === modal;
      if (e.shiftKey && (outside || at === first)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (outside || at === last)) { e.preventDefault(); first.focus(); }
    }
  });

  // Deferred: the smoke settings below aren't declared yet while this first runs. Straight after the script
  // while the preloader is up (its logo leaves as smoke); otherwise at an idle moment
  if (preloadGate) setTimeout(buildSmokeVariants, 0);
  else if ("requestIdleCallback" in window) requestIdleCallback(buildSmokeVariants, { timeout: 2000 });
  else setTimeout(buildSmokeVariants, 200);
}

// MODAL SMOKE ... the dark overlay ([data-modal-group-status] > [data-modal-close]) rolls in as smoke
// as a modal opens (SMOKE_FROM: "bottom" rises bottom to top, "edges" closes in from every side like
// a vignette); the card then fades up once it has filled. The mask is a sprite of SMOKE_FRAMES frames drawn
// once here into a canvas; the style below steps through it. It's only added once the sprite is
// ready, so until then (or with reduced motion) the overlay just fades as before. Closing keeps the
// last, solid frame so the overlay fades out as it always has.
// A second set of smoke, sweeping in from the right (SMOKE_IMAGE_FROM), swaps images in the hero cycle, the
// tab cycle and the gallery lightbox (the hero cycle uses the rising set on tablet and down): while an image is "previous" the new "active" one smokes in on top of
// it, and the previous stays solid underneath (no crossfade).
// There are SMOKE_VARIANTS sprites (--smoke-0, --smoke-1, ...), each from a different patch of the same
// noise, so every swap and every modal picks a random one, never the same as the last (pickSmoke). The
// image set is --smoke-image-0, --smoke-image-1, ... (pickSmoke(el, "image")).
const SMOKE_VARIANTS = 5;
const SMOKE_IMAGE_DURATION = 2.1; // seconds; the tab cycle waits for this before hiding the old image
const SMOKE_IMAGE_FRAMES = 56;
const SMOKE_OVERLAY_DURATION = 1.5; // seconds; the modal overlay and lightbox backdrop, a little quicker than the images (fill ~0.75s)
const SMOKE_OVERLAY_OUT_DURATION = SMOKE_OVERLAY_DURATION - 0.15; // closing runs 0.15s quicker than opening
const SMOKE_IMAGE_EASE = 2; // ease-out power for the sweep (2 = power2.out): the fill it gives eases like the page
                             // transition's reveal (power4.out), fast in, then a long settle, done ~1s in
const SMOKE_FROM = "bottom";      // the overlays: rises bottom to top
const SMOKE_IMAGE_FROM = "right"; // the image swaps: sweeps in right to left
const SMOKE_W = 240, SMOKE_H = 136; // one frame of the sprite (smokePixels uses the same numbers)
const SMOKE_MASK = `var(--smoke, var(--smoke-0)) 100% 0 / ${SMOKE_FRAMES * 100}% 100% no-repeat`;
const SMOKE_IMAGE_MASK = `var(--smoke, var(--smoke-image-0)) 100% 0 / ${SMOKE_IMAGE_FRAMES * 100}% 100% no-repeat`;
const SMOKE_CSS = `
[data-modal-group-status] > [data-modal-close] {
  -webkit-mask: ${SMOKE_MASK};
  mask: ${SMOKE_MASK};
}
[data-modal-group-status="active"] > [data-modal-close] {
  animation: modal-smoke ${SMOKE_OVERLAY_DURATION}s steps(${SMOKE_FRAMES}, jump-none) both;
}
[data-modal-group-status="active"] [data-modal-name][data-modal-status="active"] {
  animation: modal-card-in 0.5s cubic-bezier(0.625, 0.05, 0, 1) 0.5s both;
}
:has(> [data-image-cycle-item="previous"]) > [data-image-cycle-item="active"] {
  -webkit-mask: ${SMOKE_IMAGE_MASK};
  mask: ${SMOKE_IMAGE_MASK};
  animation: modal-smoke ${SMOKE_IMAGE_DURATION}s steps(${SMOKE_IMAGE_FRAMES}, jump-none) both;
  transition: none;
  opacity: 1;
}
:has(> [data-image-cycle-item="active"]) > [data-image-cycle-item="previous"] {
  transition: none;
  opacity: 1;
}
/* Gallery lightbox: the backdrop smokes in and out like the overlay above; a new image smokes in over the old */
[data-lightbox="bg"] {
  -webkit-mask: ${SMOKE_MASK};
  mask: ${SMOKE_MASK};
}
[data-lightbox-status="open"] > [data-lightbox="bg"] {
  animation: modal-smoke ${SMOKE_OVERLAY_DURATION}s steps(${SMOKE_FRAMES}, jump-none) both;
}
[data-lightbox-status="closing"] > [data-lightbox="bg"] {
  -webkit-mask: ${SMOKE_MASK}, linear-gradient(#000, #000);
  -webkit-mask-composite: xor;
  mask: ${SMOKE_MASK}, linear-gradient(#000, #000);
  mask-composite: exclude;
  animation: modal-smoke-clear ${SMOKE_OVERLAY_OUT_DURATION}s steps(${SMOKE_FRAMES}, jump-none) 0.15s both;
}
[data-lightbox-incoming] {
  -webkit-mask: ${SMOKE_IMAGE_MASK};
  mask: ${SMOKE_IMAGE_MASK};
  animation: modal-smoke ${SMOKE_IMAGE_DURATION}s steps(${SMOKE_IMAGE_FRAMES}, jump-none) both;
}
/* Closing: the card fades first, then clear space rises from the bottom through the overlay. Same frames
   played forward, but the mask is inverted (the sprite XOR a solid layer), so the smoke shape is the gap */
[data-modal-closing] > [data-modal-close] {
  -webkit-mask: ${SMOKE_MASK}, linear-gradient(#000, #000);
  -webkit-mask-composite: xor;
  mask: ${SMOKE_MASK}, linear-gradient(#000, #000);
  mask-composite: exclude;
  animation: modal-smoke-clear ${SMOKE_OVERLAY_OUT_DURATION}s steps(${SMOKE_FRAMES}, jump-none) 0.15s both;
}
/* First-visit preloader: clears like the modal overlay closing, a little slower over the whole screen.
   "ready" puts the inverted mask on at its first (solid) frame before "leaving" plays it */
[data-preloader-status] {
  -webkit-mask: ${SMOKE_MASK}, linear-gradient(#000, #000);
  -webkit-mask-composite: xor;
  mask: ${SMOKE_MASK}, linear-gradient(#000, #000);
  mask-composite: exclude;
  -webkit-mask-position: 0% 0, 0 0;
  mask-position: 0% 0, 0 0;
}
[data-preloader-status="leaving"] {
  animation: modal-smoke-clear 1s steps(${SMOKE_FRAMES}, jump-none) both;
}
/* Preloader logo (panels exit): clears right to left as the image smoke, inverted */
[data-preloader-logo] {
  -webkit-mask: ${SMOKE_IMAGE_MASK}, linear-gradient(#000, #000);
  -webkit-mask-composite: xor;
  mask: ${SMOKE_IMAGE_MASK}, linear-gradient(#000, #000);
  mask-composite: exclude;
  -webkit-mask-position: 0% 0, 0 0;
  mask-position: 0% 0, 0 0;
}
[data-preloader-logo="leaving"] {
  animation: modal-smoke-clear ${PRELOADER_LOGO_SMOKE}s steps(${SMOKE_IMAGE_FRAMES}, jump-none) both;
}
/* Swapping one modal for another (openModal): the old card fades out, then the new group takes over with its
   overlay already solid, so only the cards change */
[data-modal-group-status][data-modal-swap] {
  transition: none;
}
[data-modal-swap="in"][data-modal-group-status="active"] > [data-modal-close] {
  animation: none;
}
[data-modal-swap="in"][data-modal-group-status="active"] [data-modal-name][data-modal-status="active"] {
  animation-delay: 0s;
}
[data-modal-swap="out"][data-modal-group-status="active"] [data-modal-name][data-modal-status="active"],
[data-modal-closing] [data-modal-name][data-modal-status="active"] {
  animation: modal-card-out 0.3s cubic-bezier(0.625, 0.05, 0, 1) both;
}
@keyframes modal-card-out {
  from { opacity: 1; translate: 0 0; }
  to { opacity: 0; translate: 0 1.5em; }
}
@keyframes modal-smoke-clear {
  from { -webkit-mask-position: 0% 0, 0 0; mask-position: 0% 0, 0 0; }
  to { -webkit-mask-position: 100% 0, 0 0; mask-position: 100% 0, 0 0; }
}
@keyframes modal-card-in {
  from { opacity: 0; translate: 0 1.5em; }
  to { opacity: 1; translate: 0 0; }
}
@keyframes modal-smoke {
  from { -webkit-mask-position: 0% 0; mask-position: 0% 0; }
  to { -webkit-mask-position: 100% 0; mask-position: 100% 0; }
}`;
// Draws the variants one after another in a Web Worker, so the ~0.4s of maths per sprite never
// blocks the page (it made the hero intro stutter). The page only turns each finished set of pixels
// into an image. The style goes in with the first one.
function buildSmokeVariants() {
  if (rmMQ.matches || !window.Worker) return;
  const src = `${smokePixels.toString()}
onmessage = (e) => {
  const { seed, frames, from, ease } = e.data;
  const data = smokePixels(seed, frames, from, ease);
  postMessage({ data }, [data.buffer]);
};`;
  const url = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
  let worker;
  try { worker = new Worker(url); } catch (err) { URL.revokeObjectURL(url); return; }

  // Variant 0 of each set first (the modals and the images need one), then the rest
  const overlay = { from: SMOKE_FROM, frames: SMOKE_FRAMES, ease: SMOKE_IMAGE_EASE }; // timed like the image swaps
  const image = { from: SMOKE_IMAGE_FROM, frames: SMOKE_IMAGE_FRAMES, ease: SMOKE_IMAGE_EASE, image: true };
  // The preloader's logo needs an image smoke first
  const jobs = preloadGate ? [{ seed: 0, ...image }, { seed: 0, ...overlay }] : [{ seed: 0, ...overlay }, { seed: 0, ...image }];
  for (let seed = 1; seed < SMOKE_VARIANTS; seed++) jobs.push({ seed, ...overlay }, { seed: seed + 10, ...image });
  let job;
  const request = () => { job = jobs.shift(); worker.postMessage({ seed: job.seed, frames: job.frames, from: job.from, ease: job.ease }); };
  const finish = () => { worker.terminate(); URL.revokeObjectURL(url); };
  worker.onerror = finish;
  // (each sprite restyles the whole page, so one that arrives while the hero's text is animating waits for it)
  worker.onmessage = ({ data: { data } }) => afterIntro(() => {
    const done = job;
    const canvas = document.createElement("canvas");
    canvas.width = SMOKE_W * done.frames;
    canvas.height = SMOKE_H;
    canvas.getContext("2d").putImageData(new ImageData(data, canvas.width, SMOKE_H), 0, 0);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = `url("${URL.createObjectURL(blob)}")`;
      if (done.image) document.documentElement.style.setProperty(`--smoke-image-${imageSmokeCount++}`, url);
      else document.documentElement.style.setProperty(`--smoke-${smokeCount++}`, url);
      // The style goes in with the first sprite of either set (everything that uses it checks its own set's count)
      if (!document.getElementById("smoke-css")) {
        const style = document.createElement("style");
        style.id = "smoke-css";
        style.textContent = SMOKE_CSS;
        document.head.appendChild(style);
      }
    });
    if (jobs.length) request();
    else finish();
  });
  request();
}

// Give el (an overlay, or with set "image" an incoming image) a random smoke, never the one used last
function pickSmoke(el, set) {
  const image = set === "image";
  const count = image ? imageSmokeCount : smokeCount;
  if (!el) return;
  if (count < 2) {
    if (count) el.style.setProperty("--smoke", `var(--smoke-${image ? "image-" : ""}0)`);
    return;
  }
  const last = image ? lastImageSmoke : lastSmoke;
  let i;
  do { i = Math.floor(Math.random() * count); } while (i === last);
  if (image) lastImageSmoke = i;
  else lastSmoke = i;
  el.style.setProperty("--smoke", `var(--smoke-${image ? "image-" : ""}${i})`);
}

// Runs inside the worker (it's sent there as text), so it must stay self-contained: no outside names.
function smokePixels(seed, frames, from, ease) {
  const W = 240, H = 136; // SMOKE_W, SMOKE_H
  const ox = seed * 7.31, oy = seed * 3.77; // each variant reads a different patch of the noise
  // Smooth value noise, a few octaves, with domain warping for wispy edges
  const rand = (x, y) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = rand(xi, yi), b = rand(xi + 1, yi), c = rand(xi, yi + 1), d = rand(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x, y) => {
    let sum = 0, amp = 0.5;
    for (let o = 0; o < 4; o++) { sum += amp * noise(x, y); x *= 2; y *= 2; amp *= 0.5; }
    return sum / 0.9375;
  };

  const width = W * frames;
  const data = new Uint8ClampedArray(width * H * 4);
  const soft = 0.14;

  for (let f = 0; f < frames; f++) {
    const step = f / (frames - 1);
    // 0 → 1 across the reveal: even steps, or eased out by the given power (most of the sweep early)
    const p = ease ? 1 - Math.pow(1 - step, ease) : step;
    // Sweeps past the whole field (~0.1–1), so every wisp has filled before the last frame (stopping short
    // left the last of them see-through, then snapping solid at the end)
    const t = 0.05 + p * (0.95 + soft);
    const drift = p * 0.8;                             // the smoke keeps churning as it spreads
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const nx = (x / W) * 4 + ox, ny = (y / H) * 2.3 + oy;
        const wx = fbm(nx + 3.1 + drift, ny) - 0.5, wy = fbm(nx - 1.7, ny + 5.2 - drift) - 0.5;
        let field;
        if (from === "edges") {
          const n = fbm(nx + wx * 1.6, ny + wy * 1.6);
          const dx = (x / W - 0.5) * 2, dy = (y / H - 0.5) * 2;
          const d = Math.sqrt(dx * dx + dy * dy) / Math.SQRT2; // 0 at the centre, 1 in the corners
          field = 0.45 * n + 0.55 * (1 - d);                  // edges first, closing on the centre
        } else if (from === "right") {
          const n = fbm(nx + wx * 1.6 + drift, ny + wy * 1.6); // the plumes drift left as they spread
          field = 0.45 * n + 0.55 * (1 - x / W);                 // right first, rolling leftward
        } else {
          const n = fbm(nx + wx * 1.6, ny + wy * 1.6 + drift); // the plumes rise as they spread
          field = 0.45 * n + 0.55 * (1 - y / H);                 // bottom first, rolling upward
        }
        let a = (t - field) / soft + 0.5;
        a = a < 0 ? 0 : a > 1 ? 1 : a * a * (3 - 2 * a);
        const i = (y * width + f * W + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = 255;
        data[i + 3] = p === 1 ? 255 : Math.round(a * 255);
      }
    }
  }
  return data;
}

// Modal content in – a modal with an icon marked data-modal-icon="name" (the form success card) plays its
// content in once the card has faded up (modal-card-in: 0.45s delay + 0.5s): the icon draws in as one line,
// the text rises line by line out of masks, then the close button fades in. Everything is set to its start
// pose as the modal opens, while the card is still hidden.
// The icon is a filled shape, so it's drawn through a mask: a thick stroke along the shape's centre line
// (its guide, in the SVG's viewBox units) draws on with DrawSVG and shows the real shape as it goes. The
// mask comes off once it's drawn.
const MODAL_CONTENT_AT = 0.9; // s after opening: the card is all but settled (modal-card-in: 0.5s delay + 0.5s)
const modalIconGuides = {
  // The success icon (viewBox 0 0 86 65): down the frame's left side, along the bottom, up the right, back
  // along the top, then round the bowl from left to right. Each band is about 7.4 wide.
  success: { width: 11, d: "M3.7 28V61.3H82.3V3.7H3.7C3.7 26 21 43.3 43 43.3C65 43.3 82.3 26 82.3 3.7" }
};
const modalContent = new Map(); // modal -> { tl, mask, splits }
function playModalContent(modal, delay = MODAL_CONTENT_AT) {
  const icon = modal.querySelector("[data-modal-icon]");
  if (!icon) return;
  const ns = "http://www.w3.org/2000/svg";
  const prev = modalContent.get(modal);
  prev?.tl.kill();
  prev?.cleanup?.();
  prev?.splits.forEach(sp => sp.revert());

  const svg = icon.querySelector("svg");
  const guide = modalIconGuides[icon.getAttribute("data-modal-icon")];
  const paths = svg ? [...svg.querySelectorAll(":scope > path")] : [];
  const texts = [...modal.querySelectorAll("p, h1, h2, h3, h4, h5, h6")].filter(el => !icon.contains(el));
  const btns = [...modal.querySelectorAll("[data-modal-close]")];
  gsap.killTweensOf(btns);
  if (reducedMotion || typeof DrawSVGPlugin === "undefined") {
    gsap.set(btns, { clearProps: "opacity,visibility" });
    modalContent.set(modal, { tl: gsap.timeline(), splits: [] });
    return;
  }

  // The mask: the guide stroked white, drawn on over the timeline
  let stroke = null, cleanup = null;
  if (svg && guide && paths.length) {
    const mask = document.createElementNS(ns, "mask");
    mask.id = `modal-icon-${Date.now().toString(36)}`;
    mask.setAttribute("maskUnits", "userSpaceOnUse");
    stroke = mask.appendChild(document.createElementNS(ns, "path"));
    Object.entries({ d: guide.d, fill: "none", stroke: "#fff", "stroke-width": guide.width, "stroke-linecap": "square", "stroke-linejoin": "miter" })
      .forEach(([k, v]) => stroke.setAttribute(k, v));
    svg.prepend(mask);
    paths.forEach(path => path.setAttribute("mask", `url(#${mask.id})`));
    cleanup = () => { paths.forEach(path => path.removeAttribute("mask")); mask.remove(); };
    gsap.set(stroke, { drawSVG: "0% 0%" });
  }

  const splits = texts.map(el => createSplit(el, { type: "lines", mask: "lines" }));
  const textLines = splits.flatMap(sp => sp.lines);
  gsap.set(textLines, { yPercent: 110 });
  gsap.set(btns, { autoAlpha: 0 });

  // The icon draws and the text starts rising together; the button fades in 0.7s in
  const tl = gsap.timeline({ delay, onComplete: () => cleanup?.() })
    .to(stroke, { drawSVG: "0% 100%", duration: 1.2, ease: "draw" }, 0)
    .to(textLines, { yPercent: 0, duration: 0.8, ease: "expo.out", stagger: 0.08 }, 0)
    .to(btns, { autoAlpha: 1, duration: 0.2, ease: "power1.inOut" }, 0.7);
  if (stroke) tl.fromTo(svg, { scale: 0.9, transformOrigin: "50% 50%" }, { scale: 1, duration: 1.2, ease: "expo.out", clearProps: "transform" }, 0);
  modalContent.set(modal, { tl, cleanup, splits });
}

// target: the clicked [data-modal-target] element, or a modal name (from a script, e.g. form success)
// Makes a modal a named dialog for screen readers, its close icon a real button, and moves focus into it
function focusModal(modal, opener) {
  modal.setAttribute("role", "dialog");
  modal.setAttribute("aria-modal", "true");
  modal.setAttribute("tabindex", "-1");
  modal.style.outline = "none"; // the card only holds focus for a moment; its controls keep their focus ring
  const title = modal.querySelector("h1, h2, h3, h4, h5, h6") || modal.querySelector("[data-modal-slot] > *, p");
  if (title) modal.setAttribute("aria-label", title.textContent.trim().replace(/\s+/g, " "));
  modal.querySelectorAll("[data-modal-close]:not(a, button)").forEach(el => {
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    if (!el.textContent.trim()) el.setAttribute("aria-label", "Close");
  });

  modalOpener = opener;
  // The card can't take focus until its group has switched to visible, a frame or so from now
  let tries = 0;
  const focus = () => {
    if (modalOpener !== opener || modal.contains(document.activeElement)) return;
    modal.focus({ preventScroll: true });
    if (document.activeElement !== modal && tries++ < 60) requestAnimationFrame(focus);
  };
  focus();
}

// From a script while another modal is open (the event form's success), the open card fades out first, then
// this one fades in over the same overlay. Without the smoke style (reduced motion) they just switch.
const MODAL_SWAP_MS = 300; // modal-card-out
const clearModalSwap = () => document.querySelectorAll("[data-modal-swap]").forEach(el => el.removeAttribute("data-modal-swap"));
function openModal(target, swapFrom = null) {
  const byName = typeof target === "string";
  const name = byName ? target : target.getAttribute("data-modal-target");
  const modal = document.querySelector(`[data-modal-name="${name}"]`);
  const group = modal?.closest("[data-modal-group-status]");
  if (!modal) return;

  const current = byName && !swapFrom && document.querySelector('[data-modal-group-status="active"]:not([data-modal-closing])');
  if (current && current !== group && group && smokeCount && !reducedMotion) {
    clearTimeout(modalCloseTimer);
    current.setAttribute("data-modal-swap", "out");
    modalCloseTimer = setTimeout(() => openModal(target, current), MODAL_SWAP_MS); // closing meanwhile cancels it
    return;
  }
  const opener = byName && (swapFrom || current) ? modalOpener : null; // focus goes back to what opened the first one

  clearTimeout(modalCloseTimer);   // reopening mid-close: drop the smoke-out and play the open again
  document.querySelectorAll("[data-modal-closing]").forEach(el => el.removeAttribute("data-modal-closing"));
  clearModalSwap();
  if (swapFrom) [swapFrom, group].forEach(el => el.setAttribute("data-modal-swap", "in"));
  document.querySelectorAll("[data-modal-group-status]").forEach(el => { if (el !== group) el.setAttribute("data-modal-group-status", "not-active"); });
  document.querySelectorAll("[data-modal-target], [data-modal-name]").forEach(el => el.setAttribute("data-modal-status", "not-active"));
  if (!byName) target.setAttribute("data-modal-status", "active");
  modal.setAttribute("data-modal-status", "active");

  if (!byName) fillModal(modal, target);

  pickSmoke(group?.querySelector(":scope > [data-modal-close]"));
  group?.setAttribute("data-modal-group-status", "active");
  // Safari doesn't focus a clicked link, so fall back to the one in the card that was clicked
  const focused = document.activeElement;
  focusModal(modal, opener || (focused !== document.body && focused) || (!byName && target.querySelector("a, button")) || document.body);
  playModalContent(modal, swapFrom ? MODAL_CONTENT_AT - 0.5 : undefined); // no wait for the smoke
  lenis?.stop();
}

// -----------------------------------------
// COOKIE CONSENT
// -----------------------------------------
// The banner ([data-cookie-banner], in Global / Modals) shows until the visitor picks Accept all, Reject all
// or Save. The choice is kept for COOKIE_CONSENT_DAYS, then asked again. Google Consent Mode does the rest:
// the head code sets analytics_storage to denied (or to the saved choice) before the Google tag loads, and
// this updates it, so GA only sets cookies once Statistics is allowed. Without consent the tag still sends
// cookieless pings, which GA uses to model the missing visits.
// Any element with data-cookie-action="open" (e.g. a "Cookie settings" footer link) reopens the banner with
// the choices showing. Keep the key and version in step with the head code.
// The key, version and expiry are with the settings at the top (COOKIE_CONSENT_*).

function readCookieConsent() {
  try {
    const saved = JSON.parse(localStorage.getItem(COOKIE_CONSENT_KEY));
    if (!saved || saved.v !== COOKIE_CONSENT_VERSION) return null;
    if (Date.now() - saved.at > COOKIE_CONSENT_DAYS * 864e5) return null;
    return saved;
  } catch (e) { return null; }
}

// GA's own cookies (_ga, _ga_<id>) are set on the site's top domain, so each parent domain is tried
function clearAnalyticsCookies() {
  const parts = location.hostname.split(".");
  const domains = [""];
  for (let i = 0; i < parts.length - 1; i++) domains.push("; domain=." + parts.slice(i).join("."));
  document.cookie.split(";").map(c => c.split("=")[0].trim()).filter(name => /^_ga(_|$)|^_gid$/.test(name)).forEach(name => {
    domains.forEach(domain => { document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`; });
  });
}

function applyCookieConsent(statistics) {
  window.dataLayer = window.dataLayer || [];
  const gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  gtag("consent", "update", { analytics_storage: statistics ? "granted" : "denied" });
  window.dataLayer.push({ event: "cookie_consent_update", cookie_consent_statistics: statistics });
  if (!statistics) clearAnalyticsCookies();
}

function initCookieConsent() {
  const banner = document.querySelector("[data-cookie-banner]");
  if (!banner || banner.dataset.cookieReady) return;
  banner.dataset.cookieReady = "true";

  const prefs = banner.querySelector("[data-cookie-prefs]");
  const action = name => banner.querySelector(`[data-cookie-action="${name}"]`);
  const customiseBtn = action("customise");
  const saveBtn = action("save");
  const statsSwitch = banner.querySelector('[data-cookie-switch="statistics"]');
  let opener = null;

  const setSwitch = (el, on) => {
    if (!el) return;
    el.setAttribute("aria-checked", on ? "true" : "false");
    el.classList.toggle("is__on", on);
    el.querySelector(".cookie__knob")?.classList.toggle("is__on", on);
  };

  const showPrefs = () => {
    if (!prefs) return;
    if (!prefs.dataset.accordionsReady) {
      prefs.dataset.accordionsReady = "true";
      initAccordions(prefs); // same dropdowns as the FAQs
    }
    prefs.classList.add("is__open");
    customiseBtn?.classList.add("is__hidden");
    customiseBtn?.setAttribute("aria-expanded", "true");
    saveBtn?.classList.remove("is__hidden");
  };

  const open = (withPrefs = false) => {
    const saved = readCookieConsent();
    setSwitch(statsSwitch, !!saved?.statistics);
    if (withPrefs) showPrefs();
    if (banner.classList.contains("is__open")) return;
    banner.classList.add("is__open");
    gsap.fromTo(banner, { autoAlpha: 0, y: "1em" }, { autoAlpha: 1, y: 0, duration: reducedMotion ? 0 : 0.6, ease: "osmo", overwrite: true });
  };

  const close = () => {
    gsap.to(banner, {
      autoAlpha: 0, y: "1em", duration: reducedMotion ? 0 : 0.4, ease: "osmo", overwrite: true,
      onComplete: () => {
        banner.classList.remove("is__open");
        prefs?.classList.remove("is__open");
        customiseBtn?.classList.remove("is__hidden");
        customiseBtn?.setAttribute("aria-expanded", "false");
        saveBtn?.classList.add("is__hidden");
      },
    });
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  };

  const choose = statistics => {
    try {
      localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify({ v: COOKIE_CONSENT_VERSION, statistics, at: Date.now() }));
    } catch (e) {}
    applyCookieConsent(statistics);
    close();
  };

  const run = name => {
    if (name === "customise") showPrefs();
    else if (name === "accept") choose(true);
    else if (name === "reject") choose(false);
    else if (name === "save") choose(statsSwitch?.getAttribute("aria-checked") === "true");
  };

  // The buttons are links (href="#"): captured here so neither the browser nor Barba follows them
  banner.addEventListener("click", e => {
    const btn = e.target.closest("[data-cookie-action]");
    const sw = e.target.closest("[data-cookie-switch]");
    if (btn) {
      e.preventDefault();
      e.stopPropagation();
      run(btn.getAttribute("data-cookie-action"));
    } else if (sw && sw.getAttribute("aria-disabled") !== "true") {
      setSwitch(sw, sw.getAttribute("aria-checked") !== "true");
    }
  }, true);
  banner.addEventListener("keydown", e => {
    if (e.key !== " " && e.key !== "Enter") return;
    const target = e.target.closest("[data-cookie-action], [data-cookie-switch]");
    if (!target || (e.key === "Enter" && target.matches("a"))) return; // links already click on Enter
    e.preventDefault();
    target.click();
  });

  // "Cookie settings" links anywhere on the page, including ones Barba swaps in later
  document.addEventListener("click", e => {
    const link = e.target.closest('[data-cookie-action="open"]');
    if (!link || banner.contains(link)) return;
    e.preventDefault();
    e.stopPropagation();
    opener = link;
    open(true);
    // After the fade has started: a hidden (visibility: hidden) element can't take focus
    gsap.delayedCall(0.05, () => (statsSwitch || banner.querySelector("[data-cookie-action]"))?.focus({ preventScroll: true }));
  }, true);

  if (!readCookieConsent()) afterPreload(() => open());
}

// With the smoke ready the close plays out first (data-modal-closing: card fades, clear rises from the bottom,
// MODAL_SMOKE_OUT_MS), then the group goes "not-active". The attribute stays on until the next open so
// the card and overlay stay hidden while the group's own fade finishes. instant: skip it (page leave).
const MODAL_SMOKE_OUT_MS = 900; // 0.15s delay + the visible clear (~0.7s of its eased 1.35s)
let modalCloseTimer;
function closeModals(instant = false) {
  const open = document.querySelector('[data-modal-group-status="active"]');
  const finish = () => {
    // The card stays "active" (displayed) so it fades out with the group
    document.querySelectorAll("[data-modal-target]").forEach(el => el.setAttribute("data-modal-status", "not-active"));
    document.querySelectorAll("[data-modal-group-status]").forEach(el => el.setAttribute("data-modal-group-status", "not-active"));
    if (open) lenis?.start();
  };
  if (open) {
    const opener = modalOpener;
    modalOpener = null;
    if (!instant && opener?.isConnected) opener.focus({ preventScroll: true });
  }
  clearTimeout(modalCloseTimer);
  clearModalSwap();
  if (open && !instant && smokeCount) {
    open.setAttribute("data-modal-closing", "");
    modalCloseTimer = setTimeout(finish, MODAL_SMOKE_OUT_MS);
  } else {
    if (instant) document.querySelectorAll("[data-modal-closing]").forEach(el => el.removeAttribute("data-modal-closing"));
    finish();
  }
}

function fillModal(modal, target) {
  const slot = modal.querySelector("[data-modal-slot]");
  const sources = [...target.querySelectorAll("[data-modal-copy]")];

  if (slot && sources.length) {
    slot.replaceChildren(...sources.map(source => {
      const clone = source.cloneNode(true);
      // Undo the scroll-reveal line split: createSplit keeps each original's text from before it
      const originals = [source, ...source.querySelectorAll("[data-reveal]")];
      [clone, ...clone.querySelectorAll("[data-reveal]")].forEach((el, i) => {
        if (!el.hasAttribute("data-reveal")) return;
        const text = splitText.get(originals[i]) || el.textContent;
        el.textContent = text.trim();
        ["data-reveal", "data-reveal-delay", "aria-label", "style"].forEach(a => el.removeAttribute(a));
      });
      // Undo the hover underline wrapper (initUnderlineLines): the modal title doesn't underline
      [clone, ...clone.querySelectorAll("[data-underline-lines]")].forEach(el => {
        if (!el.hasAttribute("data-underline-lines")) return;
        el.removeAttribute("data-underline-lines");
        const span = el.querySelector(":scope > [data-underline-lines-text]");
        span?.replaceWith(...span.childNodes);
      });
      [clone, ...clone.querySelectorAll("[id]")].forEach(el => el.removeAttribute("id"));
      // Drop the card's count layout (is__2 / is__3) so the modal always shows the base styles
      [clone, ...clone.querySelectorAll("[data-count-target]")].forEach(el => {
        [...el.classList].filter(c => countClassRE.test(c)).forEach(c => el.classList.remove(c));
        el.removeAttribute("data-count-target");
      });
      clone.removeAttribute("data-modal-copy");
      // Modal-only styling hook (e.g. events__description__text.is__modal)
      clone.classList.add("is__modal");
      return clone;
    }));
  }

  // Fresh form for each open, tagged with the item it's for
  const form = modal.querySelector("form");
  if (!form) return;
  const eventName = target.getAttribute("data-modal-event")
    || (sources[0] && (splitText.get(sources[0]) || sources[0].textContent).trim())
    || "";
  let hidden = form.querySelector('input[name="Event"]');
  if (!hidden) {
    hidden = document.createElement("input");
    hidden.type = "hidden";
    hidden.name = "Event";
    form.prepend(hidden);
  }
  hidden.value = eventName;

  form.reset();
  hidden.value = eventName; // reset() clears it
  const block = form.parentElement;
  form.style.display = "";
  block?.querySelectorAll(".w-form-done, .w-form-fail").forEach(el => (el.style.display = "none"));
}

// Scroll reveals, all in one queue (based on Osmo's Queued Scroll Reveal). Every reveal waits for its
// turn instead of starting the moment it scrolls in, so a section's content plays top to bottom,
// REVEAL_STAGGER apart: eyebrow, heading, text, rules, cards, form fields, button.
//   data-reveal="lines"     text rises in line by line (SplitText, masked)
//   data-reveal="rule"      a horizontal rule draws in from the left
//   data-reveal="rule-v"    a vertical rule draws down from the top (the resource quotes' left line)
//   data-reveal="item"      the element fades in and rises from 4em, or data-reveal-distance="N" em
//                           (buttons and slider arrows: 1.5; the FAQ icons: 0, a fade only) (buttons: on the Button component;
//                           member cards: on the card inside each marquee item, as the marquee moves
//                           the item itself)
//                           data-reveal-from="right" | "left" slides in sideways instead of rising (the
//                           member cards come from the right, the way the marquee moves). Ignored on the
//                           resource filter tags, which rise with their row unclipped (unclipRow)
//   data-reveal="cue"       takes its turn in the queue but doesn't animate: what's inside plays its own
//                           way on "reveal:play" (the footer logo's lines draw, no fade)
//   data-reveal="children"  each direct child is an "item" (the contact form's fields, the event and
//                           resource cards)
//   data-reveal-rule="top" | "bottom"   the element's top or bottom border draws in from the left, like a
//                           rule (the footer headings and bottom bar). Separate from data-reveal, so an
//                           element can have both: its text rises, then its border draws. The border is
//                           redrawn as a ::after (global embed) and the real one is made transparent.
//   data-reveal-order="step"   on a wrapper (Impact, the footer): reveals inside it go by data-reveal-step="N"
//                           on the element or a wrapper round it (lowest first; unset counts as last), then
//                           page order
//   data-reveal-order="position"   on a wrapper (the footer): reveals inside it that scroll in together go
//                           top left to bottom right, by where they are on screen, not page order
//   data-reveal-wait="N"    on a reveal (Why this matters' description): it starts at least N seconds after the
//                           one before it, instead of REVEAL_STAGGER, and what follows queues behind it. No wait
//                           if that one played longer ago (stacked on a phone, it scrolls in later anyway).
//                           On a wrapper it sets the gap for each reveal inside (the contact page's two buttons)
// Reveals inside an item that's revealing (an event card's title and details) don't queue on their own:
// they play with their item, a beat after it, so cards ripple in as whole units. Items inside another
// item (the form's button) are left to their parent. data-reveal-delay is no longer used: the queue's
// order sets the timing. Never inside the nav, the hero intro or a modal, which run their own animations.
// The resource filter row clips its tags (overflow hidden + a fade mask). While tags rise into it, the
// mask's box is stretched down by the rise distance (padding in, negative margin out, so nothing moves)
// and put back 1.3s after the last tag starts
const unclippedRows = new Map();
function unclipRow(row, distance) {
  const state = unclippedRows.get(row);
  if (state) state.timer.kill();
  else gsap.set(row, { paddingBottom: `${distance}em`, marginBottom: `-${distance}em` });
  unclippedRows.set(row, {
    timer: gsap.delayedCall(1.3, () => {
      unclippedRows.delete(row);
      if (row.isConnected) gsap.set(row, { clearProps: "paddingBottom,marginBottom" });
    }),
  });
}

// On first load, text below the first screen is only hidden, and split into lines afterwards, one piece per
// idle moment once the hero has played in: splitting it all at once was half the work done on page load.
// Text that scrolls in before its turn is split there and then (entry.play).
function splitLater(build) {
  lateSplits.push(build);
  if (lateSplitsRunning) return;
  lateSplitsRunning = true;
  const step = () => {
    lateSplits.shift()?.();
    if (lateSplits.length) whenQuiet(step);
    else lateSplitsRunning = false;
  };
  afterPreload(() => requestAnimationFrame(() => whenQuiet(step)));
}

function initScrollReveals(scope = document) {
  if (!hasScrollTrigger) return;

  // Every target with its type, in page order ("children" groups expand into their children)
  const targets = [];
  scope.querySelectorAll("[data-reveal]").forEach(el => {
    // [data-rich-insert]: the hidden originals of the rich-text inserts; their copies in the text reveal
    if (el.closest("[data-nav-status], [data-hero-intro], [data-modal-group-status], [data-rich-insert]")) return;
    const type = el.getAttribute("data-reveal");
    if (type === "children") [...el.children].forEach(child => targets.push({ el: child, type: "item" }));
    else if (type === "lines" || type === "rule" || type === "rule-v" || type === "item" || type === "cue") targets.push({ el, type });
  });
  scope.querySelectorAll("[data-reveal-rule]").forEach(el => {
    if (el.closest("[data-nav-status], [data-hero-intro], [data-modal-group-status]")) return;
    targets.push({ el, type: "border" });
  });
  const items = targets.filter(t => t.type === "item").map(t => t.el);
  const ownerOf = (el) => items.find(item => item !== el && item.contains(el));

  // Layout is read for every item first, then everything is written: reading between writes would make
  // the browser redo the page layout once an item (most of the cost on the resources page)
  const offSide = new Set();
  const clipCache = new Map(); // parent -> its clip box, or null when it doesn't clip sideways
  const clipOf = (p) => {
    if (!clipCache.has(p)) clipCache.set(p, getComputedStyle(p).overflowX === "visible" ? null : p.getBoundingClientRect());
    return clipCache.get(p);
  };
  // A faded item (a disabled pagination arrow) reveals to its styled opacity, not 1, or it would rise in
  // looking active and then snap down when the reveal hands it back to the stylesheet
  const restOpacity = new Map();
  if (!reducedMotion) targets.forEach(({ el, type }) => {
    if (type !== "item") return;
    const inline = el.style.opacity; // one already hidden by GSAP: read past it to the stylesheet's value
    if (inline) el.style.opacity = "";
    const opacity = parseFloat(getComputedStyle(el).opacity);
    if (inline) el.style.opacity = inline;
    if (opacity < 1) restOpacity.set(el, opacity);
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    let left = 0, right = window.innerWidth;
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const c = clipOf(p);
      if (!c) continue;
      left = Math.max(left, c.left);
      right = Math.min(right, c.right);
    }
    if (r.left >= right - 1 || r.right <= left + 1) offSide.add(el);
  });

  // Text that can be split later (splitLater). Not text inside a card, which plays with it, or a heading with
  // hover underlines, which are set up around the lines
  const late = new Set();
  if (scope === document && !reducedMotion) targets.forEach(({ el, type }) => {
    if (type !== "lines" || el.hasAttribute("data-underline-lines") || ownerOf(el)) return;
    if (el.getBoundingClientRect().top > window.innerHeight) late.add(el);
  });

  const entries = new Map(); // el -> entry
  const triggers = []; // created after every write, for the same reason
  targets.forEach(target => {
    const { el, type } = target;
    const store = type === "border" ? borderReveals : scrollReveals; // a heading can have both
    if (store.has(el) || (type !== "border" && entries.has(el))) return;
    if (reducedMotion || el.getAttribute("aria-hidden") === "true") {
      store.set(el, () => {});
      return;
    }

    const owner = ownerOf(el);
    if (owner && type === "item") { store.set(el, () => {}); return; } // the parent reveals it

    // An item that starts off the side of the screen (a marquee card further along the row), or past the
    // edge of a sideways-scrolling row that clips it (the resource filter tags), isn't hidden: it would only
    // fill the queue, and it slides into view on its own
    if (type === "item" && offSide.has(el)) { scrollReveals.set(el, () => {}); return; }

    const entry = { el, attached: [], played: false, trigger: null, play: null, destroy: null };
    // A bottom border closes what's inside its element (the FAQ list), so it goes when the element's end scrolls
    // in, after everything in it
    entry.last = type === "border" && el.getAttribute("data-reveal-rule") !== "top";
    // Resting (alt) underlines inside hidden text would show on their own, so they're held back too and
    // drawn in just after the text (the global embed's alt delay), like Whitehall's holdUnderline()
    entry.held = type === "item" || type === "lines" ? holdUnderlines(el) : [];

    if (type === "item") {
      // data-reveal-distance="1.5" rises from 1.5em instead (the buttons; 4em is a long way for something small)
      // and 0 only fades (the FAQ icons)
      const set = parseFloat(el.getAttribute("data-reveal-distance"));
      const distance = Number.isNaN(set) ? 4 : set;
      // The resource filter tags rise like everything else: their row's mask is opened up below while they
      // play (unclipRow), so nothing is cut off mid-rise
      const tagRow = el.closest("[data-resource-filter-mask]");
      const from = tagRow ? null : el.getAttribute("data-reveal-from");
      const axis = from === "right" || from === "left" ? "x" : "y";
      // Hidden with opacity only: visibility: hidden would take the links and fields inside out of the Tab order.
      // "inherit" undoes one left hidden by something else (the resource filters)
      gsap.set(el, { opacity: 0, visibility: "inherit", pointerEvents: "none", [axis]: `${from === "left" ? -distance : distance}em` });
      entry.play = () => {
        el.style.pointerEvents = "";
        if (tagRow) unclipRow(tagRow, distance);
        gsap.to(el, { autoAlpha: restOpacity.get(el) ?? 1, duration: 0.8, ease: "power2.out", clearProps: "opacity,visibility" });
        gsap.to(el, { [axis]: "0em", duration: 1.2, ease: "expo.out", clearProps: "transform" });
        el.dispatchEvent(new CustomEvent("reveal:play")); // anything inside that animates its own way (the footer logo's stripes)
        entry.attached.forEach((child, i) => gsap.delayedCall(0.1 + i * 0.05, () => child.reveal()));
      };
      entry.destroy = () => { gsap.killTweensOf(el); if (el.isConnected) gsap.set(el, { clearProps: "opacity,visibility,transform,pointerEvents" }); };
    }

    if (type === "cue") {
      // Holds a place in the queue without animating itself: tells what's inside to play (the footer logo draws)
      el.setAttribute("data-reveal-pending", "true");
      entry.play = () => {
        el.removeAttribute("data-reveal-pending");
        el.dispatchEvent(new CustomEvent("reveal:play"));
      };
      entry.destroy = () => el.removeAttribute("data-reveal-pending");
    }

    if (type === "rule") {
      gsap.set(el, { scaleX: 0, transformOrigin: "left center" });
      entry.play = () => {
        gsap.to(el, { scaleX: 1, duration: 1.4, ease: "expo.inOut" });
        el.dispatchEvent(new CustomEvent("reveal:play")); // the tab cycle waits for its first rule
      };
      entry.destroy = () => { gsap.killTweensOf(el); if (el.isConnected) gsap.set(el, { clearProps: "transform" }); };
    }

    if (type === "rule-v") {
      gsap.set(el, { scaleY: 0, transformOrigin: "center top" });
      entry.play = () => gsap.to(el, { scaleY: 1, duration: 1.4, ease: "expo.inOut" });
      entry.destroy = () => { gsap.killTweensOf(el); if (el.isConnected) gsap.set(el, { clearProps: "transform" }); };
    }

    if (type === "border") {
      const side = el.getAttribute("data-reveal-rule") === "top" ? "Top" : "Bottom";
      const cs = getComputedStyle(el);
      el.style.setProperty("--reveal-rule-color", cs[`border${side}Color`]);
      el.style.setProperty("--reveal-rule-width", cs[`border${side}Width`]);
      el.style[`border${side}Color`] = "transparent";
      gsap.set(el, { "--reveal-rule": 0 });
      entry.play = () => gsap.to(el, { "--reveal-rule": 1, duration: 1.4, ease: "expo.inOut" });
      entry.destroy = () => {
        gsap.killTweensOf(el);
        ["--reveal-rule", "--reveal-rule-color", "--reveal-rule-width"].forEach(v => el.style.removeProperty(v));
        el.style[`border${side}Color`] = "";
      };
    }

    if (type === "lines") {
      if (typeof SplitText === "undefined") return;
      let split = null;
      let gone = false;
      const build = () => {
        if (split || gone) return;
        keepBlankLines(el);
        split = createSplit(el, {
          type: "lines",
          mask: "lines",
          autoSplit: true,
          onSplit(self) {
            // Same descender fix as the hero: extend each mask down and pull the next line back up
            if (!self.lines.length) return; // an empty element (no text yet) has nothing to set
            gsap.set(self.masks, { paddingBottom: "0.15em", marginBottom: "-0.15em" });
            applyLineGaps(el, self);
            // Re-split after a resize: lines already shown stay put, lines still waiting stay hidden
            if (!entry.played || !split) gsap.set(self.lines, { yPercent: 125 });
          },
        });
        if (late.has(el)) el.style.opacity = ""; // the lines are hidden now, so the element needn't be
      };
      if (late.has(el)) {
        el.style.opacity = "0";
        splitLater(build);
      } else build();
      entry.play = () => {
        build();
        if (split?.lines.length) gsap.to(split.lines, { yPercent: 0, duration: 1.2, stagger: 0.12, ease: "expo.out" });
      };
      entry.destroy = () => {
        gone = true;
        if (!split) { el.style.opacity = ""; return; }
        if (split.lines.length) gsap.killTweensOf(split.lines);
        split.revert();
      };
    }

    if (!entry.play) return;
    entry.reveal = () => {
      if (entry.played) return;
      entry.played = true;
      entry.play();
      // Looked up again: a line split rebuilds the text, so the links held before it are no longer in the page
      releaseUnderlines(entry.held.length ? holdUnderlines(el) : []);
    };

    if (owner && entries.has(owner)) {
      entries.get(owner).attached.push(entry); // plays with its card
    } else {
      pendingReveals.add(entry);
      triggers.push(() => {
        if (!pendingReveals.has(entry)) return; // destroyed before its turn
        entry.trigger = ScrollTrigger.create({
          trigger: el,
          start: entry.last ? "clamp(bottom 90%)" : "clamp(top 90%)", // clamp: content at the very bottom of the page still reveals at full scroll
          once: true,
          onEnter: () => { pendingReveals.delete(entry); queueReveal(entry); },
        });
      });
    }

    if (type !== "border") entries.set(el, entry);
    const destroy = () => {
      entry.trigger?.kill();
      pendingReveals.delete(entry);
      const i = revealQueue.indexOf(entry);
      if (i > -1) revealQueue.splice(i, 1);
      entry.destroy();
      releaseUnderlines(entry.held.length ? holdUnderlines(el) : [], true);
    };
    destroy.stop = () => { entry.trigger?.kill(); entry.trigger = null; };
    store.set(el, destroy);
  });
  triggers.forEach(create => create());
}

// data-underline-hold keeps an alt underline link's resting line undrawn (global embed CSS). Releasing it
// lets the line draw in from the left after the embed's 0.3s alt delay, so it follows its text in.
function holdUnderlines(el) {
  const links = [el, ...el.querySelectorAll('[data-underline-link="alt"]')].filter(l => l.matches('[data-underline-link="alt"]'));
  links.forEach(l => l.setAttribute("data-underline-hold", "true"));
  return links;
}

// Released lines take turns, at least UNDERLINE_STAGGER apart: a whole footer revealing at once speeds the
// text queue right up, and without this the bottom links' underlines would all draw at the same moment
function releaseUnderlines(links, immediate = false) {
  links.forEach(l => {
    if (immediate || !l.hasAttribute("data-underline-hold")) { l.removeAttribute("data-underline-hold"); return; }
    const now = performance.now() / 1000;
    const at = Math.max(now, underlineReleaseAt + UNDERLINE_STAGGER);
    underlineReleaseAt = at;
    gsap.delayedCall(at - now, () => l.removeAttribute("data-underline-hold"));
  });
}

// Safety net for reveals that never fire. A trigger's position is measured once; if the page gets shorter
// afterwards (late images or fonts, a slider hiding cards), content at the very bottom (the footer) can end
// up past the furthest you can scroll, so it would stay hidden. So: re-measure whenever the page's height
// changes, and at the bottom of the page queue anything still waiting that's on screen.
function initRevealSafety() {
  if (revealSafetyBound || !hasScrollTrigger) return;
  revealSafetyBound = true;

  let lastHeight = document.documentElement.scrollHeight;
  let refreshTimer = null;
  new ResizeObserver(() => {
    const height = document.documentElement.scrollHeight;
    if (height === lastHeight) return;
    lastHeight = height;
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => afterIntro(() => ScrollTrigger.refresh()), 200);
  }).observe(document.body);

  const queueOnScreen = () => {
    if (!pendingReveals.size) return;
    const atBottom = window.scrollY >= ScrollTrigger.maxScroll(window) - 2;
    if (!atBottom) return;
    pendingReveals.forEach(entry => {
      if (entry.el.getBoundingClientRect().top >= window.innerHeight) return;
      pendingReveals.delete(entry);
      entry.trigger?.kill();
      queueReveal(entry);
    });
  };
  // Tabbing to something that hasn't revealed yet shows it straight away, ahead of the queue
  document.addEventListener("focusin", (e) => {
    [...pendingReveals, ...revealQueue].forEach(entry => {
      if (!entry.el.contains(e.target)) return;
      pendingReveals.delete(entry);
      entry.trigger?.kill();
      const i = revealQueue.indexOf(entry);
      if (i > -1) revealQueue.splice(i, 1);
      entry.reveal();
    });
  });

  if (lenis) lenis.on("scroll", queueOnScreen);
  else window.addEventListener("scroll", queueOnScreen, { passive: true });
  ScrollTrigger.addEventListener("refresh", queueOnScreen);
}

// Reveals already in view when the page opens. Their trigger starts at "top 90%", which for anything that
// high up is clamped to 0, and at scroll 0 that start is never passed, so without this they'd wait for the
// first scroll (the resource template, whose title and first paragraphs are scroll reveals, not a hero
// intro). Called as the panels lift after a transition, and once set up on first load.
function queueRevealsInView(delay = 0) {
  gsap.delayedCall(delay, () => {
    pendingReveals.forEach(entry => {
      const r = entry.el.getBoundingClientRect();
      if (!r.height || r.top >= window.innerHeight || r.bottom <= 0) return; // any of it on screen
      pendingReveals.delete(entry);
      entry.trigger?.kill();
      queueReveal(entry);
    });
  });
}

// Adds a reveal to the shared queue in page order, so reveals that scroll in together play top to bottom.
// Inside a [data-reveal-order="position"] wrapper, or the same marquee row, they go by where they are on
// screen instead: top left first, bottom right last (a marquee wraps cards round, so a card at the far
// left can be one of the last in the page).
function queueReveal(entry) {
  const byPosition = '[data-reveal-order="position"], [data-marquee-list]';
  const score = (el) => {
    const r = el.getBoundingClientRect();
    return r.left / window.innerWidth + r.top / window.innerHeight; // diagonal: across and down count equally
  };
  // data-reveal-step="N" inside a [data-reveal-order="step"] wrapper: lower steps go first, then page order
  // (Impact: the title is step 1 and the rules step 2, so they lead even though the title comes last in the page)
  // The step can sit on the element or any wrapper inside the group (the footer: one step per column)
  const step = (el) => parseFloat(el.closest("[data-reveal-step]")?.getAttribute("data-reveal-step")) || 99;
  const comesBefore = (a, b) => {
    const stepGroup = a.closest('[data-reveal-order="step"]');
    if (stepGroup && stepGroup === b.closest('[data-reveal-order="step"]') && step(a) !== step(b)) return step(a) < step(b);
    const group = a.closest(byPosition);
    if (group && group === b.closest(byPosition)) return score(a) < score(b);
    return !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
  };
  const i = revealQueue.findIndex(q => {
    if (entry.last && entry.el.contains(q.el)) return false;
    if (q.last && q.el.contains(entry.el)) return true;
    return comesBefore(entry.el, q.el);
  });
  revealQueue.splice(i === -1 ? revealQueue.length : i, 0, entry);
  if (!revealRunning) {
    revealRunning = true;
    gsap.delayedCall(0.1, revealNext);
  }
}

function revealNext() {
  // A fast scroll queues everything it passes. Whatever has already gone off the top of the screen plays at
  // once instead of taking its turn, so what's on screen now isn't kept waiting behind it
  while (revealQueue.length && revealQueue[0].el.getBoundingClientRect().bottom < 0) revealQueue.shift().reveal();
  const wait = parseFloat(revealQueue[0]?.el.closest("[data-reveal-wait]")?.getAttribute("data-reveal-wait")) || 0;
  const left = lastRevealAt + wait - performance.now() / 1000;
  if (wait && left > 0.01) { gsap.delayedCall(left, revealNext); return; }
  const entry = revealQueue.shift();
  if (!entry) { revealRunning = false; return; }
  entry.reveal();
  lastRevealAt = performance.now() / 1000;
  // A long queue (a fast scroll, or the whole footer at once) plays faster instead of skipping ahead, so the
  // order holds: more than 12 waiting shortens the gap so the rest take about as long as 12 would
  const gap = REVEAL_STAGGER * Math.min(1, 12 / Math.max(1, revealQueue.length));
  gsap.delayedCall(Math.max(0.025, gap), revealNext);
}

function destroyScrollReveals(scope) {
  const doomed = [];
  [scrollReveals, borderReveals].forEach(store => store.forEach((destroy, el) => {
    if (scope && !scope.contains(el)) return;
    doomed.push(destroy);
    store.delete(el);
  }));
  // Every trigger goes first: killing one reads the scroll position, which after a split text is put back
  // would make the browser redo the page layout once an element
  doomed.forEach(destroy => destroy.stop?.());
  doomed.forEach(destroy => destroy());
}



// Number Odometer (Osmo Supply) – digits roll like a mechanical counter when the group scrolls into view.
//   [data-odometer-group]            scroll trigger; every element inside animates together, staggered
//   [data-odometer-element]          the number; its text is the end value (non-digits like $ , % stay put)
//   [data-odometer-start="0"]        number to roll from; fewer digits than the end value = columns grow in
//   [data-odometer-duration="2"]     roll length in seconds (default 1)
//   group: [data-odometer-stagger-order] left|right|random, [data-odometer-stagger], [data-odometer-trigger-start]
// Osmo's code, adapted only to fit this file: it takes a scope (Barba container), keeps each group's timeline
// in odometerGroups so destroyNumberOdometers() can put the text back on leave, and adds the resize listener once.
function initNumberOdometer(scope = document) {
  if (!hasScrollTrigger) return
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const initFlag = 'data-odometer-initialized'
  const activeTweens = new WeakMap()

  // Configuration
  const defaults = {
    duration: 1,
    ease: 'power3.out',
    elementStagger: 0.1,
    digitStagger: 0.04,
    revealDuration: 0.5,
    revealEase: 'power2.out',
    triggerStart: 'top 80%',
    staggerOrder: 'left',
    digitCycles: 2
  }

  // Scroll-triggered groups
  scope.querySelectorAll('[data-odometer-group]').forEach(group => {
    if (group.hasAttribute(initFlag)) return
    group.setAttribute(initFlag, '')

    const elements = Array.from(group.querySelectorAll('[data-odometer-element]'))
    if (!elements.length || prefersReducedMotion) return

    const staggerOrder = group.getAttribute('data-odometer-stagger-order') || defaults.staggerOrder
    const triggerStart = group.getAttribute('data-odometer-trigger-start') || defaults.triggerStart
    const elementStagger = parseFloat(group.getAttribute('data-odometer-stagger')) || defaults.elementStagger

    const elementData = elements.map(el => {
      const originalText = el.textContent.trim()
      const hasExplicitStart = el.hasAttribute('data-odometer-start')
      const startValue = parseFloat(el.getAttribute('data-odometer-start')) || 0
      const duration = parseFloat(el.getAttribute('data-odometer-duration')) || defaults.duration
      const step = getLineHeightRatio(el)

      let segments = parseSegments(originalText)
      segments = mapStartDigits(segments, startValue)
      segments = markHiddenSegments(segments, startValue)

      const grow = shouldGrow(el, hasExplicitStart, startValue, segments)
      const { rollers, revealEls } = buildRollerDOM(el, segments, step, grow)

      const fontSize = parseFloat(getComputedStyle(el).fontSize)
      const revealData = revealEls.map(revealEl => {
        const widthEm = revealEl.offsetWidth / fontSize
        // Statics (a comma) only clip sideways while they grow in, so a comma's tail isn't cut off
        const isStatic = revealEl.getAttribute('data-odometer-part') === 'static'
        gsap.set(revealEl, isStatic
          ? { width: 0, overflowX: 'clip', overflowY: 'visible' }
          : { width: 0, overflow: 'hidden' })
        return { el: revealEl, widthEm }
      })

      return { el, rollers, duration, step, revealData, originalText }
    })

    const ordered = applyStaggerOrder(elementData, staggerOrder)

    // Not part of the scroll reveal queue: a number rolls as soon as it scrolls in (Impact: top bottom, the
    // moment its top edge appears), so it's never seen sitting on 0 while it waits for a turn
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: group,
        start: triggerStart,
        once: true
      },
      onComplete() {
        elementData.forEach(({ el, originalText, step }) => {
          cleanupElement(el, originalText)
        })
      }
    })

    ordered.forEach((data, orderIdx) => {
      const { rollers, duration, step, revealData } = data
      const offset = orderIdx * elementStagger

      revealData.forEach(({ el, widthEm }) => {
        tl.to(el, {
          width: widthEm + 'em',
          opacity: 1,
          duration: defaults.revealDuration,
          ease: defaults.revealEase
        }, offset)
      })

      rollers.forEach(({ roller, targetPos }, digitIdx) => {
        const reversedIdx = rollers.length - 1 - digitIdx
        tl.to(roller, {
          y: -targetPos * step + 'em',
          duration,
          ease: defaults.ease,
          force3D: true
        }, offset + reversedIdx * defaults.digitStagger)
      })
    })

    // Barba leave: stop the roll and put the plain number back
    odometerGroups.set(group, () => {
      tl.scrollTrigger?.kill()
      tl.kill()
      elementData.forEach(({ el, originalText }) => {
        el.textContent = originalText
        el.removeAttribute('style')
      })
      group.removeAttribute(initFlag)
    })
  })

  // Programmatic update (optional add-on)
  return function updateOdometer(el, newText, options = {}) {
    const currentText = el.textContent.trim()
    if (currentText === newText) return

    const duration = options.duration || defaults.duration
    const ease = options.ease || defaults.ease
    const step = getLineHeightRatio(el)

    // Kill any running animation and clear its inline style locks
    const existing = activeTweens.get(el)
    if (existing) {
      existing.kill()
      gsap.set(el, { clearProps: 'width,overflow' })
    }

    // Measure current width before rebuilding (in em for responsive scaling)
    const fontSize = parseFloat(getComputedStyle(el).fontSize)
    const oldWidthEm = el.getBoundingClientRect().width / fontSize

    // Parse current text as start, new text as end
    const startSegments = parseSegments(currentText)
    const startDigitsStr = startSegments
      .filter(s => s.type === 'digit')
      .map(s => s.char)
      .join('')
    const startValue = parseInt(startDigitsStr, 10) || 0

    let segments = parseSegments(newText)
    segments = mapStartDigits(segments, startValue)
    segments = markHiddenSegments(segments, startValue)
    const { rollers, revealEls } = buildRollerDOM(el, segments, step, true)

    // Measure new natural width (in em)
    const newWidthEm = el.getBoundingClientRect().width / fontSize
    const widthChanged = Math.abs(oldWidthEm - newWidthEm) > 0.01

    // Lock to old width for smooth transition
    if (widthChanged) {
      gsap.set(el, { width: oldWidthEm + 'em', overflow: 'hidden' })
    }

    const tl = gsap.timeline({
      onComplete() {
        cleanupElement(el, newText)
        activeTweens.delete(el)
      }
    })
    activeTweens.set(el, tl)

    // Animate element width
    if (widthChanged) {
      tl.to(el, {
        width: newWidthEm + 'em',
        duration: defaults.revealDuration,
        ease: defaults.revealEase
      }, 0)
    }

    // Fade in hidden statics
    revealEls.forEach(revealEl => {
      if (revealEl.getAttribute('data-odometer-part') === 'static') {
        tl.to(revealEl, { opacity: 1, duration: 0.2 }, 0)
      }
    })

    // Roll digits
    rollers.forEach(({ roller, targetPos }, digitIdx) => {
      const reversedIdx = rollers.length - 1 - digitIdx
      tl.to(roller, {
        y: -targetPos * step + 'em',
        duration,
        ease,
        force3D: true
      }, reversedIdx * defaults.digitStagger)
    })
  }

  // Helpers
  function getLineHeightRatio(el) {
    const cs = getComputedStyle(el)
    const lh = cs.lineHeight
    if (lh === 'normal') return 1.2
    return parseFloat(lh) / parseFloat(cs.fontSize)
  }

  function parseSegments(text) {
    return [...text].map(char => ({
      type: /\d/.test(char) ? 'digit' : 'static',
      char
    }))
  }

  function mapStartDigits(segments, startValue) {
    const digitSlots = segments.filter(s => s.type === 'digit')
    const padded = String(Math.floor(Math.abs(startValue)))
      .padStart(digitSlots.length, '0')
      .slice(-digitSlots.length)
    let di = 0
    return segments.map(s =>
      s.type === 'digit'
        ? { ...s, startDigit: parseInt(padded[di++], 10) }
        : s
    )
  }

  function markHiddenSegments(segments, startValue) {
    const totalDigits = segments.filter(s => s.type === 'digit').length
    const absStart = Math.floor(Math.abs(startValue))
    const startDigitCount = absStart === 0 ? 1 : String(absStart).length
    const leadingZeros = Math.max(0, totalDigits - startDigitCount)
    if (leadingZeros === 0) return segments
    let digitsSeen = 0
    let firstDigitSeen = false
    let prevDigitHidden = false
    return segments.map(seg => {
      if (seg.type === 'digit') {
        firstDigitSeen = true
        const hidden = digitsSeen < leadingZeros
        prevDigitHidden = hidden
        digitsSeen++
        return { ...seg, hidden }
      }
      const hidden = firstDigitSeen && prevDigitHidden
      return { ...seg, hidden }
    })
  }

  function shouldGrow(el, hasExplicitStart, startValue, segments) {
    if (el.hasAttribute('data-odometer-grow')) {
      return el.getAttribute('data-odometer-grow') !== 'false'
    }
    if (!hasExplicitStart) return false
    const absStart = Math.floor(Math.abs(startValue))
    const startDigitCount = absStart === 0 ? 1 : String(absStart).length
    const endDigitCount = segments.filter(s => s.type === 'digit').length
    return startDigitCount < endDigitCount
  }

  function buildRollerDOM(el, segments, step, grow) {
    el.innerHTML = ''
    el.style.height = ''
    const rollers = []
    const revealEls = []
    const totalCells = 10 * defaults.digitCycles
    segments.forEach(seg => {
      if (seg.type === 'static') {
        const span = document.createElement('span')
        span.setAttribute('data-odometer-part', 'static')
        span.style.height = step + 'em'
        span.style.lineHeight = step
        span.textContent = seg.char
        el.appendChild(span)
        if (grow && seg.hidden) {
          gsap.set(span, { opacity: 0 })
          revealEls.push(span)
        }
        return
      }
      const mask = document.createElement('span')
      mask.setAttribute('data-odometer-part', 'mask')
      mask.style.height = step + 'em'
      mask.style.lineHeight = step
      const roller = document.createElement('span')
      roller.setAttribute('data-odometer-part', 'roller')
      roller.style.lineHeight = step

      const digits = []
      for (let d = 0; d < totalCells; d++) {
        digits.push(d % 10)
      }
      roller.textContent = digits.join('\n')
      mask.appendChild(roller)
      el.appendChild(mask)
      const startDigit = seg.startDigit || 0
      const isReveal = grow && seg.hidden
      gsap.set(roller, { y: isReveal ? step + 'em' : -startDigit * step + 'em' })
      const endDigit = parseInt(seg.char, 10)
      const targetPos = endDigit > startDigit ? endDigit : 10 + endDigit
      rollers.push({ roller, targetPos })
      if (isReveal) revealEls.push(mask)
    })
    return { rollers, revealEls }
  }

  function cleanupElement(el, originalText) {
    el.style.overflow = ''
    el.style.height = ''

    // Remove rollers, set final digit, clear inline bloat (but preserve width)
    const digits = [...originalText].filter(c => /\d/.test(c))
    let di = 0

    el.querySelectorAll('[data-odometer-part="mask"]').forEach(mask => {
      const roller = mask.querySelector('[data-odometer-part="roller"]')
      if (roller) roller.remove()
      mask.textContent = digits[di++] || ''
      mask.style.opacity = ''
      mask.style.overflow = ''
    })

    el.querySelectorAll('[data-odometer-part="static"]').forEach(stat => {
      stat.style.opacity = ''
      stat.style.overflowX = ''
      stat.style.overflowY = ''
    })
  }

  function recalcOnResize() {
    document.querySelectorAll('[data-odometer-element]').forEach(el => {
      // Force-complete any running programmatic animation
      const running = activeTweens.get(el)
      if (running) {
        running.progress(1)
        activeTweens.delete(el)
      }

      const hasRollers = el.querySelector('[data-odometer-part="roller"]')

      if (hasRollers) {
        // Pre-triggered: recalculate step-based inline styles
        const step = getLineHeightRatio(el)
        el.querySelectorAll('[data-odometer-part="mask"]').forEach(mask => {
          mask.style.height = step + 'em'
          mask.style.lineHeight = step
        })
        el.querySelectorAll('[data-odometer-part="roller"]').forEach(roller => {
          roller.style.lineHeight = step
        })
        el.querySelectorAll('[data-odometer-part="static"]').forEach(stat => {
          stat.style.lineHeight = step
        })
      }
      // Completed elements: width is em-based, scales automatically, don't touch
    })
    ScrollTrigger.refresh()
  }

  // Once per page load (init runs again after every Barba transition)
  if (!odometerResizeBound) {
    odometerResizeBound = true
    let resizeTimer
    let lastWidth = window.innerWidth
    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer)
      resizeTimer = setTimeout(() => {
        if (window.innerWidth === lastWidth) return
        lastWidth = window.innerWidth
        recalcOnResize()
      }, 250)
    })
  }

  function applyStaggerOrder(items, order) {
    const arr = [...items]
    if (order === 'right') return arr.reverse()
    if (order === 'random') return shuffleArray(arr)
    return arr
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
    }
    return arr
  }
}

function destroyNumberOdometers(scope) {
  odometerGroups.forEach((destroy, group) => {
    if (!scope || scope.contains(group)) {
      destroy();
      odometerGroups.delete(group);
    }
  });
}




// Hero Intro – the horizontal rule draws across, then the H1 rises in line by line
// behind a line mask. Elements:
//   [data-hero-intro]          the hero section (scope)
//   [data-hero-intro="rule"]   the horizontal rule
//   [data-hero-intro="title"]  the H1 (lines), or by characters with data-hero-intro-split="chars"
//   [data-hero-intro="text"]   a description that rises in line by line after the title (secondary hero)
//   [data-hero-intro="eyebrow"]  a small label above the rule, rising in with it (the 404 page)
//   [data-reveal="item"]       inside the hero: fades and rises in last (the 404 page's button, whose
//                              attribute comes with the Button component)
//   [data-hero-intro="arrow"]  the down-arrow SVG embed: stroked paths marked
//                              [data-arrow-draw="stem"] / [data-arrow-draw="arm"]
// Both children carry data-prevent-flicker="true", so they stay hidden (head CSS)
// until this runs. SplitText waits for fonts and re-splits on resize (autoSplit);
// the animation lives in onSplit so a re-split carries on from the same point.

// Hidden as the page is set up, as they have no data-prevent-flicker and the intro waits for the preloader
function hideHeroItems(scope = document) {
  if (reducedMotion || typeof SplitText === "undefined") return;
  scope.querySelectorAll('[data-hero-intro=""] [data-reveal="item"]').forEach(el => gsap.set(el, { opacity: 0 }));
}

function initHeroIntro(scope = document) {
  const sections = scope.matches?.("[data-hero-intro]")
    ? [scope]
    : [...scope.querySelectorAll("[data-hero-intro]")].filter(el => !el.getAttribute("data-hero-intro"));

  sections.forEach(section => {
    if (heroIntros.has(section)) return;

    const rule = section.querySelector('[data-hero-intro="rule"]');
    const title = section.querySelector('[data-hero-intro="title"]');
    const arrow = section.querySelector('[data-hero-intro="arrow"]');
    const text = section.querySelector('[data-hero-intro="text"]');
    const eyebrow = section.querySelector('[data-hero-intro="eyebrow"]');
    const items = [...section.querySelectorAll('[data-reveal="item"]')];
    if (!rule && !title && !arrow && !text) return;

    const reveal = els => gsap.set(els.filter(Boolean), { visibility: "visible" });

    if (reducedMotion || typeof SplitText === "undefined") {
      reveal([rule, title, arrow, text, eyebrow]);
      heroIntros.set(section, () => {});
      return;
    }

    let ruleTween = null;
    let split = null;
    let textSplit = null;
    let eyebrowSplit = null;
    let arrowIntro = null;   // first draw-in on load
    let arrowCycle = null;   // a draw out → draw in that is currently playing
    let arrowTimer = null;   // delayedCall that starts the next cycle
    let arrowCleanup = null; // removes the hover listener

    // Background work waits until the title and text have both finished
    const playing = new Set([title, text].filter(Boolean));
    const endHold = playing.size ? holdForIntro() : () => {};
    const played = (el) => { playing.delete(el); if (!playing.size) endHold(); };

    if (rule) {
      gsap.set(rule, { scaleX: 0, transformOrigin: "left center" });
      reveal([rule]);
      ruleTween = gsap.to(rule, { scaleX: 1, duration: 1.4, ease: "expo.inOut", delay: 0.5 });
    }

    if (eyebrow) {
      eyebrowSplit = createSplit(eyebrow, {
        type: "lines",
        mask: "lines",
        autoSplit: true,
        onSplit(self) {
          gsap.set(self.masks, { paddingBottom: "0.15em", marginBottom: "-0.15em" });
          reveal([eyebrow]);
          return gsap.from(self.lines, { yPercent: 125, duration: 1.2, stagger: 0.12, ease: "expo.out", delay: 0.5 });
        },
      });
    }

    // Same move as the scroll reveals' items, just after the text starts
    items.forEach((el, i) => {
      const distance = parseFloat(el.getAttribute("data-reveal-distance")) || 0;
      const delay = 1.05 + i * REVEAL_STAGGER;
      gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.8, ease: "power2.out", delay, clearProps: "opacity" });
      gsap.fromTo(el, { y: `${distance}em` }, { y: "0em", duration: 1.2, ease: "expo.out", delay, clearProps: "transform" });
    });

    if (title) {
      const byChars = title.getAttribute("data-hero-intro-split") === "chars";
      split = createSplit(title, {
        type: byChars ? "lines,chars" : "lines",
        mask: "lines",
        aria: byChars ? "auto" : "none", // lines keep every word whole, so the H1 stays readable as-is
        autoSplit: true,
        onSplit(self) {
          // The masks are exactly one line tall, so with a tight line-height they
          // clip descenders (g, p, y). Extend each mask down and pull the next
          // line back up by the same amount, so spacing is unchanged.
          gsap.set(self.masks, { paddingBottom: "0.15em", marginBottom: "-0.15em" });
          reveal([title]);
          return gsap.from(byChars ? self.chars : self.lines, {
            yPercent: 125,
            duration: 1.2,
            stagger: byChars ? 0.03 : 0.12,
            ease: "expo.out",
            delay: 0.6,
            onComplete: () => played(title),
          });
        },
      });
    }

    if (text) {
      keepBlankLines(text);
      textSplit = createSplit(text, {
        type: "lines",
        mask: "lines",
        autoSplit: true,
        onSplit(self) {
          gsap.set(self.masks, { paddingBottom: "0.15em", marginBottom: "-0.15em" });
          applyLineGaps(text, self);
          reveal([text]);
          return gsap.from(self.lines, {
            yPercent: 125,
            duration: 1.2,
            stagger: 0.08,
            ease: "expo.out",
            delay: 0.9,
            onComplete: () => played(text),
          });
        },
      });
    }

    if (arrow && typeof DrawSVGPlugin !== "undefined") {
      const stem = arrow.querySelectorAll('[data-arrow-draw="stem"]');
      const arms = arrow.querySelectorAll('[data-arrow-draw="arm"]');

      const drawIn = () => arrowDrawIn(stem, arms);
      const drawOut = () => arrowDrawOut(stem, arms);

      gsap.set([...stem, ...arms], { drawSVG: "0% 0%" });
      reveal([arrow]);

      const LOOP_DELAY = 5; // seconds of rest between cycles

      // Restart the countdown to the next cycle.
      const scheduleNext = () => {
        arrowTimer?.kill();
        arrowTimer = gsap.delayedCall(LOOP_DELAY, playCycle);
      };

      // Draw out, draw back in, then count down again.
      function playCycle() {
        if (arrowCycle?.isActive()) return; // let a running cycle finish
        arrowIntro?.progress(1);            // hovered during the intro: finish it first
        arrowTimer?.kill();                 // (after, as finishing the intro schedules one)
        arrowCycle = gsap.timeline({ onComplete: scheduleNext })
          .add(drawOut())
          .add(drawIn(), "+=0.15");
      }

      // On load: draws in with the heading, then the countdown starts.
      arrowIntro = drawIn().delay(1.1).eventCallback("onComplete", scheduleNext);

      // Hovering the arrow (or the link around it) slides it down out of view and back in from the top, like
      // the slider arrows slide sideways: its lines move inside the SVG, which clips them (viewBox units; the lines
      // run its full 33 height). Not while it's drawing; the timer to the next draw cycle restarts after.
      const hoverTarget = arrow.closest("a, [data-scroll-down], .hero__arrow__link") || arrow;
      const lines = [...stem, ...arms];
      let slide = null;
      const playSlide = (e) => {
        if (e.pointerType && e.pointerType !== "mouse") return;
        if (slide?.isActive() || arrowCycle?.isActive() || arrowIntro?.isActive()) return;
        arrowTimer?.kill();
        slide = gsap.timeline({ onComplete: scheduleNext })
          // Same timing as the slider arrows (initArrowHovers): quick out, snappy back in
          .to(lines, { y: 40, duration: 0.35, ease: "power2.in" })
          .fromTo(lines, { y: -40 }, { y: 0, duration: 0.5, ease: "expo.out", immediateRender: false });
      };
      hoverTarget.addEventListener("pointerenter", playSlide);
      arrowCleanup = () => {
        hoverTarget.removeEventListener("pointerenter", playSlide);
        slide?.kill();
      };
    } else if (arrow) {
      reveal([arrow]);
    }

    heroIntros.set(section, () => {
      endHold();
      ruleTween?.kill();
      split?.revert();
      textSplit?.revert();
      eyebrowSplit?.revert();
      gsap.killTweensOf(items);
      arrowIntro?.kill();
      arrowCycle?.kill();
      arrowTimer?.kill();
      arrowCleanup?.();
    });
  });
}

function destroyHeroIntros(scope) {
  heroIntros.forEach((destroy, el) => {
    if (!scope || scope.contains(el)) {
      destroy();
      heroIntros.delete(el);
    }
  });
}



// Scroll Down – clicking (or Enter/Space on) a [data-scroll-down] element scrolls with Lenis until the
// next section's top sits at the top of the screen: the section after the one holding the arrow (the
// page's top-level sections, the Barba container's children). The secondary heroes aren't a full screen
// tall, so this isn't simply one viewport down. With no next section it drops one viewport height.
// Delegated, so it works after Barba swaps.

function initScrollDown() {
  const nextSectionTop = (arrow) => {
    let section = arrow;
    while (section?.parentElement && !section.parentElement.matches('[data-barba="container"], main')) section = section.parentElement;
    let next = section?.parentElement ? section.nextElementSibling : null;
    while (next && !next.getClientRects().length) next = next.nextElementSibling; // skip hidden ones
    return next ? window.scrollY + next.getBoundingClientRect().top : null;
  };
  const drop = (arrow) => {
    const target = nextSectionTop(arrow) ?? window.scrollY + window.innerHeight;
    if (lenis && typeof lenis.scrollTo === "function") {
      lenis.scrollTo(target, { duration: reducedMotion ? 0 : 1.4, easing: gsap.parseEase("expo.inOut"), immediate: reducedMotion });
    } else {
      window.scrollTo({ top: target, behavior: reducedMotion ? "auto" : "smooth" });
    }
  };

  document.addEventListener("click", e => {
    const arrow = e.target.closest("[data-scroll-down]");
    if (!arrow) return;
    e.preventDefault();
    drop(arrow);
  });

  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const arrow = e.target.closest?.("[data-scroll-down]");
    if (!arrow) return;
    e.preventDefault();
    drop(arrow);
  });
}



// Anchor links – a link to somewhere on the page already open (href="#contact", or this page's own path
// with a hash) glides there with Lenis, the same ease as the scroll-down arrow, instead of the browser's
// instant jump. The hash goes into the address bar without adding a history step. Delegated, so it works
// after Barba swaps; a plain "#" (a placeholder link) is left alone.
function initAnchorLinks() {
  document.addEventListener("click", e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest?.("a[href*='#']");
    if (!link || link.closest("[data-scroll-down], [data-scroll-top]")) return;
    const url = new URL(link.href, location.href);
    if (url.origin !== location.origin || url.pathname !== location.pathname || url.hash.length < 2) return;
    let target = null;
    try { target = document.getElementById(decodeURIComponent(url.hash.slice(1))); } catch (err) { /* bad hash */ }
    if (!target || !target.getClientRects().length) return;
    e.preventDefault();
    e.stopPropagation(); // Barba leaves same-page links alone anyway, but nothing else needs this click
    const top = window.scrollY + target.getBoundingClientRect().top;
    if (lenis && typeof lenis.scrollTo === "function") {
      lenis.scrollTo(top, { duration: reducedMotion ? 0 : 1.4, easing: gsap.parseEase("expo.inOut"), immediate: reducedMotion, force: true });
    } else {
      window.scrollTo({ top, behavior: reducedMotion ? "auto" : "smooth" });
    }
    history.replaceState(history.state, "", url.hash);
  }, true);
}

// Scroll Top – a link with data-scroll-top (the footer logo) that points at the page already open
// scrolls smoothly back to the top instead of reloading it; on any other page it's a normal link
// (Barba takes it home). Capture phase so Barba never sees the same-page click.

function initScrollTop() {
  document.addEventListener("click", e => {
    const link = e.target.closest?.("a[data-scroll-top][href]");
    if (!link || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    if (link.getAttribute("href").startsWith("#")) return;
    const here = p => p.replace(/\/$/, "") || "/";
    if (link.origin !== location.origin || here(link.pathname) !== here(location.pathname)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (lenis && typeof lenis.scrollTo === "function") {
      lenis.scrollTo(0, { duration: reducedMotion ? 0 : 2, easing: gsap.parseEase("expo.inOut"), immediate: reducedMotion, force: true });
    } else {
      window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" });
    }
  }, true);
}



// Basic Navigation Bar
// [data-nav-status] wraps the nav; [data-nav-control="open|close|toggle"] drive it;
// [data-nav-sub-status] + [data-nav-sub-control] are dropdowns (click-to-open under 992px).
// The nav persists across Barba transitions, so each nav is only wired up once.
// Tablet and down (≤991px) the menu opens as one GSAP timeline (buildMobileNavTimeline): the page darkens,
// the blue [data-nav-bg] panel slides down, then the link lines (SplitText) and the button stagger up.
// Closing plays the same timeline backwards, a little faster. Desktop doesn't use it.
function closeNavigations() {
  navClosers.forEach((close) => close());
}

function buildMobileNavTimeline(nav) {
  const overlay = nav.querySelector(".nav__dark-overlay");
  const bg = nav.querySelector("[data-nav-bg]");
  const end = nav.querySelector(".nav__end");
  // Only what's shown at this size (data-hide swaps the Contact link and button between tablet and phone)
  const shown = el => el.getClientRects().length > 0;
  const spans = [...nav.querySelectorAll(".nav__list .nav__link-span")].filter(shown);
  const btns = [...nav.querySelectorAll(".nav__btn-wrap > *")].filter(shown);
  if (!bg || !end) return null;

  // One line per link (they don't wrap), each behind its own mask
  const splits = typeof SplitText !== "undefined"
    ? spans.map(span => createSplit(span, { type: "lines", mask: "lines", linesClass: "nav-line" }))
    : [];
  const lines = splits.length ? splits.flatMap(s => s.lines) : spans;
  splits.forEach(s => gsap.set(s.masks, { paddingBottom: "0.15em", marginBottom: "-0.15em" })); // descender room

  // y: 0 drops the CSS closed offset (translateY(-101%) in the global embed) so yPercent alone moves the panel
  gsap.set(bg, { y: 0, yPercent: -101 });
  gsap.set(lines, { yPercent: 110 });
  gsap.set(btns, { y: "1.5em", autoAlpha: 0 });

  // The menu content is shown before the timeline plays and hidden once it has fully reversed (a zero-length
  // set inside the timeline doesn't reliably undo itself when it reverses back to 0)
  const showEnd = () => gsap.set(end, { visibility: "visible", gridTemplateRows: "1fr" });
  const hideEnd = () => gsap.set(end, { clearProps: "visibility,gridTemplateRows" });

  // The dark overlay fades on its own, not in the timeline: the close plays the timeline backwards, which would
  // leave the fade until last. This way it fades in as the menu opens and out as soon as it starts to close.
  // The Osmo nav embed puts a 0.8s CSS transition on its opacity, which would trail behind GSAP, so it's off.
  // Its inline opacity also beats the CSS active rule, which would otherwise jump it to full before the fade.
  // Closing, it fades over the whole close, ending as the blue panel finishes sliding away.
  if (overlay) gsap.set(overlay, { transition: "none", autoAlpha: 0 });
  const closeSpeed = 1.6;
  const fadeOverlay = (active, instant) => {
    if (!overlay) return;
    if (instant) return gsap.set(overlay, { autoAlpha: active ? 1 : 0, overwrite: true });
    gsap.to(overlay, active
      ? { autoAlpha: 1, delay: 0.15, duration: 0.8, ease: "power1.inOut", overwrite: true } // starts with the panel, settles as it lands
      : { autoAlpha: 0, duration: (tl.duration() - 0.15) / closeSpeed, ease: "power1.inOut", overwrite: true });
  };

  const linesAt = 0.55;
  const tl = gsap.timeline({ paused: true, onReverseComplete: hideEnd })
    .to(bg, { yPercent: 0, duration: 0.8, ease: "osmo" }, 0.15)
    .to(lines, { yPercent: 0, duration: 0.9, stagger: 0.08, ease: "expo.out" }, linesAt)
    .to(btns, { y: "0em", autoAlpha: 1, duration: 0.9, stagger: 0.08, ease: "expo.out" }, linesAt + lines.length * 0.08);

  return {
    tl,
    closeSpeed,
    showEnd,
    hideEnd,
    fadeOverlay,
    revert() {
      if (overlay) gsap.killTweensOf(overlay);
      tl.kill();
      gsap.set([overlay, bg, end, ...lines, ...btns], { clearProps: "all" });
      splits.forEach(s => s.revert());
    }
  };
}

function initBasicNavigationBar() {
  document.querySelectorAll('[data-nav-status]').forEach((nav) => {
    if (nav.dataset.navInit === 'true') return;
    nav.dataset.navInit = 'true';

    const controls = nav.querySelectorAll('[data-nav-control]');
    const subNavs = nav.querySelectorAll('[data-nav-sub-status]');
    const toggle = nav.querySelector('[data-nav-control="toggle"]');

    // Mobile timeline: built when the screen is tablet-sized or smaller, torn down above that
    const mobileMQ = window.matchMedia(NAV_MOBILE_MQ);
    let mobile = null;
    const syncMobile = () => {
      if (mobileMQ.matches && !mobile) mobile = buildMobileNavTimeline(nav);
      if (!mobileMQ.matches && mobile) { mobile.revert(); mobile = null; }
    };
    syncMobile();
    mobileMQ.addEventListener?.("change", () => { setNav(false, true); syncMobile(); });
    // Crossing between tablet and phone changes which items show, so the timeline is rebuilt
    window.matchMedia(NAV_PHONE_MQ).addEventListener?.("change", () => {
      setNav(false, true);
      if (mobile) { mobile.revert(); mobile = null; }
      syncMobile();
    });

    // fromTransition: closed by a Barba page change, which stops and restarts Lenis itself
    function setNav(active, instant = false, fromTransition = false) {
      const wasActive = nav.getAttribute('data-nav-status') === 'active';
      nav.setAttribute('data-nav-status', active ? 'active' : 'not-active');
      toggle?.setAttribute('aria-expanded', active);
      toggle?.setAttribute('aria-label', active ? 'Close navigation' : 'Open navigation');
      checkSectionTheme(); // the open menu sits on its dark blue panel, so it always takes the dark theme
      if (active) setNavCollapsed(false, true); // the open menu needs the full logo, at once

      if (mobile && active !== wasActive) {
        const { tl, closeSpeed, showEnd, hideEnd, fadeOverlay } = mobile;
        if (active) showEnd();
        fadeOverlay(active, instant || reducedMotion);
        if (instant || reducedMotion) {
          tl.progress(active ? 1 : 0).pause();
          if (!active) hideEnd();
        }
        else if (active) tl.timeScale(1).play();
        else tl.timeScale(closeSpeed).reverse();
        if (lenis && !fromTransition) active ? lenis.stop() : lenis.start(); // no page scroll behind the open menu
      }

      if (!active) subNavs.forEach((subNav) => {
        subNav.setAttribute('data-nav-sub-status', 'not-active');
        subNav.querySelector('[data-nav-sub-control]')?.setAttribute('aria-expanded', 'false');
      });
    }

    controls.forEach((control) => {
      control.addEventListener('click', () => {
        const action = control.getAttribute('data-nav-control');
        const active = nav.getAttribute('data-nav-status') === 'active';
        setNav(action === 'open' || (action === 'toggle' && !active));
      });
    });

    subNavs.forEach((subNav) => {
      const control = subNav.querySelector('[data-nav-sub-control]');
      if (!control) return;

      control.addEventListener('click', () => {
        if (!window.matchMedia('(max-width: 991px)').matches) return;

        const active = subNav.getAttribute('data-nav-sub-status') === 'active';

        subNavs.forEach((item) => {
          item.setAttribute('data-nav-sub-status', 'not-active');
          item.querySelector('[data-nav-sub-control]')?.setAttribute('aria-expanded', 'false');
        });

        if (!active) {
          subNav.setAttribute('data-nav-sub-status', 'active');
          control.setAttribute('aria-expanded', 'true');
        }
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && nav.getAttribute('data-nav-status') === 'active') {
        setNav(false);
        toggle?.focus();
      }
    });

    navClosers.add(() => setNav(false, false, true));
    setNav(false);
  });
}



// Logo Draw – put data-logo-draw on the wrapper around a logo SVG made of filled stripes (the footer
// logo). Filled shapes can't be drawn like a line, so each stripe gets a mask: a wide stroke along its own
// centre line, which DrawSVG draws in from the stripe's top end to its bottom end.
//   data-logo-line="group-N" on each <path>   which line it belongs to. A line can be several paths (where
//                           another stripe crosses it): they draw one after the other, top one first.
//                           It can also go on a <g>: the group draws as one, along the centre line of its
//                           [data-logo-guide] path (the footer logo's left lines: each is its visible pieces
//                           plus the full line clipped to under the right lines, so it draws with no gaps).
//   data-logo-draw="left right mid"   the order the groups play in. Inside a group the lines are staggered
//                           by N (the footer logo: the three left lines outer to inner, then the three
//                           right lines, then the two trunk lines).
// It draws in when the logo's scroll reveal plays (or when it scrolls in, if it isn't part of one).
// Hovering the link around it plays it backwards (the trunk undraws first, every line bottom to top) and
// then forwards again. Mouse only for the hover; skipped for reduced motion.
function initLogoDraw(scope = document) {
  // A logo hidden until it's ready (data-prevent-flicker, the hero's) is just shown when it can't draw
  if (typeof DrawSVGPlugin === "undefined" || reducedMotion) {
    scope.querySelectorAll("[data-logo-draw]").forEach(wrap => gsap.set(wrap, { visibility: "visible" }));
    return;
  }
  const NS = "http://www.w3.org/2000/svg";
  const LINE_DURATION = 1.3;  // one whole line, however many paths it has
  const LINE_STAGGER = 0.07;  // between the lines of a group
  const GROUP_GAP = 0.28;     // between one group starting and the next (lines overlap, like handwriting)

  // The stripe's centre line, from its top end to its bottom end: walk the outline both ways from its
  // highest point to its lowest and average the two sides
  const centreLine = (path) => {
    const total = path.getTotalLength();
    const N = 240;
    const pts = Array.from({ length: N }, (_, i) => path.getPointAtLength((total * i) / N));
    const top = pts.reduce((best, p, i) => (p.y < pts[best].y ? i : best), 0);
    const bottom = pts.reduce((best, p, i) => (p.y > pts[best].y ? i : best), 0);
    const walk = (dir) => {
      const out = [];
      for (let i = top; ; i = (i + dir + N) % N) { out.push(pts[i]); if (i === bottom) break; }
      return out;
    };
    const resample = (list, M) => {
      const acc = [0];
      for (let i = 1; i < list.length; i++) acc.push(acc[i - 1] + Math.hypot(list[i].x - list[i - 1].x, list[i].y - list[i - 1].y));
      const len = acc[acc.length - 1] || 1;
      return Array.from({ length: M }, (_, k) => {
        const d = (len * k) / (M - 1);
        const i = acc.findIndex(a => a >= d - 1e-6);
        if (i === -1) return list[list.length - 1];
        if (i === 0) return list[0];
        const t = (d - acc[i - 1]) / (acc[i] - acc[i - 1] || 1);
        return { x: list[i - 1].x + (list[i].x - list[i - 1].x) * t, y: list[i - 1].y + (list[i].y - list[i - 1].y) * t };
      });
    };
    const a = resample(walk(1), 60);
    const b = resample(walk(-1), 60);
    const mid = a.map((p, k) => ({ x: (p.x + b[k].x) / 2, y: (p.y + b[k].y) / 2 }));
    // Run the line on past both ends so the mask covers the slanted end caps right to their corners
    const extend = (p, q, by = 12) => {
      const len = Math.hypot(p.x - q.x, p.y - q.y) || 1;
      return { x: p.x + ((p.x - q.x) / len) * by, y: p.y + ((p.y - q.y) / len) * by };
    };
    mid.unshift(extend(mid[0], mid[1]));
    mid.push(extend(mid[mid.length - 1], mid[mid.length - 2]));
    const d = mid.map((p, k) => `${k ? "L" : "M"}${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" ");
    const length = mid.reduce((sum, p, k) => (k ? sum + Math.hypot(p.x - mid[k - 1].x, p.y - mid[k - 1].y) : 0), 0);
    return { d, length };
  };

  const straightLine = (path) => {
    const b = path.getBBox();
    const x = b.x + b.width / 2;
    return { d: `M${x.toFixed(2)} ${(b.y - 1).toFixed(2)} V${(b.y + b.height + 1).toFixed(2)}`, length: b.height + 2 };
  };

  // The same logo comes back on every page, and measuring its outlines is slow (hundreds of
  // getPointAtLength calls a stripe), so each guide's line is worked out once and kept
  const measure = (path, guide) => {
    const straight = path.hasAttribute("data-logo-straight");
    const key = `${straight ? "s" : "c"}|${guide.getAttribute("d")}`;
    if (!logoDrawLineCache.has(key)) logoDrawLineCache.set(key, straight ? straightLine(guide) : centreLine(guide));
    return logoDrawLineCache.get(key);
  };

  scope.querySelectorAll("[data-logo-draw]").forEach(wrap => {
    const svg = wrap.querySelector("svg");
    if (!svg || logoDraws.has(wrap)) return;
    // Tagged lines (a path, or a group drawn as one); with none tagged, every path is its own line
    const tagged = [...svg.querySelectorAll("[data-logo-line]")];
    const paths = tagged.length ? tagged : [...svg.querySelectorAll("path")];
    if (!paths.length) return;

    const defs = document.createElementNS(NS, "defs");
    svg.prepend(defs);

    // Lines by name, each with its paths top first; untagged paths are a line each, in one group
    const lines = new Map();
    paths.forEach((path, i) => {
      const guide = path.matches("path") ? path : path.querySelector("[data-logo-guide]") || path.querySelector("path");
      // data-logo-straight: a plain top-to-bottom wipe down the middle, for upright lines like the trunks
      const { d, length } = measure(path, guide);
      const mask = document.createElementNS(NS, "mask");
      mask.id = `logo-draw-${++logoDrawCount}`;
      const stroke = document.createElementNS(NS, "path");
      stroke.setAttribute("d", d);
      stroke.setAttribute("fill", "none");
      stroke.setAttribute("stroke", "#fff");
      stroke.setAttribute("stroke-width", "20"); // wider than the widest stripe (viewBox units)
      mask.appendChild(stroke);
      defs.appendChild(mask);
      path.setAttribute("mask", `url(#${mask.id})`);
      const name = path.getAttribute("data-logo-line") || `all-${i}`;
      if (!lines.has(name)) lines.set(name, []);
      lines.get(name).push({ stroke, length, top: path.getBBox().y });
    });

    // data-logo-draw="left right:0.2 mid": group order, and optionally how long after the previous group
    // starts each one begins (seconds; GROUP_GAP when not given)
    const tokens = (wrap.getAttribute("data-logo-draw") || "").split(/\s+/).filter(w => w && w !== "true");
    const groupOrder = tokens.map(t => t.split(":")[0]);
    const groupGap = new Map(tokens.map(t => [t.split(":")[0], parseFloat(t.split(":")[1])]));
    const groups = new Map();
    [...lines.keys()].forEach(name => {
      const [group, n] = name.split("-");
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push({ n: parseFloat(n) || 0, segments: lines.get(name).sort((a, b) => a.top - b.top) });
    });
    const orderedGroups = [...groups.keys()].sort((a, b) => {
      const ia = groupOrder.indexOf(a), ib = groupOrder.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });

    // One timeline: each line is its paths drawn back to back (by length, so the speed is even), eased as
    // a whole; lines staggered inside their group, groups one after another
    const tl = gsap.timeline({ paused: true });
    let groupStart = 0;
    orderedGroups.forEach((group, g) => {
      if (g) groupStart += Number.isFinite(groupGap.get(group)) ? groupGap.get(group) : GROUP_GAP;
      groups.get(group).sort((a, b) => a.n - b.n).forEach((line, l) => {
        const lineTl = gsap.timeline({ paused: true });
        line.segments.forEach(seg => lineTl.fromTo(seg.stroke, { drawSVG: "0% 0%" }, { drawSVG: "0% 100%", duration: seg.length, ease: "none" }));
        tl.to(lineTl, { progress: 1, duration: LINE_DURATION, ease: "draw" }, groupStart + l * LINE_STAGGER);
      });
    });
    // The whole mark settles as it draws: grows in from a touch smaller over the full draw
    tl.fromTo(svg, { scale: 0.94, transformOrigin: "50% 50%" }, { scale: 1, duration: tl.duration(), ease: "expo.out" }, 0);

    let trigger = null;
    let loadCall = null;
    const enter = () => tl.timeScale(1).play();
    tl.progress(0); // masks drawn to nothing before the logo shows
    gsap.set(wrap, { visibility: "visible" });

    // data-logo-draw-trigger="load": plays with the page load, data-logo-draw-delay="N" seconds in (the
    // hero's big logo). Otherwise it waits for the scroll reveal of the item it sits in, so they play
    // together, or has its own scroll trigger.
    const item = wrap.closest('[data-reveal="item"], [data-reveal="cue"]');
    const itemHidden = item && (item.hasAttribute("data-reveal-pending") || gsap.getProperty(item, "opacity") === 0);
    const triggerMode = wrap.getAttribute("data-logo-draw-trigger");
    if (triggerMode === "manual") {
      // Played by other code through logoDrawTimelines (the nav logo: initNavIntro, initNavScrollCollapse)
    } else if (triggerMode === "load") {
      afterPreload(() => { loadCall = gsap.delayedCall(parseFloat(wrap.getAttribute("data-logo-draw-delay")) || 0, enter); });
    } else if (itemHidden) item.addEventListener("reveal:play", enter, { once: true });
    else if (!item) trigger = ScrollTrigger.create({ trigger: wrap, start: "clamp(top 90%)", once: true, onEnter: enter });
    else tl.progress(1); // already in view and shown

    // data-logo-draw-hover="true": hovering its link or button draws it out and back in (off on the footer
    // logo, which just fades on hover)
    const hoverTarget = wrap.getAttribute("data-logo-draw-hover") === "true" ? wrap.closest("a, button, [data-hover]") : null;
    const hover = (e) => {
      if (e.pointerType !== "mouse" || tl.isActive() || tl.progress() < 1) return;
      tl.eventCallback("onReverseComplete", () => {
        tl.eventCallback("onReverseComplete", null);
        tl.timeScale(1.3).play();
      });
      tl.timeScale(2.2).reverse();
    };
    hoverTarget?.addEventListener("pointerenter", hover);

    logoDrawTimelines.set(wrap, tl);
    logoDraws.set(wrap, () => {
      logoDrawTimelines.delete(wrap);
      hoverTarget?.removeEventListener("pointerenter", hover);
      item?.removeEventListener("reveal:play", enter);
      trigger?.kill();
      loadCall?.kill();
      tl.kill();
      if (svg.isConnected) gsap.set(svg, { clearProps: "transform" });
      paths.forEach(path => path.removeAttribute("mask"));
      defs.remove();
    });
  });
}

// Logo Text – data-logo-text on a logo's wordmark. The nav logo's wordmark embed is the source: its SVG
// path is split into one path per line (subpaths grouped by height), each line clipped to its own band, and
// the element's SVG is rebuilt from those lines. An empty element (the footer's, styled beside its icon in the
// Designer) gets the same lines.
//   data-logo-text="hover"   hidden until its link is hovered: the lines slide up into view one after
//                            another, and slide on up and out when the pointer leaves (mouse only)
//   data-logo-text="nav"     shown; the nav plays it (initNavScrollCollapse) through logoTextControls
//                            and on hover the lines go up and out, then rise back in
function initLogoText(scope = document) {
  const ns = 'http://www.w3.org/2000/svg';
  if (!logoTextRows) {
    const source = document.querySelector('[data-logo-text] svg');
    // The wordmark: the path made of the most subpaths (an icon's stripes are one subpath each)
    const word = source && [...source.querySelectorAll('path')]
      .sort((a, b) => b.getAttribute('d').split('M').length - a.getAttribute('d').split('M').length)[0];
    if (!word) return;
    const subs = word.getAttribute('d').split(/(?=M)/).map((d) => {
      const probe = document.createElementNS(ns, 'path');
      probe.setAttribute('d', d);
      source.appendChild(probe);
      const box = probe.getBBox();
      probe.remove();
      return { d, top: box.y, bottom: box.y + box.height, left: box.x, right: box.x + box.width };
    });
    const rows = [];
    [...subs].sort((a, b) => a.top - b.top).forEach((sub) => {
      const row = rows[rows.length - 1];
      if (row && sub.top < row.bottom) { row.d += sub.d; row.bottom = Math.max(row.bottom, sub.bottom); }
      else rows.push({ d: sub.d, top: sub.top, bottom: sub.bottom });
    });
    logoTextRows = {
      rows,
      left: Math.min(...subs.map(s => s.left)),
      right: Math.max(...subs.map(s => s.right)),
      top: Math.min(...subs.map(s => s.top)),
      bottom: Math.max(...subs.map(s => s.bottom)),
    };
  }
  const { rows, left, right, top, bottom } = logoTextRows;
  const hover = window.matchMedia('(hover: hover) and (pointer: fine)');
  const HIDDEN = 130; // yPercent: fully below (or, negative, above) its band

  scope.querySelectorAll('[data-logo-text]').forEach((el, n) => {
    if (logoTexts.has(el)) return;
    const mode = el.getAttribute('data-logo-text');
    const pad = 1.5;
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `${left} ${top - pad} ${right - left} ${bottom - top + pad * 2}`);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.setAttribute('preserveAspectRatio', 'xMinYMid meet');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const defs = svg.appendChild(document.createElementNS(ns, 'defs'));
    const uid = `logo-text-${mode || 'x'}-${n}-${Date.now().toString(36)}`;
    const lines = rows.map((row, i) => {
      const clip = defs.appendChild(document.createElementNS(ns, 'clipPath'));
      clip.id = `${uid}-${i}`;
      const rect = clip.appendChild(document.createElementNS(ns, 'rect'));
      Object.entries({ x: left - pad, y: row.top - pad, width: right - left + pad * 2, height: row.bottom - row.top + pad * 2 })
        .forEach(([k, v]) => rect.setAttribute(k, v));
      const g = svg.appendChild(document.createElementNS(ns, 'g'));
      g.setAttribute('clip-path', `url(#${clip.id})`);
      const path = g.appendChild(document.createElementNS(ns, 'path'));
      path.setAttribute('d', row.d);
      path.setAttribute('fill', 'currentColor');
      return path;
    });
    el.replaceChildren(svg);

    // In: up from below. Out: always on up and away, all lines the same way. A quick hover can catch the
    // lines mid-move, each at its own point (they're staggered), so none of them jumps:
    //   in,  a line still leaving (partway out the top) comes back down; one fully gone starts from below
    //   out, every line in view (or partway in) goes on up and out; one not yet in view stays below
    // Each line has its own tween, kept here and killed by hand: a staggered tween cut off within a frame or
    // two of starting could survive gsap.killTweensOf and snap the lines in after the pointer had left.
    const y = (t) => gsap.getProperty(t, 'yPercent');
    let moves = [];
    const stop = () => { moves.forEach(t => t.kill()); moves = []; gsap.killTweensOf(lines); };
    const show = (delay = 0) => {
      stop();
      if (reducedMotion) return gsap.set(lines, { yPercent: 0 });
      moves = lines.map((line, i) => {
        if (y(line) <= -100) gsap.set(line, { yPercent: HIDDEN });
        return gsap.to(line, { yPercent: 0, duration: 0.8, ease: 'expo.out', delay: delay + i * 0.08 });
      });
    };
    const hide = (instant = false) => {
      stop();
      if (instant || reducedMotion) return gsap.set(lines, { yPercent: HIDDEN });
      // Always out the top, every line the same way. A line that hasn't come into view yet (still fully
      // below its band) just stays hidden; one partway in carries on up through and out.
      moves = lines.map((line, i) => {
        if (y(line) >= 100) { gsap.set(line, { yPercent: HIDDEN }); return null; }
        return gsap.to(line, {
          yPercent: -HIDDEN, duration: 0.45, ease: 'power2.in', delay: i * 0.06,
          onComplete: () => gsap.set(line, { yPercent: HIDDEN }), // wait below for the next hover
        });
      }).filter(Boolean);
    };
    // Nav: hovering the logo sends the lines up and out, then back up in from below, one after another.
    // Only from rest (all lines in, nothing playing), so the nav's own play-in and a hover already
    // under way aren't cut short.
    const cycle = () => {
      if (reducedMotion || moves.some(t => t.isActive()) || lines.some(line => y(line) !== 0)) return;
      stop();
      moves = lines.map((line, i) => gsap.timeline({ delay: i * 0.06 })
        .to(line, { yPercent: -HIDDEN, duration: 0.45, ease: 'power2.in' })
        .set(line, { yPercent: HIDDEN })
        .to(line, { yPercent: 0, duration: 0.8, ease: 'expo.out' }, '+=0.05'));
    };
    logoTextControls.set(el, { show, hide });

    let link = null, enterNav = null;
    const enter = (e) => { if (e.pointerType === 'mouse' && hover.matches) show(); };
    const leave = (e) => { if (e.pointerType === 'mouse') hide(); };
    if (mode === 'nav') {
      link = el.closest('a');
      enterNav = (e) => { if (e.pointerType === 'mouse' && hover.matches) cycle(); };
      link?.addEventListener('pointerenter', enterNav);
    }
    if (mode === 'hover') {
      gsap.set(lines, { yPercent: HIDDEN }); // hidden below their bands until hovered
      link = el.closest('a, button, [data-hover]') || el.parentElement;
      link.addEventListener('pointerenter', enter);
      link.addEventListener('pointerleave', leave);
    }

    logoTexts.set(el, () => {
      link?.removeEventListener('pointerenter', enter);
      link?.removeEventListener('pointerleave', leave);
      if (enterNav) link?.removeEventListener('pointerenter', enterNav);
      stop();
      logoTextControls.delete(el);
      svg.remove();
    });
  });
}

function destroyLogoTexts(scope) {
  logoTexts.forEach((destroy, el) => {
    if (scope && !scope.contains(el)) return;
    destroy();
    logoTexts.delete(el);
  });
}

function destroyLogoDraws(scope) {
  logoDraws.forEach((destroy, wrap) => {
    if (scope && !scope.contains(wrap)) return;
    destroy();
    logoDraws.delete(wrap);
  });
}



// Arrow draw out / in – the hero's down arrow (initHeroIntro). An arrow SVG has its
// stem and arms as separate paths: [data-arrow-draw="stem"] drawn tail to tip, [data-arrow-draw="arm"]
// each drawn from the tip outwards.
// Out: the arms pull back into the tip while the stem slides away the way the arrow points.
// In: the stem draws from the tail, then the arms grow out from the tip.
// immediateRender: false – a fromTo() normally applies its "from" state the moment it's created.
// Inside a cycle that would blank the arrow before arrowDrawOut() plays.
function arrowDrawIn(stem, arms) {
  return gsap.timeline()
    .fromTo(stem, { drawSVG: "0% 0%" }, { drawSVG: "0% 100%", duration: 0.9, ease: "draw", immediateRender: false })
    .fromTo(arms, { drawSVG: "0% 0%" }, { drawSVG: "0% 100%", duration: 0.8, ease: "expo.out", stagger: 0.05, immediateRender: false }, 0.45);
}

function arrowDrawOut(stem, arms) {
  return gsap.timeline()
    .to(arms, { drawSVG: "0% 0%", duration: 0.4, ease: "power3.in" })
    .to(stem, { drawSVG: "100% 100%", duration: 0.75, ease: "draw" }, 0.15); // the tail chases the head out
}

// Arrow hover (the slider prev/next buttons, and the gallery lightbox's): hovering the button slides its arrow out the way it points
// and back in from the other side (next: out right, in from the left; prev: out left, in from the right).
// The button clips it (slider__control: overflow hidden). Mouse only; not while a slide is still running,
// or while the button is disabled (aria-disabled="true"). The hero's arrow keeps its draw, in initHeroIntro().
function initArrowHovers(scope = document) {
  scope.querySelectorAll('[data-arrow-draw="stem"]').forEach(path => {
    const svg = path.closest("svg");
    if (!svg || arrowHovers.has(svg) || svg.closest("[data-hero-intro]")) return;
    const target = svg.closest('a, button, [role="button"]');
    if (!target) return;

    const control = target.getAttribute("data-marquee-control") || target.getAttribute("data-card-slider-control") || target.getAttribute("data-lightbox");
    const dir = control === "prev" ? -1 : 1;
    let cycle = null;

    const play = (e) => {
      if (e.pointerType !== "mouse" || reducedMotion || cycle?.isActive()) return;
      if (target.getAttribute("aria-disabled") === "true") return;
      cycle = gsap.timeline()
        .to(svg, { xPercent: dir * 200, duration: 0.35, ease: "power2.in" })
        .fromTo(svg, { xPercent: -dir * 200 }, { xPercent: 0, duration: 0.5, ease: "expo.out", immediateRender: false });
    };

    target.addEventListener("pointerenter", play);
    arrowHovers.set(svg, () => {
      target.removeEventListener("pointerenter", play);
      cycle?.kill();
      if (svg.isConnected) gsap.set(svg, { clearProps: "transform" });
    });
  });
}

function destroyArrowHovers(scope) {
  arrowHovers.forEach((destroy, svg) => {
    if (scope && !scope.contains(svg)) return;
    destroy();
    arrowHovers.delete(svg);
  });
}


// Arrow Button hover
// [data-arrow-btn] on the link; inside it a .btn__icon__svg wrapper holding paths tagged
// [data-btn-arrow="stem"] and [data-btn-arrow="arm"]. The closed state (text only, arrow
// collapsed and undrawn) lives in the global embed CSS so there's no flash before JS.
// One timeline: button opens -> stem draws -> arms draw. Hover plays it, leave reverses it
// from wherever it is, so the arrow always retracts before the button closes.
// Optional: data-arrow-btn="1.25em" sets the open padding-right (default 1.25em).

function initArrowButtons(scope = document) {
  if (!window.DrawSVGPlugin) return;

  scope.querySelectorAll("[data-arrow-btn]").forEach((btn) => {
    if (arrowButtons.has(btn)) return;

    const icon = btn.querySelector(".btn__icon__svg");
    const stem = btn.querySelectorAll('[data-btn-arrow="stem"]');
    const arms = btn.querySelectorAll('[data-btn-arrow="arm"]');
    if (!icon || !stem.length) return;

    const openPadding = btn.getAttribute("data-arrow-btn") || "1.25em";
    gsap.set([...stem, ...arms], { drawSVG: "0% 0%" });

    // Resolve em/rem to px ourselves. GSAP's own px -> em conversion measures against the parent,
    // which comes out wrong inside some flex parents (the padding jumped ~3x then shrank back).
    // Function values are re-read after tl.invalidate(), so they stay correct after a resize.
    const toPx = (value, el) => {
      const n = parseFloat(value);
      if (/rem$/.test(value)) return n * parseFloat(getComputedStyle(document.documentElement).fontSize);
      if (/em$/.test(value)) return n * parseFloat(getComputedStyle(el).fontSize);
      return n;
    };

    const tl = gsap.timeline({
      paused: true,
      defaults: { ease: "osmo" },
      // Back to closed: hand the layout back to CSS so em values stay fluid on resize
      onReverseComplete: () => {
        gsap.set([btn, icon], { clearProps: "paddingRight,maxWidth,marginLeft" });
        tl.invalidate();
      },
    })
      // autoRound off: GSAP rounds px to whole pixels, and with the padding shrinking while the icon grows
      // the two roundings fell out of step, so the button's width wobbled a pixel and jumped at the end
      .to(btn, { paddingRight: () => toPx(openPadding, btn), duration: 0.6, autoRound: false }, 0)
      .to(icon, { maxWidth: () => toPx("1rem"), marginLeft: 0, duration: 0.6, autoRound: false }, 0)
      .to(stem, { drawSVG: "0% 100%", duration: 0.55, ease: "draw" }, 0.2)
      .to(arms, { drawSVG: "0% 100%", duration: 0.5, ease: "expo.out", stagger: 0.04 }, 0.45);

    const open = () => {
      if (reducedMotion) return tl.progress(1).pause();
      tl.timeScale(1).play();
    };
    const close = () => {
      if (reducedMotion) return tl.progress(0).pause();
      tl.timeScale(1.4).reverse(); // a touch quicker on the way out
    };

    // Mouse only (touch taps shouldn't leave it stuck open); keyboard via focus-visible
    const onEnter = (e) => { if (e.pointerType === "mouse") open(); };
    const onLeave = (e) => { if (e.pointerType === "mouse" && !btn.matches(":focus-visible")) close(); };
    const onFocus = () => { if (btn.matches(":focus-visible")) open(); };
    // Inside a [data-hover] card, hovering anywhere on the card opens it (same hook as underline links)
    const hoverTarget = btn.closest("[data-hover]") || btn;
    const onBlur = () => { if (!hoverTarget.matches(":hover")) close(); };

    hoverTarget.addEventListener("pointerenter", onEnter);
    hoverTarget.addEventListener("pointerleave", onLeave);
    btn.addEventListener("focus", onFocus);
    btn.addEventListener("blur", onBlur);

    arrowButtons.set(btn, () => {
      hoverTarget.removeEventListener("pointerenter", onEnter);
      hoverTarget.removeEventListener("pointerleave", onLeave);
      btn.removeEventListener("focus", onFocus);
      btn.removeEventListener("blur", onBlur);
      tl.kill();
      if (btn.isConnected) gsap.set([btn, icon, ...stem, ...arms], { clearProps: "all" });
    });
  });
}

function destroyArrowButtons(scope) {
  arrowButtons.forEach((destroy, btn) => {
    if (scope && !scope.contains(btn)) return;
    destroy();
    arrowButtons.delete(btn);
  });
}



// Section Scroll Away
// [data-scroll-away] on a section (the hero). The CSS makes it sticky, so it stays fixed filling the screen
// while the next section, which sits above it (position: relative + z-index + background), slides up over
// it. On tablet and up it also fades into --scroll-away-color (global embed CSS) as it's covered; on phones
// it just stays put. The fade is timed by the next section, since the sticky section itself never moves.

function initScrollAway(scope = document) {
  if (!hasScrollTrigger) return;

  scope.querySelectorAll("[data-scroll-away]").forEach((section) => {
    if (scrollAways.has(section)) return;

    // A refresh (resize, tab switch, Barba) measures every trigger where it is. Mid-scroll the sticky
    // section is stuck at the top, so triggers inside it (the hero image parallax) would be measured in
    // the wrong place and jump. Unstick it while everything is measured, then let it stick again.
    const unstick = () => { section.style.position = "relative"; };
    const restick = () => { section.style.removeProperty("position"); };
    ScrollTrigger.addEventListener("refreshInit", unstick);
    ScrollTrigger.addEventListener("refresh", restick);

    const next = section.nextElementSibling;
    const mm = gsap.matchMedia();
    if (next && !reducedMotion) {
      mm.add("(min-width: 768px)", () => {
        gsap.fromTo(section, { "--scroll-away-fade": 0 }, {
          "--scroll-away-fade": 1,
          ease: "none",
          scrollTrigger: { trigger: next, start: "top bottom", end: "top top", scrub: true },
        });
        return () => section.style.removeProperty("--scroll-away-fade");
      });
    }

    scrollAways.set(section, () => {
      ScrollTrigger.removeEventListener("refreshInit", unstick);
      ScrollTrigger.removeEventListener("refresh", restick);
      restick();
      mm.revert();
    });
  });
}

// Scroll Fade
// [data-scroll-fade] on a fixed layer (the secondary hero's arrow and caption) fades it to autoAlpha 0 once
// the page scrolls past data-scroll-fade-offset px (default 50) and back in on return to the top. autoAlpha
// also sets visibility: hidden, so the hidden layer can't be clicked.

function initScrollFades(scope = document) {
  if (!hasScrollTrigger) return;

  scope.querySelectorAll("[data-scroll-fade]").forEach(el => {
    if (scrollFades.has(el)) return;

    const offset = parseFloat(el.getAttribute("data-scroll-fade-offset")) || 50;
    const duration = reducedMotion ? 0 : 0.5;
    const fade = autoAlpha => gsap.to(el, { autoAlpha, duration, ease: "power2.out", overwrite: true });

    if (window.scrollY > offset) gsap.set(el, { autoAlpha: 0 });
    const trigger = ScrollTrigger.create({
      start: offset,
      end: "max",
      onEnter: () => fade(0),
      onLeaveBack: () => fade(1),
    });

    scrollFades.set(el, () => {
      trigger.kill();
      gsap.killTweensOf(el);
      gsap.set(el, { clearProps: "opacity,visibility" });
    });
  });
}

function destroyScrollFades(scope) {
  scrollFades.forEach((destroy, el) => {
    if (scope && !scope.contains(el)) return;
    destroy();
    scrollFades.delete(el);
  });
}

function destroyScrollAways(scope) {
  scrollAways.forEach((destroy, section) => {
    if (scope && !scope.contains(section)) return;
    destroy();
    scrollAways.delete(section);
  });
}


// Check Section Theme on Scroll (Osmo), adapted for Barba
// The nav is always fixed, and [data-theme-nav] (on the nav) takes the theme of the section under the middle
// of the nav bar: "light" on beige / light blue sections (dark text), "dark" on dark sections and images.
// A section with [data-theme-section="light|dark"] sets it directly. Anything else is read from the page:
// the first background colour under that point decides it by brightness; an image or video counts as dark.
// The nav also gets the is__on-light combo (and its buttons is__dark) when the theme is light, so the colours
// are styled in Webflow.
// The open mobile menu sits on its dark blue panel, so it always uses the dark theme.
function initCheckSectionThemeScroll() {
  let ticking = false;
  let currentTheme = null;

  const themeNavElements = document.querySelectorAll('[data-theme-nav]');
  if (!themeNavElements.length) return;
  const navBar = document.querySelector('[data-nav-bar-height]') || document.querySelector('.nav__bar');

  // The nav's "On Light" component variant only previews the light theme in the Designer. Here the theme comes
  // from the section under the bar, so its variant classes (w-variant-…) are dropped and the base styles apply.
  // Components nested in the nav (the Button's theme, e.g. Olive Light) keep their variant classes.
  const variantHost = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const attr = [...n.attributes].find(a => a.name.startsWith('data-wf--') && a.name.endsWith('--variant'));
      if (attr) return attr.name;
    }
    return null;
  };
  themeNavElements.forEach((nav) => {
    [nav, ...nav.querySelectorAll('[class*="w-variant-"]')].forEach((el) => {
      const host = variantHost(el);
      if (host && host !== 'data-wf--global-navigation--variant') return;
      [...el.classList].filter(c => c.startsWith('w-variant-')).forEach(c => el.classList.remove(c));
    });
  });

  // The logo embed paints its paths beige; currentColor lets it follow the nav's text colour instead
  document.querySelectorAll('[data-theme-nav] .nav-logo__text [fill]').forEach((path) => {
    if (path.getAttribute('fill').toUpperCase() === '#F6EEE9') path.setAttribute('fill', 'currentColor');
  });

  function updateElements(elements, attribute, value) {
    elements.forEach((el) => {
      el.setAttribute(attribute, value);
      el.classList.toggle('is__on-light', value === 'light');
      // The nav's buttons turn dark blue (btn is__dark) so they stand out on light sections
      // except at mobile landscape and down, where the button only shows in the open menu (its dark blue
      // panel), so it always stays light blue
      const phone = window.matchMedia(NAV_PHONE_MQ).matches;
      el.querySelectorAll('.btn').forEach(btn => btn.classList.toggle('is__dark', value === 'light' && !(phone && btn.closest('.nav__btn-wrap'))));
    });
  }

  // The nav, the transition panels and the first-visit preloader sit over the page: look past them
  const isNav = el => el.closest('[data-theme-nav], [data-transition-wrap], [data-preloader]');

  // The nav's fade ([data-nav-fade], a gradient from currentColor to transparent, styled in Webflow) takes the
  // section's background colour, so the bar sits on its own section; over an image it stays transparent
  const fades = document.querySelectorAll('[data-nav-fade]');
  let currentFade = null;

  function themeFromColour(colour) {
    const m = colour.match(/[\d.]+/g);
    if (!m || m.length < 3) return null;
    const [r, g, b, a = 1] = m.map(Number);
    if (a < 0.5) return null; // see-through: keep looking further down
    return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.6 ? 'light' : 'dark';
  }

  const IMAGE = { theme: 'dark', colour: 'transparent' };

  // A decorative background layer (an svg pattern or image at least half the screen wide, under the point)
  // inside a solid section. These are usually pointer-events: none, so elementsFromPoint never returns them;
  // a solid fade over them would hide the pattern behind the bar.
  function hasPatternAt(el, x, y) {
    return [...el.querySelectorAll('svg, img, video, picture, canvas')].some((media) => {
      const r = media.getBoundingClientRect();
      return r.width >= window.innerWidth / 2 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    });
  }

  function sectionAt(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      if (isNav(el)) continue;
      const set = el.closest('[data-theme-section]');
      if (set && !isNav(set)) {
        const bg = getComputedStyle(set).backgroundColor;
        return { theme: set.getAttribute('data-theme-section'), colour: themeFromColour(bg) ? bg : 'transparent' };
      }
      if (el.matches('img, video, picture, canvas')) return IMAGE;
      const style = getComputedStyle(el);
      if (parseFloat(style.opacity) < 0.5) continue; // see-through overlays (e.g. image tints) don't count
      if (style.backgroundImage && style.backgroundImage !== 'none') return IMAGE;
      const theme = themeFromColour(style.backgroundColor);
      if (theme) return { theme, colour: hasPatternAt(el, x, y) ? 'transparent' : style.backgroundColor };
    }
    return IMAGE;
  }

  // Status bar – Safari doesn't draw the page under the phone's status bar; it fills that strip with a colour
  // (iOS 26: the page's background; earlier, and Chrome on Android: <meta name="theme-color">). Both follow the
  // solid colour at the very top of the screen, so the strip matches the section behind it. Over an image,
  // or with the mobile menu open, they fall back to the body's colour.
  let themeMeta = document.querySelector('meta[name="theme-color"]');
  if (!themeMeta) {
    themeMeta = document.createElement('meta');
    themeMeta.name = 'theme-color';
    document.head.appendChild(themeMeta);
  }
  let currentBar = null;

  function colourAt(x, y) {
    for (const el of document.elementsFromPoint(x, y)) {
      if (isNav(el)) continue;
      if (el.matches('img, video, picture, canvas')) return null;
      const style = getComputedStyle(el);
      if (parseFloat(style.opacity) < 0.5) continue;
      if (style.backgroundImage && style.backgroundImage !== 'none') return null;
      if (themeFromColour(style.backgroundColor)) return style.backgroundColor;
    }
    return null;
  }

  function updateStatusBar(menuOpen) {
    const colour = (!menuOpen && colourAt(4, 1)) || getComputedStyle(document.body).backgroundColor;
    if (colour === currentBar) return;
    currentBar = colour;
    themeMeta.setAttribute('content', colour);
    document.documentElement.style.backgroundColor = colour;
  }

  function checkThemeSection() {
    ticking = false;
    const menuOpen = window.matchMedia(NAV_MOBILE_MQ).matches &&
      [...themeNavElements].some(el => el.getAttribute('data-nav-status') === 'active');
    const offset = navBar ? navBar.offsetHeight / 2 : 0;
    // A few pixels in from the left edge: the section's own background, not the content in its middle
    const { theme, colour } = menuOpen ? IMAGE : sectionAt(4, offset);
    if (theme !== currentTheme) {
      updateElements(themeNavElements, 'data-theme-nav', theme);
      currentTheme = theme;
    }
    if (colour !== currentFade) {
      fades.forEach(fade => { fade.style.color = colour; });
      currentFade = colour;
    }
    updateStatusBar(menuOpen);
  }

  const request = () => {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(checkThemeSection);
    }
  };

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', request);
  checkSectionTheme = request;

  checkThemeSection();
}



// Nav Intro – first load only (the nav sits outside the Barba container, so page changes don't replay it).
// The logo icon draws in ([data-logo-draw-trigger="manual"]), then the wordmark rises line by line, then the
// links fade in one after another, then the button (or the hamburger, at tablet and down) last.
// The logo, the link list and the actions carry data-prevent-flicker="true" (hidden by the head CSS) until
// this runs; the attribute is then removed, so the closed mobile menu stays hidden by its own styles.
function initNavIntro() {
  const nav = document.querySelector('[data-nav-status]');
  if (!nav) return;
  const flagged = [...nav.querySelectorAll('[data-prevent-flicker="true"]')];
  const reveal = () => flagged.forEach(el => el.removeAttribute('data-prevent-flicker'));
  if (reducedMotion) { navLogoParts(nav).iconTl?.progress(1); reveal(); return; }
  resetNavIn(nav);
  reveal();
  playNavIn(nav, 0.2);
}

// The nav's parts that play in, as shown at the current size (links are in the menu at tablet and down;
// the button there is the hamburger)
function navLogoParts(nav) {
  const shown = el => el.getClientRects().length > 0;
  const icon = nav.querySelector('.nav__logo [data-logo-draw]');
  const text = nav.querySelector('.nav__logo [data-logo-text]');
  return {
    iconTl: icon && logoDrawTimelines.get(icon),
    textControls: text && logoTextControls.get(text),
    links: [...nav.querySelectorAll('.nav__list .nav__link')].filter(shown),
    btns: [...nav.querySelectorAll('.nav__btn-wrap > *, .nav__actions-btn .btn, .nav__hamburger')].filter(shown),
  };
}

// The opacity an element's styles give it (the current page's link is muted), read without its inline opacity
function styledOpacity(el) {
  const { opacity, transition } = el.style;
  el.style.transition = 'none';
  el.style.opacity = '';
  const value = parseFloat(getComputedStyle(el).opacity);
  el.style.opacity = opacity;
  el.style.transition = transition;
  return value;
}

// Everything hidden, ready to play in: icon undrawn, wordmark below its bands, links and button at 0
function resetNavIn(nav) {
  const { iconTl, textControls, links, btns } = navLogoParts(nav);
  navInTl?.kill();
  if (iconTl) { gsap.killTweensOf(iconTl); iconTl.pause(0); }
  textControls?.hide(true);
  gsap.set([...links, ...btns], { opacity: 0 });
}

// The icon draws, the wordmark rises line by line, the links fade in one after another, the button last.
// On first load the button ends with the hero's heading and arrow (the arrow finishes 2.3s after load:
// initHeroIntro draws it in from 1.1s).
// quick: the scroll-back replay at tablet and down, where the logo, wordmark and buttons come in almost together
function playNavIn(nav, delay = 0, quick = false) {
  const { iconTl, textControls, links, btns } = navLogoParts(nav);
  const ICON_DRAW = quick ? NAV_ICON_DRAW * 0.5 : NAV_ICON_DRAW;
  const TEXT_AT = quick ? 0.1 : NAV_ICON_DRAW * 0.65; // the text starts as the icon's last lines finish
  const LINKS_AT = quick ? 0.05 : TEXT_AT - 0.3; // links, then the button, set off a little before the text
  const LINK_STAGGER = quick ? 0.04 : 0.1;
  const FADE = quick ? 0.35 : 0.6;
  navInTl?.kill();
  navInTl = gsap.timeline({ delay })
    .call(() => iconTl && drawNavIcon(iconTl, ICON_DRAW), null, 0)
    .call(() => textControls?.show(), null, TEXT_AT)
    .to(links, { opacity: (i, el) => styledOpacity(el), duration: FADE, stagger: LINK_STAGGER, ease: 'power1.inOut' }, LINKS_AT)
    .to(btns, { opacity: (i, el) => styledOpacity(el), duration: FADE, ease: 'power1.inOut' }, LINKS_AT + links.length * LINK_STAGGER + (quick ? 0 : 0.1))
    .set([...links, ...btns], { clearProps: 'opacity' });
  return navInTl;
}

// Everything shown now (the menu opening, or the nav taking focus)
function finishNavIn(nav) {
  const { iconTl, textControls, links, btns } = navLogoParts(nav);
  navInTl?.kill();
  if (iconTl) { gsap.killTweensOf(iconTl); iconTl.progress(1); }
  textControls?.show();
  gsap.set([...links, ...btns], { clearProps: 'opacity' });
}



// Nav Scroll Collapse
// Scrolling down (past the nav's own height) the whole nav bar fades out. Once it's out of sight its parts
// are reset (resetNavIn); scrolling up (120px or more in one go) shows the bar again and plays them in like the first load
// (playNavIn): the icon draws, the wordmark rises, the links fade in one by one, then the button.
// Turning back while it's still mostly showing just fades it back in. While it's hidden it can't be clicked;
// tabbing into it or opening the menu brings it back at once, and getting back to the top of the page
// plays it in.
function initNavScrollCollapse() {
  const nav = document.querySelector('[data-nav-status]');
  const bar = nav?.querySelector('.nav__bar');
  if (!bar) return;
  let collapsed = false;
  let reset = false; // its parts were reset while it was hidden, so it plays in when it comes back

  setNavCollapsed = (value, instant = false) => {
    if (value === collapsed) {
      if (!value && instant) finishNavIn(nav);
      return;
    }
    collapsed = value;
    if (value) {
      gsap.to(bar, {
        opacity: 0, duration: reducedMotion ? 0 : 0.4, ease: 'power1.inOut', overwrite: true, pointerEvents: 'none',
        onComplete: () => { if (!reducedMotion) { resetNavIn(nav); reset = true; } }
      });
      return;
    }
    // Turned back partway through the fade-out: if it was already mostly gone, reset now and play in anyway,
    // so coming back always plays in order. Only a nav that was still mostly showing just fades back.
    const mostlyGone = gsap.getProperty(bar, 'opacity') < 0.6;
    gsap.to(bar, { opacity: 1, duration: reducedMotion ? 0 : 0.3, ease: 'power1.inOut', overwrite: true, pointerEvents: '' });
    if (instant || reducedMotion) { if (reset) finishNavIn(nav); }
    else if (reset || mostlyGone) { if (!reset) resetNavIn(nav); playNavIn(nav, 0, window.matchMedia(NAV_MOBILE_MQ).matches); }
    reset = false;
  };
  nav.addEventListener('focusin', () => setNavCollapsed(false, true)); // tabbing into the nav shows it at once

  // Scrolling up only brings it back after REVEAL_AFTER px of upward travel in one go, so a small nudge
  // up (or a trackpad settling) doesn't play it in. Any scroll down starts the count again.
  const REVEAL_AFTER = 120;
  let lastY = window.scrollY;
  let upTravel = 0;
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    const delta = y - lastY;
    lastY = y;
    if (nav.getAttribute('data-nav-status') === 'active') return setNavCollapsed(false, true);
    if (y <= bar.offsetHeight) { upTravel = 0; return setNavCollapsed(false); } // always shown at the top
    if (Math.abs(delta) < 2) return; // ignore jitter
    if (delta > 0) { upTravel = 0; return setNavCollapsed(true); }
    upTravel -= delta;
    if (upTravel >= REVEAL_AFTER) setNavCollapsed(false);
  }, { passive: true });
}
