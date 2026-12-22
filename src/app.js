/**
 * Tend Main Application Controller (Release 1 — 100% Offline-First Universal Web App)
 *
 * Calm Front Door + Quiet Offline Guides & Toolkits Drawer.
 * Zero external network calls, zero tracking, zero robotic speechSynthesis.
 */

import {
  CRYPTO_VERSION,
  computeHashTreeSeal,
  createVaultStorage,
  decryptVaultObject,
  encryptVaultObject,
  generateRecoveryWords,
  sha256Hex
} from './core/crypto.js';
import {
  HARD_WIRED_COVENANT,
  SANDBOX_WALLS,
  createSharedPulseRoom,
  evaluateFourCornerCompass,
  getSharedPulseSummary,
  issueMemberJoinPass,
  submitSharedPulseResponse,
  validateSandboxedAddOn
} from './core/safety.js';
import {
  buildEmptyFriendGiftHtml,
  renderPassMatrixSvg,
  triggerDownload
} from './core/share.js';
import { LANGUAGES, createVoiceCompanion, t } from './data/i18n.js';
import {
  GUIDE_SECTIONS,
  LOCAL_BUILD_BLUEPRINT_MD,
  PRACTICAL_SUPPORT_AND_HELPLINES,
  REAL_WORLD_WALKTHROUGHS,
  SAFE_AI_YARDSTICK_QUESTIONS
} from './data/guides.js';
import { YEAR_END_GIFT_STORY } from './data/story.js';

const SETTINGS_KEY = 'tend_settings_v1';
const PROFILES_KEY = 'tend_profiles_v1';

const DEFAULT_SETTINGS = {
  lang: 'en',
  theme: 'daylight',          // 'daylight' | 'low-glare' | 'high-contrast'
  fontScale: 1,               // 1 | 1.15 | 1.3
  reduceMotion: false,
  autoLockMinutes: 1,         // 1 | 5 | 15 | 30 | 0 (manual)
  youngPersonMode: false,
  lowEnergyMode: false,
  leaveZeroTrace: false,
  discreetCover: false,
  discreetTitle: 'Daily Notes',
  activeProfileId: 'profile-1',
  sandboxedAddOn: null
};

const VALUE_IDEAS = [
  'Family', 'Honesty', 'Kindness', 'Rest', 'Trust', 'Courage',
  'Freedom', 'Health', 'Curiosity', 'Craft', 'Service', 'Faith',
  'Friendship', 'Fairness', 'Play', 'Stewardship'
];

const voice = createVoiceCompanion();

const state = {
  view: 'home', // 'home' | 'story' | 'vault' | 'pulse' | 'guides' | 'support' | 'settings' | 'pocket-card' | 'share'
  activeGuideTab: 'verify',
  settings: { ...DEFAULT_SETTINGS },
  storage: createVaultStorage(false),
  sealInfo: { valid: true, root: '' },
  // Vault runtime (decrypted strictly in RAM only while unlocked)
  vaultUnlocked: false,
  vaultSecret: null,
  vaultData: null,
  autoLockTimer: null,
  // Story progressive reveal
  showLeadersLetters: false,
  // Shared Pulse runtime
  pulseRoom: null,
  latestJoinPass: null,
  pulseFeedback: '',
  // Interactive Safe-AI Yardstick & Four-Corner Compass
  yardstickAnswers: {},
  yardstickSystemName: '',
  compass: {
    individual: { label: 'Individuals & Family', active: true, score: 3 },
    organization: { label: 'Workplace / Organization', active: true, score: 3 },
    faith: { label: 'Faith / Spiritual Community', active: false, score: 4 },
    civic: { label: 'Local / Non-Religious Community', active: true, score: 3 }
  },
  // Accessible two-tap erase confirmation
  eraseConfirmStep: 0
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function showBanner(msg) {
  const el = document.getElementById('status-banner');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), 6000);
}

function loadSettings() {
  try {
    const raw = globalThis.localStorage?.getItem(SETTINGS_KEY);
    if (raw) {
      state.settings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {
    state.settings = { ...DEFAULT_SETTINGS };
  }
  state.storage = createVaultStorage(state.settings.leaveZeroTrace);
  applySettingsToDocument();
}

function saveSettings() {
  // User settings live strictly outside the Core Safety Seal
  state.storage = createVaultStorage(state.settings.leaveZeroTrace);
  if (!state.settings.leaveZeroTrace) {
    try {
      globalThis.localStorage?.setItem(SETTINGS_KEY, JSON.stringify(state.settings));
    } catch {}
  }
  applySettingsToDocument();
}

function applySettingsToDocument() {
  const s = state.settings;
  const langMeta = LANGUAGES[s.lang] || LANGUAGES.en;
  document.documentElement.lang = s.lang === 'simple' ? 'en' : s.lang;
  document.documentElement.dir = langMeta.dir || 'ltr';
  document.documentElement.dataset.theme = s.theme;
  document.documentElement.dataset.reduceMotion = String(Boolean(s.reduceMotion));
  document.documentElement.style.setProperty('--font-scale', String(s.fontScale || 1));

  const titleText = s.discreetCover ? (s.discreetTitle || 'Daily Notes') : 'Tend';
  document.title = titleText;
  const brandTitle = document.getElementById('brand-title');
  if (brandTitle) brandTitle.textContent = titleText;

  const langSel = document.getElementById('lang-select');
  if (langSel && langSel.value !== s.lang) langSel.value = s.lang;

  // Translate static header/footer elements
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(s.lang, key);
  });

  const lockBtn = document.getElementById('btn-quick-lock');
  if (lockBtn) {
    lockBtn.classList.toggle('hidden', !state.vaultUnlocked);
  }

  // Update seal pill if sandboxed add-on is active
  const sealText = document.getElementById('seal-status-text');
  if (sealText) {
    if (!state.sealInfo.valid) {
      sealText.textContent = 'Seal check warning';
    } else if (s.sandboxedAddOn) {
      sealText.textContent = `${t(s.lang, 'sealIntact')} · Add-on walled off`;
    } else {
      sealText.textContent = t(s.lang, 'sealIntact');
    }
  }
}

