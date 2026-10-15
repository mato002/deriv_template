# Deriv Bot Builder integration

## Goal

Use Deriv's official Bot Builder implementation as the source for the bot experience while preserving this platform's existing navigation, account login, analyser, manual trader, and reports.

## Upstream source reviewed

- `deriv-com/trading-bot-template` is the official white-label starter and is MIT-licensed.
- Its bot experience is not a standalone Blockly widget. It depends on the `src/external/bot-skeleton` runtime, a Blockly workspace, multiple UI and state stores, Deriv API services, and assets.
- The checked-out upstream has about 301 bot-skeleton files, 50 Bot Builder page files, and app-level stores that the builder expects. Copying only the page would leave it unable to create or run bots.
- The older `deriv-com/bot` repository is archived; prefer the official white-label template as the integration reference.

## Current platform boundary

The existing implementation is `packages/bot`. It has its own Blockly definitions in `src/block-config`, workspace in `src/Components/BotWorkspace.tsx`, execution engine in `src/Engine`, and run panel/stores in `src/Stores`. The existing account and navigation layers live outside that package and should remain the host application's source of truth.

## Compatibility slice implemented

- The workspace uses Deriv-style trade parameter, purchase, during-purchase, and after-purchase block IDs and connections.
- Imports migrate the platform's older flat trade settings and strategy root names into the new block shape.
- The engine reads nested market, contract, duration, stake, prediction/barrier, and restart settings; it also evaluates `check_sell` against Deriv's `is_valid_to_sell` state and honors nested `trade_again` and after-purchase logic.
- Purchase blocks are checked against the selected trade category/type before any proposal is sent.
- Accumulator strategies can select a growth rate and stake, set an optional take-profit limit, and send the corresponding Deriv proposal fields. Accumulators are live-only because the paper engine does not reproduce their open-ended contract lifecycle.
- Multiplier strategies can select a multiplier, stake, direction, and optional stop-loss/take-profit limits, then send the multiplier proposal fields. Like accumulators, they are live-only until the paper engine models their lifecycle.
- Connected arithmetic and common math blocks resolve before each purchase. The engine supports the Deriv tick, last-digit, direction, tick-list, result, and contract-detail blocks added to the toolbox.

This is a compatibility foundation, not the complete official Bot Builder runtime. Procedure/function calls, candle/indicator analysis blocks, several advanced list/control/utility blocks, and all upstream validation behavior still need separate work. Strategies using unsupported blocks are not equivalent and must not be run live until those blocks are implemented and validated. The host already has responsive styling, but it has not yet been checked for full parity with Deriv's mobile builder.

## Integration scope

1. **Builder surface:** bring over Deriv's workspace, toolbox, flyout, toolbar, quick-strategy, and responsive styling patterns.
2. **Blockly model:** use Deriv's real block IDs, nested trade-parameter blocks, toolbox categories, and XML format so Deriv Bot strategies can be imported and exported compatibly.
3. **Execution:** port the official bot-skeleton interpreter and trade lifecycle, then connect it through a narrow adapter to this app's existing authorized Deriv WebSocket/account. Do not start a second login or maintain a second account-token store.
4. **Run experience:** adapt the official run controls, transactions, journal, and summary into the current platform shell.
5. **Brand and deployment:** retain this app's brand configuration, routes, account header, and other trading tools. Preserve upstream MIT attribution for copied/modified source.

## Compatibility constraints

- The official template uses its own MobX stores, global Blockly instance, services, and a different Blockly version from this package. Its files cannot be pasted into `packages/bot` unchanged.
- Existing locally saved custom workspace XML and Deriv Bot XML have different block schemas. Import must detect the format; unsupported custom blocks need a clear conversion or error path rather than silently changing strategy behavior.
- Keep the platform's existing run safety limits and demo/live account selection. Live execution must use the selected user's own authorized account.

## Migration sequence

1. Port and register the official Blockly block/runtime layer behind the existing `/bot` route while leaving the rest of the application intact.
2. Adapt official XML load/save and Deriv Bot import/export; provide a clear path for existing custom strategies.
3. Connect the official execution lifecycle to the current Deriv WebSocket and selected account.
4. Replace the current bot workspace/run UI with the adapted official builder surface and preserve the platform shell.
5. Validate in a demo account and on mobile before enabling live use or deploying.
