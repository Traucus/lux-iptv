import { describe, it, expect } from 'vitest';
import { createRedactor, describeAddress } from '../../../src/main/player/playback-redaction';

const USER = 'maria.perez';
const PASS = 'S3cr3t-Pa55';
const HOST = 'panel.proveedor-tv.com';
const url = `http://${HOST}:8080/live/${USER}/${PASS}/12345.ts`;

const redact = createRedactor(url, { Referer: 'https://ref.example.org/x', Cookie: 'sid=ABCDEF123456' });

describe('only known diagnostic words and numbers are written', () => {
  it.each([
    ['played address', `Opening ${url}`, [USER, PASS, 'proveedor']],
    ['request line', `GET /live/${USER}/${PASS}/12345.ts HTTP/1.1`, [USER, PASS]],
    ['bare user in another case', `failed for ${USER.toUpperCase()}`, ['maria']],
    ['redirect', 'Location: http://185.23.44.9:25461/auth/9f8a7b6c5d4e3f2a.ts', ['185.23', '9f8a7b6c']],
    ['relative token', 'redirect to /auth/aVeryLongOpaqueSessionToken12/1.ts', ['aVeryLong']],
    ['header values', 'Cookie: sid=ABCDEF123456 referrer https://ref.example.org/x', ['ABCDEF', 'example']],
    ['query of another host', `http://cdn.net/p?username=otro&password=clave99`, ['otro', 'clave99', 'cdn']],
    ['.cc host', 'curl error: Failed to connect to edge.megaiptv.cc port 8080', ['megaiptv', 'edge']],
    ['quoted .cc host', "SSL: no certificate matches target host name 'edge.megaiptv.cc'", ['megaiptv']],
    ['.dll-like host', 'tcp: Failed to resolve hostname cdn.example.dll: x', ['cdn.example']],
    ['dotless host', 'curl error: Could not resolve host: mypanel', ['mypanel']],
    ['compressed IPv6', 'curl error: Failed to connect to 2606:4700::6810:84e5 port 80', ['2606', '84e5']],
    ['IPv4 with port', 'Connected to 10.20.30.40:8080', ['10.20']],
    ['Cyrillic host', 'Failed to resolve пример.рф', ['пример']],
    ['userinfo without scheme', 'auth failed for carlos:hunter22@srv', ['carlos', 'hunter22']],
    ['token parameter', 'play_token=Zk93kd0 wmsAuthSign=abc123XY', ['Zk93kd0', 'abc123XY']],
    ['Windows path', 'cannot open C:\\Users\\JuanPerez\\Videos\\Mi Pelicula.srt', ['JuanPerez', 'Pelicula', 'Videos']],
    ['Unix path with spaces', 'opened /home/juan/La Casa de Papel.mp4', ['juan', 'Casa', 'Papel']],
    ['external subtitle name', "Subtitle 'Mi Pelicula Secreta.srt' failed", ['Pelicula', 'Secreta']],
    ['content name in text', 'Playing: La Casa de Papel S01E02', ['Casa', 'Papel', 'S01E02']],
  ])('hides %s', (_name, line, secrets) => {
    const clean = redact(line);
    for (const secret of secrets) expect(clean.toLowerCase()).not.toContain(secret.toLowerCase());
  });

  it.each([
    'cplayer info: File tags:',
    'cplayer info:  Title: Error de Video',
    'cplayer info:  service_name: ESPN Premium HD',
    'demux v: icy-title: Live Video Stream',
    'cplayer info:  (+) Video --vid=1 (h264)',
    "cplayer info:      Subs --sid=1 'x' (srt) [external]",
  ])('drops lines that describe the content: %s', (line) => {
    expect(redact(line)).toBe('');
  });

  it.each([
    'cplayer info:  Track: Gone Without Warning',
    'cplayer info:  Series: The Last Of Us',
    'cplayer info:  Performer: Will May',
    'cplayer info:  Uploader: Max Payment Server',
    'cplayer info: The last one to escape was lost in 1917.',
    'demux info: Description: the end 1917',
    'cplayer error: Can not open external file C:\\Users\\Max Will Long\\a.srt',
  ])('drops tag and external file lines: %s', (line) => {
    expect(redact(line)).toBe('');
  });

  it('hides everything after the start of a local path', () => {
    expect(redact('stream error: cannot open C:\\Users\\Max Will Long\\The Last Of Us.srt')).toBe(
      'stream error: cannot open _',
    );
    expect(redact('stream error: cannot open /home/the end/new.mkv')).toBe('stream error: cannot open _');
  });

  it('keeps the reason of a line that quotes a very long address', () => {
    const line = `curl error: HTTP error 403 for http://cdn.net/${'a'.repeat(5000)}`;
    expect(redact(line)).toBe('curl error: HTTP error 403 for _');
  });

  it('does not let a path word of the address hide part of another word', () => {
    const own = createRedactor('http://tv.example.com/play/hls/ana/k9/7.ts', {});
    expect(own('ffmpeg warn: Failed to reload playlist 1')).toBe('ffmpeg warn: Failed to reload playlist 1');
  });

  it('ignores stored headers that are not text', () => {
    const headers = { 'User-Agent': 5, Referer: null } as unknown as Record<string, string>;
    expect(() => createRedactor(url, headers)).not.toThrow();
  });

  it.each([
    'my secretpw',
    "ab'cdEFgh",
    'ab"cdEFgh',
    'ab<cdEFgh',
  ])('hides a password containing %j', (password) => {
    const own = createRedactor(`http://tv.example.com/movie/pepe/${password}/7.mkv`, {});
    const clean = own(`Playing: http://tv.example.com/movie/pepe/${password}/7.mkv`);
    expect(clean).not.toMatch(/secretpw|cdEFgh|pepe/);
  });

  it.each(['error', 'video', 'http'])('hides a username that is also a diagnostic word: %s', (user) => {
    const own = createRedactor(`http://tv.example.com/live/${user}/Zz91kq/7.ts`, {});
    expect(own(`login ${user} failed`)).not.toContain(user);
  });

  it('keeps the password when the address ends in a slash', () => {
    const own = createRedactor('http://tv.example.com/jose/4455/', {});
    expect(own('code 4455 jose')).not.toMatch(/4455|jose/);
  });

  it('drops very long lines whole', () => {
    expect(redact(`error ${'a-b '.repeat(1000)}`)).toBe('(long line dropped)');
  });

  it.each([
    'curl error: HTTP error 403',
    'ffmpeg warn: HTTP error 458',
    'ffmpeg/demuxer warn: hls: Failed to reload playlist 1',
    'ffmpeg error: Stream ends prematurely at 1048576, should be 5242880',
    'vd v: Using hardware decoding (d3d11va).',
    'event end-file reason=4 error=-13',
    'ffmpeg error: Invalid data found when processing input',
    'curl warn: Connection reset by peer, retrying (2/5)',
    'vo/gpu/d3d11 error: device removed 0x887a0005',
    'open ok=false kind=libmpv-open-failed',
  ])('keeps what explains a failure: %s', (line) => {
    expect(redact(line)).toBe(line);
  });

  it('collapses runs of hidden words', () => {
    expect(redact('error uno dos tres cuatro error')).toBe('error _ error');
  });

  it('copes with an address that is not a URL and bad percent encoding', () => {
    expect(createRedactor('not a url', {})('HTTP error 404')).toBe('HTTP error 404');
    const broken = createRedactor('http://tv.example.com/live/us%er/pa%zz/7.ts?k=v%', {});
    expect(broken('user us%er pass pa%zz')).not.toMatch(/us%er|pa%zz/);
  });
});

describe('address description', () => {
  it.each([
    [url, 'scheme=http file=.ts'],
    ['https://myprovider.tv', 'scheme=https file=none'],
    ['http://host.com/live/u/pa.ss9x', 'scheme=http file=none'],
    ['maria77:pw@host.com/x.m3u8', 'scheme=other file=none'],
    ['rtsp://cam.local/a/stream.M3U8?token=a.mp4', 'scheme=rtsp file=.m3u8'],
  ])('says only the kind of %s', (address, expected) => {
    expect(describeAddress(address)).toBe(expected);
  });
});
