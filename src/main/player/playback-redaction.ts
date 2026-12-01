/**
 * Decides what of a playback message may be written. IPTV addresses carry the
 * account, and mpv also prints content names and local paths, so this does not
 * look for sensitive text: it keeps only numbers and known diagnostic words.
 * Anything unforeseen is hidden.
 */
import { DIAGNOSTIC_WORDS } from './playback-vocabulary.js';

const HIDDEN = '_';
/** Path words every panel uses: hidden only as whole words. */
const PANEL_PATHS = new Set(['live', 'movie', 'series', 'hls', 'play', 'vod']);
const MAX_LINE = 2000;
/**
 * Lines that describe the content or a local file: dropped whole. mpv prints
 * those at `cplayer info`, so that level goes entirely; the tag names are a
 * second guard for other modules.
 */
const CONTENT_LINE =
  /^cplayer info:|file tags|external file|--(vid|aid|sid)=|(^|:)\s*(title|artist|album|album_artist|comment|description|genre|series|track|date|performer|composer|rating|uploader|channel_url|service_name|service_provider|icy-[a-z-]+)\s*:/i;
/** A local path may contain spaces, so everything after its start is hidden. */
const LOCAL_PATH = /([a-z]:\\|\\\\|(?<=^|\s)\/(home|users|mnt)\/).*$/i;
/** Longer words are hidden before the line limit, so the rest of the line stays. */
const LONG_WORD = /\S{201,}/g;
/** "module level: text", as the addon hands messages over. */
const MPV_MESSAGE = /^([a-z0-9_/-]{1,40}) (fatal|error|warn|info|v): ([\s\S]*)$/;
const QUOTED = /'[^']*'|"[^"]*"/g;
const NUMBER = /^[+-]?\d{1,12}(\.\d{1,6})?(ms|s|b|kb|mb|kib|mib|fps|hz|%)?$/i;
const HEX_CODE = /^0x[0-9a-f]{1,8}$/i;
const SIZE = /^\d{2,5}x\d{2,5}$/;
const RATIO = /^\d{1,3}\/\d{1,3}$/;
const EDGES = /^([([{]*)(.*?)([)\]},:;.!?]*)$/;
const SCHEMES = new Set(['http', 'https', 'rtmp', 'rtmps', 'rtsp', 'rtsps', 'rtp', 'udp', 'srt']);
const FILE_KINDS = /\.(ts|m3u8?|mp4|mkv|avi|mov|flv|mpd|aac|mp3)$/i;

/** Scheme and file kind of an address: the only parts that identify nobody. */
export function describeAddress(url: string): string {
  const match = /^([a-z][a-z0-9+.-]*):\/\/[^/?#]*([^?#]*)/i.exec(url);
  const scheme = match?.[1]?.toLowerCase() ?? '';
  const kind = FILE_KINDS.exec(match?.[2] ?? '')?.[0] ?? 'none';
  return `scheme=${SCHEMES.has(scheme) ? scheme : 'other'} file=${kind.toLowerCase()}`;
}

function decoded(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * The account data of the played address and headers. It is hidden first, in
 * case a username or password is also a diagnostic word or a number.
 */
function secretsOf(url: string, headers: Record<string, string>): string[] {
  const found: string[] = [];
  // Stored headers are not validated: anything but text is ignored.
  for (const value of Object.values(headers).filter((item) => typeof item === 'string')) {
    found.push(value, ...value.split(/[;=\s]+/).filter((part) => part.length >= 6));
  }
  const written = /^[a-z][a-z0-9+.-]*:\/\/([^?#]*)/i.exec(url)?.[1]?.split('/') ?? [];
  // Everything but the stream id and its extension, as typed and as parsed.
  const trailing = /^\d*(\.[a-z0-9]{1,5})?$/i;
  const parts = written.filter(Boolean);
  const endsInSlash = written[written.length - 1] === '';
  if (!endsInSlash && trailing.test(parts[parts.length - 1] ?? '')) parts.pop();
  found.push(...parts.flatMap((part) => part.split('@')).flatMap((part) => part.split(':')));
  try {
    const parsed = new URL(url);
    found.push(parsed.host, parsed.hostname, parsed.username, parsed.password);
    for (const value of parsed.searchParams.values()) found.push(value);
  } catch {
    // Not a URL: the word list still applies.
  }
  const all = found.flatMap((value) => [value, decoded(value)]);
  return [...new Set(all)].filter((value) => value.length >= 2).sort((a, b) => b.length - a.length);
}

function secretPattern(secret: string): RegExp {
  const body = secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Short values, numbers and diagnostic words only match whole words, so a
  // "/play/" address does not hide "playlist".
  const word = secret.toLowerCase();
  const whole =
    secret.length < 4 || /^\d+$/.test(secret) || DIAGNOSTIC_WORDS.has(word) || PANEL_PATHS.has(word);
  return new RegExp(whole ? `(?<![A-Za-z0-9])${body}(?![A-Za-z0-9])` : body, 'gi');
}

function isSafeValue(value: string): boolean {
  return (
    DIAGNOSTIC_WORDS.has(value.toLowerCase()) ||
    NUMBER.test(value) ||
    HEX_CODE.test(value) ||
    SIZE.test(value) ||
    RATIO.test(value)
  );
}

function safeToken(token: string): string {
  const core = EDGES.exec(token)?.[2] ?? token;
  if (core === '' || isSafeValue(core)) return token;
  const [name, value, ...rest] = core.split('=');
  if (value !== undefined && rest.length === 0 && isSafeValue(name!) && isSafeValue(value)) return token;
  return HIDDEN;
}

function safeText(text: string): string {
  const out: string[] = [];
  for (const token of text.replace(QUOTED, ` ${HIDDEN} `).split(/\s+/)) {
    if (!token) continue;
    const safe = safeToken(token);
    if (safe !== HIDDEN || out[out.length - 1] !== HIDDEN) out.push(safe);
  }
  return out.join(' ');
}

/** Returns what may be written for a line, or an empty string to drop it. */
export function createRedactor(url: string, headers: Record<string, string>): (line: string) => string {
  const secrets = secretsOf(url, headers).map(secretPattern);
  const clean = (text: string) =>
    safeText(secrets.reduce((current, secret) => current.replace(secret, ` ${HIDDEN} `), text));

  return (raw: string): string => {
    const line = raw.replace(LONG_WORD, HIDDEN).replace(LOCAL_PATH, HIDDEN);
    if (line.length > MAX_LINE) return '(long line dropped)';
    if (CONTENT_LINE.test(line)) return '';
    const message = MPV_MESSAGE.exec(line);
    // The module and level come from mpv itself, not from the stream.
    return message ? `${message[1]} ${message[2]}: ${clean(message[3]!)}` : clean(line);
  };
}
