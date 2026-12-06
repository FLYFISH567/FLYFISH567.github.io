const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');

const readYaml = file => yaml.load(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'));
const { music } = readYaml('_config.flyfish.yml');
const isBvid = value => typeof value === 'string' && /^BV[0-9A-Za-z]{10}$/.test(value);
const isTrackList = value => Array.isArray(value) && value.every(track => isBvid(track?.bvid) && typeof track.name === 'string');

async function readJson(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
  return response.json();
}

async function readFavorites(folderId) {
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
      tracks.set(item.bvid, {
        name: item.title.trim(),
        artist: item.upper?.name || '',
        bvid: item.bvid,
      });
    }
    if (!data.has_more) return [...tracks.values()];
  }
  throw new Error('Bilibili favorites exceeded 50 pages');
}

async function syncPlaylist(playlist) {
  const folder = new URL(playlist.source_url);
  const folderId = folder.pathname.match(/^\/list\/ml(\d+)\/?$/)?.[1];
  if (folder.origin !== 'https://www.bilibili.com' || !folderId) throw new Error('Expected a public Bilibili favorites URL');

  const file = path.join(__dirname, '..', 'source', playlist.playlist_url);
  const snapshot = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (!isTrackList(snapshot)) throw new Error(`Invalid Bilibili snapshot: ${playlist.playlist_url}`);
  let tracks;
  try {
    tracks = await readFavorites(folderId);
  } catch (error) {
    if (!process.argv.includes('--published-fallback')) throw error;
    console.warn(`${playlist.name} sync failed: ${error.message}`);
    const publishedUrl = new URL(playlist.playlist_url, readYaml('_config.yml').url);
    try {
      tracks = await readJson(publishedUrl);
      if (!isTrackList(tracks)) throw new Error('Published fallback is not a Bilibili track list');
      console.warn(`Using the last published playlist for ${playlist.name}`);
    } catch (fallbackError) {
      console.warn(`Keeping the repository playlist for ${playlist.name}: ${fallbackError.message}`);
      return;
    }
  }
  const available = new Map(tracks.map(track => [track.bvid, track]));
  const ordered = [...snapshot.filter(track => available.delete(track.bvid)), ...available.values()];
  fs.writeFileSync(file, JSON.stringify(ordered, null, 2) + '\n');
  console.log(`${playlist.name}: ${ordered.length} tracks`);
}

async function main() {
  for (const playlist of music.playlists.filter(item => item.server === 'bilibili')) {
    await syncPlaylist(playlist);
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
