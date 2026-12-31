import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildContentDisposition,
  detectPlatformFromHost,
  isBlockedHostname,
  isPrivateOrReservedIp,
  isSafeHttpsImageUrl,
  parseAndValidateInputUrl,
  sanitizeFilename,
} from './urlSecurity';
import { createDownloadToken, verifyDownloadToken } from './downloadTokens';
import {
  buildRapidApiRequestUrl,
  formatDurationSeconds,
  parseRapidApiResponse,
} from './providers';

test('detectPlatformFromHost identifies all 5 supported platforms', () => {
  assert.equal(detectPlatformFromHost('www.tiktok.com'), 'TikTok');
  assert.equal(detectPlatformFromHost('vm.tiktok.com'), 'TikTok');
  assert.equal(detectPlatformFromHost('m.facebook.com'), 'Facebook');
  assert.equal(detectPlatformFromHost('fb.watch'), 'Facebook');
  assert.equal(detectPlatformFromHost('www.youtube.com'), 'YouTube');
  assert.equal(detectPlatformFromHost('youtu.be'), 'YouTube');
  assert.equal(detectPlatformFromHost('www.instagram.com'), 'Instagram');
  assert.equal(detectPlatformFromHost('instagr.am'), 'Instagram');
  assert.equal(detectPlatformFromHost('www.snapchat.com'), 'Snapchat');
  assert.equal(detectPlatformFromHost('story.snapchat.com'), 'Snapchat');
  assert.equal(detectPlatformFromHost('notyoutube.com'), null);
  assert.equal(detectPlatformFromHost('example.com'), null);
});

test('parseAndValidateInputUrl validates supported URLs and direct video files', () => {
  const ig = parseAndValidateInputUrl('https://www.instagram.com/reel/C8x9LmKpQ2r/');
  assert.equal(ig.ok, true);
  if (ig.ok) {
    assert.equal(ig.target.platform, 'Instagram');
    assert.equal(ig.target.isDirectVideo, false);
  }

  const tt = parseAndValidateInputUrl('vm.tiktok.com/ZMabcdefg/');
  assert.equal(tt.ok, true);
  if (tt.ok) {
    assert.equal(tt.target.platform, 'TikTok');
    assert.equal(tt.target.normalizedUrl.startsWith('https://'), true);
  }

  const direct = parseAndValidateInputUrl('https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4');
  assert.equal(direct.ok, true);
  if (direct.ok) {
    assert.equal(direct.target.isDirectVideo, true);
    assert.equal(direct.target.directExtension, 'mp4');
  }
});

test('parseAndValidateInputUrl rejects invalid, unsupported, and dangerous URLs', () => {
  const empty = parseAndValidateInputUrl('');
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'INVALID_URL');

  const jsScheme = parseAndValidateInputUrl('javascript:alert(1)');
  assert.equal(jsScheme.ok, false);
  if (!jsScheme.ok) assert.equal(jsScheme.code, 'INVALID_URL');

  const creds = parseAndValidateInputUrl('https://user:pass@www.tiktok.com/@tiktok/video/7106594312292453675');
  assert.equal(creds.ok, false);
  if (!creds.ok) assert.equal(creds.code, 'INVALID_URL');

  const unsupported = parseAndValidateInputUrl('https://example.com/some-page');
  assert.equal(unsupported.ok, false);
  if (!unsupported.ok) assert.equal(unsupported.code, 'UNSUPPORTED_PLATFORM');

  const ytValid = parseAndValidateInputUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(ytValid.ok, true);
  if (ytValid.ok) assert.equal(ytValid.target.platform, 'YouTube');

  const youtuBeValid = parseAndValidateInputUrl('https://youtu.be/dQw4w9WgXcQ');
  assert.equal(youtuBeValid.ok, true);
  if (youtuBeValid.ok) assert.equal(youtuBeValid.target.platform, 'YouTube');

  const loopback = parseAndValidateInputUrl('http://127.0.0.1/video.mp4');
  assert.equal(loopback.ok, false);
  if (!loopback.ok) assert.equal(loopback.code, 'SSRF_BLOCKED');

  const metadata = parseAndValidateInputUrl('http://169.254.169.254/latest/meta-data/video.mp4');
  assert.equal(metadata.ok, false);
  if (!metadata.ok) assert.equal(metadata.code, 'SSRF_BLOCKED');

  const localhost = parseAndValidateInputUrl('http://localhost:3000/video.mp4');
  assert.equal(localhost.ok, false);
  if (!localhost.ok) assert.equal(localhost.code, 'SSRF_BLOCKED');
});

test('isPrivateOrReservedIp blocks loopback, private, link-local, CGNAT, and IPv6 local addresses', () => {
  for (const blocked of [
    '127.0.0.1',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.254',
    '192.168.1.10',
    '169.254.169.254',
    '0.0.0.0',
    '100.64.0.1',
    '::1',
    'fc00::1',
    'fd12:3456::1',
    'fe80::1',
    '::ffff:127.0.0.1',
    '::ffff:7f00:1',
  ]) {
    assert.equal(isPrivateOrReservedIp(blocked), true, `expected ${blocked} to be blocked`);
  }

  for (const allowed of ['8.8.8.8', '1.1.1.1', '142.250.190.46', '2606:4700:4700::1111']) {
    assert.equal(isPrivateOrReservedIp(allowed), false, `expected ${allowed} to be allowed`);
  }
});

