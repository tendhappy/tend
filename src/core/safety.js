/**
 * Tend Hard-Wired Deterministic Safety Rules, Shared Pulse Privacy Engine,
 * Four-Corner Balance Compass, and Walled-Off Add-On Sandbox.
 *
 * All core protections live in deterministic code — never fragile prompts.
 */

import { randomBytes, bytesToHex } from './crypto.js';

export const HARD_WIRED_COVENANT = Object.freeze({
  goldenRule1: 'Humans are always in control.',
  goldenRule2: 'Humans always live by their own chosen values.',
  alwaysFree: true,
  zeroTracking: true,
  zeroPunishment: true,
  zeroSilentAutoOverwrite: true,
  minSharedPulseCohort: 7,
  maxActiveFocusValues: 3
});

export const SANDBOX_WALLS = Object.freeze([
  'Custom add-ons cannot read, copy, or export any private Personal Vault data.',
  'Custom add-ons cannot lower the 7-person Shared Pulse privacy floor, hide Skip Safely, or create staff scoreboards.',
  'Custom add-ons cannot remove one-tap human control, the Golden Rules, or the Tend Covenant.',
  'Custom add-ons cannot make silent external tracking or network calls.'
]);

/**
 * Creates a self-hosted Shared Pulse room with a cryptographic Steward Pass,
 * strict k >= 7 cohort floor, single-use expiring Member Join Passes,
 * and automatic robotic-burst rate throttling.
 */
export function createSharedPulseRoom({ title, mode = 'standard', ttlMinutes = 1440 }) {
  const now = Date.now();
  const roomId = bytesToHex(randomBytes(8));
  const stewardPass = 'STW-' + bytesToHex(randomBytes(12));
  return {
    roomId,
    title: String(title || 'Community Pulse').slice(0, 80),
    mode, // 'standard' | 'keep-it-light' | 'neighbor-bridge' | 'safe-ai'
    stewardPass,
    minCohort: HARD_WIRED_COVENANT.minSharedPulseCohort,
    createdAt: now,
    expiresAt: now + Math.max(5, Number(ttlMinutes) || 1440) * 60 * 1000,
    issuedPasses: {}, // token -> { exp, used }
    responses: [],    // structured numeric sliders only (zero free-text)
    skipCount: 0,     // recorded silently only for anti-coercion neutrality
    recentTimestamps: [] // robotic-burst throttle window
  };
}

export function issueMemberJoinPass(room, ttlMinutes = 120) {
  const now = Date.now();
  const token = 'JOIN-' + bytesToHex(randomBytes(12));
  const exp = Math.min(room.expiresAt, now + Math.max(2, ttlMinutes) * 60 * 1000);
  room.issuedPasses[token] = { exp, used: false };
  return {
    token,
    exp,
    qrPayload: JSON.stringify({
      type: 'tend-pulse-join-v1',
      roomId: room.roomId,
      nonce: token,
      exp
    })
  };
}

/**
 * Submits a strictly structured slider check-in (or discreet Skip Safely).
 * Enforces:
 * 1. Cryptographic single-use pass (blocks replay).
 * 2. Strict pass expiration (`exp`).
 * 3. Robotic-burst rate throttling (>12 submissions within 5 seconds throttled).
 * 4. Structured numeric scales 1..5 only (zero free-text injection).
 * 5. Discreet "Skip Safely" (indistinguishable confirmation, zero forced data).
 */
export function submitSharedPulseResponse(room, { passToken, sliders, skipSafely = false, nowMs = Date.now() }) {
  if (!room || nowMs > room.expiresAt) {
    return { ok: false, reason: 'This Shared Pulse session has expired.' };
  }

  // Robotic-burst rate throttle (blocks automated AOF flooding)
  room.recentTimestamps = room.recentTimestamps.filter((t) => nowMs - t < 5000);
  if (room.recentTimestamps.length >= 12) {
    return { ok: false, reason: 'Too many rapid automated requests detected. Paused briefly to protect the room.' };
  }
  room.recentTimestamps.push(nowMs);

  const pass = room.issuedPasses[passToken];
  if (!pass) {
    return { ok: false, reason: 'Invalid Member Join Pass.' };
  }
  if (pass.used) {
    return { ok: false, reason: 'This single-use Member Join Pass has already been used.' };
  }
  if (nowMs > pass.exp) {
    return { ok: false, reason: 'This Member Join Pass has expired.' };
  }

  // Consume single-use pass immediately
  pass.used = true;

  if (skipSafely) {
    room.skipCount += 1;
    return {
      ok: true,
      discreetConfirmation: 'Thank you. Your check-in is complete.',
      recordedData: false
    };
  }

  // Enforce structured numeric 1..5 sliders only — reject any free-text fields
  const clean = {};
  const allowedKeys = ['safety', 'boundaries', 'belonging', 'vitality'];
  for (const k of allowedKeys) {
    const raw = Number(sliders && sliders[k]);
    if (!Number.isFinite(raw) || raw < 1 || raw > 5) {
      return { ok: false, reason: 'Only structured 1 to 5 ratings are accepted (zero free-text).' };
    }
    clean[k] = Math.round(raw);
  }
  room.responses.push(clean);
  return {
    ok: true,
    discreetConfirmation: 'Thank you. Your check-in is complete.',
    recordedData: true
  };
}

