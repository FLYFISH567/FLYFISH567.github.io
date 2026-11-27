const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const readYaml = file => yaml.load(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
const { music } = readYaml('_config.flyfish.yml');
const playlist = music.playlists.find(item => item.server === 'bilibili' && item.id === 'vip-bilibili');
const folder = new URL(playlist.source_url);
const folderId = folder.pathname.match(/^\/list\/ml(\d+)\/?$/)?.[1];
if (folder.origin !== 'https://www.bilibili.com' || !folderId) throw new Error('Expected a public Bilibili favorites URL');

const file = path.join(__dirname, '..', 'source', playlist.playlist_url);
const fallback = JSON.parse(fs.readFileSync(file, 'utf8'));
const isBvid = value => typeof value === 'string' && /^BV[0-9A-Za-z]{10}$/.test(value);
const curated = new Map(fallback.map(track => [track.bvid, track]));

async function readJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  return response.json();
}

async function readFavorites() {
  const tracks = new Map();
  for (let page = 1; page <= 50; page++) {
    const url = new URL('https://api.bilibili.com/x/v3/fav/resource/list');
    url.search = new URLSearchParams({ media_id: folderId, pn: page, ps: 20, order: 'mtime' });
    const { code, data, message } = await readJson(url);
    const entries = data?.medias ?? (data?.info?.media_count === 0 ? [] : null);
    if (code !== 0 || String(data?.info?.id) !== folderId || !Array.isArray(entries) || typeof data.has_more !== 'boolean') {
      throw new Error(`Unexpected Bilibili response on page ${page}: ${code} ${message || ''}`);
    }
    for (const item of entries) {
      if (item.type !== 2 || (item.attr & 1) || !isBvid(item.bvid) || !item.title?.trim()) continue;
      tracks.set(item.bvid, curated.get(item.bvid) || {
        name: item.title.trim(),
        artist: item.upper?.name || '',
        bvid: item.bvid,
      });
    }
    if (!data.has_more) return [...tracks.values()];
  }
  throw new Error('Bilibili favorites exceeded 50 pages');
}

async function main() {
  let tracks;
  try {
    tracks = await readFavorites();
  } catch (error) {
    if (!process.argv.includes('--published-fallback')) throw error;
    console.warn(`Bilibili sync failed: ${error.message}`);
    const publishedUrl = new URL(playlist.playlist_url, readYaml('_config.yml').url);
    const published = await readJson(publishedUrl);
    if (!Array.isArray(published) || !published.every(track => isBvid(track?.bvid) && typeof track.name === 'string')) {
      throw new Error('Published fallback is not a Bilibili track list');
    }
    tracks = published;
    console.warn('Keeping the last published Bilibili playlist');
  }
  fs.writeFileSync(file, JSON.stringify(tracks, null, 2) + '\n');
  console.log(`Bilibili playlist: ${tracks.length} tracks`);
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
