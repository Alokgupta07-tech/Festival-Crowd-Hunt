# Festival Lockdown

Select **Battle Royale** to queue. The second guest starts a 12-second countdown, and a full lobby of 12 launches immediately. Only real connections occupy competitive seats. **Train vs bots** starts a separate, unranked room with five computer opponents. The bots wait ten seconds before moving and deal reduced weapon damage to the trainee. Select Find duel to use the older two-player rules.

Choose North market, Promenade or Gardens before joining. Joining marks you ready. The roster lists the connected guests, their levels and ranks. Jump from your sky ferry with Space or Jump. Use movement to steer the canopy and hold Sprint to descend faster. The server opens combat once everyone lands.

## Controls

|Action|Desktop|Touch|
|---|---|---|
|Move, run, jump|WASD, Shift, Space|Pad, Sprint, Jump|
|Look, aim and fire|Move mouse, hold right button to zoom, hold left to fire|Drag, Aim, hold Fire|
|Blend|B while stationary beside a walker|Blend|
|Loot and inventory|F, I or Tab|Take, Pack|
|Switch, reload, drop|Q, R, X|Pack controls|
|Melee and grenade|V, G|Pack controls|
|Heal|H, then stay still for two seconds|Pack → Heal|
|Cycle and use equipment|T, E|Pack controls|
|Watch another survivor|N after elimination|Next guest|

The server checks horizontal aim, vertical angle and line of sight. The server uses a short movement history and collision checks. It owns ammunition, armor, health, pickups, cooldowns and elimination. Medkits heal 50 points. Shooting breaks cover. Sprinting and jumping raise heat. Walk until heat drops to 35 or less before blending again.

The minimap shows a cyan facing arrow, supplies, temporary red signals, the current gold perimeter and the next dashed perimeter. Lockdowns occur at 30, 62, 92, 120 and 147 seconds. Move inward before closure. The crowd evacuates over two minutes. After 165 seconds all remaining players take damage. The last surviving guest wins. A simultaneous final elimination can draw.

## Equipment

- Echo scanner shows coarse positions of nearby exposed, active guests for three seconds.
- Trace lens reveals recent movement trails for five seconds.
- Decoy projector creates a false guest ahead of you for six seconds.
- Noise maker creates a false signal up to ten metres away.
- Smoke screens guests inside its three-metre radius from distant observers. It does not stop fire.
- Motion sensor reports nearby movement for twelve seconds.
- Disguise kit changes jacket colour and clears heat and the blend cooldown.

Each use spends a charge and starts a six-second shared cooldown. A grenade travels to a clear point up to eight metres ahead and detonates after 1.6 seconds. Its blast can hurt the thrower.

Disconnected players remain vulnerable for 15 seconds. Reconnect using the same account or guest session. Leaving by choice forfeits your seat. Training grants no ranked progress. A live match records kills and collected tokens as a score, 100 per elimination plus one per token. The existing results transaction updates wins, matches and XP.

## Development limits

The game uses one plaza and a development rig. Weapon presentation is simplified. Hit detection uses simplified head and body bounds. The controls and sound effects need physical-device testing. Guest records on a free service can disappear after a restart. Production Google accounts require the separate Supabase setup.
