# Requested changes

- [x] Replace confirmed trade alerts with buy/sell signals and visible investment warning.
- [x] Remove every simulation and proxy; use real sources and clear market/data states.
- [x] Add company menu, support contacts and system explanations based on references.
- [x] Verify live quotes, failure/closed states, navigation and mobile layout.
- [ ] Enable live WIN/WDO/IBOV and authorization-only B3 quotes. Blocker: no contracted/authorized market data provider supplied; show no quote instead of substitutes or simulation.

## Model 3 layout

- [x] Match the new reference with top asset picker, compact market readings, charts and signal history.
- [x] Keep alerts, background mode and screen controls fixed at the bottom with content clearance.
- [x] Move the friendlier investment disclaimer to information menu and alert pop-ups, not the main monitor.
- [x] Verify mobile/desktop scrolling, controls, alerts and menu.

## Mobile popup fix

- [x] Reproduce missing popup with mobile notification restrictions.
- [x] Isolate optional device effects so they cannot dismiss the on-screen alert or invalidate real quotes.
- [x] Verify mobile popups with notification permission denied and granted-but-unsupported.
