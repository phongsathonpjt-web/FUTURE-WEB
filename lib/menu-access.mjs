export const menuIds = Object.freeze(['home','appointments','students','courses','payments','schedule','expenses','payroll','assets','loans','capital','monthly-report','stock','dashboard','users','settings']);

/** @param {readonly string[]} grants @param {string} menu */
export function canOpen(grants, menu) {
  return menuIds.includes(menu) && grants.includes(menu);
}

/** @param {readonly string[]} grants @param {string} requested */
export function landingPage(grants, requested) {
  if (canOpen(grants, requested)) return requested;
  return menuIds.find(menu => canOpen(grants, menu)) ?? null;
}
