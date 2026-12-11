import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const exec = promisify(execFile);
const root = fileURLToPath(new URL('../../_site/', import.meta.url));
const budget = 940_000_000;
const target = 800_000_000;
const cache = process.env.PAGES_MEDIA_CACHE;
const minCandidate = 500_000;
const formats = new Set(['.mp4', '.mp3']);
const stickers = new Set(['worksheet-stickers', 'rewards', 'eggdog-rings']);

async function listFiles(dir) {
  const files = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(file));
    else if (entry.isFile()) files.push({ file, size: (await fs.stat(file)).size });
  }
  return files;
}

async function probe(file) {
  const { stdout } = await exec('ffprobe', [
    '-v', 'error', '-show_entries',
    'format=duration:stream=codec_type,channels,height,width', '-of', 'json', file,
  ]);
  return JSON.parse(stdout);
}

async function shrink({ file, size }) {
  const ext = path.extname(file).toLowerCase();
  const original = await probe(file);
  const audio = original.streams.filter(stream => stream.codec_type === 'audio');
  if (ext === '.mp3' && audio.length !== 1) return 0;
  const output = file + '.pages-temp' + ext;
  try {
    const options = ext === '.mp3'
      ? ['-c:a', 'libmp3lame', '-b:a', audio[0].channels === 1 ? '64k' : '96k']
      : ['-c:v', 'libx264', '-threads:v', '2', '-preset', 'fast', '-crf', '25',
        '-vf', "scale=-2:'min(ih,720)'", '-pix_fmt', 'yuv420p', '-movflags', '+faststart'];
    await exec('ffmpeg', [
      '-nostdin', '-v', 'error', '-y', '-i', file, '-map', '0', '-map_metadata', '0',
      '-c', 'copy', ...options, output,
    ]);
    const result = await fs.stat(output);
    if (result.size >= size * 0.9) return 0;
    const optimized = await probe(output);
    const signature = data => data.streams.map(stream => [stream.codec_type, stream.channels]).sort();
    const durationDelta = Math.abs(Number(original.format.duration) - Number(optimized.format.duration));
    if (JSON.stringify(signature(original)) !== JSON.stringify(signature(optimized)) ||
        !Number.isFinite(durationDelta) || durationDelta > 0.2) {
      throw new Error('Stream layout or duration changed');
    }
    await fs.rename(output, file);
    console.log(`Saved ${size - result.size} bytes: ${path.relative(root, file)}`);
    return size - result.size;
  } catch (error) {
    console.warn(`Keeping original ${path.relative(root, file)}: ${error.message}`);
    return 0;
  } finally {
    await fs.rm(output, { force: true });
  }
}

async function shrinkSticker({ file, size }) {
  const relative = path.relative(root, file);
  const original = await probe(file);
  const image = original.streams[0];
  if (Math.max(image.width, image.height) <= 768) return 0;
  const output = file + '.pages-temp.png';
  const svg = file.replace(/\.png$/i, '.svg');
  const wrapper = await fs.readFile(svg, 'utf8').catch(error => {
    if (error.code === 'ENOENT') return '';
    throw error;
  });
  const imageData = wrapper.match(/data:image\/png;base64,([A-Za-z0-9+/=]+)/g);
  let replaceSvg = false;
  if (imageData?.length === 1) {
    const encoded = imageData[0].slice('data:image/png;base64,'.length);
    replaceSvg = Buffer.from(encoded, 'base64').equals(await fs.readFile(file));
  }
  try {
    await exec('ffmpeg', [
      '-nostdin', '-v', 'error', '-y', '-i', file, '-frames:v', '1',
      '-vf', 'scale=768:768:force_original_aspect_ratio=decrease:flags=lanczos',
      '-pix_fmt', 'rgba', '-threads', '1', '-compression_level', '9', output,
    ]);
    const result = await fs.stat(output);
    if (result.size >= size * 0.9) return 0;
    const optimized = (await probe(output)).streams[0];
    const expectedScale = 768 / Math.max(image.width, image.height);
    if (Math.abs(optimized.width - image.width * expectedScale) > 1 ||
        Math.abs(optimized.height - image.height * expectedScale) > 1) {
      throw new Error('Sticker aspect ratio changed');
    }
    let savings = size - result.size;
    if (replaceSvg) {
      const updated = wrapper.replace(imageData[0], 'data:image/png;base64,' + (await fs.readFile(output)).toString('base64'));
      await fs.writeFile(svg, updated, 'utf8');
      savings += Buffer.byteLength(wrapper) - Buffer.byteLength(updated);
    }
    await fs.rename(output, file);
    console.log('Saved ' + savings + ' bytes: ' + relative + (replaceSvg ? ' and matching SVG' : ''));
    return savings;
  } finally {
    await fs.rm(output, { force: true });
  }
}

