// One same-document entry lets Back open the menu. Never push in popstate:
// a second Back is intentional, with the browser's normal unsaved-work prompt.
export function sessionGuard(win, needsSave, onBack) {
  let armed = false;
  const marker = 'contactFrontField';
  function warn(event) {
    if (!needsSave()) return;
    event.preventDefault();
    event.returnValue = true;
  }
  function pop() {
    if (!armed || win.history.state?.[marker]) return;
    armed = false;
    onBack();
  }
  function arm() {
    win.addEventListener('beforeunload', warn);
    if (armed || win.location.protocol === 'file:') return;
    try {
      const history = win.history;
      if (!history.state?.[marker]) history.pushState({...history.state, [marker]:true}, '');
      armed = true;
      win.addEventListener('popstate', pop);
    } catch { /* Restricted history still gets the browser's leave warning. */ }
  }
  function release() {
    win.removeEventListener('beforeunload', warn);
    win.removeEventListener('popstate', pop);
    const unwind = armed && win.history.state?.[marker];
    armed = false;
    if (unwind) win.history.back();
  }
  return { arm, release };
}
