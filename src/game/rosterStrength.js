// Keep the roster tied to the same casualty flags used by field aid.
// A wounded survivor still counts towards the number on duty.
export function rosterStrength(unit) {
  if (unit.isVehicle) {
    const hull = unit.alive ? Math.max(1, Math.min(100, Math.round(100 * unit.hp / unit.maxHp))) : 0;
    return {count:hull+'%', hull, detail:hull+'% hull integrity'};
  }
  let fit=0, wounded=0, dead=0, captured=0;
  for (const s of unit.soldiers) {
    if (s.captured) captured++;
    else if (!s.alive) dead++;
    else if (s.injured) wounded++;
    else fit++;
  }
  return {
    count:(fit+wounded)+'/'+unit.soldiers.length,
    marks:'F'.repeat(fit)+'W'.repeat(wounded)+'D'.repeat(dead)+'C'.repeat(captured),
    detail:fit+' fit ■ · '+wounded+' wounded ◩ · '+dead+' dead ×'+(captured?' · '+captured+' captured □':'')
  };
}

export function updateStrength(button, unit, role, status) {
  const {count, marks, hull, detail} = rosterStrength(unit);
  const at = unit.alive && (unit.maxRockets || unit.maxAtgmAmmo)
    ? 'AT '+(unit.maxAtgmAmmo ? unit.atgmAmmo : unit.rockets) : '';
  const description = [role, unit.campaignName, status, detail, at].filter(Boolean).join(' · ');
  if (button.getAttribute('aria-label') === description) return;
  button.setAttribute('aria-label',description);
  button.title = description + (unit.alive ? '\n'+unit.name+' · Click to locate · Shift adds to selection' : '');
  button.querySelector('.unit-role').textContent = role;
  button.querySelector('[data-callsign]').textContent = unit.campaignName || '';
  button.querySelector('small').textContent = status
    .replace('Damaged · slow reload','Slow reload')
    .replace('Critical · slow reload','Critical')
    .replace('Moving under cover','Bounding');
  button.querySelector('.unit-at').textContent = at;
  button.querySelector('.unit-count').textContent = count;
  const strip = button.querySelector('.unit-strength');
  if (hull !== undefined) {
    strip.classList.add('hull');
    strip.style.setProperty('--hull',count);
  } else if (strip.dataset.marks !== marks) {
    strip.dataset.marks = marks;
    strip.replaceChildren(...Array.from(marks, mark => {
      const box = button.ownerDocument.createElement('span');
      box.dataset.state = mark;
      return box;
    }));
  }
}
