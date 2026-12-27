(() => {
  'use strict';

  const CONSENT_KEY = 'lap-consent';
  const yearEl = document.getElementById('year');
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  function loadAnalytics() {
    if (window.__LAP_ANALYTICS_LOADED__) return;
    window.__LAP_ANALYTICS_LOADED__ = true;

    const domain = window.LAP_PLAUSIBLE_DOMAIN;
    if (!domain) return;

    const script = document.createElement('script');
    script.defer = true;
    script.setAttribute('data-domain', domain);
    script.src = 'https://plausible.io/js/script.js';
    document.head.appendChild(script);
  }

  function readConsent() {
    try {
      return localStorage.getItem(CONSENT_KEY);
    } catch (err) {
      console.warn('Consent storage unavailable', err);
      return null;
    }
  }

  function writeConsent(value) {
    try {
      localStorage.setItem(CONSENT_KEY, value);
      return true;
    } catch (err) {
      console.warn('Consent storage unavailable', err);
      return false;
    }
  }

  function hideCookieBanner(banner) {
    banner.hidden = true;
    banner.setAttribute('aria-hidden', 'true');
  }

  function renderCookieBanner() {
    const banner = document.getElementById('cookie-banner');
    if (!banner) return;

    const existing = readConsent();
    if (existing === 'accepted') {
      loadAnalytics();
      hideCookieBanner(banner);
      return;
    }
    if (existing === 'rejected') {
      hideCookieBanner(banner);
      return;
    }

    banner.hidden = false;
    banner.removeAttribute('aria-hidden');
    banner.innerHTML = `
      <p>
        We use optional analytics to understand traffic.
        Converter photos are also stored privately on our servers (Vercel Blob).
        <a href="/privacy">Privacy</a>
      </p>
      <div class="cookie-actions">
        <button type="button" class="btn-primary" data-consent="accepted">Accept</button>
        <button type="button" class="btn-ghost" data-consent="rejected">Reject</button>
      </div>
    `;

    banner.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-consent]');
      if (!btn) return;
      const value = btn.getAttribute('data-consent');
      if (value !== 'accepted' && value !== 'rejected') return;
      writeConsent(value);
      hideCookieBanner(banner);
      if (value === 'accepted') loadAnalytics();
    });
  }

  function setupContactForm() {
    const form = document.getElementById('contact-form');
    if (!form) return;

    const errorEl = document.getElementById('form-error');
    const successEl = document.getElementById('form-success');

    function showError(message) {
      if (!errorEl) return;
      errorEl.hidden = !message;
      errorEl.textContent = message || '';
      if (successEl) successEl.hidden = true;
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showError('');

      const honeypot = form.querySelector('[name="company"]');
      if (honeypot && honeypot.value.trim() !== '') {
        if (successEl) {
          successEl.hidden = false;
          form.reset();
        }
        return;
      }

      const name = form.name.value.trim();
      const email = form.email.value.trim();
      const message = form.message.value.trim();

      if (name.length < 2) {
        showError('Please enter your name.');
        form.name.focus();
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showError('Please enter a valid email.');
        form.email.focus();
        return;
      }
      if (message.length < 10) {
        showError('Message should be at least 10 characters.');
        form.message.focus();
        return;
      }

      const endpoint = window.LAP_FORM_ENDPOINT;
      if (endpoint) {
        try {
          const res = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ name, email, message }),
          });
          if (!res.ok) throw new Error('Request failed');
        } catch (err) {
          console.error(err);
          showError('Could not send right now. Try again later.');
          return;
        }
      }

      if (successEl) successEl.hidden = false;
      form.reset();
    });
  }

  renderCookieBanner();
  setupContactForm();
})();
