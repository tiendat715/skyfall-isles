// The layer between the rules and the page: hearts, the shard tally, the gravity
// countdown with its warning, the damage flash and the ending card. It only reads
// and writes DOM, so the game can ask it for any state, including a staged one.
import { HEARTS, SHARD_TOTAL } from './config.js';

export function createHud() {
  const heartBox = document.getElementById('hearts');
  const shardCount = document.getElementById('shard-count');
  const gravity = document.getElementById('gravity');
  const gravityLabel = document.getElementById('gravity-label');
  const gravityTime = document.getElementById('gravity-time');
  const gravityState = document.getElementById('gravity-state');
  const flash = document.getElementById('flash');
  const overlay = document.getElementById('overlay');
  const overlayTitle = document.getElementById('overlay-title');
  const overlayText = document.getElementById('overlay-text');

  const heartEls = [];
  if (heartBox) {
    for (let i = 0; i < HEARTS; i += 1) {
      const el = document.createElement('span');
      el.className = 'heart full';
      el.textContent = '♥';
      heartBox.appendChild(el);
      heartEls.push(el);
    }
  }

  let flashTimer = 0;

  function setHearts(count, spent = false) {
    heartEls.forEach((el, i) => {
      const full = i < count;
      el.classList.toggle('full', full);
      el.classList.toggle('spent', !full);
      if (spent && i === count) {
        el.classList.remove('pop');
        void el.offsetWidth; // restart the animation on the heart just lost
        el.classList.add('pop');
      }
    });
  }

  function setShards(count) {
    if (shardCount) shardCount.textContent = `${count} / ${SHARD_TOTAL}`;
    if (shardCount) shardCount.parentElement?.classList.toggle('complete', count >= SHARD_TOTAL);
  }

  function setTimer(seconds, warning) {
    if (gravityTime) gravityTime.textContent = String(seconds);
    if (gravityLabel) gravityLabel.textContent = warning ? 'FALLING UP IN' : 'GRAVITY FLIPS IN';
    if (gravity) gravity.classList.toggle('warn', Boolean(warning));
  }

  function setGravity(dir) {
    if (gravityState) gravityState.textContent = dir < 0 ? 'standing on the sky' : 'falling down';
  }

  function flashFor(ms = 420) {
    if (!flash) return;
    flash.classList.remove('hit');
    void flash.offsetWidth;
    flash.classList.add('hit');
    window.clearTimeout(flashTimer);
    flashTimer = window.setTimeout(() => flash.classList.remove('hit'), ms);
  }

  function showOverlay(title, text) {
    if (overlayTitle) overlayTitle.textContent = title;
    if (overlayText) overlayText.textContent = text;
    if (overlay) overlay.classList.add('show');
  }

  function hideOverlay() {
    if (overlay) overlay.classList.remove('show');
  }

  return {
    slots: document.getElementById('hotbar'),
    targeted: document.getElementById('targeted'),
    setHearts,
    setShards,
    setTimer,
    setGravity,
    flash: flashFor,
    showOverlay,
    hideOverlay
  };
}
