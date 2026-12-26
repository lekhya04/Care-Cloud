// Each feature registers its own screen here, so every role sees only its own menu.
const items = [];

function registerMenu(roles, label, href, order = 100) {
  items.push({ roles, label, href, order });
}

function menuFor(role) {
  return items
    .filter((i) => i.roles.includes(role))
    .sort((a, b) => a.order - b.order)
    .map(({ label, href }) => ({ label, href }));
}

module.exports = { registerMenu, menuFor };
