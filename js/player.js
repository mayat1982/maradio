/**
 * 马爸爸的电台 — Radio Player Engine
 * 小虾 编写 — 纯前端无依赖
 */
(function() {
  'use strict';

  // ─── State ──────────────────────────────────────────────
  const state = {
    playlist: [],
    queue: [],           // ordered list of song indices (respects shuffle)
    queueIndex: 0,       // index into queue[]
    currentIndex: -1,    // index into playlist[]
    isPlaying: false,
    isDJMode: true,
    mood: 'auto',
    repeat: 'all',       // 'off' | 'one' | 'all'
    shuffle: false,
    volume: 0.7,
    isMuted: false,
    prevVolume: 0.7,
    weather: null,
    theme: {
      huePrimary: 256,
      hueSecondary: 330,
      blurAmount: 71,
      brightness: 100,
    },
  };

  // ─── DOM refs ───────────────────────────────────────────
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => document.querySelectorAll(sel);

  const audio = $('#audioPlayer');
  const djAudio = new Audio();  // secondary player for DJ voiceovers
  const playBtn = $('#playBtn');
  const prevBtn = $('#prevBtn');
  const nextBtn = $('#nextBtn');
  const shuffleBtn = $('#shuffleBtn');
  const repeatBtn = $('#repeatBtn');
  const muteBtn = $('#muteBtn');
  const progressBar = $('#progressBar');
  const progressFill = $('#progressFill');
  const progressThumb = $('#progressThumb');
  const volumeSlider = $('#volumeSlider');
  const volumeFill = $('#volumeFill');
  const volumeThumb = $('#volumeThumb');
  const timeCurrent = $('#timeCurrent');
  const timeTotal = $('#timeTotal');
  const trackTitle = $('#trackTitle');
  const trackArtist = $('#trackArtist');
  const trackTags = $('#trackTags');
  const albumArt = $('#albumArt');
  const albumGlow = $('#albumGlow');
  const playingIndicator = $('#playingIndicator');
  const playlistEl = $('#playlist');
  const playlistCount = $('#playlistCount');
  const djText = $('#djText');
  const clock = $('#clock');
  const weatherWidget = $('#weatherWidget');
  const weatherIcon = $('#weatherIcon');
  const weatherTemp = $('#weatherTemp');
  const weatherDesc = $('#weatherDesc');
  const themeToggle = $('#themeToggle');
  const themePanel = $('#themePanel');
  const themeClose = $('#themeClose');

  // Theme sliders
  const huePrimarySlider = $('#huePrimary');
  const hueSecondarySlider = $('#hueSecondary');
  const blurSlider = $('#blurAmount');
  const brightnessSlider = $('#brightness');
  const huePrimaryVal = $('#huePrimaryVal');
  const hueSecondaryVal = $('#hueSecondaryVal');
  const blurVal = $('#blurAmountVal');
  const brightnessVal = $('#brightnessVal');

  // Mood buttons
  const moodBtns = $$('.mood-btn');

  // ─── Utility ────────────────────────────────────────────
  function fmt(s) {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, '0')}`;
  }

  // URL-encode Chinese characters in file paths (for <audio> src)
  function encodePath(path) {
    // Don't mangle full URLs (netease CDN, etc.)
    if (path.includes('://')) return path;
    return path.split('/').map(seg => encodeURIComponent(seg)).join('/');
  }

  // ─── DJ Interstitials ────────────────────────────────────
  const DJ_FILES = {
    welcome:      'assets/dj/welcome.mp3',
    transition_01: 'assets/dj/transition_01.mp3',
    transition_02: 'assets/dj/transition_02.mp3',
    mood_night:   'assets/dj/mood_night.mp3',
    mood_morning: 'assets/dj/mood_morning.mp3',
    mood_rainy:   'assets/dj/mood_rainy.mp3',
    intro_morning:'assets/dj/intro_morning.mp3',
    outro_night:  'assets/dj/outro_night.mp3',
  };

  // ─── DJ phrase pools ──────────────────────────────────────
  const DJ_LINES = {
    welcome: [
      '欢迎来到马爸爸的电台，让音乐陪你度过好时光',
      '马爸爸的电台开始广播了，调好音量慢慢听',
      '这里是马爸爸的电台，好音乐不睡觉',
      '欢迎收听马爸爸的电台，今晚有好歌陪你',
    ],
    transition: [
      '接下来送上 — {song}',
      '听完了这首，再来一首 — {song}',
      '别走开，马上带来 — {song}',
      '让我们一起听 — {song}',
      '换换口味，来听 — {song}',
      '下一首准备好了 — {song}',
    ],
    morning: [
      '早安，新的一天开始了，用音乐唤醒自己',
      '清晨的阳光配好音乐，今天也是元气满满的一天',
      '早上好，让这首歌陪你开启新的一天',
      '晨光正好，音乐正妙',
    ],
    night: [
      '夜深了，让音乐伴你入眠',
      '夜深人静，正好听歌',
      '这个点了还在听歌，是有心事还是睡不着？',
      '深夜电台，送给还没睡的你',
      '午夜时分，音乐是最好的陪伴',
    ],
    mood_phrases: {
      happy:     ['心情好的时候就要听开心的歌', '今天心情不错，来点轻快的', '好心情配好音乐，完美'],
      calm:      ['来点安静的音乐放松一下', '放慢节奏，享受此刻宁静', '平静的时光，让音乐流淌'],
      sad:       ['有时候需要一首歌来懂你', '难过的时候，让音乐抱抱你', '哭完就好了，再听一首'],
      energetic: ['燃起来！把音量推上去', '能量满格，燥起来', '这才是我们要的感觉，火力全开'],
      nostalgic: ['那些回不去的时光，都在歌里', '有些歌听着听着就回忆起来了', '怀念过去，但更要向前看'],
    },
    end: [
      '播放完毕，下次再听',
      '今天的歌单就到这里了',
      '没听够？换个歌单继续',
    ],
  };

  function pickRandom(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function pickDJLine(category, song) {
    const lines = DJ_LINES[category];
    if (!lines) return '';
    if (Array.isArray(lines)) {
      return pickRandom(lines).replace('{song}', song || '');
    }
    return '';
  }

  let djWelcomePlayed = false;
  let pendingNextSong = null;  // { queuePos } after DJ finishes

  function pickDJTransition() {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 9) return DJ_FILES.intro_morning;
    if (hour >= 22 || hour < 5) return DJ_FILES.mood_night + ' ' + DJ_FILES.transition_01;
    return [DJ_FILES.transition_01, DJ_FILES.transition_02][Math.floor(Math.random() * 2)];
  }

  function playDJWelcome() {
    if (djWelcomePlayed) return false;
    djWelcomePlayed = true;
    djText.textContent = '🎙️ DJ: ' + pickDJLine('welcome');
    djAudio.src = encodePath(DJ_FILES.welcome);
    djAudio.volume = state.volume * 0.9;
    djAudio.play().catch(() => {});
    return true;
  }

  function playDJClipBetween(prevSongTitle, nextSongTitle) {
    const hour = new Date().getHours();
    let clip;
    let line;

    // Pick clip AND line by time of day / mood
    if (hour >= 22 || hour < 5) {
      clip = DJ_FILES.outro_night;
      line = pickDJLine('night');
    } else if (hour >= 5 && hour < 9) {
      clip = DJ_FILES.mood_morning;
      line = pickDJLine('morning');
    } else if (state.mood !== 'auto') {
      const moodClips = { sad: DJ_FILES.mood_night, nostalgic: DJ_FILES.mood_night, happy: DJ_FILES.transition_02 };
      clip = moodClips[state.mood] || DJ_FILES.transition_01;
      // Mood-specific phrases, fallback to transition
      const moodLines = DJ_LINES.mood_phrases[state.mood];
      line = moodLines ? pickRandom(moodLines) : pickDJLine('transition', nextSongTitle);
    } else {
      clip = [DJ_FILES.transition_01, DJ_FILES.transition_02][Math.floor(Math.random() * 2)];
      line = pickDJLine('transition', nextSongTitle);
    }

    // If we didn't pick a mood/time line, use transition line
    if (!line) line = pickDJLine('transition', nextSongTitle);

    if (typeof clip === 'string' && clip.includes(' ')) {
      // Compound: play files in sequence is complex, just pick first
      clip = clip.split(' ')[0];
    }

    djAudio.src = encodePath(clip);
    djAudio.volume = state.volume * 0.85;
    // If audio clip succeeds, show the rich line; if it fails, show transition line
    return djAudio.play().then(() => {
      djText.textContent = '🎙️ DJ: ' + line;
    }).catch(() => {
      // DJ clip failed -> advance to next song immediately
      djText.textContent = `🎙️ DJ: ${pickDJLine('transition', nextSongTitle)}`;
      if (pendingNextSong !== null) {
        const pos = pendingNextSong;
        pendingNextSong = null;
        pausedByDJ = false;
        const wasPlaying = state.isPlaying;
        loadTrack(pos);
        if (wasPlaying) audio.play().catch(() => {});
      }
    });
  }

  // When DJ audio ends, trigger the pending song
  djAudio.addEventListener('ended', () => {
    if (pendingNextSong !== null) {
      const pos = pendingNextSong;
      pendingNextSong = null;
      // Load the actual song (no DJ in between)
      const wasPlaying = state.isPlaying;
      loadTrack(pos);
      if (wasPlaying) audio.play().catch(() => {});
    }
  });

  // ─── Load playlist ──────────────────────────────────────
  async function loadPlaylist() {
    try {
      const res = await fetch('data/playlist.json');
      state.playlist = await res.json();
      buildQueue();
      renderPlaylist();
      if (state.playlist.length > 0) {
        loadTrack(0);
      }
    } catch (err) {
      console.error('Failed to load playlist:', err);
      djText.textContent = '⚠️ 歌单加载失败';
    }
  }

  // ─── Queue building (mood/weather/time sorting) ─────────
  function buildQueue() {
    let songs = state.playlist.map((s, i) => ({ song: s, index: i }));

    // Composite scoring for smarter playlist ordering
    songs.forEach(item => {
      let score = 0;
      const tags = item.song.tags || {};
      const moods = tags.moods || [];
      const weather = tags.weather || [];
      const times = tags.time || [];
      const energy = tags.energy ?? 0.5;

      // 1. Mood matching (primary factor)
      if (state.mood !== 'auto') {
        if (moods.includes(state.mood)) score += 3;
        // Related moods get a small boost
        const related = { happy: ['energetic', 'calm'], calm: ['sad', 'nostalgic'], sad: ['nostalgic', 'calm'], energetic: ['happy'], nostalgic: ['sad', 'calm'] };
        if ((related[state.mood] || []).some(m => moods.includes(m))) score += 1;
      }

      // 2. Weather matching
      if (state.weather) {
        const wx = state.weather.main.toLowerCase();
        if (weather.includes(wx)) score += 2;
        // Extended: rain works for cloudy too
        if ((wx === 'rainy' && weather.includes('cloudy')) ||
            (wx === 'cloudy' && weather.includes('rainy'))) score += 1;
      }

      // 3. Time-of-day matching
      const hour = new Date().getHours();
      let timeTag;
      if (hour >= 5 && hour < 9) timeTag = 'morning';
      else if (hour >= 9 && hour < 17) timeTag = 'day';
      else if (hour >= 17 && hour < 22) timeTag = 'evening';
      else timeTag = 'night';
      if (times.includes(timeTag)) score += 1;

      item.score = score;
    });

    // Sort by score descending, then keep original order for ties
    songs.sort((a, b) => b.score - a.score || a.index - b.index);

    state.queue = songs.map(s => s.index);

    // If shuffle, randomize but keep first song
    if (state.shuffle && state.queue.length > 1) {
      const first = state.queue.shift();
      state.queue = [first, ...shuffleArray(state.queue)];
    }
  }

  // ─── Track loading ──────────────────────────────────────
  function loadTrack(queuePos) {
    if (!state.playlist.length) return;
    if (queuePos < 0) queuePos = state.queue.length - 1;
    if (queuePos >= state.queue.length) queuePos = 0;

    state.queueIndex = queuePos;
    state.currentIndex = state.queue[queuePos];
    const song = state.playlist[state.currentIndex];

    audio.src = encodePath(song.file);
    audio.load();

    // Update UI
    trackTitle.textContent = song.title;
    trackArtist.textContent = song.artist || '马爸爸';
    if (song.tags && song.tags.moods) {
      const moodMap = { happy: '😊', calm: '😌', sad: '😢', energetic: '🔥', nostalgic: '🌙' };
      const tags = song.tags.moods.map(m => moodMap[m] || m).join(' · ');
      trackTags.textContent = tags;
      trackTags.style.display = 'block';
    } else {
      trackTags.style.display = 'none';
    }

    if (song.cover) {
      albumArt.src = song.cover;
      albumArt.style.display = 'block';
    } else {
      albumArt.src = 'assets/images/placeholder.svg';
    }

    document.title = `${song.title} — 马爸爸的电台`;
    if (!song.netease) {
      document.getElementById('stationSource').textContent = '📀 本地歌单';
    }
    renderPlaylist();
    djText.textContent = `正在播放: ${song.title}`;

    if (state.isPlaying) {
      audio.play().catch(() => {});
    }
  }

  // ─── Transport ──────────────────────────────────────────
  function play() {
    if (!state.playlist.length) return;
    state.isPlaying = true;
    // Play DJ welcome on first play
    if (!djWelcomePlayed) {
      playDJWelcome();
    }
    audio.play().catch(() => {});
    playBtn.textContent = '⏸';
    playingIndicator.classList.add('active');
  }

  function pause() {
    state.isPlaying = false;
    audio.pause();
    playBtn.textContent = '▶';
    playingIndicator.classList.remove('active');
  }

  function togglePlay() {
    state.isPlaying ? pause() : play();
  }

  function skipDJ() {
    djAudio.pause();
    djAudio.currentTime = 0;
    if (pendingNextSong !== null) {
      const pos = pendingNextSong;
      pendingNextSong = null;
      const wasPlaying = state.isPlaying;
      loadTrack(pos);
      if (wasPlaying) audio.play().catch(() => {});
    }
  }

  function next() {
    // If DJ is currently playing, skip to the next song immediately
    if (pendingNextSong !== null) {
      skipDJ();
      return;
    }
    const nextPos = state.queueIndex + 1;
    if (nextPos >= state.queue.length && state.repeat !== 'all') {
      // End of playlist, stop
      state.isPlaying = false;
      playBtn.textContent = '▶';
      playingIndicator.classList.remove('active');
      djText.textContent = '🎙️ DJ: ' + pickDJLine('end');
      return;
    }
    const nextSong = state.playlist[state.queue[nextPos >= state.queue.length ? 0 : nextPos]];
    if (!nextSong) return;

    const prevTitle = state.playlist[state.currentIndex]?.title || '';
    // Play DJ clip between songs
    djAudio.pause();
    djText.textContent = `🎙️ DJ: 接下来 — ${nextSong.title}`;
    pendingNextSong = nextPos >= state.queue.length ? 0 : nextPos;
    playDJClipBetween(prevTitle, nextSong.title);
    pausedByDJ = true;
    audio.pause();
  }

  let pausedByDJ = false;

  function prev() {
    // If DJ is playing, cancel it
    if (pendingNextSong !== null) {
      djAudio.pause();
      djAudio.currentTime = 0;
      pendingNextSong = null;
    }
    // If more than 3s in, restart current track
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    loadTrack(state.queueIndex - 1);
    if (state.isPlaying) audio.play().catch(() => {});
  }

  function seek(e) {
    const rect = progressBar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = pct * audio.duration;
  }

  // ─── Volume ─────────────────────────────────────────────
  function setVolume(pct) {
    state.volume = Math.max(0, Math.min(1, pct));
    audio.volume = state.volume;
    state.isMuted = false;
    updateVolumeUI();
  }

  function toggleMute() {
    if (state.isMuted) {
      audio.volume = state.prevVolume;
      state.volume = state.prevVolume;
      state.isMuted = false;
      muteBtn.textContent = state.volume > 0.5 ? '🔊' : state.volume > 0 ? '🔉' : '🔇';
    } else {
      state.prevVolume = state.volume;
      audio.volume = 0;
      state.isMuted = true;
      muteBtn.textContent = '🔇';
    }
    updateVolumeUI();
  }

  function handleVolume(e) {
    const rect = volumeSlider.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setVolume(pct);
  }

  function updateVolumeUI() {
    const pct = state.isMuted ? 0 : state.volume;
    volumeFill.style.width = `${pct * 100}%`;
    volumeThumb.style.left = `${pct * 100}%`;
    if (!state.isMuted) {
      muteBtn.textContent = pct > 0.5 ? '🔊' : pct > 0 ? '🔉' : '🔇';
    }
  }

  // ─── Shuffle / Repeat ───────────────────────────────────
  function toggleShuffle() {
    state.shuffle = !state.shuffle;
    shuffleBtn.classList.toggle('active', state.shuffle);
    // Rebuild queue preserving current track
    const currentSong = state.playlist[state.currentIndex];
    buildQueue();
    // Try to keep current song at front
    const idx = state.queue.indexOf(state.playlist.indexOf(currentSong));
    if (idx > 0) {
      state.queue.splice(idx, 1);
      state.queue.unshift(state.playlist.indexOf(currentSong));
    }
    state.queueIndex = 0;
    renderPlaylist();
  }

  function cycleRepeat() {
    const modes = ['all', 'one', 'off'];
    const cur = modes.indexOf(state.repeat);
    state.repeat = modes[(cur + 1) % modes.length];
    repeatBtn.textContent = state.repeat === 'all' ? '🔁' : state.repeat === 'one' ? '🔂' : '➡️';
    repeatBtn.classList.toggle('active', state.repeat !== 'off');
  }

  // ─── Mood ───────────────────────────────────────────────
  function setMood(mood) {
    state.mood = mood;
    moodBtns.forEach(btn => {
      btn.classList.toggle('active', btn.dataset.mood === mood);
    });

    const moodNames = { happy: '😊 开心', calm: '😌 平静', sad: '😢 伤感', energetic: '🔥 燃', nostalgic: '🌙 思念' };

    // Auto = sort local playlist by time/weather
    if (mood === 'auto') {
      const currentSong = state.playlist[state.currentIndex];
      buildQueue();
      const idx = state.queue.indexOf(state.playlist.indexOf(currentSong));
      if (idx >= 0) state.queueIndex = idx;
      else loadTrack(0);
      renderPlaylist();
      djText.textContent = '🎯 自动匹配 — 根据时段/天气排序';
      if (window.__radioParticleSetMood) window.__radioParticleSetMood(mood);
      return;
    }

    // Try loading matching netease playlist
    djText.textContent = `${moodNames[mood] || mood} — 搜索网易云歌单...`;
    if (window.__neteaseLoadByMood) {
      window.__neteaseLoadByMood(mood).then(playlistName => {
        djText.textContent = `${moodNames[mood] || mood} — ${playlistName}`;
      }).catch(() => {
        // Fallback: sort local playlist
        djText.textContent = `${moodNames[mood] || mood} — 未找到网易云歌单，用本地歌曲`;
        buildQueue();
        loadTrack(0);
        renderPlaylist();
      });
    } else {
      // Netease not available, sort local
      buildQueue();
      loadTrack(0);
      renderPlaylist();
      const matchCount = state.queue.filter(i => {
        const t = state.playlist[i].tags;
        return t && t.moods && t.moods.includes(mood);
      }).length;
      djText.textContent = `${moodNames[mood] || mood} — ${matchCount} 首匹配`;
    }

    // 通知粒子系统改变运动速度
    if (window.__radioParticleSetMood) window.__radioParticleSetMood(mood);
  }

  // ─── Theme ──────────────────────────────────────────────
  function updateTheme() {
    document.documentElement.style.setProperty('--hue-primary', state.theme.huePrimary);
    document.documentElement.style.setProperty('--hue-secondary', state.theme.hueSecondary);
    document.documentElement.style.setProperty('--blur-amount', `${state.theme.blurAmount}px`);
    document.documentElement.style.setProperty('--brightness', `${state.theme.brightness}%`);
  }

  function toggleThemePanel() {
    themePanel.classList.toggle('open');
  }

  // ─── Playlist UI ────────────────────────────────────────
  function renderPlaylist() {
    playlistEl.innerHTML = '';
    state.queue.forEach((songIdx, i) => {
      const song = state.playlist[songIdx];
      const li = document.createElement('li');
      li.className = 'playlist-item' + (i === state.queueIndex ? ' active' : '');
      li.dataset.index = i;

      li.innerHTML = `
        <img class="playlist-item-thumb" src="${song.cover || 'assets/images/placeholder.svg'}" alt="" loading="lazy"
             onerror="this.src='assets/images/placeholder.svg'">
        <div class="playlist-item-info">
          <div class="playlist-item-title">${song.title}</div>
          <div class="playlist-item-artist">${song.artist || '马爸爸'}</div>
        </div>
        <span class="playlist-item-duration">${song.duration ? fmt(song.duration) : '--:--'}</span>
      `;

      li.addEventListener('click', () => {
        loadTrack(i);
        if (!state.isPlaying) play();
        else audio.play().catch(() => {});
      });

      playlistEl.appendChild(li);
    });

    playlistCount.textContent = `${state.playlist.length} 首`;
    // Scroll active item into view
    const active = playlistEl.querySelector('.playlist-item.active');
    if (active) active.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  // ─── Clock ────────────────────────────────────────────────
  function updateClock() {
    const now = new Date();
    clock.textContent = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  }
  setInterval(updateClock, 10000);
  setTimeout(updateClock, 0);

  let lastTimeTag = '';
  // Every 30 min, check if time-of-day changed → auto-reload playlist
  setInterval(() => {
    if (state.mood !== 'auto' || !window.__neteaseAutoLoad || !state.weather) return;
    const hour = new Date().getHours();
    let tag;
    if (hour >= 5 && hour < 9) tag = 'morning';
    else if (hour >= 9 && hour < 17) tag = 'day';
    else if (hour >= 17 && hour < 22) tag = 'evening';
    else tag = 'night';
    if (tag !== lastTimeTag) {
      lastTimeTag = tag;
      const c = state.weather.main;
      window.__neteaseAutoLoad(c, tag).then(name => {
        djText.textContent = `🎯 ${tag} → ${name}`;
      }).catch(() => {});
    }
  }, 1800000); // 30 min

  // ─── Weather ──────────────────────────────────────────────
  // Common Chinese cities as presets
  const CITIES = {
    '上海':   { lat: 31.23, lon: 121.47 },
    '北京':   { lat: 39.91, lon: 116.40 },
    '广州':   { lat: 23.13, lon: 113.26 },
    '深圳':   { lat: 22.54, lon: 114.06 },
    '杭州':   { lat: 30.27, lon: 120.15 },
    '成都':   { lat: 30.57, lon: 104.07 },
    '南京':   { lat: 32.06, lon: 118.80 },
    '武汉':   { lat: 30.58, lon: 114.27 },
    '重庆':   { lat: 29.56, lon: 106.55 },
    '西安':   { lat: 34.26, lon: 108.94 },
  };

  async function fetchWeather(city) {
    let lat, lon, cityName = city;

    if (city && CITIES[city]) {
      // Manual city selection
      lat = CITIES[city].lat;
      lon = CITIES[city].lon;
    } else {
      // Try browser Geolocation API first (WiFi-based, much more accurate)
      try {
        const pos = await new Promise((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 })
        );
        lat = pos.coords.latitude;
        lon = pos.coords.longitude;
        cityName = '当前定位';
      } catch (_) {
        // Fallback: IP geolocation
        try {
          const locRes = await fetch('http://ip-api.com/json/?fields=city,lat,lon');
          if (locRes.ok) {
            const loc = await locRes.json();
            if (loc.lat && loc.lon) {
              lat = loc.lat;
              lon = loc.lon;
              cityName = loc.city;
            }
          }
        } catch (_) {}
      }
    }

    if (!lat || !lon) {
      weatherIcon.textContent = '🌍';
      weatherTemp.textContent = '--°';
      weatherDesc.textContent = '点击设置';
      return;
    }

    try {
      const wxRes = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&timezone=auto`
      );
      if (!wxRes.ok) throw new Error('Weather API failed');
      const wx = await wxRes.json();
      const cw = wx.current_weather;

      const code = cw.weathercode;
      let emoji, condition;
      if (code === 0)            { emoji = '☀️'; condition = 'clear'; }
      else if (code <= 3)        { emoji = '⛅'; condition = 'cloudy'; }
      else if (code <= 29)       { emoji = '🌥️'; condition = 'cloudy'; }
      else if (code <= 49)       { emoji = '🌫️'; condition = 'foggy'; }
      else if (code <= 59)       { emoji = '🌧️'; condition = 'rainy'; }
      else if (code <= 69)       { emoji = '🌧️'; condition = 'rainy'; }
      else if (code <= 79)       { emoji = '🌨️'; condition = 'snowy'; }
      else if (code <= 84)       { emoji = '🌧️'; condition = 'rainy'; }
      else                       { emoji = '🌩️'; condition = 'stormy'; }

      const temp = Math.round(cw.temperature);
      weatherIcon.textContent = emoji;
      weatherTemp.textContent = `${temp}°`;
      weatherDesc.textContent = cityName || '';

      state.weather = { main: condition, temp, city: cityName };
      buildQueue();
      renderPlaylist();

      // Auto mood: try to load matching netease playlist
      if (state.mood === 'auto' && window.__neteaseAutoLoad) {
        const hour = new Date().getHours();
        let timeTag;
        if (hour >= 5 && hour < 9) timeTag = 'morning';
        else if (hour >= 9 && hour < 17) timeTag = 'day';
        else if (hour >= 17 && hour < 22) timeTag = 'evening';
        else timeTag = 'night';
        window.__neteaseAutoLoad(condition, timeTag).then(name => {
          djText.textContent = `🎯 ${cityName} ${temp}°${emoji} · ${timeTag} → ${name}`;
        }).catch(() => {
          djText.textContent = `🎯 ${cityName} ${temp}°${emoji} · 播放本地歌单`;
        });
      }
    } catch (e) {
      console.warn('Weather fetch failed:', e);
      weatherIcon.textContent = '🌍';
      weatherTemp.textContent = '--°';
    }
  }

  // Click weather widget to cycle through Chinese cities
  weatherWidget.addEventListener('click', () => {
    const cityList = Object.keys(CITIES);
    const current = weatherDesc.textContent;
    const idx = cityList.indexOf(current);
    const next = cityList[(idx + 1) % cityList.length];
    weatherDesc.textContent = next;
    fetchWeather(next);
  });

  // ─── Audio event handlers ───────────────────────────────
  audio.addEventListener('timeupdate', () => {
    if (audio.duration) {
      const pct = audio.currentTime / audio.duration;
      progressFill.style.width = `${pct * 100}%`;
      progressThumb.style.left = `${pct * 100}%`;
      timeCurrent.textContent = fmt(audio.currentTime);
    }
  });

  audio.addEventListener('loadedmetadata', () => {
    timeTotal.textContent = fmt(audio.duration);
  });

  audio.addEventListener('ended', () => {
    if (state.repeat === 'one') {
      audio.currentTime = 0;
      if (state.isPlaying) audio.play().catch(() => {});
    } else {
      next();  // triggers DJ interstitial → auto-plays next song
    }
  });

  audio.addEventListener('error', () => {
    console.error('Audio error:', audio.error);
    djText.textContent = '⚠️ 音频加载失败，跳过';
    // Auto-skip to next
    setTimeout(() => { if (state.isPlaying) next(); }, 2000);
  });

  // ─── Keyboard shortcuts ─────────────────────────────────
  document.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    switch (e.code) {
      case 'Space': e.preventDefault(); togglePlay(); break;
      case 'ArrowLeft': prev(); break;
      case 'ArrowRight': next(); break;
      case 'KeyM': toggleMute(); break;
    }
  });

  // ─── Event bindings ─────────────────────────────────────
  playBtn.addEventListener('click', togglePlay);
  prevBtn.addEventListener('click', prev);
  nextBtn.addEventListener('click', next);
  shuffleBtn.addEventListener('click', toggleShuffle);
  repeatBtn.addEventListener('click', cycleRepeat);
  muteBtn.addEventListener('click', toggleMute);

  // Progress bar click/drag
  let isDragging = false;
  progressBar.addEventListener('mousedown', (e) => { isDragging = true; seek(e); });
  document.addEventListener('mousemove', (e) => { if (isDragging) seek(e); });
  document.addEventListener('mouseup', () => { isDragging = false; });

  // Volume click/drag
  let isVolDragging = false;
  volumeSlider.addEventListener('mousedown', (e) => { isVolDragging = true; handleVolume(e); });
  document.addEventListener('mousemove', (e) => { if (isVolDragging) handleVolume(e); });
  document.addEventListener('mouseup', () => { isVolDragging = false; });

  // Theme
  themeToggle.addEventListener('click', toggleThemePanel);
  themeClose.addEventListener('click', toggleThemePanel);

  huePrimarySlider.addEventListener('input', () => {
    state.theme.huePrimary = parseInt(huePrimarySlider.value);
    huePrimaryVal.textContent = `${state.theme.huePrimary}°`;
    updateTheme();
  });
  hueSecondarySlider.addEventListener('input', () => {
    state.theme.hueSecondary = parseInt(hueSecondarySlider.value);
    hueSecondaryVal.textContent = `${state.theme.hueSecondary}°`;
    updateTheme();
  });
  blurSlider.addEventListener('input', () => {
    state.theme.blurAmount = parseInt(blurSlider.value);
    blurVal.textContent = `${state.theme.blurAmount}px`;
    updateTheme();
  });
  brightnessSlider.addEventListener('input', () => {
    state.theme.brightness = parseInt(brightnessSlider.value);
    brightnessVal.textContent = `${state.theme.brightness}%`;
    updateTheme();
  });

  // Mood buttons
  moodBtns.forEach(btn => {
    btn.addEventListener('click', () => setMood(btn.dataset.mood));
  });

  // ─── Init ───────────────────────────────────────────────
  updateVolumeUI();
  loadPlaylist();
  updateTheme();
  fetchWeather();

  // Set initial audio volume
  audio.volume = state.volume;

  // ─── External playlist API (for netease.js) ────────────
  window.__radioLoadExternal = function(songs, label) {
    if (!songs || !songs.length) return;

    // Preserve mood/weather/time sorting on external songs
    state.playlist = songs;
    state.mood = state.mood;  // keep current mood
    buildQueue();
    renderPlaylist();

    // Replace the "local songs" prefix with label
    document.title = `${label} — 马爸爸的电台`;
    document.getElementById('stationSource').textContent = `🎵 ${label}`;
    djText.textContent = `🎵 ${label}`;

    loadTrack(0);
    // Don't auto-play (browser policy), but if already playing, play
    if (state.isPlaying) {
      audio.play().catch(() => {});
    } else {
      play();  // Trigger play for user gesture
    }
  };

  console.log('🎙️ 马爸爸的电台 — 已启动');
})();
