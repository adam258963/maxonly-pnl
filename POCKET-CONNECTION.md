# Pocket connection 0.7.0

This is an experimental, receive-only adapter for Pocket's private web protocol,
not a supported public API or a guarantee of historical coverage.

Protocol reviewed from BinaryOptionsTools-v2 commit
`cbe0c3c523279d8ffccccf445b2ed12b34f7e75f`:
https://github.com/ChipaDevTeam/BinaryOptionsTools-v2/blob/cbe0c3c523279d8ffccccf445b2ed12b34f7e75f/crates/binary_options_tools/src/pocketoption/types.rs
https://github.com/ChipaDevTeam/BinaryOptionsTools-v2/blob/cbe0c3c523279d8ffccccf445b2ed12b34f7e75f/crates/binary_options_tools/src/pocketoption/modules/deals.rs

Implemented independently without bundling the third-party trading library.
Electron's Network debugger reads received WebSocket frames from the official
Pocket page in a sandboxed, nonpersistent session. It never handles outgoing auth
frames or forwards session credentials. No order submission methods exist.
Only updateClosedDeals and successcloseOrder are accepted; open-order updates are
ignored. Socket.IO text and single binary attachment forms are supported.

Deal fields are checked before persistence. USD/RUB amount and net profit are converted
to integer cents; displayed payout is their sum. Account is taken from isDemo,
not inferred from URL or user assertion. Prices are source values. UTC timestamp
milliseconds are preserved. Expiration is unavailable and never inferred from
elapsed time. Public POST /trade continues to accept only frozen TEST scenarios;
platform ingestion is internal to the desktop process.

API schema tests use synthetic values exclusively inside test files. None are
preloaded into real or demo history. Live Pocket login, actual deal messages and
Windows execution still require user-side verification. The source audit is not
an end-to-end test against a real account.

Historical snapshots are saved without OBS playback. Only fresh closure events
are eligible for automatic playback, subject to the auto-show setting. Duplicates
are not inserted twice; changed same-ID records are rejected. TEST, real and demo
report scopes are separate. The 5000-trade storage limit is explicit.

Full historical retrieval and verified expiration remain unfinished: they require
observing the site's history API or a supported export. Never represent the local
report as complete account statistics.


## History DOM reader (0.7.0)

Grounded in the user's supplied trade row and live-demo-buttons HTML.
The active account label must agree with the exact official history route;
unknown, multiple-active and conflicting states fail closed. An isolated renderer
world reads only the known history table and account controls. No whole-page HTML,
credentials, cookies or tokens are exported. There is no public history-write API.

The reader preserves the platform's literal time strings, prices, S3 expiration
and currency. Payout is read directly from the history column, and net profit is
payout minus stake. Reports have separate history/API source scopes because a
verified conversion between platform wall time and UTC is not yet available.
A platform history row and API event may represent the same ticket; they are
never aggregated together. Currency scopes are also separate.

Import is explicit, atomic for the visible page, idempotent and silent in OBS.
The date-range buttons use the observed history URL query parameters. Automated
pagination is not implemented until the actual controls are observed. Visible-page
import does not imply complete account history. DEMO activation was tested against
a variant of the supplied account markup; actual demo-page markup remains to be
checked live. USD/RUB live API handling also awaits actual account verification.
