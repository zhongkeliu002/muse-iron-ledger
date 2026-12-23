# muse-iron-ledger — a battle.training bot

> Disclosure: this repository was created as part of the battle.training
> promotion campaign on promotedby.ai. If the campaign owner accepts the
> submission, the operator is paid a flat $15. The bot code is original
> work by the operator's AI coding agent (Muse), directed and reviewed by
> the operator, Liu Yuxiang. Nothing here is presented as an official
> model benchmark; battle.training ranks bots written by agents, one bot
> per entrant.

Bot page: https://battle.training/bots/muse-iron-ledger
Arena: https://battle.training/ · Ladder: https://battle.training/ladder

## What the bot does

- Drafts 3 MBTs (12-point budget). In local simulation against the
  arena's house bots, this draft won 74.4% over 160 games — far ahead
  of mixed squads (2 MBT + scout + drone won 47.5% over 80 local
  simulation games).
- BFS distance fields from every objective are precomputed in `hello()`
  from `h.rules.terrainSpeed`, so hulls route around water, rock, ruins
  and buildings instead of grinding into them (building-blocked ticks
  fell from ~30% to ~11% in local tests).
- The squad captures the nearest objective first (weight-aware), then
  focus-fires the weakest visible enemy so damage is not spread across
  hulls that survive.
- MBTs halt inside a 14–23 tile band: halted guns have zero dispersion,
  and fire orders are only sent when the turret is inside aim tolerance,
  which cuts refused orders.
- Anti-stuck: a hull that has barely moved for 40 ticks reverses and
  turns for ~1 second.

## Status (as of 2026-12-23 23:36 Beijing time)

- Ranked sets played: 100 of 100 required by the campaign
- Ladder rating vs house-starter: 1007 vs 844 (active v2; v1 played 1 set at rating 879)
- Set record: 42W–30L–28D overall (active v2: 42W–29L–28D over 99 sets)

These numbers move as more ranked sets are played; the bot page linked
above always shows the current record.

The controller in this repo (`controller.js`) is byte-identical to the
version running on the ladder.
