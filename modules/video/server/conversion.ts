import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db, getPool } from '../../../platform/db';
import { mediaRoot, putFile } from '../../storage';
import { videos } from '../db/schema';
import { uploadPath, clearUpload } from './uploads';

const inputOptions = [
  '-protocol_whitelist',
  'file',
  '-format_whitelist',
  'mov,matroska,webm',
  '-max_alloc',
  '268435456',
];
async function encode(args: string[], report: (seconds: number) => Promise<void>) {
  const proc = spawn(
    'ffmpeg',
    [
      '-nostdin',
      '-hide_banner',
      '-loglevel',
      'error',
      '-progress',
      'pipe:1',
      '-filter_threads',
      '1',
      ...args,
    ],
    { stdio: ['ignore', 'pipe', 'ignore'], timeout: 3 * 3600000, killSignal: 'SIGKILL' },
  );
  const exited = new Promise<void>((resolve, reject) => {
    proc.once('error', reject);
    proc.once('close', (code) =>
      code === 0 ? resolve() : reject(Error('Video conversion failed')),
    );
  });
  try {
    await Promise.all([
      exited,
      (async () => {
        for await (const line of createInterface({ input: proc.stdout })) {
          if (line.startsWith('out_time_us=')) await report(Number(line.slice(12)) / 1e6);
        }
      })(),
    ]);
  } finally {
    proc.kill('SIGKILL');
  }
}
export async function convert(id: string) {
  const lock = await getPool().connect();
  const folder = path.join(mediaRoot(), 'conversion', id);
  try {
    // One conversion across workers. PostgreSQL releases the session lock on process loss.
    await lock.query('SELECT pg_advisory_lock(140014)');
    const [asset] = await db().select().from(videos).where(eq(videos.id, id));
    if (!asset || asset.status === 'ready') {
      await clearUpload(id);
      return;
    }
    if (asset.provider !== 'local' || asset.offset !== asset.size) throw Error('Upload incomplete');
    await rm(folder, { recursive: true, force: true });
    await mkdir(folder, { recursive: true });
    await db().update(videos).set({ status: 'converting', progress: 0 }).where(eq(videos.id, id));
    const source = uploadPath(id);
    const { stdout } = await promisify(execFile)(
      'ffprobe',
      [
        '-v',
        'error',
        ...inputOptions,
        '-show_entries',
        'format=duration:stream=codec_type,width,height',
        '-of',
        'json',
        source,
      ],
      { timeout: 30000 },
    );
    const info = JSON.parse(stdout);
    const video = info.streams?.find((s: { codec_type: string }) => s.codec_type === 'video');
    const duration = Number(info.format.duration);
    if (!video || !(duration > 0 && duration <= 10800) || video.width * video.height > 3840 * 2160)
      throw Error('Unsupported video');
    const heights = [
      ...new Set(
        [Math.min(360, video.height), Math.min(720, video.height)].map((h) =>
          Math.max(2, Math.floor(h / 2) * 2),
        ),
      ),
    ];
    const playlist = ['#EXTM3U', '#EXT-X-VERSION:3'];
    let last = 0;
    for (const [i, height] of heights.entries()) {
      const width = Math.max(2, Math.round((video.width * height) / video.height / 2) * 2);
      const bitrate = height <= 360 ? 600 : 1800;
      await encode(
        [
          ...inputOptions,
          '-threads',
          '2',
          '-i',
          source,
          '-map',
          '0:v:0',
          '-map',
          '0:a:0?',
          '-vf',
          `scale=${width}:${height},setsar=1`,
          '-c:v',
          'libx264',
          '-threads',
          '2',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          '-b:v',
          bitrate + 'k',
          '-maxrate',
          bitrate + 'k',
          '-bufsize',
          bitrate * 2 + 'k',
          '-force_key_frames',
          'expr:gte(t,n_forced*4)',
          '-sc_threshold',
          '0',
          '-c:a',
          'aac',
          '-b:a',
          '96k',
          '-ac',
          '2',
          '-f',
          'hls',
          '-hls_time',
          '4',
          '-hls_playlist_type',
          'vod',
          '-hls_segment_filename',
          path.join(folder, 'v' + i + '-%05d.ts'),
          path.join(folder, 'v' + i + '.m3u8'),
        ],
        async (seconds) => {
          const progress = Math.min(
            95,
            Math.floor(((i + seconds / duration) * 95) / heights.length),
          );
          if (progress >= last + 2) {
            last = progress;
            await db().update(videos).set({ progress }).where(eq(videos.id, id));
          }
        },
      );
      playlist.push(
        `#EXT-X-STREAM-INF:BANDWIDTH=${(bitrate + 150) * 1000},RESOLUTION=${width}x${height}`,
        'v' + i + '.m3u8',
      );
    }
    await encode(
      [
        ...inputOptions,
        '-threads',
        '2',
        '-i',
        source,
        '-frames:v',
        '1',
        '-vf',
        'scale=-2:240',
        '-threads',
        '1',
        path.join(folder, 'poster.jpg'),
      ],
      async () => {},
    );
    await writeFile(path.join(folder, 'master.m3u8'), playlist.join('\n') + '\n');
    await db().transaction(async (tx) => {
      const [existing] = await tx.select().from(videos).where(eq(videos.id, id)).for('update');
      if (!existing) return;
      for (const name of await readdir(folder))
        await putFile(tx, 'video/' + id + '/' + name, path.join(folder, name));
      await tx.update(videos).set({ status: 'ready', progress: 100 }).where(eq(videos.id, id));
    });
    await clearUpload(id);
  } catch (error) {
    await db().update(videos).set({ status: 'failed' }).where(eq(videos.id, id));
    throw error;
  } finally {
    try {
      await rm(folder, { recursive: true, force: true });
    } finally {
      try {
        await lock.query('SELECT pg_advisory_unlock(140014)');
      } finally {
        lock.release(true);
      }
    }
  }
}