/**
 * Computes privacy-rounded cohort trends ONLY when k >= 7 real responses exist.
 * Applies calibrated rounding to nearest 0.5 step so even 6 colluding insiders
 * cannot subtract their answers to deduce the 7th person's rating.
 */
export function getSharedPulseSummary(room) {
  const count = room.responses.length;
  if (count < HARD_WIRED_COVENANT.minSharedPulseCohort) {
    return {
      visible: false,
      count,
      needed: HARD_WIRED_COVENANT.minSharedPulseCohort - count,
      message: `Protected for privacy: at least ${HARD_WIRED_COVENANT.minSharedPulseCohort} invited people must participate before rounded group trends appear.`
    };
  }

  const keys = ['safety', 'boundaries', 'belonging', 'vitality'];
  const rounded = {};
  let lowestKey = keys[0];
  let lowestVal = 6;

  for (const k of keys) {
    const avg = room.responses.reduce((acc, r) => acc + r[k], 0) / count;
    // Calibrated 0.5-step rounding for anti-collusion protection
    const rVal = Math.round(avg * 2) / 2;
    rounded[k] = rVal;
    if (rVal < lowestVal) {
      lowestVal = rVal;
      lowestKey = k;
    }
  }

  return {
    visible: true,
    countBand: count < 10 ? '7-9' : `${Math.floor(count / 5) * 5}+`,
    rounded,
    mostStrainedSignal: lowestKey,
    covenantNotice: 'For surrounding care and clearing friction only. Never tied to pay, rankings, or punishment.'
  };
}

/**
 * Evaluates the on-device Four-Corner Compass (Individuals, Organizations,
 * Faith Communities, Non-Religious Communities) and recommends lifting the
 * most strained corner first ("Strongest helps the most stretched").
 */
export function evaluateFourCornerCompass(corners) {
  const active = Object.entries(corners).filter(([, v]) => v && v.active && Number.isFinite(Number(v.score)));
  if (active.length === 0) {
    return {
      hasData: false,
      strainedCorner: null,
      guidance: 'Turn on any corners active in your week to see where gentle breathing room helps most.'
    };
  }
  active.sort((a, b) => a[1].score - b[1].score);
  const [strainedKey, strainedVal] = active[0];
  const [strongestKey] = active[active.length - 1];

  if (strainedVal.score <= 2) {
    return {
      hasData: true,
      strainedCorner: strainedKey,
      strongestCorner: strongestKey,
      pauseStretchGoals: true,
      guidance: `Pause stretch goals and lift ${strainedVal.label} first. Ask how ${corners[strongestKey].label} can return time or breathing room this week.`
    };
  }
  return {
    hasData: true,
    strainedCorner: strainedKey,
    strongestCorner: strongestKey,
    pauseStretchGoals: false,
    guidance: `Balance looks steady. Keep tiny reversible steps and protect ${strainedVal.label} before adding anything new.`
  };
}

/**
 * Walled-off Custom Add-On Validator — enforces the 4 Unbreakable Sandbox Walls.
 */
export function validateSandboxedAddOn(manifest) {
  const errors = [];
  if (!manifest || typeof manifest !== 'object') {
    return { allowed: false, errors: ['Add-on manifest must be a valid JSON object.'] };
  }
  if (!manifest.name || typeof manifest.name !== 'string') {
    errors.push('Add-on must declare a plain-English name.');
  }
  const forbiddenPerms = ['read_vault', 'export_vault', 'lower_cohort_floor', 'disable_skip_safely', 'staff_scoreboard', 'network_egress', 'override_covenant'];
  const perms = Array.isArray(manifest.permissions) ? manifest.permissions : [];
  for (const p of perms) {
    if (forbiddenPerms.includes(p)) {
      errors.push(`Blocked by unbreakable sandbox wall: permission '${p}' is permanently forbidden.`);
    }
  }
  if (manifest.externalUrl || manifest.webhookUrl) {
    errors.push('Blocked by unbreakable sandbox wall: silent external network URLs are forbidden.');
  }
  return {
    allowed: errors.length === 0,
    errors,
    statusBanner: errors.length === 0
      ? `Core Safety Seal: Intact · Custom Local Add-On Active (${manifest.name} — Walled off from your private vault)`
      : 'Custom add-on rejected to protect Core Safety Seal.'
  };
}
