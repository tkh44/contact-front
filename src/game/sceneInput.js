import { computeMicroCoverSpots } from './microCover.js';
import { subscribeRadioChatter } from './radioChatter.js';

// A DOM event cannot be cloned. Only send the fields read by _bindInputEvents.
// Pointer capture, focus and preventing browser defaults must happen immediately
// on the page. Picking and order previews use the renderer's actual frame.
const handlers = {
  pointerdown: '_onPointerDown', pointermove: '_onPointerMove', pointerup: '_onPointerUp',
  dblclick: '_onDblClick', contextmenu: '_onContextMenu', wheel: '_onWheel',
  keydown: '_onKeyDown', keyup: '_onKeyUp', pointerleave: '_onPointerLeave',
  pointercancel: '_onBlur', blur: '_onBlur', cancel: 'cancelGesture'
};

export function connectInput(canvas, callbacks, send, client) {
  const win = canvas.ownerDocument.defaultView;
  const listeners = [];
  let captured = null;

  function release() {
    if (captured !== null && canvas.hasPointerCapture?.(captured)) canvas.releasePointerCapture(captured);
    captured = null;
  }

  function receive(e) {
    const {type, pointerId, button, clientX, clientY, shiftKey, ctrlKey, metaKey, altKey,
      key, repeat, defaultPrevented, deltaY, deltaMode} = e;
    const tagName = e.target?.tagName;

    switch (type) {
      case 'pointerdown': {
        if (e.isPrimary === false || client.inMenu || client.suspended) return;
        if (captured !== null) return cancelGesture();
        canvas.focus({preventScroll:true});
        const pan = button === 1 || (button === 0 && altKey);
        if (pan || button === 2) e.preventDefault();
        // The controller owns this drag on both the map and the minimap.
        // A round trip here could leave a fast click waiting forever for up.
        if (!pan && button === 0 && client.targetingMode === 'OFFMAP_STRAFE') {
          // The first camera projection may still be loading on cold starts.
          const point = client.screenToWorld(clientX, clientY);
          if (point) callbacks.onStrafePress(e, point);
          return;
        }
        if (pan || (!client.targetingMode && (button === 0 || button === 2))) {
          canvas.setPointerCapture?.(pointerId);
          captured = pointerId;
        }
        break;
      }
      case 'pointermove':
        if (captured !== null ? pointerId !== captured : e.target !== canvas) return;
        break;
      case 'pointerup':
        if (captured !== pointerId) return;
        release();
        break;
      case 'blur': case 'pointercancel':
        release();
        break;
      case 'contextmenu': case 'wheel':
        e.preventDefault();
        break;
      case 'keydown':
        if (!client.inMenu && !client.suspended && !ctrlKey && !metaKey && !altKey &&
            !/^(input|textarea|select)$/i.test(tagName) && /^Arrow(Left|Right|Up|Down)$/i.test(key)) {
          e.preventDefault();
        }
        break;
    }
    const event = type === 'keydown' || type === 'keyup'
      ? {key, repeat, defaultPrevented, tagName, shiftKey, ctrlKey, metaKey, altKey}
      : type === 'wheel' ? {clientX, clientY, deltaMode, deltaY}
      : {pointerId, button, clientX, clientY, shiftKey, altKey};
    send({type:'input', kind:type, event});
  }

  function cancelGesture() {
    if (captured === null) return false;
    release();
    send({type:'input',kind:'cancel'});
    return true;
  }

  for (const kind of Object.keys(handlers)) {
    if (kind === 'cancel') continue;
    const target = ['pointermove','pointerup','keydown','keyup','blur'].includes(kind) ? win : canvas;
    target.addEventListener(kind, receive, kind === 'wheel' ? {passive:false} : undefined);
    listeners.push(() => target.removeEventListener(kind, receive));
  }
  function disconnect() {
    release();
    for (const remove of listeners) remove();
  }
  disconnect.cancelGesture = cancelGesture;
  return disconnect;
}

export function handleInput(renderer, {kind, event}) {
  const target = kind === 'keydown' || kind === 'keyup' ? {tagName:event.tagName} : renderer.canvas;
  renderer[handlers[kind]]({...event, target, preventDefault() {}});
}

const callbackNames = ['onContact', 'onEmptyOrder', 'onSelectUnits', 'onDeployDrag', 'onDeployAim',
  'onWorldClick', 'onRightClickOrder', 'onHoverWorld', 'onRadio'];

export function workerCallbacks(send, {spectator = false} = {}) {
  if (spectator) return {};
  const callbacks = {
    // BattleRenderer calls the provider as a method with the current scene as this.
    getCoverSpots(x, z, yaw, count) {
      return this._latestState ? computeMicroCoverSpots(this._latestState, x, z, yaw, count) : [];
    },
    // A mode change can be queued behind a pointer event. Never clone a DOM
    // event or start an asynchronous second strafe drag in that case.
    onStrafePress() {}
  };
  for (const name of callbackNames) callbacks[name] = (...args) => send({type:'callback', name, args});
  // One subscription per scene worker. The audio context lives on the page.
  callbacks.dispose = subscribeRadioChatter(callbacks.onRadio);
  return callbacks;
}

export function deliverCallback(client, {name, args}) {
  if (!callbackNames.includes(name)) return;
  // A hotkey can change targeting while a pick is in flight. Never apply the
  // coordinates of a cancelled order to a newly armed support call.
  if (name === 'onWorldClick' && args[0].targetingMode !== client.targetingMode) return;
  if (name === 'onRightClickOrder' && !!args[0].cancelTargeting !== !!client.targetingMode) return;
  if (name === 'onHoverWorld') {
    client.canvas.style.cursor = client.targetingMode ? 'crosshair' : args[0].hoverUnitId ? 'pointer' : 'default';
  }
  client.callbacks[name]?.(...args);
}
