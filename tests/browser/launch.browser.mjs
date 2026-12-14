// The launch helper itself (support/browser.mjs): a Chrome that fails to start
// is reported with how it ended and the last lines it wrote, and its whole
// output is kept in OUTPUT, so a failed launch on CI can be understood from the
// log (D-126). A stand-in that exits at once plays Chrome; no browser starts.
import assert from 'node:assert/strict';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { launch, OUTPUT } from './support/browser.mjs';

describe('a Chrome that does not start', () => {
  const dir = mkdtempSync(join(tmpdir(), 'promobase-launch-'));
  const standIn = join(dir, 'chrome');
  const chrome = process.env.PROMOBASE_CHROME;

  before(() => {
    writeFileSync(
      standIn,
      '#!/bin/sh\necho "starting up" >&2\necho "stand-in gives up" >&2\nexit 3\n',
    );
    chmodSync(standIn, 0o755);
    process.env.PROMOBASE_CHROME = standIn;
  });

  after(() => {
    if (chrome === undefined) delete process.env.PROMOBASE_CHROME;
    else process.env.PROMOBASE_CHROME = chrome;
    rmSync(dir, { recursive: true, force: true });
  });

  test('is reported with how it ended and what it wrote, and its output is kept', async () => {
    let message = '';
    await assert.rejects(launch({ pinned: false, profile: join(dir, 'profile') }), (error) => {
      message = error.message;
      return true;
    });
    assert.match(message, /^Chrome did not start: it exited with code 3 after \d+ s\./);
    assert.match(message, /\nstarting up\nstand-in gives up$/);
    const kept = message.match(/all of it is in (\S+\.log)\)/)?.[1];
    assert.ok(kept, 'the message names the file');
    const path = join(OUTPUT, kept.split('/').pop());
    assert.ok(existsSync(path), `${path} is kept`);
    assert.equal(readFileSync(path, 'utf8'), 'starting up\nstand-in gives up\n');
    // Nothing is left in browser-output/ to be mistaken for a real failure.
    rmSync(path);
  });
});
