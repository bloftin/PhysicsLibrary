# Background rendering retries

`bin/renderall` tries eligible entries in oldest cache-touch order (object ID
breaks ties). Within a rendering method, entries not failed by this worker
take precedence over eligible retries. The method order, attempt limits,
and single-render capacity lock are unchanged.

Background failures are tracked by collection, article, method, and revision in
`bin/run/renderall-retries.json`. With the default base cooldown, a failed
revision waits 1 hour, then 2, 4, 8, and 16 hours, capped at 24 hours.
`RENDERALL_FAILURE_COOLDOWN_SECONDS` sets the base; 0 disables the cooldown.
The existing minimum age check on recently touched cache rows still applies.
Editing an article clears its accumulated backoff; a successful background
render clears it too. The worker also drops records for entries no longer in
the invalid set when it checks that method.

A busy render slot is a deferral, not a failure. If the host-wide lock is
busy, the worker stops its batch instead of trying another article. Other
active object locks are skipped; a live lock is never deleted based on age.
The worker may reclaim a build flag older than ten minutes if the render lock
is free and the flag has not been refreshed.

No schema migration, reindex, or cron change is needed. The worker creates
the retry file in its existing writable runtime directory. The
`bin/run/renderall.running` file remains on disk between runs; check the live
lock, not file existence, to tell whether the worker is running. Do not remove
it while cron could be running.

To check progress using the usual production paths:

```sh
sudo grep -aE '^(rendered |retry scheduled |deferred )' \
  /var/www/pp/log/renderall-cron.log | tail -30
```
