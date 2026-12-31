import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDownloadFormatArg,
  classifyYtDlpError,
  decodeCookiesEnv,
  isValidFormatId,
  parseYtDlpInfoJson,
} from './ytdlpService';

test('classifyYtDlpError maps YouTube bot-check, HTTP 400, private, and DRM cleanly', () => {
  const bot = classifyYtDlpError('YouTube', "ERROR: Sign in to confirm you're not a bot");
  assert.equal(bot.status, 403);
  assert.equal(bot.requiresCookies, true);
  assert.match(bot.error, /YOUTUBE_COOKIES/i);

  const badReq = classifyYtDlpError('YouTube', 'ERROR: HTTP Error 400: Bad Request');
  assert.equal(badReq.status, 400);
  assert.equal(badReq.requiresCookies, true);
  assert.match(badReq.error, /HTTP 400/);

  const drm = classifyYtDlpError('YouTube', 'ERROR: This video is DRM protected');
  assert.equal(drm.status, 403);
  assert.match(drm.error, /DRM/i);

  const priv = classifyYtDlpError('YouTube', 'ERROR: Private video. Sign in if you have been granted access.');
  assert.equal(priv.status, 403);
  assert.equal(priv.errorCode, 'PRIVATE_OR_INACCESSIBLE');
});

test('classifyYtDlpError returns exact private message for Snapchat private/login links', () => {
  const res = classifyYtDlpError('Snapchat', 'ERROR: Login required or video is private');
  assert.equal(res.status, 403);
  assert.equal(res.errorCode, 'PRIVATE_OR_INACCESSIBLE');
  assert.equal(res.error, 'This Snapchat link is private');

  const unavail = classifyYtDlpError('Snapchat', 'ERROR: HTTP Error 403: Forbidden');
  assert.equal(unavail.error, 'This Snapchat link is private');
});

test('isValidFormatId and buildDownloadFormatArg strictly allowlist format IDs', () => {
  assert.equal(isValidFormatId('22'), true);
  assert.equal(isValidFormatId('137+140'), true);
  assert.equal(isValidFormatId('best'), true);
  assert.equal(isValidFormatId('22; rm -rf /'), false);
  assert.equal(isValidFormatId('--exec=evil'), false);
  assert.equal(buildDownloadFormatArg(''), 'best[ext=mp4]/best');
  assert.equal(buildDownloadFormatArg('18'), '18');
  assert.equal(buildDownloadFormatArg('bad;cmd'), 'best[ext=mp4]/best');
});

test('decodeCookiesEnv supports raw Netscape cookies and base64 cookies', () => {
  const sample = '# Netscape HTTP Cookie File\n.youtube.com\tTRUE\t/\tTRUE\t0\tTEST\t1';
  assert.equal(decodeCookiesEnv(sample), sample);
  const b64 = Buffer.from(sample, 'utf8').toString('base64');
  assert.equal(decodeCookiesEnv(b64), sample);
  assert.equal(decodeCookiesEnv('   '), null);
});

test('parseYtDlpInfoJson filters DRM, sorts MP4 video & audio, and builds fallback when needed', () => {
  const parsed = parseYtDlpInfoJson('YouTube', 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', {
    title: 'Sample Blender Clip',
    channel: 'Blender',
    duration: 125,
    thumbnail: 'https://i.ytimg.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
    formats: [
      { format_id: '18', ext: 'mp4', height: 360, vcodec: 'avc1', acodec: 'mp4a', filesize: 1000000 },
      { format_id: '22', ext: 'mp4', height: 720, vcodec: 'avc1', acodec: 'mp4a', filesize: 3000000 },
      { format_id: '99', ext: 'mp4', height: 1080, vcodec: 'avc1', acodec: 'mp4a', has_drm: true },
      { format_id: '140', ext: 'm4a', vcodec: 'none', acodec: 'mp4a', abr: 128, filesize: 500000 },
    ],
  });

  assert.equal(parsed.ok, true);
  assert.equal(parsed.title, 'Sample Blender Clip');
  assert.equal(parsed.author, 'Blender');
  assert.equal(parsed.duration, '02:05');
  assert.equal(parsed.formats.length, 3);
  assert.equal(parsed.formats[0].formatId, '22');
  assert.equal(parsed.formats[0].isPrimary, true);
  assert.equal(parsed.formats[2].kind, 'audio');
});
