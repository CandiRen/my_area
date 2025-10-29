# Arena Clash Bouncer – Design Notes

## Core Loop
- Match starts with two opposing factions (`Red`, `Blue`) deploying bouncing combat units inside a shared arena divided into territory cells.
- Units glide at constant speed, bouncing off arena walls and cell boundaries. When colliding with enemy units they inflict direct damage.
- Territory belongs to the faction that holds the last surviving unit inside a cell. Removing enemy presence flips control.
- Randomly spawned special cores can be collected by a unit to release an area-of-effect (AOE) blast that damages nearby enemies and can flip local territory quickly.

## Entities
- **Team**: Identifier (`id`, `color`), list of active units, score (territory count).
- **Unit**: Position, velocity vector, hit points, radius, team id, cooldowns, flag if holding a special core.
- **Territory Cell**: Rectangular bounds, owner team id, control timer (prevents instant flip), indicator for UI color.
- **Special Core**: Position, radius, damage, blast radius, decay timer.

## Systems
- **Physics**: Simple Euler integration per frame; bounce horizontally/vertically on collision with arena bounds; circle-circle collision detection between units and cores.
- **Combat**: On unit-unit collision, apply mutual damage; destroy units when HP ≤ 0; if a unit holding a core collides, trigger AOE.
- **Territory Control**: Each frame tally teams that have units inside a cell. If only one team remains for a short capture timer, ownership switches.
- **Special Spawn**: Timer spawns cores at random positions not currently occupied. Cores despawn if unclaimed for a duration.
- **HUD**: Display team territories, remaining units, and upcoming core timer.

## Victory Conditions
- A team wins when it controls every cell or the opposing team has no remaining units.
- Game continues in real time; once a victory condition is met, pause updates and show winner banner.

## Implementation Plan
1. Build canvas rendering skeleton with animation loop, team/unit setup, and basic bouncing physics.
2. Add collision handling, unit damage, and simple UI indicators for HP.
3. Implement territory tracking per cell and victory checks.
4. Introduce special core spawning, pickup, and AOE resolution with visual feedback.
5. Polish with lightweight controls (e.g., space to pause/reset) and debug overlays.
