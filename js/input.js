// 端游键鼠 + 手游浮动虚拟摇杆/触屏按键双端统一输入系统
window.ASH = window.ASH || {};

ASH.Input = (function () {
  const keys = {};
  let joyPointerId = null;
  let joyOriginX = 0;
  let joyOriginY = 0;
  let joyDx = 0;
  let joyDy = 0;
  const JOY_MAX_R = 46;

  let callbacks = {};
  let joyBaseEl = null;
  let joyKnobEl = null;
  let canvasEl = null;

  function init(canvas, cbs) {
    canvasEl = canvas;
    callbacks = cbs || {};
    joyBaseEl = document.getElementById('joystickBase');
    joyKnobEl = document.getElementById('joystickKnob');

    // 键盘监听（PC端）
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        if (callbacks.isPlaying && callbacks.isPlaying()) e.preventDefault();
      }
      keys[e.code] = true;

      if (e.repeat) return;
      if (e.code === 'Escape' || e.code === 'KeyP') {
        callbacks.onPause && callbacks.onPause();
      } else if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        callbacks.onDash && callbacks.onDash();
      } else if (e.code === 'KeyQ') {
        callbacks.onSkill && callbacks.onSkill();
      } else if (e.code === 'KeyE') {
        callbacks.onInteract && callbacks.onInteract();
      } else if (e.code === 'Digit1') {
        callbacks.onPickCard && callbacks.onPickCard(0);
      } else if (e.code === 'Digit2') {
        callbacks.onPickCard && callbacks.onPickCard(1);
      } else if (e.code === 'Digit3') {
        callbacks.onPickCard && callbacks.onPickCard(2);
      } else if (e.code === 'KeyR') {
        callbacks.onReroll && callbacks.onReroll();
      }
    });

    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
    });

    window.addEventListener('blur', () => {
      clearKeys();
      resetJoystick();
    });

    // 移动端/触屏动态浮动虚拟摇杆（触摸画布任意非按钮区域即可拉出摇杆）
    canvasEl.addEventListener('pointerdown', (e) => {
      if (!callbacks.isPlaying || !callbacks.isPlaying()) return;
      ASH.Audio.unlock();
      // 允许触屏或鼠标拖拽左半屏使用虚拟摇杆
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (joyPointerId !== null) return;
      if (e.pointerType === 'mouse' && e.clientX > window.innerWidth * 0.65) return;

      joyPointerId = e.pointerId;
      joyOriginX = e.clientX;
      joyOriginY = e.clientY;
      joyDx = 0;
      joyDy = 0;
      try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {}

      if (joyBaseEl && joyKnobEl) {
        joyBaseEl.style.left = joyOriginX + 'px';
        joyBaseEl.style.top = joyOriginY + 'px';
        joyKnobEl.style.transform = 'translate(0px, 0px)';
        joyBaseEl.classList.remove('hidden');
      }
    });

    canvasEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyPointerId) return;
      const dx = e.clientX - joyOriginX;
      const dy = e.clientY - joyOriginY;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, JOY_MAX_R);
      const nx = dist > 4 ? (dx / dist) * (clamped / JOY_MAX_R) : 0;
      const ny = dist > 4 ? (dy / dist) * (clamped / JOY_MAX_R) : 0;
      joyDx = nx;
      joyDy = ny;

      if (joyKnobEl) {
        joyKnobEl.style.transform = `translate(${nx * JOY_MAX_R}px, ${ny * JOY_MAX_R}px)`;
      }
    });

    const endJoy = (e) => {
      if (e.pointerId !== joyPointerId) return;
      resetJoystick();
    };
    canvasEl.addEventListener('pointerup', endJoy);
    canvasEl.addEventListener('pointercancel', endJoy);

    // 绑定右下角触屏/点击按钮（同时兼容零延迟 pointerdown 与标准 click/键盘触发）
    const bindTouchBtn = (id, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      let lastFire = 0;
      const fire = (e) => {
        const now = performance.now();
        if (now - lastFire < 180) return;
        lastFire = now;
        e.stopPropagation();
        ASH.Audio.unlock();
        fn && fn();
      };
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        fire(e);
      });
      el.addEventListener('click', fire);
    };
    bindTouchBtn('btnActionDash', () => callbacks.onDash && callbacks.onDash());
    bindTouchBtn('btnActionSkill', () => callbacks.onSkill && callbacks.onSkill());
    bindTouchBtn('btnActionInteract', () => callbacks.onInteract && callbacks.onInteract());
    bindTouchBtn('btnInteractPrompt', () => callbacks.onInteract && callbacks.onInteract());
  }

  function clearKeys() {
    Object.keys(keys).forEach(k => { keys[k] = false; });
  }

  function resetJoystick() {
    joyPointerId = null;
    joyDx = 0;
    joyDy = 0;
    if (joyBaseEl) joyBaseEl.classList.add('hidden');
  }

  function getMoveVector() {
    let x = 0;
    let y = 0;
    if (keys.KeyW || keys.ArrowUp) y -= 1;
    if (keys.KeyS || keys.ArrowDown) y += 1;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;

    if (x !== 0 || y !== 0) {
      const len = Math.hypot(x, y);
      return { x: x / len, y: y / len };
    }
    if (Math.abs(joyDx) > 0.06 || Math.abs(joyDy) > 0.06) {
      return { x: joyDx, y: joyDy };
    }
    return { x: 0, y: 0 };
  }

  return {
    init,
    getMoveVector,
    clearKeys,
    resetJoystick
  };
})();
