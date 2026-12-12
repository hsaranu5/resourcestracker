/**
 * What kind of device this is, by what the browser says it is. One reading
 * for the usage report's device type and for everything a phone can do that
 * a library computer can't: send a text message, keep ticks for the tab,
 * copy the list as text. Not `(pointer: coarse)`: a touchscreen kiosk
 * matches that too.
 */
export const deviceType = () => {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  // iPadOS reports itself as a Mac; a Mac with a touch screen is an iPad.
  if (/iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'tablet';
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? 'mobile' : 'tablet';
  if (/iPhone|iPod|Mobi/i.test(ua)) return 'mobile';
  return 'desktop';
};

/** A phone: it has a number of its own, so it can send a text. */
export const isPhone = () => deviceType() === 'mobile';
