/* Cookie consent banner and Google Analytics 4 (Michał's decision, 18 Dec 2026; docs/analytics.md).

   - Nothing from Google loads before the visitor clicks "Accept analytics" (basic consent mode).
   - Google is loaded only on csf2027.pl. On the preview and on localhost the banner works the same,
     but no request goes to Google.
   - The choice is kept in localStorage ("csf-consent") for about six months. A missing, expired or
     damaged record, or one from an older CONSENT_VERSION, counts as no choice: the banner shows again.
     If the browser blocks storage, no choice can be kept: no banner, and Google never loads.
   - The banner links to the privacy notice (privacy/index.html), which describes all of this.
   - "Cookie settings" in the footer of every page reopens the banner. Rejecting after accepting
     deletes the Google Analytics cookies and reloads the page, so the Google script is gone.
   - Kill switch: set ENABLED to false. The banner and the footer button disappear, Google never
     loads, and the Google Analytics cookies of returning visitors are deleted. */
(function () {
  'use strict';

  const ENABLED = true;
  const TAG_ID = 'GTM-PBN57CF4';          // Google tag of the csf2027.pl web stream, as shown by GA
  const MEASUREMENT_ID = 'G-Q58D024W9J';  // GA4 property "csf2027.pl"
  const LIVE_HOSTS = ['csf2027.pl', 'www.csf2027.pl'];
  /* Clicks on these links are sent as their own events, marked as key events in GA (docs/analytics.md).
     If a link's address changes on the site, change it here too. */
  const MEASURED_LINKS = [
    { event: 'registration_click', match: 'easl.ink/YyBd8' },
    { event: 'submission_click', match: 'openreview.net/group?id=CSF/2027/Conference' }
  ];
  const STORAGE_KEY = 'csf-consent';
  const CONSENT_VERSION = 2;              // raise it when the banner's text or purpose changes: everyone is asked again
  const MAX_AGE_MS = 182 * 24 * 60 * 60 * 1000;

  const TEXT = 'With your consent, we use Google Analytics cookies to see how visitors find and use this website. ' +
    'Nothing is sent to Google unless you accept. You can change your choice at any time under ' +
    '“Cookie settings” at the bottom of each page.';
  const PRIVACY_URL = new URL('../../privacy/', document.currentScript.src).href; // works on the live site and on the preview
  const CURRENT = { granted: 'Your current choice: analytics accepted.', denied: 'Your current choice: analytics rejected.' };

  const root = document.documentElement;
  const isLive = LIVE_HOSTS.includes(location.hostname);
  let googleLoaded = false;

  /* ── Google Analytics cookies ── */
  function removeGoogleCookies() {
    const names = document.cookie.split(';')
      .map((part) => part.split('=')[0].trim())
      .filter((name) => /^_ga($|_)/.test(name) || name === '_gid' || /^_gat($|_)/.test(name));
    if (!names.length) return;
    const host = location.hostname;
    const domains = ['', host, '.' + host, '.' + host.replace(/^www\./, '')];
    names.forEach((name) => {
      domains.forEach((domain) => {
        document.cookie = name + '=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' +
          (domain ? '; domain=' + domain : '');
      });
    });
  }

  if (!ENABLED) {
    removeGoogleCookies();
    return;
  }

  /* ── Stored choice ── */
  function storageWorks() {
    try {
      localStorage.setItem('csf-storage-test', '1');
      localStorage.removeItem('csf-storage-test');
      return true;
    } catch (e) {
      return false;
    }
  }

  function parseChoice(raw) {
    if (!raw) return null;
    try {
      const record = JSON.parse(raw);
      if (!record || (record.c !== 'granted' && record.c !== 'denied')) return null;
      if (record.v !== CONSENT_VERSION || typeof record.t !== 'number') return null;
      const age = Date.now() - record.t;
      if (age < -60 * 1000 || age > MAX_AGE_MS) return null;
      return record.c;
    } catch (e) {
      return null;
    }
  }

  function readChoice() {
    try {
      return parseChoice(localStorage.getItem(STORAGE_KEY));
    } catch (e) {
      return null;
    }
  }

  function saveChoice(choice) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ c: choice, t: Date.now(), v: CONSENT_VERSION }));
      return true;
    } catch (e) {
      return false;
    }
  }

  if (!storageWorks()) return;

  /* ── Google tag: loaded only after consent, only on the live site ── */
  function loadGoogle() {
    if (googleLoaded || !isLive) return;
    googleLoaded = true;
    window['ga-disable-' + MEASUREMENT_ID] = false;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', {
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
      analytics_storage: 'denied'
    });
    window.gtag('consent', 'update', { analytics_storage: 'granted' });
    window.gtag('js', new Date());
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtm.js?id=' + TAG_ID;
    document.head.appendChild(script);
  }

  /* Registration and submission clicks, sent only while Google is loaded (that is, after consent). */
  document.addEventListener('click', (event) => {
    if (!googleLoaded || window['ga-disable-' + MEASUREMENT_ID]) return;
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!link) return;
    const rule = MEASURED_LINKS.find((item) => link.href.includes(item.match));
    if (rule) window.gtag('event', rule.event, { link_url: link.href });
  });

  /* Stops Google on this page: no more hits, cookies deleted, page reloaded without the Google script. */
  function stopGoogle() {
    window['ga-disable-' + MEASUREMENT_ID] = true;
    if (typeof window.gtag === 'function') window.gtag('consent', 'update', { analytics_storage: 'denied' });
    removeGoogleCookies();
    if (googleLoaded) location.reload();
  }

  /* ── Banner ── */
  const banner = document.createElement('section');
  banner.className = 'consent-banner';
  banner.id = 'consentBanner';
  banner.lang = 'en'; // the banner is in English also on the Polish pages
  banner.setAttribute('aria-label', 'Cookie consent');
  banner.hidden = true;

  const inner = document.createElement('div');
  inner.className = 'consent-inner';
  const text = document.createElement('p');
  text.className = 'consent-text';
  text.textContent = TEXT + ' ';
  const privacyLink = document.createElement('a');
  privacyLink.href = PRIVACY_URL;
  privacyLink.textContent = 'Privacy notice';
  text.appendChild(privacyLink);
  const status = document.createElement('span');
  status.className = 'consent-status';
  text.appendChild(status);

  const actions = document.createElement('div');
  actions.className = 'consent-actions';
  const acceptButton = document.createElement('button');
  acceptButton.type = 'button';
  acceptButton.className = 'consent-btn';
  acceptButton.textContent = 'Accept analytics';
  const rejectButton = document.createElement('button');
  rejectButton.type = 'button';
  rejectButton.className = 'consent-btn';
  rejectButton.textContent = 'Reject';
  actions.append(acceptButton, rejectButton);
  inner.append(text, actions);
  banner.appendChild(inner);
  document.body.prepend(banner);

  let returnFocusTo = null;

  /* The sticky button and back-to-top move up while the banner is open (main.css, --consent-h). */
  function updateHeight() {
    if (!banner.hidden) root.style.setProperty('--consent-h', banner.offsetHeight + 'px');
  }
  if ('ResizeObserver' in window) {
    new ResizeObserver(updateHeight).observe(banner);
  } else {
    window.addEventListener('resize', updateHeight, { passive: true });
  }

  function showBanner(opener) {
    const choice = readChoice();
    status.textContent = choice ? ' ' + CURRENT[choice] : '';
    banner.hidden = false;
    root.classList.add('consent-open');
    updateHeight();
    returnFocusTo = opener || null;
    if (opener) acceptButton.focus();
  }

  function hideBanner() {
    banner.hidden = true;
    root.classList.remove('consent-open');
    root.style.removeProperty('--consent-h');
    if (returnFocusTo && document.contains(returnFocusTo)) returnFocusTo.focus();
    returnFocusTo = null;
  }

  function choose(choice) {
    const saved = saveChoice(choice);
    hideBanner();
    if (choice === 'granted') {
      if (saved) loadGoogle();
    } else {
      stopGoogle();
    }
  }

  acceptButton.addEventListener('click', () => choose('granted'));
  rejectButton.addEventListener('click', () => choose('denied'));

  /* Escape closes a banner reopened from "Cookie settings"; the first banner waits for a choice. */
  banner.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && returnFocusTo && readChoice()) {
      event.preventDefault();
      hideBanner();
    }
  });

  /* ── "Cookie settings" buttons in the footer (hidden in the HTML until this script runs) ── */
  document.querySelectorAll('[data-consent-open]').forEach((button) => {
    button.hidden = false;
    button.addEventListener('click', () => showBanner(button));
  });

  /* ── A choice made in another tab ── */
  window.addEventListener('storage', (event) => {
    if (event.key !== null && event.key !== STORAGE_KEY) return;
    const choice = readChoice();
    if (choice === 'granted') {
      if (!banner.hidden) hideBanner();
      loadGoogle();
    } else if (choice === 'denied') {
      if (!banner.hidden) hideBanner();
      stopGoogle();
    } else if (googleLoaded) {
      stopGoogle();
    } else if (banner.hidden) {
      showBanner(null);
    }
  });

  /* ── Start ── */
  const choice = readChoice();
  if (choice === 'granted') {
    loadGoogle();
  } else {
    removeGoogleCookies();
    if (!choice) showBanner(null);
  }
})();
