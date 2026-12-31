import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPlatformFromInput,
  formatBytes,
  getErrorHeading,
  validateVideoUrlClient,
} from './urlValidator';

test('validateVideoUrlClient detects all 5 platforms and direct video URLs', () => {
  const cases: Array<[string, string | null, boolean]> = [
    ['https://www.tiktok.com/@creator/video/1234567890', 'TikTok', false],
    ['https://fb.watch/abcd1234/', 'Facebook', false],
    ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'YouTube', false],
    ['https://youtu.be/dQw4w9WgXcQ', 'YouTube', false],
    ['https://www.instagram.com/reel/C8x9LmKpQ2r/', 'Instagram', false],
    ['https://www.snapchat.com/spotlight/W7_edlXWTBiXAEEniNoMPwAA', 'Snapchat', false],
    ['https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4', null, true],
  ];

  for (const [input, expectedPlatform, expectedDirect] of cases) {
    const result = validateVideoUrlClient(input);
    assert.equal(result.ok, true, `expected ${input} to be valid`);
    if (result.ok) {
      assert.equal(result.platform, expectedPlatform);
      assert.equal(result.isDirectVideo, expectedDirect);
    }
  }
});

test('validateVideoUrlClient rejects empty, malformed, local, and unsupported URLs', () => {
  const empty = validateVideoUrlClient('   ');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'INVALID_URL');

  const unsupported = validateVideoUrlClient('https://vimeo.com/123456');
  assert.equal(unsupported.ok, false);
  if (!unsupported.ok) assert.equal(unsupported.code, 'UNSUPPORTED_PLATFORM');

  assert.equal(detectPlatformFromInput('https://www.youtube.com/watch?v=aqz-KE-bpKQ'), 'YouTube');
  assert.equal(detectPlatformFromInput('youtu.be/aqz-KE-bpKQ'), 'YouTube');
  assert.equal(detectPlatformFromInput('https://notyoutube.com/watch?v=123'), null);
  assert.equal(detectPlatformFromInput(''), null);

  const local = validateVideoUrlClient('http://localhost:3000/test.mp4');
  assert.equal(local.ok, false);
  if (!local.ok) assert.equal(local.code, 'INVALID_URL');
});

test('formatBytes and getErrorHeading format values cleanly', () => {
  assert.equal(formatBytes(null), null);
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(1536), '1.5 KB');
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');
  assert.equal(getErrorHeading('UNSUPPORTED_PLATFORM'), 'Unsupported Platform');
  assert.equal(getErrorHeading('DOWNLOAD_UNAVAILABLE'), 'Download Unavailable');
});