async function shrinkBackground({ file, size }) {
  const original = (await probe(file)).streams[0];
  if (!original?.width || !original.height) return 0;
  const output = file + '.pages-temp.jpg';
  try {
    await exec('ffmpeg', [
      '-nostdin', '-v', 'error', '-y', '-i', file, '-frames:v', '1',
      '-vf', "scale=w='min(iw,1920)':h='min(ih,1920)':force_original_aspect_ratio=decrease:flags=lanczos",
      '-q:v', '3', '-threads', '1', '-update', '1', output,
    ]);
    const result = await fs.stat(output);
    if (result.size >= size * 0.9) return 0;
    const image = (await probe(output)).streams[0];
    if (Math.abs(image.width / image.height - original.width / original.height) > 0.01) return 0;
    await fs.rename(output, file);
    console.log(`Saved ${size - result.size} bytes: ${path.relative(root, file)}`);
    return size - result.size;
  } catch (error) {
    console.warn(`Keeping original ${path.relative(root, file)}: ${error.message}`);
    return 0;
  } finally {
    await fs.rm(output, { force: true });
  }
}

async function optimizeCached(entry, optimize) {
  if (!cache) return optimize(entry);
  const { file, size } = entry;
  const ext = path.extname(file).toLowerCase();
  const svg = ext === '.png' ? file.replace(/\.png$/i, '.svg') : null;
  const wrapper = svg && await fs.readFile(svg).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  const digest = createHash('sha256').update(cacheVersion).update(ext);
  const fileDigest = createHash('sha256');
  for await (const chunk of (await fs.open(file)).createReadStream()) fileDigest.update(chunk);
  digest.update(fileDigest.digest());
  if (wrapper) digest.update(wrapper);
  const key = path.join(cache, digest.digest('hex'));
  const cached = await fs.readdir(key).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  if (cached) {
    const optimized = path.join(key, 'media');
    let savings = size - (await fs.stat(optimized)).size;
    await fs.copyFile(optimized, file);
    if (wrapper && cached.includes('wrapper.svg')) {
      const updated = await fs.readFile(path.join(key, 'wrapper.svg'));
      await fs.writeFile(svg, updated);
      savings += wrapper.length - updated.length;
    }
    cacheHits++;
    return savings;
  }
  const savings = await optimize(entry);
  if (savings > 0) {
    const temporary = await fs.mkdtemp(path.join(cache, '.tmp-'));
    try {
      await fs.copyFile(file, path.join(temporary, 'media'));
      if (wrapper) {
        const updated = await fs.readFile(svg);
        if (!wrapper.equals(updated)) await fs.writeFile(path.join(temporary, 'wrapper.svg'), updated);
      }
      await fs.rename(temporary, key).catch(async error => {
        if (!['EEXIST', 'ENOTEMPTY', 'EPERM'].includes(error.code)) throw error;
        // Two published paths can refer to the same media and SVG contents.
        await fs.access(path.join(key, 'media')).catch(() => { throw error; });
      });
    } finally {
      await fs.rm(temporary, { recursive: true, force: true });
    }
  }
  return savings;
}

let cacheHits = 0;
const cacheVersion = cache && createHash('sha256')
  .update(await fs.readFile(fileURLToPath(import.meta.url)))
  .update((await exec('ffmpeg', ['-version'])).stdout)
  .digest();
if (cache) await fs.mkdir(cache, { recursive: true });

const files = await listFiles(root);
const before = files.reduce((total, entry) => total + entry.size, 0);
let remaining = before;
const artwork = files.filter(({ file, size }) => {
  const [assets, brand, folder] = path.relative(root, file).split(path.sep);
  return size >= 400_000 && assets === 'assets' && brand === 'brand' &&
    stickers.has(folder) && path.extname(file).toLowerCase() === '.png';
}).sort((a, b) => b.size - a.size);
const media = files.filter(({ file, size }) => size >= minCandidate && formats.has(path.extname(file).toLowerCase()))
  .sort((a, b) => b.size - a.size);
const backgrounds = files.filter(({ file, size }) =>
  size >= 300_000 && /^(bg(?:-photo)?|background)\.jpe?g$/i.test(path.basename(file))
).sort((a, b) => b.size - a.size);
for (const [candidates, optimize] of [[backgrounds, shrinkBackground], [artwork, shrinkSticker], [media, shrink]]) {
  for (let index = 0; index < candidates.length && remaining > target; index += 4) {
    const savings = await Promise.all(candidates.slice(index, index + 4).map(entry => optimizeCached(entry, optimize)));
    remaining -= savings.reduce((total, bytes) => total + bytes, 0);
  }
}
const final = await listFiles(root);
const finalSize = final.reduce((total, entry) => total + entry.size, 0);
const beforePaths = files.map(entry => entry.file).sort();
const afterPaths = final.map(entry => entry.file).sort();
if (JSON.stringify(beforePaths) !== JSON.stringify(afterPaths)) {
  throw new Error('Media optimization changed the published file paths');
}
console.log('GitHub Pages size: ' + before + ' → ' + finalSize + ' bytes (' + final.length + ' files, budget ' + budget + ')');
console.log('Optimized media restored from cache: ' + cacheHits);
if (finalSize > budget) throw new Error('GitHub Pages build exceeds its size budget');
