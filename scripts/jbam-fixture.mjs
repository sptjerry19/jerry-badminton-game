// Test settings for the Jbam backend of `jbam-stack.mjs`: its clock and its config, changed while it runs.
// They work from outside through PHP itself (a file run before each request), so the backend has no test switches.
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

/**
 * @param {string} backend Folder of the Laravel checkout, as given to `jbamStack`.
 * @returns `env` for `jbamStack({ env })`; `config(values)` replaces settings, such as `{ badminton_economy: { opening_coins: 300 } }`, from the next request on;
 *   `at(time)` sets the server clock, which then runs on, and `at(null)` sets it right; `now()` reads it; `dispose()` removes the files.
 */
export async function jbamFixture(backend) {
  const dir = (await mkdtemp(path.join(tmpdir(), 'jbam-fixture-'))).replaceAll('\\', '/'), root = path.resolve(backend).replaceAll('\\', '/');
  let offset = 0;
  const config = values => writeFile(`${dir}/config.json`, JSON.stringify(values));
  const at = time => { offset = time === null ? 0 : Date.parse(time) - Date.now(); return writeFile(`${dir}/offset`, String(offset)); };
  await config({}); await at(null);
  await writeFile(`${dir}/fixture.ini`, `auto_prepend_file="${dir}/fixture.php"\n`);
  await writeFile(`${dir}/fixture.php`, `<?php
require_once '${root}/vendor/autoload.php';
if ($offset = (int) file_get_contents('${dir}/offset')) {
    Illuminate\\Support\\Carbon::setTestNow(Carbon\\CarbonImmutable::createFromTimestampMs((int) (microtime(true) * 1000) + $offset, 'UTC'));
}
Illuminate\\Foundation\\Bootstrap\\LoadConfiguration::alwaysUse(function (Illuminate\\Contracts\\Foundation\\Application $app) {
    $loader = new class extends Illuminate\\Foundation\\Bootstrap\\LoadConfiguration {
        public function all($app): array
        {
            // Some files read others, so the app has to know the one being filled.
            $app->instance('config', $all = new Illuminate\\Config\\Repository);
            $this->loadConfigurationFiles($app, $all);

            return $all->all();
        }
    };

    // A cache of its own: request limits written under a clock that is ahead would stay for days in the checkout's.
    $cache = ['cache' => ['stores' => ['file' => ['path' => '${dir}/cache', 'lock_path' => '${dir}/cache']]]];

    return array_replace_recursive($loader->all($app), $cache, json_decode(file_get_contents('${dir}/config.json'), true));
});
`);
  return { env: { PHP_INI_SCAN_DIR: dir }, config, at, now: () => new Date(Date.now() + offset), dispose: () => rm(dir, { recursive: true, force: true, maxRetries: 5 }).catch(() => {}) };
}