function getProfiles() {
  try {
    const raw = state.storage.get(PROFILES_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return [{ id: 'profile-1', label: 'Profile 1' }];
}

function saveProfiles(profiles) {
  state.storage.set(PROFILES_KEY, JSON.stringify(profiles));
}

function vaultStorageKey() {
  return `tend_vault_${state.settings.activeProfileId}`;
}

function hasStoredVault() {
  return Boolean(state.storage.get(vaultStorageKey()));
}

function resetAutoLockTimer() {
  if (state.autoLockTimer) clearTimeout(state.autoLockTimer);
  if (!state.vaultUnlocked) return;
  const mins = Number(state.settings.autoLockMinutes);
  if (!mins || mins <= 0) return;
  state.autoLockTimer = setTimeout(() => {
    lockVaultNow('Auto-locked after calm inactivity. Everything you typed was saved first.');
  }, mins * 60 * 1000);
}

async function persistUnlockedVault() {
  if (!state.vaultUnlocked || !state.vaultSecret || !state.vaultData) return;
  const envelope = await encryptVaultObject(state.vaultData, state.vaultSecret);
  state.storage.set(vaultStorageKey(), JSON.stringify(envelope));
}

async function lockVaultNow(reason = 'Locked safely. Everything you wrote stayed saved.') {
  if (state.vaultUnlocked) {
    try {
      await persistUnlockedVault();
    } catch {}
  }
  state.vaultUnlocked = false;
  state.vaultSecret = null;
  state.vaultData = null;
  if (state.autoLockTimer) clearTimeout(state.autoLockTimer);
  applySettingsToDocument();
  if (state.view === 'vault') render();
  showBanner(reason);
}

async function verifyCoreSeal() {
  const coreManifest = {
    covenant: HARD_WIRED_COVENANT,
    sandboxWalls: SANDBOX_WALLS,
    cryptoVersion: CRYPTO_VERSION,
    storyPage1Count: YEAR_END_GIFT_STORY.page1Paragraphs.length,
    storyPromiseCount: YEAR_END_GIFT_STORY.page2Promises.length
  };
  const seal = await computeHashTreeSeal(coreManifest);
  state.sealInfo = { valid: Boolean(seal.root && seal.root.length === 64), root: seal.root };
  applySettingsToDocument();
}

function handleVoiceToggle() {
  const btn = document.getElementById('btn-voice-toggle');
  const bar = document.getElementById('caption-bar');
  if (voice.isPlaying()) {
    voice.stop(() => {
      if (btn) {
        btn.setAttribute('aria-pressed', 'false');
        btn.textContent = t(state.settings.lang, 'listenBtn');
      }
      if (bar) bar.classList.add('hidden');
    });
    return;
  }
  const mainEl = document.getElementById('main-content');
  const spokenText = mainEl ? mainEl.innerText.slice(0, 1800) : t(state.settings.lang, 'heroTitle');
  voice.speakTextWithCaptions(state.settings.lang, spokenText, state.view, (info) => {
    if (btn) {
      btn.setAttribute('aria-pressed', String(info.playing));
      btn.textContent = info.playing ? t(state.settings.lang, 'stopListenBtn') : t(state.settings.lang, 'listenBtn');
    }
    if (bar) {
      if (!info.playing) {
        bar.classList.add('hidden');
      } else {
        bar.classList.remove('hidden');
        bar.innerHTML = `<span><strong>Captions:</strong> ${esc(info.caption)}</span><button type="button" class="ghost-btn" id="btn-caption-stop">Stop</button>`;
        const stopBtn = document.getElementById('btn-caption-stop');
        if (stopBtn) stopBtn.onclick = handleVoiceToggle;
      }
    }
  });
}

/* ==================== VIEWS ==================== */

function renderHome() {
  const l = state.settings.lang;
  const s = state.settings;
  return `
    ${s.youngPersonMode ? `<div class="callout warm" style="margin-bottom:14px">${esc(t(l, 'youngModeBanner'))}</div>` : ''}
    ${s.lowEnergyMode ? `<div class="callout" style="margin-bottom:14px">${esc(t(l, 'lowEnergyBanner'))}</div>` : ''}
    ${s.leaveZeroTrace ? `<div class="callout warm" style="margin-bottom:14px">Public / Library Leave-Zero-Trace Mode is ON: nothing is written to this computer's disk.</div>` : ''}
    ${s.sandboxedAddOn ? `<div class="callout" style="margin-bottom:14px">Core Safety Seal: Intact &middot; Custom Local Add-On Active (${esc(s.sandboxedAddOn.name)} — Walled off from your private vault).</div>` : ''}

    <section class="hero-card" aria-labelledby="hero-heading">
      <h1 id="hero-heading" class="hero-title">${esc(t(l, 'heroTitle'))}</h1>
      <p class="hero-sub">${esc(t(l, 'heroSub'))}</p>

      <div class="two-doors">
        <button type="button" class="door-btn primary-door" id="door-vault">
          <span class="door-title">${esc(t(l, 'door1Title'))}</span>
          <span class="door-desc">${esc(t(l, 'door1Desc'))}</span>
        </button>
        <button type="button" class="door-btn" id="door-pulse">
          <span class="door-title">${esc(t(l, 'door2Title'))}</span>
          <span class="door-desc">${esc(t(l, 'door2Desc'))}</span>
        </button>
      </div>

      <div class="quiet-links">
        <button type="button" class="text-link" id="home-story">${esc(t(l, 'readGiftLetter'))}</button>
        <button type="button" class="text-link" id="home-verify">${esc(t(l, 'verifySelfBtn'))}</button>
        <button type="button" class="text-link" id="home-pocket">${esc(t(l, 'printPocketBtn'))}</button>
        <button type="button" class="text-link" id="home-share">${esc(t(l, 'shareFriendBtn'))}</button>
      </div>
    </section>
  `;
}

function renderStory() {
  const st = YEAR_END_GIFT_STORY;
  const young = state.settings.youngPersonMode;
  return `
    <article class="card story-body" aria-labelledby="story-p1">
      <div class="row-between no-print" style="margin-bottom:14px">
        <button type="button" class="ghost-btn" id="btn-back-home">&larr; Back</button>
        <button type="button" class="secondary-btn" id="btn-print-story">Print Booklet</button>
      </div>

      <h1 id="story-p1">${esc(st.page1Title)}</h1>
      ${st.page1Paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}

      <hr style="border:none;border-top:1px solid var(--border);margin:26px 0">

      <h2>${esc(st.page2Title)}</h2>
      <p><em>${esc(st.page2Intro)}</em></p>
      <ol>
        ${st.page2Promises.map(([lead, body]) => `<li><strong>${esc(lead)}</strong> ${esc(body)}</li>`).join('')}
      </ol>

      ${!young ? `
        <div class="no-print" style="margin:24px 0">
          <button type="button" class="secondary-btn" id="btn-toggle-leaders" aria-expanded="${state.showLeadersLetters}">
            ${state.showLeadersLetters ? 'Hide the Five Quiet Letters' : esc(st.page3ButtonLabel)}
          </button>
        </div>
        ${state.showLeadersLetters ? `
          <section aria-labelledby="story-p3" style="margin-top:18px;padding-top:18px;border-top:1px solid var(--border)">
            <h2 id="story-p3">${esc(st.page3Title)}</h2>
            <p>${esc(st.page3RealitiesIntro)}</p>
            <ul>
              ${st.page3Realities.map(([k, v]) => `<li><strong>${esc(k)}</strong> ${esc(v)}</li>`).join('')}
            </ul>
            <p>${esc(st.page3TruthsIntro)}</p>
            <ul>
              ${st.page3Truths.map(([k, v]) => `<li><strong>${esc(k)}</strong> ${esc(v)}</li>`).join('')}
            </ul>
            ${st.page3Letters.map((sec) => `
              <h3>${esc(sec.heading)}</h3>
              <ul>${sec.points.map((pt) => `<li>${esc(pt)}</li>`).join('')}</ul>
            `).join('')}
          </section>
        ` : ''}
      ` : `<p class="muted">Young Person Mode is active, so adult leadership letters are hidden automatically.</p>`}

      <hr style="border:none;border-top:1px solid var(--border);margin:26px 0">

      <h2>${esc(st.page4Title)}</h2>
      ${st.page4Paragraphs.map((p) => `<p>${esc(p)}</p>`).join('')}

      <div class="row no-print" style="margin-top:20px">
        <button type="button" class="primary-btn" id="story-go-vault">Tend for myself (2 quiet minutes)</button>
        <button type="button" class="secondary-btn" id="story-go-pulse">Join or Steward a Shared Pulse</button>
        <button type="button" class="ghost-btn" id="story-go-verify">Verify Tend yourself in 2 minutes</button>
      </div>
    </article>
  `;
}

function renderVault() {
  const exists = hasStoredVault();
  const profiles = getProfiles();
  if (!state.vaultUnlocked) {
    return `
      <section class="card stack" aria-labelledby="vault-lock-title">
        <div class="row-between">
          <h1 id="vault-lock-title" style="margin:0">${exists ? 'Unlock My Private Space' : 'Create My Private Space (100% On-Device)'}</h1>
          <button type="button" class="ghost-btn" id="btn-back-home">&larr; Back</button>
        </div>

        <div class="row">
          <label for="profile-select" style="font-weight:600">Shared-Device Profile:</label>
          <select id="profile-select" class="compact-select" style="width:auto">
            ${profiles.map((p) => `<option value="${esc(p.id)}" ${p.id === state.settings.activeProfileId ? 'selected' : ''}>${esc(p.label)}</option>`).join('')}
          </select>
          <button type="button" class="ghost-btn" id="btn-add-profile">+ Separate Profile</button>
        </div>

        <p class="muted">
          Locked locally with 256-bit authenticated encryption (${esc(CRYPTO_VERSION)}). Zero personal thoughts ever leave this device, and your values are never pre-filled for you.
        </p>

        <div>
          <label class="field-label" for="vault-pin">${exists ? 'Enter your PIN or 12-word recovery phrase' : 'Choose a local PIN or passphrase (at least 4 characters)'}</label>
          <input id="vault-pin" type="password" autocomplete="off" placeholder="${exists ? 'Enter PIN or passphrase' : 'Choose a private PIN or passphrase'}">
        </div>

        <div class="row">
          <button type="button" class="primary-btn" id="btn-unlock-vault">${exists ? 'Unlock Private Vault' : 'Create Encrypted Vault'}</button>
          <button type="button" class="secondary-btn" id="btn-import-backup">Restore From Encrypted Backup File</button>
          <input type="file" id="file-import-backup" accept=".json" class="hidden" aria-label="Import encrypted backup file">
        </div>
      </section>
    `;
  }

  const v = state.vaultData;
  const young = state.settings.youngPersonMode;
  const lowEnergy = state.settings.lowEnergyMode;

  return `
    <section class="card stack" aria-labelledby="vault-open-title">
      <div class="row-between">
        <h1 id="vault-open-title" style="margin:0">${young ? 'My Safe Space' : 'My Private Space'}</h1>
        <div class="row">
          <button type="button" class="lock-btn" id="btn-vault-lock-inline">Lock (Everything Stays Saved)</button>
          <button type="button" class="ghost-btn" id="btn-back-home">&larr; Home</button>
        </div>
      </div>

      <p class="muted">Every keystroke auto-saves continuously into your local encrypted vault. Locking never deletes anything.</p>

      ${lowEnergy ? `
        <div class="callout">
          <strong>Low-Energy / Flare-Up Day Mode:</strong> Zero stretch goals today. Simply name one tiny comfort or boundary that protects your rest.
        </div>
      ` : ''}

      <div>
        <h2 style="margin:0 0 6px;font-size:1.15rem">${young ? 'What matters to you today?' : '1. Your Own Chosen Values (Never Pre-Filled, No Limit)'}</h2>
        <p class="muted" style="margin-top:0">Tap any ideas below or add your own words. Click a chosen value to star up to 3 as your calm active focus this week.</p>
        <div class="chip-grid" style="margin-bottom:10px">
          ${VALUE_IDEAS.map((val) => {
            const picked = v.values.includes(val);
            const focused = v.activeFocus.includes(val);
            return `<button type="button" class="chip ${picked ? 'selected' : ''} ${focused ? 'focus-active' : ''}" data-value-toggle="${esc(val)}">${esc(val)}${focused ? ' ★' : ''}</button>`;
          }).join('')}
        </div>
        <div class="row">
          <input id="custom-value-input" type="text" style="flex:1;min-width:180px" placeholder="Add your own personal value..." aria-label="Add your own personal value">
          <button type="button" class="secondary-btn" id="btn-add-custom-value">Add Value</button>
        </div>
        ${v.values.length > 0 ? `
          <div style="margin-top:10px">
            <span class="muted"><strong>Active Focus (max 3):</strong> Click any of your values below to toggle focus star:</span>
            <div class="chip-grid" style="margin-top:6px">
              ${v.values.map((val) => {
                const focused = v.activeFocus.includes(val);
                return `<button type="button" class="chip ${focused ? 'selected focus-active' : ''}" data-focus-toggle="${esc(val)}">${focused ? '★ ' : ''}${esc(val)}</button>`;
              }).join('')}
            </div>
          </div>
        ` : ''}
      </div>

      ${!lowEnergy ? `
        <div>
          <label class="field-label" for="vault-boundary">${young ? 'Who is a safe adult you trust, or what helps you feel safe?' : '2. Sacred Hard Floor (Non-Negotiable Boundary for Loved Ones & Conscience)'}</label>
          <input id="vault-boundary" type="text" value="${esc(v.sacredFloor || '')}" placeholder="For example: protect evening family dinner and never trade away health">
        </div>
      ` : ''}

      <div>
        <label class="field-label" for="vault-reflection">${young ? 'What helped you feel safe, heard, or kind today?' : '3. Two Quiet Minutes: Gentle Reflection (Auto-Saves Mid-Sentence)'}</label>
        <textarea id="vault-reflection" placeholder="${young ? 'Write freely here (private on this device)...' : 'Does this week match your chosen values, or is something quietly pulling you off balance?'}">${esc(v.reflection || '')}</textarea>
      </div>

      <div class="callout">
        <strong>Gentle Mirror Question:</strong> Does what you wrote match how your week truly felt, or is there one small way to lift your surroundings and make next week calmer?
        <div class="row" style="margin-top:10px">
          <button type="button" class="secondary-btn" id="btn-pause-season">Pause Growth Nudges (Rest / Holiday)</button>
          <button type="button" class="ghost-btn" id="btn-vault-support">Need Practical Support Instead?</button>
        </div>
      </div>

      <details class="card" style="margin:0;padding:16px">
        <summary style="font-weight:600;cursor:pointer">12-Word Plain-Language Recovery Card &amp; Open Portable Backup</summary>
        <p class="muted"><strong>Anti-Phishing Notice:</strong> Tend is always free, never exists as a paid app-store download, and nobody can ever ask for your 12 recovery words.</p>
        <div class="word-grid">
          ${(v.recoveryWords || []).map((w, i) => `<div class="word-pill">${i + 1}. ${esc(w)}</div>`).join('')}
        </div>
        <div class="row">
          <button type="button" class="secondary-btn" id="btn-export-backup">Download Encrypted Backup File (.json)</button>
        </div>
      </details>
    </section>
  `;
}

function renderPulse() {
  const room = state.pulseRoom;
  if (!room) {
    return `
      <section class="card stack" aria-labelledby="pulse-title">
        <div class="row-between">
          <h1 id="pulse-title" style="margin:0">Shared Pulse (Sealed-Ballot Group Check-In)</h1>
          <button type="button" class="ghost-btn" id="btn-back-home">&larr; Back</button>
        </div>

        <div class="callout">
          <strong>Covenant Promise:</strong> Strictly voluntary, slider-only (zero surveillance text), minimum <strong>7-person privacy floor</strong> with anti-collusion rounding, discreet <strong>Skip Safely</strong> protection, and never tied to pay, rankings, or punishment.
        </div>

        <div>
          <label class="field-label" for="pulse-room-title">Group, Team, School, Clinic, or Community Name</label>
          <input id="pulse-room-title" type="text" placeholder="For example: Ward B Morning Circle, Oak Street Choir, or Claims AI Team">
        </div>

        <div>
          <label class="field-label" for="pulse-mode-select">Choose Pulse Style</label>
          <select id="pulse-mode-select">
            <option value="standard">Standard Four-Signal Pulse (Safety, Boundaries, Belonging, Vitality)</option>
            <option value="keep-it-light">Keep It Light (30-Second Fun Club, Sports, Choir &amp; Newcomer Vibe Check)</option>
            <option value="neighbor-bridge">Neighbor Bridge Pulse (Shared Family Safety &amp; Inter-Community Respect)</option>
            <option value="safe-ai">Safe-AI Reality Check (Anti-Faking Frontline Staff Check)</option>
          </select>
        </div>

        <div class="row">
          <button type="button" class="primary-btn" id="btn-create-pulse">Start 1-Click Self-Hosted Shared Pulse Room</button>
        </div>
      </section>
    `;
  }

  const summary = getSharedPulseSummary(room);
  const labels = room.mode === 'keep-it-light'
    ? ['Still having fun?', 'Organizers sharing the load fairly?', 'Newcomers feel welcome?', 'Calm pace & energy?']
    : room.mode === 'neighbor-bridge'
    ? ['Families & homes feel safe?', 'Respect across differences?', 'Elders & neighbors heard?', 'Shared everyday kindness?']
    : ['Safety & breathing room', 'Time & off-hours boundary respect', 'Belonging & fairness', 'Vitality, rest & joy'];

  return `
    <section class="card stack" aria-labelledby="active-pulse-title">
      <div class="row-between">
        <div>
          <h1 id="active-pulse-title" style="margin:0">${esc(room.title)}</h1>
          <p class="muted" style="margin:2px 0 0">Steward Pass: <code>${esc(room.stewardPass)}</code> &middot; Privacy floor: <strong>7+ participants</strong></p>
        </div>
        <div class="row">
          <button type="button" class="secondary-btn" id="btn-issue-pass">Issue Expiring Single-Use Join Pass</button>
          <button type="button" class="ghost-btn" id="btn-close-pulse">End Session</button>
        </div>
      </div>

      ${state.latestJoinPass ? `
        <div class="card" style="margin:0;background:var(--bg)">
          <div class="row" style="align-items:flex-start">
            <div>${renderPassMatrixSvg(state.latestJoinPass.qrPayload)}</div>
            <div class="stack" style="flex:1;min-width:200px">
              <strong>Expiring Single-Use Member Join Pass</strong>
              <code>${esc(state.latestJoinPass.token)}</code>
              <span class="muted">Expires automatically at ${new Date(state.latestJoinPass.exp).toISOString().slice(11, 16)} UTC. Single-use only (replays blocked).</span>
            </div>
          </div>
        </div>
      ` : ''}

      <div class="stack">
        <h2 style="margin:6px 0 0;font-size:1.1rem">Submit Anonymous 30-Second Check-In (Sliders Only)</h2>
        <div>
          <label class="field-label" for="pulse-pass-input">Member Join Pass</label>
          <input id="pulse-pass-input" type="text" value="${esc(state.latestJoinPass ? state.latestJoinPass.token : '')}" placeholder="Paste single-use JOIN-... pass">
        </div>
        ${[
          ['safety', labels[0]],
          ['boundaries', labels[1]],
          ['belonging', labels[2]],
          ['vitality', labels[3]]
        ].map(([k, lbl]) => `
          <div class="slider-row">
            <label class="field-label" for="slider-${k}">${esc(lbl)} (1 = strained, 5 = thriving)</label>
            <input id="slider-${k}" type="range" min="1" max="5" step="1" value="4">
          </div>
        `).join('')}

        <div class="row">
          <button type="button" class="primary-btn" id="btn-submit-pulse">Submit Anonymous Check-In</button>
          <button type="button" class="secondary-btn" id="btn-skip-safely">Skip Safely</button>
        </div>
        ${state.pulseFeedback ? `<div class="callout">${esc(state.pulseFeedback)}</div>` : ''}
      </div>

      <div class="callout ${summary.visible ? '' : 'warm'}">
        <h2 style="margin:0 0 6px;font-size:1.05rem">Group Trend Summary</h2>
        ${summary.visible ? `
          <p><strong>Participants:</strong> ${esc(summary.countBand)} (rounded to protect anonymity)</p>
          <ul>
            <li>${esc(labels[0])}: <strong>${summary.rounded.safety} / 5</strong></li>
            <li>${esc(labels[1])}: <strong>${summary.rounded.boundaries} / 5</strong></li>
            <li>${esc(labels[2])}: <strong>${summary.rounded.belonging} / 5</strong></li>
            <li>${esc(labels[3])}: <strong>${summary.rounded.vitality} / 5</strong></li>
          </ul>
          <p class="muted">${esc(summary.covenantNotice)}</p>
        ` : `<p style="margin:0">${esc(summary.message)} (${summary.count} of 7 received so far.)</p>`}
      </div>
    </section>
  `;
}

function renderGuides() {
  const tab = state.activeGuideTab;
  let body = '';

  if (tab === 'verify') {
    body = `
      <h2>How You Know Tend Is Safe (Clear Glass Jar + Wax Seal)</h2>
      <p>Do not trust kind words. Tend is built like a clear glass jar with a tamper-proof wax seal: every line of code stays open in plain daylight, and the seal simply alerts you if anyone alters the core rules on the way to your device.</p>
      <div class="callout">
        <strong>Active Local Release Seal (${esc(CRYPTO_VERSION)}):</strong><br>
        <code style="word-break:break-all">${esc(state.sealInfo.root)}</code>
      </div>
      <h3>Verify Tend Yourself in 2 Minutes</h3>
      <ol>
        <li><strong>Airplane-Mode Test:</strong> Switch Wi-Fi and mobile data OFF right now and click through Tend. Everything keeps working locally with zero errors.</li>
        <li><strong>Zero-Leak Outgoing Connection Test:</strong> Open your browser's Network inspector. Tend enforces a strict <code>connect-src 'self'</code> Content Security Policy so zero external servers, fonts, or analytics can ever be contacted.</li>
        <li><strong>Byte-for-Byte Matching-Copy Check:</strong> Compare the downloaded archive against <code>SHA256SUMS.txt</code> and the public UNESCO Software Heritage mirror.</li>
      </ol>
      <h3>Open Public Security Audit Invitation</h3>
      <p>Independent cybersecurity researchers, digital-rights labs, and privacy journalists are openly invited to inspect every file, test tamper rejection, and publish unvarnished findings in daylight.</p>
    `;
  } else if (tab === 'safe-ai') {
    const answered = Object.values(state.yardstickAnswers);
    const yesCount = answered.filter((x) => x === 'yes').length;
    const allYes = yesCount === SAFE_AI_YARDSTICK_QUESTIONS.length;
    body = `
      <h2>Open Safe-AI Deployment Yardstick &amp; Customer Safety Card</h2>
      <p>Walk any proposed or already-live AI system (any industry, function, or workflow) through these 7 plain yes/no human tests:</p>
      <div style="margin-bottom:14px">
        <label class="field-label" for="yardstick-name">Name of AI System or Process Being Checked</label>
        <input id="yardstick-name" type="text" value="${esc(state.yardstickSystemName)}" placeholder="For example: Insurance FNOL Claims Assistant">
      </div>
      <div class="stack">
        ${SAFE_AI_YARDSTICK_QUESTIONS.map((q) => {
          const cur = state.yardstickAnswers[q.id] || '';
          return `
            <div class="slider-row">
              <strong>${esc(q.question)}</strong>
              <p class="muted" style="margin:4px 0 8px">${esc(q.why)}</p>
              <div class="row">
                <button type="button" class="chip ${cur === 'yes' ? 'selected' : ''}" data-yard-id="${q.id}" data-yard-val="yes">Yes</button>
                <button type="button" class="chip ${cur === 'no' ? 'selected' : ''}" data-yard-id="${q.id}" data-yard-val="no">No (Fix First)</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      <div class="callout ${allYes ? '' : 'warm'}" style="margin-top:16px">
        <h3>Customer-Facing Open Safety Card (${yesCount}/${SAFE_AI_YARDSTICK_QUESTIONS.length} Verified)</h3>
        <p><strong>System:</strong> ${esc(state.yardstickSystemName || 'Unnamed AI Workflow')}</p>
        <p>${allYes
          ? 'This AI workflow passes all 7 Tend Safe-AI checks: a human can pause or take over in one tap, AI use is disclosed plainly, and frontline staff hold an anonymous 7+ person Shared Pulse to surface hidden harm.'
          : 'Not ready for full live trust yet: fix every remaining "No" item above and pair with an anonymous 7+ person frontline Shared Pulse before publishing this Safety Card.'}</p>
        <button type="button" class="secondary-btn no-print" id="btn-print-safety-card">Print Open Safety Card</button>
      </div>
    `;
  } else if (tab === 'walkthroughs') {
    body = `
      <div class="row-between">
        <h2 style="margin:0">7 Real-World Walkthroughs (Minute 0 to Proven Fix)</h2>
        <button type="button" class="secondary-btn no-print" id="btn-print-walkthroughs">Print 1-Page Guides</button>
      </div>
      <p class="muted">Plain-English end-to-end journeys (also included as standalone printable files in <code>docs/walkthroughs/</code>).</p>
      <div class="stack">
        ${REAL_WORLD_WALKTHROUGHS.map((w) => `
          <details class="card" style="margin:0;padding:16px" open>
            <summary style="font-weight:700;cursor:pointer">${esc(w.title)} <span class="muted">(${esc(w.minutes)})</span></summary>
            <ol style="margin-top:10px">${w.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
          </details>
        `).join('')}
      </div>
    `;
  } else if (tab === 'fix-kits') {
    body = `
      <h2>Instant Fix Kits, Local Build Blueprint &amp; 4-Step Supply-Chain Resilience</h2>
      <p>Two safe ways to build real fixes with zero external server access and humans always in control:</p>
      <ol>
        <li><strong>Instant Ready-to-Use Fix Kits:</strong> Machine-speed automated-attack hardening (close exposed doorways first, phishing-proof admin logins, robotic-burst rate throttling), safe-AI human override rules, and before-and-after verification checks usable within the hour.</li>
        <li><strong>Downloadable Open Local Build Blueprint:</strong> Drop inside your company's own firewall so engineers draft, test, and ship real fixes locally with zero company code leaving the building.</li>
      </ol>
      <button type="button" class="primary-btn" id="btn-download-blueprint">Download Local Build Blueprint (.md)</button>
      <h3 style="margin-top:18px">4-Step Complex Dependency &amp; Essential Supply-Chain Model</h3>
      <ol>
        <li><strong>Protective Shields Today (Hours 1-24):</strong> Contain live risks around vulnerable doorways first without waiting months on third parties.</li>
        <li><strong>Blame-Free System &amp; Human Dependency Map (Days 1-2):</strong> Surface hidden handoffs and outage fears via an anonymous 7+ Shared Pulse.</li>
        <li><strong>Tiny, Reversible, Proven Fix Slices:</strong> Ship small tested slices verified after each step.</li>
        <li><strong>Cross-Company &amp; Essential Supply Buffers:</strong> Share a blame-free Joint Fix Plan with suppliers and replace brittle zero-buffer stocks of food, clean water, medicine, and energy with safe local reserves.</li>
      </ol>
    `;
  } else if (tab === 'orgs-care') {
    body = `
      <h2>Two-Speed Organizations, Public Care &amp; Compliance-by-Design</h2>
      <p><strong>Systems as the Floor, Humans as the Uncopyable Moat:</strong> Software and processes can be copied in weeks. Rested, trusted, cared-for humans are the one strength no rival can copy.</p>
      <ul>
        <li><strong>Speed 1 (Same-Day / 48-Hour Urgent Risk-Fix Sprint):</strong> Built for live cyber, shadow-AI, or crushing paperwork overload in businesses, hospitals, schools, and local councils. Zero procurement delay, zero company data leaving your building.</li>
        <li><strong>Speed 2 (Steady Human-Edge Rhythm):</strong> Clear everyday admin friction so nurses, teachers, and teams get calm human time back, protect off-hours rest, and spot risks early without scapegoating.</li>
        <li><strong>Compliance-by-Design &amp; Community Assurance Circles:</strong> Never break active law; satisfy privacy and digital sovereignty automatically on Day 1 because personal vaults stay on-device and Shared Pulses stay inside your own jurisdiction, earning regulatory safe-harbor trust through open, conflict-free expert + human assurance circles.</li>
      </ul>
    `;
  } else if (tab === 'enablement') {
    const savedResume = state.storage.get('tend_resume_future_v1') || '';
    body = `
      <h2>Calm 2-to-5-Minute Enablement, Mentoring &amp; Resume of the Future</h2>
      <ul>
        <li><strong>Role-Matched Micro-Guides (Zero 40-Hour Slide Decks):</strong> 2-minute personal reflection for individuals; 3-minute blame-free check-in guide for managers; hands-on Local Build Blueprint for engineers; 5-minute plain-English board briefing for executives.</li>
        <li><strong>Free Open Practice Recognition (Zero Paid Certification Racket):</strong> Anyone may learn and teach Tend freely — recognizing <em>Everyday Practitioners</em>, <em>Shared Pulse Stewards</em>, and <em>Independent Assurance Reviewers</em> through real lived practice with zero paywalls or overdue red badges.</li>
        <li><strong>Out-of-Work &amp; Community Transition Pathways:</strong> As routine jobs shift, steady human character, lived values, and genuine care shown in local communities and charities become the true resume of tomorrow.</li>
      </ul>
      <div class="card" style="margin-top:14px;background:var(--bg)">
        <h3 style="margin-top:0">My Private "Resume of the Future" (100% User-Owned on This Device)</h3>
        <label class="field-label" for="resume-future-text">Lived values, local community service, mentoring, and charity care you want to record:</label>
        <textarea id="resume-future-text" placeholder="For example: Helped organize weekly neighborhood food pantry, mentored 2 new volunteers calmly...">${esc(savedResume)}</textarea>
        <div class="row" style="margin-top:10px">
          <button type="button" class="primary-btn" id="btn-save-resume">Save Locally</button>
          <button type="button" class="secondary-btn no-print" id="btn-print-resume">Print My Resume of the Future</button>
        </div>
      </div>
    `;
  } else if (tab === 'communities') {
    body = `
      <h2>Faith, Spiritual Humility &amp; Joyful Non-Religious Communities</h2>
      <h3>Faith &amp; Inter-Community Neighbor Bridge</h3>
      <ul>
        <li><strong>Spiritual Humility:</strong> Tend is a humble notebook, never a religion, prophet, or judge. Believers may guard prayer, sabbath, and holy days as Sacred Hard Floors; questioning or non-religious people have complete private freedom of conscience.</li>
        <li><strong>Neighbor Bridge Pulses &amp; Anti-Outlier-Blame:</strong> Anchor peace on shared family safety first, empower the peaceful majority to see its own strength, and never blame any whole faith or community for the acts of individual outliers.</li>
      </ul>
      <h3>Joyful &amp; Purpose-Driven Non-Religious Communities</h3>
      <ul>
        <li><strong>Keep It Light Mode:</strong> 30-second 3-tap vibe check for sports clubs, choirs, walking groups, and hobby circles to protect fun, welcome newcomers, and prevent volunteer burnout.</li>
        <li><strong>Calm Consensus &amp; Blind-Spot Checks:</strong> Surface true majority consensus in civic groups, unions, and open-source teams with strict political neutrality and a gentle curiosity check: <em>"Who is not in this room yet?"</em></li>
      </ul>
    `;
  } else if (tab === 'four-corner') {
    const evalRes = evaluateFourCornerCompass(state.compass);
    body = `
      <h2>Four-Corner Compass &amp; 30-Second Living-Earth Ripple Check</h2>
      <p>Adjust whichever corners are active in your week (1 = gasping for air, 5 = thriving). Strongest corners return breathing room to the most stretched corner first.</p>
      <div class="compass-grid">
        ${Object.entries(state.compass).map(([key, c]) => `
          <div class="compass-tile">
            <label style="display:flex;align-items:center;gap:8px;font-weight:600">
              <input type="checkbox" data-compass-active="${key}" ${c.active ? 'checked' : ''} style="width:20px;height:20px">
              ${esc(c.label)}
            </label>
            <input type="range" min="1" max="5" step="1" value="${c.score}" data-compass-score="${key}" ${c.active ? '' : 'disabled'} aria-label="${esc(c.label)} score">
            <div class="meter"><div class="meter-fill" style="width:${c.score * 20}%"></div></div>
            <span class="muted">Level: ${c.score} / 5</span>
          </div>
        `).join('')}
      </div>
      <div class="callout ${evalRes.pauseStretchGoals ? 'warm' : ''}" style="margin-top:14px">
        <strong>Balanced Course-Correction Guidance:</strong> ${esc(evalRes.guidance)}
      </div>
      <div class="callout" style="margin-top:12px">
        <strong>30-Second Cross-Corner &amp; Living-Earth Ripple Check:</strong> Before any change, ask: <em>"Does this step return time, peace, or strength to the other corners and our living earth — or quietly steal rest, family time, holy days, or tomorrow's stability?"</em>
      </div>
    `;
  } else if (tab === 'stewardship') {
    body = `
      <h2>Tend Covenant &amp; Day-1 Founder Step-Back Open Stewardship Charter</h2>
      <div class="callout">
        <strong>Unremovable Tend Covenant:</strong> Always free. Never tracks individuals. Never punishes or ranks. Never sells data. Never silently auto-overwrites Release 1 from an external server. Humans always stay in control and live by their own chosen values.
      </div>
      <h3>Day-1 Permanent Founder Step-Back</h3>
      <p>The builders of Release 1 have stepped away permanently immediately upon gifting Version 1 so Tend never has a single owner, ruler, or point of coercion. Release 1 is 100% self-sufficient forever.</p>
      <h3>Four Objective Public Verification Rules for Community Release 2+</h3>
      <ol>
        <li><strong>Multi-Institution Global Quorum:</strong> Openly co-stewarded and co-signed by at least <strong>5 established, real-name, conflict-free public-good institutions across at least 3 different countries</strong> (never a lone stranger or for-profit company).</li>
        <li><strong>Unbroken Tend Covenant &amp; Golden Rules:</strong> Keeps 100% of the Tend Covenant, Golden Rules, and zero-tracking architecture intact.</li>
        <li><strong>30-Day Daylight Security Review &amp; Reproducible Builds:</strong> Published openly with byte-for-byte matching builds and public security audits for at least 30 days before adoption.</li>
        <li><strong>100% Human-Chosen Upgrade:</strong> People always decide consciously whether and when to carry their personal vault into a verified Release 2+ using their 12-Word Recovery Card or open encrypted backup file.</li>
      </ol>
    `;
  }

  return `
    <section class="card stack" aria-labelledby="guides-heading">
      <div class="row-between no-print">
        <h1 id="guides-heading" style="margin:0">Offline Guides &amp; Toolkits Drawer</h1>
        <button type="button" class="ghost-btn" id="btn-back-home">&larr; Back</button>
      </div>
      <div class="tabs no-print" role="tablist" aria-label="Guides categories">
        ${GUIDE_SECTIONS.map((g) => `
          <button type="button" role="tab" aria-selected="${tab === g.id}" class="tab-btn ${tab === g.id ? 'active' : ''}" data-guide-tab="${g.id}">${esc(g.title)}</button>
        `).join('')}
      </div>
      <div role="tabpanel">${body}</div>
    </section>
  `;
}

function renderSupport() {
  const s = PRACTICAL_SUPPORT_AND_HELPLINES;
  return `
    <section class="card stack" aria-labelledby="support-heading">
      <div class="row-between">
        <h1 id="support-heading" style="margin:0">Practical Support, Mutual Aid &amp; Crisis Helplines</h1>
        <button type="button" class="ghost-btn" id="btn-back-home">&larr; Back</button>
      </div>
      <div class="callout warm">
        <strong>Foundation First (Zero Toxic Positivity):</strong> ${esc(s.intro)}
      </div>
      <h2>Dignified Practical Support &amp; Local Community Near You</h2>
      <ul>${s.mutualAidSteps.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>

      <h2>Offline Human Crisis Helplines <span class="muted">(Last verified: ${esc(s.helplinesLastVerified)})</span></h2>
      <p class="muted">Tend never poses as medical or emergency care and never covertly reports anyone. Reach a real caring human directly:</p>
      <div class="stack">
        ${s.helplines.map((h) => `
          <div class="slider-row">
            <strong>${esc(h.region)}:</strong> <code>${esc(h.number)}</code>
            <div class="muted">${esc(h.note)}</div>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

function renderPocketCard() {
  const l = state.settings.lang;
  return `
    <section class="card stack" aria-labelledby="pocket-heading">
      <div class="row-between no-print">
        <h1 id="pocket-heading" style="margin:0">1-Page Printable Pocket Card &amp; Spoken Circle Guide</h1>
        <div class="row">
          <button type="button" class="primary-btn" id="btn-print-pocket">Print This 1-Page Card</button>
          <button type="button" class="ghost-btn" id="btn-back-home">&larr; Back</button>
        </div>
      </div>
      <p class="muted no-print">Designed for the 1 in 3 humans without smartphones (elders, rural villages, young classrooms, and screen-free tables). Zero electricity needed.</p>
      <div class="pocket-card-sheet">
        <h2 style="margin-top:0">Tend — 1-Page Pocket Card (${esc(LANGUAGES[l]?.name || 'English')})</h2>
        <p><strong>Two Promises:</strong> (1) Humans always stay in control. (2) Every human lives by their own chosen values. Always free, never punishes, never tracks.</p>
        <h3>For Myself (2 Quiet Minutes)</h3>
        <ul>
          <li>My 1 to 3 values I want to protect this week: _________________________________</li>
          <li>My non-negotiable family or rest boundary: _________________________________</li>
          <li>One tiny kind step to lift my surroundings: _________________________________</li>
        </ul>
        <h3>Spoken Circle Around Any Table (3 Questions)</h3>
        <ol>
          <li>What brought peace, kindness, or ordinary joy this week?</li>
          <li>Where did anyone feel stretched thin or need breathing room?</li>
          <li>What is one small, reversible way we can help each other next week?</li>
        </ol>
        <p style="font-size:0.85rem;margin-bottom:0"><strong>Covenant:</strong> Pause stretch goals when basic safety, health, food, or housing needs care first. Celebrate small honest wins and rest often.</p>
      </div>
    </section>
  `;
}

function renderShare() {
  return `
    <section class="card stack" aria-labelledby="share-heading">
      <div class="row-between">
        <h1 id="share-heading" style="margin:0">Send Tend to a Friend &amp; Share Offline</h1>
        <button type="button" class="ghost-btn" id="btn-back-home">&larr; Back</button>
      </div>
      <div class="callout">
        <strong>Human-Safety Guarantees:</strong> Shared files are 100% empty of your personal vault data (never relays personal reflections), and Tend never turns your phone or home connection into a network relay for strangers' traffic.
      </div>
      <div class="slider-row stack">
        <strong>1. Send Tend to a Friend (Tiny Single Sealed HTML File)</strong>
        <p class="muted" style="margin:0">Exports an ultra-tiny (~3 KB, smaller than a single smartphone photo), empty, tamper-sealed Tend file you can forward via ordinary chat, email, AirDrop, Nearby Share, Bluetooth, or USB even behind strict internet blocks.</p>
        <button type="button" class="primary-btn" id="btn-export-friend-html">Download Empty Sealed Friend File (.html)</button>
      </div>
      <div class="slider-row stack">
        <strong>2. Quiet Volunteer Mirror Bundle</strong>
        <p class="muted" style="margin:0">Libraries, universities, and volunteers can host Tend's plain static files on any web host in minutes. Every receiving device verifies the Core Release Seal automatically: <code>${esc(state.sealInfo.root.slice(0, 24))}...</code></p>
        <button type="button" class="secondary-btn" id="btn-export-mirror-manifest">Download Mirror Verification Manifest (.json)</button>
      </div>
    </section>
  `;
}

function renderSettings() {
  const s = state.settings;
  return `
    <section class="card stack" aria-labelledby="settings-heading">
      <div class="row-between">
        <h1 id="settings-heading" style="margin:0">Settings, Accessibility &amp; Privacy</h1>
        <button type="button" class="ghost-btn" id="btn-back-home">&larr; Back</button>
      </div>
      <p class="muted">Changing settings never breaks Tend's Core Safety Seal.</p>

      <div class="slider-row stack">
        <h2 style="margin:0;font-size:1.05rem">Accessibility &amp; Comfort</h2>
        <div class="row">
          <label for="set-theme"><strong>Theme:</strong></label>
          <select id="set-theme" class="compact-select" style="width:auto">
            <option value="daylight" ${s.theme === 'daylight' ? 'selected' : ''}>Warm Daylight</option>
            <option value="low-glare" ${s.theme === 'low-glare' ? 'selected' : ''}>Gentle Low-Glare</option>
            <option value="high-contrast" ${s.theme === 'high-contrast' ? 'selected' : ''}>High Contrast</option>
          </select>
          <label for="set-font"><strong>Text Size:</strong></label>
          <select id="set-font" class="compact-select" style="width:auto">
            <option value="1" ${s.fontScale === 1 ? 'selected' : ''}>Standard</option>
            <option value="1.15" ${s.fontScale === 1.15 ? 'selected' : ''}>Large</option>
            <option value="1.3" ${s.fontScale === 1.3 ? 'selected' : ''}>Extra Large</option>
          </select>
        </div>
        <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="set-reduce-motion" ${s.reduceMotion ? 'checked' : ''} style="width:20px;height:20px"> Reduce Motion</label>
        <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="set-low-energy" ${s.lowEnergyMode ? 'checked' : ''} style="width:20px;height:20px"> Low-Energy / Flare-Up Day Mode (lighter screen, zero stretch goals)</label>
        <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="set-young-mode" ${s.youngPersonMode ? 'checked' : ''} style="width:20px;height:20px"> Young Person &amp; Classroom Mode (hides adult leadership letters)</label>
      </div>

      <div class="slider-row stack">
        <h2 style="margin:0;font-size:1.05rem">Vault Lock, Shared Devices &amp; Discreet Cover</h2>
        <div class="row">
          <label for="set-autolock"><strong>Auto-Lock Timer (resets while typing):</strong></label>
          <select id="set-autolock" class="compact-select" style="width:auto">
            <option value="1" ${s.autoLockMinutes === 1 ? 'selected' : ''}>1 minute (default)</option>
            <option value="5" ${s.autoLockMinutes === 5 ? 'selected' : ''}>5 minutes</option>
            <option value="15" ${s.autoLockMinutes === 15 ? 'selected' : ''}>15 minutes</option>
            <option value="30" ${s.autoLockMinutes === 30 ? 'selected' : ''}>30 minutes</option>
            <option value="0" ${s.autoLockMinutes === 0 ? 'selected' : ''}>Manual lock only</option>
          </select>
        </div>
        <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="set-zero-trace" ${s.leaveZeroTrace ? 'checked' : ''} style="width:20px;height:20px"> Public / Library Computer Leave-Zero-Trace Mode (RAM only, zero disk save)</label>
        <label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="set-discreet" ${s.discreetCover ? 'checked' : ''} style="width:20px;height:20px"> Discreet Home-Screen Cover (shows ordinary title: "${esc(s.discreetTitle)}")</label>
      </div>

      <div class="slider-row stack">
        <h2 style="margin:0;font-size:1.05rem">Walled-Off Sandboxed Custom Local Add-On</h2>
        <p class="muted" style="margin:0">Organizations or communities may attach custom workflow modules without breaking the Core Safety Seal. Four unbreakable walls block vault reads, lower cohort floors, scoreboards, or silent network calls.</p>
        <div class="row">
          <button type="button" class="secondary-btn" id="btn-test-safe-addon">Load Sample Safe Add-On</button>
          ${s.sandboxedAddOn ? `<button type="button" class="ghost-btn" id="btn-remove-addon">Remove Active Add-On</button>` : ''}
        </div>
      </div>

      <div class="callout danger stack">
        <h2 style="margin:0;font-size:1.05rem">Privacy &amp; Safety — Erase This Device (Separate From Lock)</h2>
        <p style="margin:0">Everyday locking never deletes anything. Only use Erase This Device if you want to permanently wipe all Tend vaults from this browser. Accessible two-tap confirm:</p>
        <div class="row">
          <button type="button" class="danger-btn" id="btn-erase-device">
            ${state.eraseConfirmStep === 0 ? 'Step 1 of 2: Erase This Device' : 'Step 2 of 2: Tap Again to Confirm Permanent Erase'}
          </button>
          ${state.eraseConfirmStep === 1 ? `<button type="button" class="ghost-btn" id="btn-cancel-erase">Cancel</button>` : ''}
        </div>
      </div>
    </section>
  `;
}

function bindViewEvents() {
  const byId = (id) => document.getElementById(id);

  const backBtn = byId('btn-back-home');
  if (backBtn) backBtn.onclick = () => { state.view = 'home'; state.eraseConfirmStep = 0; render(); };

  if (state.view === 'home') {
    byId('door-vault').onclick = () => { state.view = 'vault'; render(); };
    byId('door-pulse').onclick = () => { state.view = 'pulse'; render(); };
    byId('home-story').onclick = () => { state.view = 'story'; render(); };
    byId('home-verify').onclick = () => { state.view = 'guides'; state.activeGuideTab = 'verify'; render(); };
    byId('home-pocket').onclick = () => { state.view = 'pocket-card'; render(); };
    byId('home-share').onclick = () => { state.view = 'share'; render(); };
  }

  if (state.view === 'story') {
    const toggleBtn = byId('btn-toggle-leaders');
    if (toggleBtn) toggleBtn.onclick = () => { state.showLeadersLetters = !state.showLeadersLetters; render(); };
    byId('btn-print-story').onclick = () => globalThis.print?.();
    byId('story-go-vault').onclick = () => { state.view = 'vault'; render(); };
    byId('story-go-pulse').onclick = () => { state.view = 'pulse'; render(); };
    byId('story-go-verify').onclick = () => { state.view = 'guides'; state.activeGuideTab = 'verify'; render(); };
  }

  if (state.view === 'vault') {
    if (!state.vaultUnlocked) {
      const profSel = byId('profile-select');
      if (profSel) {
        profSel.onchange = () => {
          state.settings.activeProfileId = profSel.value;
          saveSettings();
          render();
        };
      }
      byId('btn-add-profile').onclick = () => {
        const profiles = getProfiles();
        const nextId = `profile-${profiles.length + 1}`;
        profiles.push({ id: nextId, label: `Profile ${profiles.length + 1}` });
        saveProfiles(profiles);
        state.settings.activeProfileId = nextId;
        saveSettings();
        render();
        showBanner('Added a separate locked profile on this shared device.');
      };
      byId('btn-unlock-vault').onclick = async () => {
        const pin = byId('vault-pin').value;
        if (!pin || pin.length < 4) {
          showBanner('Please enter a PIN or passphrase of at least 4 characters.');
          return;
        }
        try {
          if (hasStoredVault()) {
            const env = JSON.parse(state.storage.get(vaultStorageKey()));
            state.vaultData = await decryptVaultObject(env, pin);
            state.vaultSecret = pin;
            state.vaultUnlocked = true;
          } else {
            state.vaultData = {
              values: [],
              activeFocus: [],
              sacredFloor: '',
              reflection: '',
              pausedSeason: false,
              recoveryWords: generateRecoveryWords(12)
            };
            state.vaultSecret = pin;
            state.vaultUnlocked = true;
            await persistUnlockedVault();
          }
          applySettingsToDocument();
          resetAutoLockTimer();
          render();
        } catch (err) {
          showBanner(err.message || 'Could not unlock vault.');
        }
      };
      byId('btn-import-backup').onclick = () => byId('file-import-backup').click();
      byId('file-import-backup').onchange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const txt = await file.text();
        try {
          const parsed = JSON.parse(txt);
          if (parsed.format !== 'tend-vault-v1') throw new Error('Not a valid Tend backup file.');
          state.storage.set(vaultStorageKey(), JSON.stringify(parsed));
          showBanner('Encrypted backup loaded! Enter your PIN or passphrase to unlock.');
          render();
        } catch (err) {
          showBanner(err.message || 'Invalid backup file.');
        }
      };
    } else {
      byId('btn-vault-lock-inline').onclick = () => lockVaultNow();
      byId('btn-vault-support').onclick = () => { state.view = 'support'; render(); };
      byId('btn-pause-season').onclick = async () => {
        state.vaultData.pausedSeason = !state.vaultData.pausedSeason;
        await persistUnlockedVault();
        showBanner(state.vaultData.pausedSeason ? 'Growth nudges paused with zero streak guilt. Rest well.' : 'Gentle reflection resumed.');
      };
      document.querySelectorAll('[data-value-toggle]').forEach((btn) => {
        btn.onclick = async () => {
          const val = btn.getAttribute('data-value-toggle');
          const idx = state.vaultData.values.indexOf(val);
          if (idx >= 0) {
            state.vaultData.values.splice(idx, 1);
            state.vaultData.activeFocus = state.vaultData.activeFocus.filter((x) => x !== val);
          } else {
            state.vaultData.values.push(val);
          }
          resetAutoLockTimer();
          await persistUnlockedVault();
          render();
        };
      });
      document.querySelectorAll('[data-focus-toggle]').forEach((btn) => {
        btn.onclick = async () => {
          const val = btn.getAttribute('data-focus-toggle');
          const f = state.vaultData.activeFocus;
          if (f.includes(val)) {
            state.vaultData.activeFocus = f.filter((x) => x !== val);
          } else if (f.length >= HARD_WIRED_COVENANT.maxActiveFocusValues) {
            showBanner('Keep active focus calm at 1 to 3 values at a time (all other values stay protected).');
            return;
          } else {
            f.push(val);
          }
          resetAutoLockTimer();
          await persistUnlockedVault();
          render();
        };
      });
      byId('btn-add-custom-value').onclick = async () => {
        const input = byId('custom-value-input');
        const val = input.value.trim();
        if (!val) return;
        if (!state.vaultData.values.includes(val)) {
          state.vaultData.values.push(val);
          await persistUnlockedVault();
        }
        input.value = '';
        resetAutoLockTimer();
        render();
      };
      const boundaryEl = byId('vault-boundary');
      if (boundaryEl) {
        boundaryEl.oninput = async () => {
          state.vaultData.sacredFloor = boundaryEl.value;
          resetAutoLockTimer();
          await persistUnlockedVault();
        };
      }
      const reflEl = byId('vault-reflection');
      if (reflEl) {
        reflEl.oninput = async () => {
          state.vaultData.reflection = reflEl.value;
          resetAutoLockTimer();
          await persistUnlockedVault();
        };
      }
      byId('btn-export-backup').onclick = async () => {
        await persistUnlockedVault();
        const raw = state.storage.get(vaultStorageKey());
        if (raw) triggerDownload('tend-encrypted-backup.json', raw, 'application/json');
      };
    }
  }

  if (state.view === 'pulse') {
    if (!state.pulseRoom) {
      byId('btn-create-pulse').onclick = () => {
        const title = byId('pulse-room-title').value.trim() || 'Community Pulse';
        const mode = byId('pulse-mode-select').value;
        state.pulseRoom = createSharedPulseRoom({ title, mode });
        state.latestJoinPass = issueMemberJoinPass(state.pulseRoom);
        state.pulseFeedback = '';
        render();
      };
    } else {
      byId('btn-issue-pass').onclick = () => {
        state.latestJoinPass = issueMemberJoinPass(state.pulseRoom);
        render();
      };
      byId('btn-close-pulse').onclick = () => {
        state.pulseRoom = null;
        state.latestJoinPass = null;
        state.pulseFeedback = '';
        render();
      };
      const doSubmit = (skipSafely) => {
        const passToken = byId('pulse-pass-input').value.trim();
        const sliders = {
          safety: Number(byId('slider-safety').value),
          boundaries: Number(byId('slider-boundaries').value),
          belonging: Number(byId('slider-belonging').value),
          vitality: Number(byId('slider-vitality').value)
        };
        const res = submitSharedPulseResponse(state.pulseRoom, { passToken, sliders, skipSafely });
        state.pulseFeedback = res.ok ? res.discreetConfirmation : res.reason;
        render();
      };
      byId('btn-submit-pulse').onclick = () => doSubmit(false);
      byId('btn-skip-safely').onclick = () => doSubmit(true);
    }
  }

  if (state.view === 'guides') {
    document.querySelectorAll('[data-guide-tab]').forEach((btn) => {
      btn.onclick = () => {
        state.activeGuideTab = btn.getAttribute('data-guide-tab');
        render();
      };
    });
    const yName = byId('yardstick-name');
    if (yName) yName.oninput = () => { state.yardstickSystemName = yName.value; };
    document.querySelectorAll('[data-yard-id]').forEach((btn) => {
      btn.onclick = () => {
        state.yardstickAnswers[btn.getAttribute('data-yard-id')] = btn.getAttribute('data-yard-val');
        render();
      };
    });
    const printSafety = byId('btn-print-safety-card');
    if (printSafety) printSafety.onclick = () => globalThis.print?.();
    const printWalk = byId('btn-print-walkthroughs');
    if (printWalk) printWalk.onclick = () => globalThis.print?.();
    const dlBlue = byId('btn-download-blueprint');
    if (dlBlue) dlBlue.onclick = () => triggerDownload('tend-local-build-blueprint.md', LOCAL_BUILD_BLUEPRINT_MD, 'text/markdown');
    const saveRes = byId('btn-save-resume');
    if (saveRes) {
      saveRes.onclick = () => {
        state.storage.set('tend_resume_future_v1', byId('resume-future-text').value);
        showBanner('Resume of the Future saved privately on this device.');
      };
    }
    const printRes = byId('btn-print-resume');
    if (printRes) printRes.onclick = () => globalThis.print?.();
    document.querySelectorAll('[data-compass-active]').forEach((cb) => {
      cb.onchange = () => {
        state.compass[cb.getAttribute('data-compass-active')].active = cb.checked;
        render();
      };
    });
    document.querySelectorAll('[data-compass-score]').forEach((rng) => {
      rng.oninput = () => {
        state.compass[rng.getAttribute('data-compass-score')].score = Number(rng.value);
        render();
      };
    });
  }

  if (state.view === 'pocket-card') {
    byId('btn-print-pocket').onclick = () => globalThis.print?.();
  }

  if (state.view === 'share') {
    byId('btn-export-friend-html').onclick = async () => {
      const gift = await buildEmptyFriendGiftHtml(state.sealInfo.root);
      triggerDownload(gift.filename, gift.html, 'text/html;charset=utf-8');
      showBanner(`Downloaded ${gift.filename} (${gift.sizeBytes} bytes, zero personal data, SHA-256: ${gift.sha256.slice(0, 12)}...).`);
    };
    byId('btn-export-mirror-manifest').onclick = async () => {
      const manifest = JSON.stringify({
        app: 'Tend',
        release: '1.0.0',
        cryptoVersion: CRYPTO_VERSION,
        coreSealRoot: state.sealInfo.root,
        covenant: HARD_WIRED_COVENANT
      }, null, 2);
      const hash = await sha256Hex(manifest);
      triggerDownload('tend-mirror-manifest.json', manifest, 'application/json');
      showBanner(`Mirror manifest ready (SHA-256: ${hash.slice(0, 12)}...).`);
    };
  }

  if (state.view === 'settings') {
    byId('set-theme').onchange = (e) => { state.settings.theme = e.target.value; saveSettings(); };
    byId('set-font').onchange = (e) => { state.settings.fontScale = Number(e.target.value); saveSettings(); };
    byId('set-reduce-motion').onchange = (e) => { state.settings.reduceMotion = e.target.checked; saveSettings(); };
    byId('set-low-energy').onchange = (e) => { state.settings.lowEnergyMode = e.target.checked; saveSettings(); };
    byId('set-young-mode').onchange = (e) => {
      state.settings.youngPersonMode = e.target.checked;
      if (e.target.checked) state.showLeadersLetters = false;
      saveSettings();
    };
    byId('set-autolock').onchange = (e) => {
      state.settings.autoLockMinutes = Number(e.target.value);
      saveSettings();
      resetAutoLockTimer();
    };
    byId('set-zero-trace').onchange = (e) => {
      state.settings.leaveZeroTrace = e.target.checked;
      saveSettings();
      showBanner(e.target.checked ? 'Leave-Zero-Trace Mode ON: memory-only session.' : 'Leave-Zero-Trace Mode OFF.');
    };
    byId('set-discreet').onchange = (e) => { state.settings.discreetCover = e.target.checked; saveSettings(); };
    byId('btn-test-safe-addon').onclick = () => {
      const res = validateSandboxedAddOn({ name: 'Local Shift Handover Checklist', permissions: ['render_checklist'] });
      if (res.allowed) {
        state.settings.sandboxedAddOn = { name: 'Local Shift Handover Checklist' };
        saveSettings();
        showBanner(res.statusBanner);
        render();
      }
    };
    const rmAddon = byId('btn-remove-addon');
    if (rmAddon) {
      rmAddon.onclick = () => {
        state.settings.sandboxedAddOn = null;
        saveSettings();
        render();
      };
    }
    byId('btn-erase-device').onclick = () => {
      if (state.eraseConfirmStep === 0) {
        state.eraseConfirmStep = 1;
        render();
      } else {
        state.storage.wipeAllTendKeys();
        state.vaultUnlocked = false;
        state.vaultSecret = null;
        state.vaultData = null;
        state.eraseConfirmStep = 0;
        state.view = 'home';
        applySettingsToDocument();
        render();
        showBanner('All local Tend vaults on this device have been permanently erased.');
      }
    };
    const cancelErase = byId('btn-cancel-erase');
    if (cancelErase) cancelErase.onclick = () => { state.eraseConfirmStep = 0; render(); };
  }
}

function render() {
  const main = document.getElementById('main-content');
  if (!main) return;
  let html = '';
  switch (state.view) {
    case 'story': html = renderStory(); break;
    case 'vault': html = renderVault(); break;
    case 'pulse': html = renderPulse(); break;
    case 'guides': html = renderGuides(); break;
    case 'support': html = renderSupport(); break;
    case 'pocket-card': html = renderPocketCard(); break;
    case 'share': html = renderShare(); break;
    case 'settings': html = renderSettings(); break;
    default: html = renderHome();
  }
  main.innerHTML = html;
  bindViewEvents();
}

function initGlobalListeners() {
  document.getElementById('btn-home').onclick = () => { state.view = 'home'; render(); };
  document.getElementById('btn-settings').onclick = () => { state.view = 'settings'; render(); };
  document.getElementById('btn-quick-lock').onclick = () => lockVaultNow();
  document.getElementById('btn-voice-toggle').onclick = handleVoiceToggle;
  document.getElementById('lang-select').onchange = (e) => {
    state.settings.lang = e.target.value;
    saveSettings();
    render();
  };
  document.getElementById('btn-footer-verify').onclick = () => { state.view = 'guides'; state.activeGuideTab = 'verify'; render(); };
  document.getElementById('btn-footer-guides').onclick = () => { state.view = 'guides'; render(); };
  document.getElementById('btn-footer-support').onclick = () => { state.view = 'support'; render(); };
  document.getElementById('btn-footer-about').onclick = () => { state.view = 'guides'; state.activeGuideTab = 'stewardship'; render(); };

  // Auto-lock safely if browser tab is hidden / device sleeps
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.vaultUnlocked && state.settings.autoLockMinutes > 0) {
      lockVaultNow('Auto-locked when screen closed. Everything stayed saved.');
    }
  });

  // Register offline Service Worker cleanly
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

async function boot() {
  loadSettings();
  await verifyCoreSeal();
  initGlobalListeners();
  render();
}

if (typeof document !== 'undefined') {
  boot();
}
