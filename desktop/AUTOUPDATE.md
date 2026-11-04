# Release pipeline

Publisher: adam258963/maxonly-pnl. NSIS per-user installer and electron-updater 6.8.11.

Startup check after 10 seconds, then every 4 hours. A visible update bar on both studio pages shows version, availability and download progress. The token-protected POST /updates/check triggers the same native confirmation flow; it cannot change the publisher or accept a path/URL. Studio → Проверить обновления performs a manual check. Download and restart are separate confirmations; no install on quit, no prereleases, no downgrades. A missing app-update.yml disables updates, as in the previous portable build.

Push a new package version and lockfile to main. The Windows workflow runs tests, builds the installer with SHA-512 metadata into a draft GitHub release, smoke-tests the packaged application, then publishes the release. Never reuse an already-published version number. No userData is included in releases. The application name remains unchanged to preserve its existing userData directory.

Signing is not configured. GitHub repository ownership and HTTPS form the trust boundary; electron-updater verifies the published checksum. Do not point installed applications at a different publisher without a migration.

Automatic tests are not a claim of successful live Pocket login or a completed end-to-end Windows upgrade. Both need verification on the installed application.
