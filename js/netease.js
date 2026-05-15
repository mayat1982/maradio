/**
 * 网易云音乐 API 对接模块
 * 对接本地 NeteaseCloudMusicApi (port 3001)
 */
(function() {
  'use strict';

  // API endpoint: default = same host:3001, override via ?api= URL param
  const urlParams = new URLSearchParams(window.location.search);
  const API_BASE = urlParams.get('api') || `http://${window.location.hostname}:3001`;

  // ─── DOM refs (created dynamically) ────────────────────
  let container = null;
  let initialized = false;

  // ─── API calls ──────────────────────────────────────────
  async function search(keywords, limit = 20) {
    const params = new URLSearchParams({ keywords, limit, type: 1000 });
    const res = await fetch(`${API_BASE}/search?${params}`, { method: 'POST' });
    const data = await res.json();
    return data.result?.playlists || [];
  }

  async function getPlaylistDetail(id) {
    const res = await fetch(`${API_BASE}/playlist/detail?id=${id}`);
    const data = await res.json();
    return data.playlist || null;
  }

  async function getSongUrl(id) {
    const res = await fetch(`${API_BASE}/song/url?id=${id}`);
    const data = await res.json();
    return data.data || [];
  }

  async function getSongDetail(id) {
    const res = await fetch(`${API_BASE}/song/detail?ids=${id}`);
    const data = await res.json();
    return data.songs || [];
  }

  // ─── Convert to internal format ────────────────────────
  function toInternalSongs(tracks, urls) {
    const urlMap = {};
    for (const u of urls) {
      if (u.url) urlMap[u.id] = u.url;
    }
    return tracks
      .filter(t => urlMap[t.id])
      .map(t => ({
        id: `netease_${t.id}`,
        title: t.name,
        artist: (t.ar || t.artists || []).map(a => a.name || a).join(' / '),
        file: urlMap[t.id],
        cover: t.al?.picUrl || t.album?.picUrl || t.album?.blurPicUrl || 'assets/images/placeholder.svg',
        duration: Math.round((t.dt || t.duration || 0) / 1000),
        netease: true,
        tags: { moods: [], weather: [], time: [], energy: 0.5, tempo: 'medium' },
      }));
  }

  // ─── Load playlist into radio ──────────────────────────
  async function loadNeteasePlaylist(playlistId) {
    if (!window.__radioLoadExternal) {
      console.error('电台播放器未就绪');
      return;
    }

    try {
      const detail = await getPlaylistDetail(playlistId);
      if (!detail) throw new Error('歌单不存在');

      const allTrackIds = (detail.trackIds || []).map(t => t.id);
      // Request all trackIds (cap at 200 to avoid oversized requests)
      const trackIds = allTrackIds.slice(0, 200);
      if (!trackIds.length) throw new Error('歌单为空');

      const [urls, songs] = await Promise.all([
        getSongUrl(trackIds.join(',')),
        getSongDetail(trackIds.join(',')),
      ]);

      const internal = toInternalSongs(songs, urls);
      if (!internal.length) throw new Error('没有可播放的歌曲（可能全部受版权保护）');

      // 注入到播放器
      const loaded = internal.length;
      const total = allTrackIds.length;
      window.__radioLoadExternal(internal, `网易云 · ${detail.name}（已加载 ${loaded}/${total} 首）`);

    } catch (err) {
      console.error('加载网易云歌单失败:', err);
      alert(`加载失败: ${err.message}`);
    }
  }

  // ─── UI ────────────────────────────────────────────────
  function createUI() {
    container = document.createElement('div');
    container.className = 'netease-panel';
    container.innerHTML = `
      <div class="netease-header">
        <h3>🎵 网易云歌单</h3>
      </div>
      <div class="netease-search">
        <input type="text" class="netease-input" id="neteaseSearch" placeholder="搜索歌单..." />
        <button class="netease-btn" id="neteaseSearchBtn">搜索</button>
      </div>
      <div class="netease-results" id="neteaseResults">
        <div class="netease-placeholder">搜索热门歌单，点击加载</div>
      </div>
    `;

    // Find a good insertion point — after playlist header, before the scroll
    const playlistSection = document.querySelector('.playlist-section');
    if (playlistSection) {
      playlistSection.appendChild(container);
    } else {
      document.querySelector('.main-layout')?.appendChild(container);
    }

    // Bind events
    const input = container.querySelector('#neteaseSearch');
    const btn = container.querySelector('#neteaseSearchBtn');
    const results = container.querySelector('#neteaseResults');

    async function doSearch() {
      const q = input.value.trim();
      if (!q) return;
      results.innerHTML = '<div class="netease-placeholder">搜索中...</div>';
      try {
        const playlists = await search(q);
        if (!playlists.length) {
          results.innerHTML = '<div class="netease-placeholder">未找到歌单</div>';
          return;
        }
        results.innerHTML = '';
        playlists.forEach(pl => {
          const item = document.createElement('div');
          item.className = 'netease-result';
          item.innerHTML = `
            <img class="netease-result-cover" src="${pl.coverImgUrl || pl.picUrl || 'assets/images/placeholder.svg'}" alt="" loading="lazy"
                 onerror="this.src='assets/images/placeholder.svg'">
            <div class="netease-result-info">
              <div class="netease-result-name">${pl.name}</div>
              <div class="netease-result-meta">${pl.trackCount} 首 · by ${pl.creator?.nickname || '未知'}</div>
            </div>
          `;
          item.addEventListener('click', () => {
            results.innerHTML = '<div class="netease-placeholder">加载歌单中...</div>';
            loadNeteasePlaylist(pl.id);
          });
          results.appendChild(item);
        });
      } catch (err) {
        results.innerHTML = '<div class="netease-placeholder">搜索失败，请检查 API 是否运行</div>';
        console.error(err);
      }
    }

    btn.addEventListener('click', doSearch);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') doSearch(); });
  }

  // ─── Init ───────────────────────────────────────────────
  function init() {
    if (initialized) return;
    initialized = true;

    // Wait for DOM
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', createUI);
    } else {
      // Small delay to ensure player.js has loaded
      setTimeout(createUI, 500);
    }

    // Check API health
    fetch(`${API_BASE}/search?keywords=test&limit=1`, { method: 'POST' })
      .then(r => { if (!r.ok) throw new Error(); })
      .then(() => console.log('🎵 网易云API 已连接'))
      .catch(() => console.warn('🎵 网易云API 未运行 (需要启动 NeteaseCloudMusicApi)'));

    // 暴露情绪搜索接口给 player.js
    window.__neteaseLoadByMood = async function(mood) {
      const keywords = {
        happy:     ['开心歌单', '快乐歌曲', '轻快', '阳光歌单'],
        calm:      ['安静歌单', '治愈', '放松', '纯音乐'],
        sad:       ['伤感歌单', '难过的歌', '催泪', '失恋'],
        energetic: ['燃歌单', '励志歌曲', '嗨歌', '摇滚'],
        nostalgic: ['怀旧歌单', '经典老歌', '回忆', '80后'],
      };
      const queries = keywords[mood] || ['推荐歌单'];
      // Shuffle keyword order so same mood != same result every time
      const shuffled = [...queries].sort(() => Math.random() - 0.5);
      for (const q of shuffled) {
        try {
          const playlists = await search(q, 10);
          if (!playlists.length) continue;
          // Shuffle results too
          const shuffledPl = [...playlists].sort(() => Math.random() - 0.5);
          for (const pl of shuffledPl) {
            try {
              await loadNeteasePlaylist(pl.id);
              return pl.name;
            } catch (e) {
              continue;
            }
          }
        } catch (e) {
          continue;
        }
      }
      throw new Error('没有找到匹配情绪的网易云歌单');
    };

    // 天气/时段自动搜索接口
    const WX_KEYWORDS = {
      clear:  ['阳光歌单', '好天气', '户外'],
      cloudy: ['多云', '天气歌单'],
      rainy:  ['雨天歌单', '下雨天听的歌', '安静'],
      snowy:  ['雪天歌单', '冬日'],
      foggy:  ['安静歌单', '纯音乐'],
      stormy: ['室内歌单', '燃歌单'],
    };
    const TIME_KEYWORDS = {
      morning: ['早安歌单', '清晨', '元气满满'],
      day:     ['午后歌单', '下午茶'],
      evening: ['傍晚歌单', '黄昏', '日落'],
      night:   ['深夜歌单', '晚安', '夜听'],
    };

    window.__neteaseAutoLoad = async function(weather, timeTag) {
      const queries = [];
      const wxKw = WX_KEYWORDS[weather] || [];
      const timeKw = TIME_KEYWORDS[timeTag] || [];
      // Weather-first, then interleave with time
      for (let i = 0; i < Math.max(wxKw.length, timeKw.length); i++) {
        if (i < wxKw.length) queries.push(wxKw[i]);
        if (i < timeKw.length) queries.push(timeKw[i]);
      }
      if (!queries.length) queries.push('推荐歌单');
      const shuffled = [...queries].sort(() => Math.random() - 0.5);
      for (const q of shuffled) {
        try {
          const playlists = await search(q, 8);
          if (!playlists.length) continue;
          const shuffledPl = [...playlists].sort(() => Math.random() - 0.5);
          for (const pl of shuffledPl) {
            try {
              await loadNeteasePlaylist(pl.id);
              return pl.name;
            } catch (e) {
              continue;
            }
          }
        } catch (e) {
          continue;
        }
      }
      throw new Error('没有找到匹配的网易云歌单');
    };
  }

  init();
})();
