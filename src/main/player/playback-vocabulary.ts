/**
 * The only words the playback log may contain, besides numbers: terms of mpv,
 * FFmpeg and libcurl errors. Adding a word here makes it visible in the log, so
 * never add a provider, a brand or a word that is also a person's name. Ordinary
 * words are listed, so a stray fragment of a title could still show.
 */
const WORDS = `
a an and are as at be been by for from has in is it its of on or that the this to was were with
abort aborted access after again all allowed already another attempt attempting available
back bad because before begin broken buffer buffering buffers busy byte bytes
cache cached cancel cancelled cannot can't certificate chunk chunked close closed closing code codec
connect connected connecting connection connections content continuing corrupt corrupted could couldn't
count create created creating creation current cycle
data decode decoded decoder decoding delay demux demuxer demuxing denied detected device did dimensions
discarding discontinuity disabled done drop dropped dropping duplicate duration during
empty enabled end ends eof error errors escape event exceeded exhausted exit expected expired
fail failed failing failure fallback falling fatal file file-loaded filter find first flush
forbidden format found frame frames
gateway get got gone
handle handshake hardware header headers host hostname http https
ignoring immediately incomplete increase init initialization initialize initialized initializing input
internal interrupted invalid
kind
large last late length less level library limit line lines load loaded loading long lost low
many maximum media method might minimum mismatch missing mode more moved
need needed network new next no non non-existing none not nothing now number
off ok on only open opened opening operation option options out output overflow overread
packet packets parameter parse parsing partial past pause paused payment peer permanently permitted
picture pipe pixel playback playing playlist port position possible prematurely probably probe probing
process processing protocol
range rate reached read reading reason receive received receiving reconnect reconnecting redirect
redirected redirects reference referenced refused reinit reload reloading remaining removed render
renderer request requested required reset resolution resolve response restart restarting resume
retries retry retrying return returned
seconds seek seekable seeking segment segments send sending sent server service set setting should
shutdown size skip skipping slow software some start started starting state status still stop stopped
stopping stream streams stuck subtitle success supported surface swapchain sync synchronization
temporarily texture than then thread time timed timeout timestamp timestamps tls ssl too track
transfer transport truncated try trying type
unable unauthorized unavailable underrun unexpected unknown unsupported until use used using
value verification verify version video audio
wait waiting warning was when while without would write writing wrong
yes true false open-failed load-failed libmpv-open-failed libmpv-load-failed end-file
curl libcurl ffmpeg lavf lavc mpv hls dash
http/1.0 http/1.1 http/2 http/3 quic protocol_error stream_error refused_stream internal_error goaway rst_stream
d3d11 d3d11va d3d11va-copy dxva2 dxva2-copy nvdec cuda vulkan opengl direct3d gpu gpu-next wasapi hwdec vo ao
h264 h265 hevc vp8 vp9 av1 mpeg1video mpeg2video mpeg4 vc1 aac aac_latm ac3 eac3 mp2 mp3 opus vorbis dts truehd flac pcm
mpegts matroska mkv mov mp4 m4a webm flv avi ts m3u8 pps sps nal nalu idr sei rps poc
http_error server_returned
`;

export const DIAGNOSTIC_WORDS: ReadonlySet<string> = new Set(WORDS.split(/\s+/).filter(Boolean));
