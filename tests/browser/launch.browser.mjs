// The launch helper itself (support/browser.mjs): a Chrome that fails to start
// is reported with how it ended and the last lines it wrote, and its whole
// output is kept in OUTPUT, so a failed launch on CI can be understood from the
// log (D-126). Stand-ins play Chrome; no browser starts.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { launch, OUTPUT } from './support/browser.mjs';

describe('a Chrome that does not start', () => {
  const dir = mkdtempSync(join(tmpdir(), 'promobase-launch-'));
  const chrome = process.env.PROMOBASE_CHROME;

  /** Makes a shell script the next launch runs in place of Chrome. */
  function standIn(name, script) {
    const path = join(dir, name);
    writeFileSync(path, `#!/bin/sh\n${script}\n`);
    chmodSync(path, 0o755);
    process.env.PROMOBASE_CHROME = path;
  }

  /** Launches, expecting it to fail, and returns the error message. */
  async function failedLaunch(options = {}) {
    let message = '';
    await assert.rejects(
      launch({ pinned: false, profile: join(dir, 'profile'), ...options }),
      (error) => {
        message = error.message;
        return true;
      },
    );
    return message;
  }

  /** The output file the message names, read and then removed, so nothing is left in browser-output/ to be mistaken for a real failure. */
  function keptOutput(message) {
    const kept = message.match(/all of it is in (\S+\.log)\)/)?.[1];
    assert.ok(kept, 'the message names the file');
    const path = join(OUTPUT, kept.split('/').pop());
    assert.ok(existsSync(path), `${path} is kept`);
    const text = readFileSync(path, 'utf8');
    rmSync(path);
    return text;
  }

  after(() => {
    if (chrome === undefined) delete process.env.PROMOBASE_CHROME;
    else process.env.PROMOBASE_CHROME = chrome;
    rmSync(dir, { recursive: true, force: true });
  });

  test('is reported with how it ended and what it wrote, and its output is kept', async () => {
    standIn('exits', 'echo "starting up" >&2\necho "stand-in gives up" >&2\nexit 3');
    const message = await failedLaunch();
    assert.match(message, /^Chrome did not start: it exited with code 3 after \d+ s\./);
    assert.match(message, /\nstarting up\nstand-in gives up$/);
    assert.equal(keptOutput(message), 'starting up\nstand-in gives up\n');
  });

  test('that never answers has ended before its output is kept', async () => {
    // exec keeps the shell's process id, which the stand-in writes first.
    standIn('hangs', 'echo "pid $$" >&2\necho "still starting" >&2\nexec sleep 60');
    const message = await failedLaunch({ startTimeout: 1000 });
    assert.match(message, /^Chrome did not start: nothing answered on port \d+ within \d+ s\./);
    const pid = Number(message.match(/\npid (\d+)\n/)?.[1]);
    assert.ok(pid > 0, 'the message has the stand-in process id');
    // Ended and reaped by the time the error is made, so nothing it could
    // still write is missed (P2 in the review of PR #34).
    assert.throws(() => process.kill(pid, 0), { code: 'ESRCH' });
    assert.doesNotMatch(message, /may be incomplete/);
    assert.equal(keptOutput(message), `pid ${pid}\nstill starting\n`);
  });
});
