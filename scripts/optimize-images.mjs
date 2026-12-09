import sharp from 'sharp';
import { readFile, readdir, mkdir, writeFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
export async function optimizeImages() {
  const sources = new Set();
  const site = await readFile(path.join(root, 'src/data/site.ts'), 'utf8');
  const hero = site.match(/heroImage:\s*['"]([^'"]+)['"]/);
  if (hero) sources.add(hero[1]);
  for (const file of await readdir(path.join(root, 'src/content/services'))) {
    if (!file.endsWith('.md')) continue;
    const content = await readFile(path.join(root, 'src/content/services', file), 'utf8');
    const match = content.match(/^image:\s*['"]?([^'"\r\n]+?)['"]?\s*$/m);
    if (match) sources.add(match[1].trim());
  }
  const out = path.join(root, 'public/optimized');
  await mkdir(out, { recursive: true });
  const manifest = {};
  for (const src of sources) {
    if (!src.startsWith('/') || src.startsWith('//')) continue;
    const input = path.resolve(root, 'public', '.' + src);
    if (!input.startsWith(path.join(root, 'public') + path.sep)) throw new Error(`Invalid image path: ${src}`);
    const bytes = await readFile(input);
    const metadata = await sharp(bytes).metadata();
    const rotated = (metadata.orientation ?? 1) >= 5;
    const width = rotated ? metadata.height : metadata.width;
    const height = rotated ? metadata.width : metadata.height;
    // Include the processing version in the key to invalidate cached variants.
    const key = createHash('sha256').update(bytes).update('responsive-v2').digest('hex').slice(0, 16);
    const widths = [...new Set([400, 640, 960, 1440].map(w => Math.min(w, width)))];
    manifest[src] = {};
    for (const [profile, ratio] of Object.entries(src === hero?.[1] ? { hero: width / height } : { hero: 3 / 2, card: 4 / 3 })) {
      const variants = { webp: [], avif: [] };
      for (const format of ['webp', 'avif']) {
        for (const w of widths) {
          const name = `${key}-${profile}-${w}.${format}`;
          const target = path.join(out, name);
          try { await access(target); } catch {
            let quality = format === 'avif' ? 55 : 78;
            let buffer;
            do {
              buffer = await sharp(bytes).rotate().resize({ width: w, height: Math.round(w / ratio), fit: 'cover', position: 'centre', withoutEnlargement: true })
                .toFormat(format, { quality }).toBuffer();
              if (buffer.length <= 200000 || quality <= 30) break;
              quality -= 5;
            } while (true);
            await writeFile(target, buffer);
          }
          variants[format].push({ src: `/optimized/${name}`, width: w });
        }
      }
      manifest[src][profile] = { width: widths.at(-1), height: Math.round(widths.at(-1) / ratio), ...variants };
    }
  }
  await writeFile(path.join(root, 'src/data/optimized-images.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log(`[images] Prepared responsive variants for ${sources.size} images`);
}
