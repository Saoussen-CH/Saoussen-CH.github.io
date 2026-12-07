import Clarity from '@microsoft/clarity';

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
    __analyticsInitialised?: boolean;
  }
}

const BOT_PATTERN = /bot|crawler|spider|whatsapp|facebookexternalhit|preview|headless/i;
const SCROLL_MILESTONES = [25, 50, 75, 100];

// Paste your Clarity project ID in .env (VITE_CLARITY_PROJECT_ID) or as a GitHub Actions variable.
const CLARITY_PROJECT_ID = import.meta.env.VITE_CLARITY_PROJECT_ID as string | undefined;

function detectBot(): boolean {
  return Boolean(navigator.webdriver) || BOT_PATTERN.test(navigator.userAgent);
}

export function track(event: string, params: Record<string, unknown> = {}): void {
  window.gtag?.('event', event, params);
}

function linkLabel(a: HTMLAnchorElement): string {
  const label = a.getAttribute('aria-label') || a.textContent || a.href;
  return label.replace(/\s+/g, ' ').trim().slice(0, 100);
}

function handleClick(e: MouseEvent): void {
  const a = (e.target as Element | null)?.closest?.('a');
  if (!a || !a.href) return;

  const params = { link_label: linkLabel(a), link_url: a.href };
  const url = new URL(a.href, window.location.href);

  if (url.hostname.endsWith('calendly.com')) {
    track('schedule_call_click', params);
  } else if (url.protocol === 'mailto:' && url.pathname.toLowerCase() === 'consulting@saoussen-chaabnia-ai.com') {
    track('contact_email_click', params);
  } else if (
    /(^|\.)(github\.com|medium\.com|substack\.com|sessionize\.com|gopubby\.com|codelabs\.developers\.google\.com)$/.test(url.hostname) ||
    /codelab/i.test(params.link_label)
  ) {
    track('project_or_codelab_click', params);
  }
}

function handleCopy(): void {
  const snippet = (window.getSelection()?.toString() ?? '').trim().slice(0, 60);
  if (snippet) track('text_copy', { copied_text: snippet });
}

function setupScrollMilestones(): void {
  const fired = new Set<string>();

  const onScroll = () => {
    const doc = document.documentElement;
    const scrollable = doc.scrollHeight - window.innerHeight;
    if (scrollable <= 0) return;
    const pct = (window.scrollY / scrollable) * 100;

    for (const milestone of SCROLL_MILESTONES) {
      // One event per milestone per page (pathname), including after client-side route changes
      const key = `${window.location.pathname}:${milestone}`;
      if (pct >= milestone - 0.5 && !fired.has(key)) {
        fired.add(key);
        track('scroll_milestone', { percent_scrolled: milestone });
      }
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
}

function initClarity(isBotLikely: boolean): void {
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname);
  if (!import.meta.env.PROD || isLocal || isBotLikely || !CLARITY_PROJECT_ID) return;
  Clarity.init(CLARITY_PROJECT_ID);
}

export function initAnalytics(): void {
  // Guard so StrictMode, HMR or a second import can never initialise twice
  if (window.__analyticsInitialised) return;
  window.__analyticsInitialised = true;

  const isBotLikely = detectBot();
  const userAgentSnippet = navigator.userAgent.slice(0, 100);

  // 'set' attaches the parameters to every later event, including GA4's automatic
  // history-change page_views when the user navigates between routes.
  window.gtag?.('set', { is_bot_likely: isBotLikely, user_agent_snippet: userAgentSnippet });
  // index.html configures GA4 with send_page_view: false, so this is the only first page_view.
  window.gtag?.('event', 'page_view', {
    page_location: window.location.href,
    page_title: document.title,
    is_bot_likely: isBotLikely,
    user_agent_snippet: userAgentSnippet,
  });

  document.addEventListener('click', handleClick);
  document.addEventListener('copy', handleCopy);
  setupScrollMilestones();
  initClarity(isBotLikely);
}
