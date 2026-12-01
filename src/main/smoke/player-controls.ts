import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createForwardingBinding, type NativeSession } from '../player/libmpv-binding.js';
import { createLibmpvEngine, type LibmpvEngine } from '../player/libmpv-engine.js';
import { ASPECT_OPTIONS, type AspectMode } from '../../shared/player-chrome.js';
import { loadAddon, type NativeDeps } from './checks.js';
import type { SmokeCheck } from './run.js';

/**
 * Runs the product engine against the packaged libmpv: switches tracks, loads a
 * subtitle and applies every aspect option, then reads the result from mpv.
 * No window, no sound: the surface itself is checked by a person.
 */
type Deps = NativeDeps & {
  /** Smoke data folder: the generated media stays inside it. */
  dir: string;
  /** How long to wait for mpv to report a change. */
  waitMs?: number;
};

const RATE = 8000;
const SECONDS = 60;

/** Silent 8-bit mono PCM: the smallest media every libmpv build can open. */
function silentWav(): Buffer {
  const samples = RATE * SECONDS;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write('RIFF', 0, 'ascii');
  wav.writeUInt32LE(36 + samples, 4);
  wav.write('WAVEfmt ', 8, 'ascii');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write('data', 36, 'ascii');
  wav.writeUInt32LE(samples, 40);
  return wav;
}

function writeMedia(dir: string) {
  const files = {
    audio: join(dir, 'tone-a.wav'),
    secondAudio: join(dir, 'tone-b.wav'),
    // Non-ASCII on purpose: the person's folders and file names may be.
    subtitle: join(dir, 'subtítulo ñ á.srt'),
  };
  writeFileSync(files.audio, silentWav());
  writeFileSync(files.secondAudio, silentWav());
  writeFileSync(files.subtitle, '1\n00:00:00,000 --> 00:00:30,000\nPrueba ñ\n', 'utf8');
  return files;
}

function expectStep(ok: boolean, step: string): void {
  if (!ok) throw new Error(`player controls failed at: ${step}`);
}

/** mpv applies some changes on its own thread: poll until it reports them. */
async function until(condition: () => boolean, step: () => string, waitMs: number): Promise<void> {
  const limit = Date.now() + waitMs;
  while (!condition()) {
    if (Date.now() >= limit) expectStep(false, step());
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

const selected = (engine: LibmpvEngine, kind: 'audio' | 'subtitles'): number | null =>
  engine.getTracks()[kind].find((track) => track.selected)?.id ?? null;

function aspectMatches(session: NativeSession, mode: AspectMode): boolean {
  const override = String(session.getProperty?.('video-aspect-override') ?? '');
  const panscan = Number(session.getProperty?.('panscan'));
  const ratio = mode === '16:9' ? 16 / 9 : mode === '4:3' ? 4 / 3 : null;
  const overrideMatches =
    ratio === null
      ? override === 'no' || Number(override) <= 0
      : Math.abs(Number(override) - ratio) < 0.001;
  return overrideMatches && panscan === (mode === 'zoom' ? 1 : 0);
}

async function exercise(
  engine: LibmpvEngine,
  session: NativeSession,
  files: ReturnType<typeof writeMedia>,
  waitMs: number,
) {
  const opened = await engine.play({ url: files.audio, httpHeaders: {} });
  expectStep(opened.ok, 'open the generated audio');
  // The playback log asks for these while something plays.
  await until(() => 'time-pos' in engine.sample(), () => 'read the playback status', waitMs);

  const added = session.command?.(['audio-add', files.secondAudio, 'auto']) !== false;
  expectStep(added, 'add a second audio track');
  await until(() => engine.getTracks().audio.length === 2, () => 'list the second audio track', waitMs);
  const second = engine.getTracks().audio[1]?.id ?? -1;
  expectStep(engine.setAudioTrack(second), `select audio track ${second}`);
  await until(() => selected(engine, 'audio') === second, () => `report audio track ${second} selected`, waitMs);

  expectStep(engine.addSubtitle(files.subtitle), 'load the subtitle file with a non-ASCII name');
  await until(() => engine.getTracks().subtitles.length === 1, () => 'list the subtitle file', waitMs);
  const subtitle = engine.getTracks().subtitles[0]?.id ?? -1;
  expectStep(engine.setSubtitleTrack(-1), 'turn the subtitle off');
  await until(() => selected(engine, 'subtitles') === null, () => 'report the subtitle off', waitMs);
  expectStep(engine.setSubtitleTrack(subtitle), 'select the subtitle track');
  await until(() => selected(engine, 'subtitles') === subtitle, () => 'report the subtitle track selected', waitMs);

  // Original goes last as well, so leaving Zoom is checked too.
  for (const { mode } of [...ASPECT_OPTIONS, ASPECT_OPTIONS[0]!]) {
    expectStep(engine.setAspect(mode), `apply aspect ${mode}`);
    await until(
      () => aspectMatches(session, mode),
      () =>
        `read aspect ${mode} back (override=${String(session.getProperty?.('video-aspect-override'))}, ` +
        `panscan=${String(session.getProperty?.('panscan'))})`,
      waitMs,
    );
  }

  const result = {
    audioTracks: engine.getTracks().audio.length,
    subtitleTracks: engine.getTracks().subtitles.length,
    aspectModes: ASPECT_OPTIONS.length,
  };

  // The end of the file must reach the app: that is what starts a reconnect.
  expectStep(engine.getStatus().ended === null, 'report no end while the file plays');
  session.setProperty?.('pause', 'no');
  expectStep(session.command?.(['seek', 100, 'absolute-percent']) !== false, 'seek to the end');
  await until(
    () => engine.getStatus().ended === 'eof',
    () => `report the end of the file (ended=${String(engine.getStatus().ended)})`,
    waitMs,
  );
  return { ...result, endReported: true };
}

export function playerControlsCheck({ dir, waitMs = 5000, ...native }: Deps): SmokeCheck {
  return {
    name: 'player-controls',
    run: async () => {
      const session = loadAddon(native).create() as NativeSession | null;
      if (!session) throw new Error('the addon could not create a playback session');
      const engine = createLibmpvEngine({
        ...createForwardingBinding(() => session),
        loadLibrary: () => true,
      });
      try {
        // Set before playback: no device, no window, and the file does not run out.
        session.setOptions?.({ ao: 'null', vo: 'null', pause: 'yes' });
        return await exercise(engine, session, writeMedia(dir), waitMs);
      } finally {
        session.stop();
      }
    },
  };
}
