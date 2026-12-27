// The daily wallpaper, per mode: profile.daily = { on, ids: [wallpaper ids in the rotation], day }.
// Off until the person turns it on. profile.wallpaper is always the picture on screen, so each
// picture keeps its own clock (profile.wallClocks) the same way as when it is picked by hand.

export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The one after `current` in the rotation (the first, when `current` isn't in it). */
export const nextInRotation = (ids, current) => ids[(ids.indexOf(current) + 1) % ids.length];

/** Drop anything odd (a hand-edited backup). */
export function cleanDaily(p) {
  if (p.daily === undefined) return;
  const d = p.daily;
  if (!d || typeof d !== 'object' || !Array.isArray(d.ids)) { delete p.daily; return; }
  d.ids = [...new Set(d.ids.filter((id) => typeof id === 'string' && id))];
  d.on = d.on === true && d.ids.length > 0;
}

/** Today's picture for a mode when a new day has started, else null. */
export function dueWallpaper(p, today = dayKey()) {
  const d = p.daily;
  if (!d?.on || !d.ids.length || d.day === today) return null;
  return nextInRotation(d.ids, p.wallpaper || 'builtin');
}

/** Turning it on starts with the picture on screen; an earlier choice of rotation is kept. */
export function setDaily(p, on) {
  const current = p.wallpaper || 'builtin';
  const ids = p.daily?.ids || [];
  p.daily = { on, ids: on && !ids.includes(current) ? [...ids, current] : ids, day: dayKey() };
}