test('isBlockedHostname blocks internal and localhost domains', () => {
  assert.equal(isBlockedHostname('localhost'), true);
  assert.equal(isBlockedHostname('service.internal'), true);
  assert.equal(isBlockedHostname('printer.local'), true);
  assert.equal(isBlockedHostname('metadata.google.internal'), true);
  assert.equal(isBlockedHostname('www.tiktok.com'), false);
});

test('sanitizeFilename prevents path traversal and removes Windows-forbidden characters', () => {
  assert.equal(sanitizeFilename('../../etc/passwd', 'mp4'), 'passwd.mp4');
  assert.equal(sanitizeFilename('My Video: 4K? *Official* <2026>', 'mp4'), 'My Video 4K Official 2026.mp4');
  assert.equal(sanitizeFilename('clip.mp4', 'mp4'), 'clip.mp4');
  assert.equal(sanitizeFilename('   ', 'webm'), 'quick-video-download.webm');
  const cd = buildContentDisposition('Cool Video "HD".mp4');
  assert.equal(cd.startsWith('attachment; filename="'), true);
  assert.equal(cd.includes("filename*=UTF-8''"), true);
});

test('isSafeHttpsImageUrl allows only valid public https image URLs', () => {
  assert.equal(isSafeHttpsImageUrl('https://cdn.example.com/thumbs/clip.jpg'), 'https://cdn.example.com/thumbs/clip.jpg');
  assert.equal(isSafeHttpsImageUrl('http://cdn.example.com/thumbs/clip.jpg'), null);
  assert.equal(isSafeHttpsImageUrl('javascript:alert(1)'), null);
  assert.equal(isSafeHttpsImageUrl('https://localhost/thumb.jpg'), null);
});

test('download tokens verify cleanly and reject tampering or expiry', () => {
  const token = createDownloadToken(
    {
      url: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      filename: 'flower.mp4',
      extension: 'mp4',
    },
    60
  );
  const verified = verifyDownloadToken(token);
  assert.ok(verified);
  assert.equal(verified.filename, 'flower.mp4');

  // Tamper signature
  const tampered = token.slice(0, -1) + (token.endsWith('a') ? 'b' : 'a');
  assert.equal(verifyDownloadToken(tampered), null);

  // Expired token
  const expired = createDownloadToken(
    {
      url: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      filename: 'flower.mp4',
      extension: 'mp4',
    },
    -5
  );
  assert.equal(verifyDownloadToken(expired), null);
});

test('formatDurationSeconds formats durations accurately', () => {
  assert.equal(formatDurationSeconds(95), '01:35');
  assert.equal(formatDurationSeconds(3661), '1:01:01');
  assert.equal(formatDurationSeconds(0), null);
});

test('buildRapidApiRequestUrl builds GET /fetch?url= cleanly for full or base RapidAPI URLs', () => {
  const target = 'https://www.tiktok.com/@tiktok/video/7106594312292453675';
  const fromFull = buildRapidApiRequestUrl(
    'https://instagram-tiktok-youtube-downloader.p.rapidapi.com/fetch',
    target
  );
  assert.equal(
    fromFull,
    `https://instagram-tiktok-youtube-downloader.p.rapidapi.com/fetch?url=${encodeURIComponent(target)}`
  );

  const fromBase = buildRapidApiRequestUrl(
    'https://instagram-tiktok-youtube-downloader.p.rapidapi.com/',
    target
  );
  assert.equal(
    fromBase,
    `https://instagram-tiktok-youtube-downloader.p.rapidapi.com/fetch?url=${encodeURIComponent(target)}`
  );
});

test('parseRapidApiResponse handles ok:true, ok:false, and missing download_url', () => {
  const okRes = parseRapidApiResponse(
    'TikTok',
    'https://www.tiktok.com/@tiktok/video/7106594312292453675',
    {
      ok: true,
      download_url: 'https://cdn.example.com/clip.mp4',
      thumbnail: 'https://cdn.example.com/thumb.jpg',
      caption: 'Morning skate session in Tokyo',
      duration: 42,
      platform: 'tiktok',
    }
  );
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.platform, 'TikTok');
    assert.equal(okRes.title, 'Morning skate session in Tokyo');
    assert.equal(okRes.duration, '00:42');
    assert.equal(okRes.thumbnailUrl, 'https://cdn.example.com/thumb.jpg');
    assert.equal(okRes.downloadAvailable, true);
    assert.equal(okRes.requiresConfiguration, false);
    assert.equal(okRes.formats.length, 1);
    assert.equal(okRes.formats[0].extension, 'mp4');
    assert.equal(okRes.formats[0].suggestedFilename, 'Morning skate session in Tokyo.mp4');
    const verified = verifyDownloadToken(okRes.formats[0].downloadToken);
    assert.equal(verified?.url, 'https://cdn.example.com/clip.mp4');
  }

  const failRes = parseRapidApiResponse(
    'Instagram',
    'https://www.instagram.com/reel/abc/',
    {
      ok: false,
      error: 'Video is private or unavailable',
    }
  );
  assert.equal(failRes.ok, false);
  if (!failRes.ok) {
    assert.equal(failRes.errorCode, 'PRIVATE_OR_INACCESSIBLE');
  }

  const noUrlRes = parseRapidApiResponse(
    'Facebook',
    'https://www.facebook.com/watch/?v=1234567890',
    {
      ok: true,
      caption: 'Sample Title',
      duration: '03:32',
      platform: 'facebook',
    }
  );
  assert.equal(noUrlRes.ok, true);
  if (noUrlRes.ok) {
    assert.equal(noUrlRes.downloadAvailable, false);
    assert.equal(noUrlRes.requiresConfiguration, false);
    assert.equal(noUrlRes.duration, '03:32');
  }
});
