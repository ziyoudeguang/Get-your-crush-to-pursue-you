/* 心动研究所 · Local music player
 * Reads the public music/ directory in this GitHub repository through the
 * GitHub Contents API; audio itself is served from this GitHub Pages site.
 */
(() => {
  'use strict';

  const CONFIG = {
    owner: 'ziyoudeguang',
    repo: 'Get-your-crush-to-pursue-you',
    branch: 'main',
    directory: 'music',
    // Bumped key intentionally resets an older, louder saved volume.
    storageKey: 'little-love-lab-music-v3',
    listCacheKey: 'little-love-lab-music-files-v2',
    listCacheTtl: 5 * 60 * 1000,
    // Same protection as the reference player: HTMLAudio volume never exceeds 0.5.
    maxActualVolume: 0.5,
    // Slider 8% => actual audio.volume 0.04 (quieter than the reference default 15%).
    defaultVolumePercent: 8,
    supportedAudio: /\.(mp3|flac|wav|m4a|ogg|aac)$/i
  };

  const $ = (id) => document.getElementById(id);
  const audio = new Audio();
  audio.preload = 'metadata';

  const ui = {
    toggle: $('musicToggle'),
    panel: $('musicPanel'),
    close: $('musicClose'),
    refresh: $('musicRefresh'),
    list: $('musicList'),
    library: $('musicLibrary'),
    libraryToggle: $('musicLibraryToggle'),
    search: $('musicSearch'),
    notice: $('musicNotice'),
    count: $('musicCount'),
    countCompact: $('musicCountCompact'),
    title: $('musicCurrentTitle'),
    artist: $('musicCurrentArtist'),
    status: $('musicStatus'),
    play: $('musicPlay'),
    prev: $('musicPrev'),
    next: $('musicNext'),
    mode: $('musicMode'),
    seek: $('musicSeek'),
    current: $('musicCurrentTime'),
    duration: $('musicDuration'),
    volume: $('musicVolume'),
    volumeValue: $('musicVolumeValue'),
    mute: $('musicMute')
  };

  if (Object.values(ui).some((element) => !element)) return;

  const siteRoot = new URL('./', window.location.href);
  const contentsApi = `https://api.github.com/repos/${CONFIG.owner}/${CONFIG.repo}/contents/${CONFIG.directory}?ref=${CONFIG.branch}`;
  const modes = ['列表循环', '单曲循环', '随机播放'];

  let playlist = [];
  let currentIndex = 0;
  let mode = 0;
  let savedTime = 0;
  let restoringTime = false;
  let previousVolume = volumePercentToActual(CONFIG.defaultVolumePercent);
  let listRequest = null;

  function readStoredState() {
    try {
      return JSON.parse(localStorage.getItem(CONFIG.storageKey) || '{}') || {};
    } catch (_) {
      return {};
    }
  }

  const saved = readStoredState();
  const savedVolumePercent = Number.isFinite(Number(saved.volumePercent))
    ? Math.min(100, Math.max(0, Math.round(Number(saved.volumePercent))))
    : CONFIG.defaultVolumePercent;
  audio.volume = volumePercentToActual(savedVolumePercent);
  ui.volume.value = String(savedVolumePercent);
  previousVolume = audio.volume > 0 ? audio.volume : volumePercentToActual(CONFIG.defaultVolumePercent);
  mode = Number.isInteger(saved.mode)
    ? ((saved.mode % modes.length) + modes.length) % modes.length
    : 0;

  function volumePercentToActual(percent) {
    return (Math.min(100, Math.max(0, Number(percent) || 0)) / 100) * CONFIG.maxActualVolume;
  }

  function volumeActualToPercent(actual) {
    return Math.round((Math.min(CONFIG.maxActualVolume, Math.max(0, actual)) / CONFIG.maxActualVolume) * 100);
  }

  function stripAudioExtension(value) {
    return String(value || '').replace(/\.(mp3|flac|wav|m4a|ogg|aac)$/i, '').trim();
  }

  function encodeRepoPath(path) {
    return String(path).split('/').map((part) => encodeURIComponent(part)).join('/');
  }

  function makeTrack(file) {
    if (!file || file.type !== 'file' || !CONFIG.supportedAudio.test(file.name || '')) return null;
    const path = String(file.path || `${CONFIG.directory}/${file.name}`);
    if (!path.startsWith(`${CONFIG.directory}/`)) return null;

    const cleanName = stripAudioExtension(file.name);
    if (!cleanName) return null;

    let artist = '';
    let title = cleanName;
    const separatorMatch = cleanName.match(/\s(?:-|—|–)\s/);
    if (separatorMatch && separatorMatch.index > 0) {
      const splitAt = separatorMatch.index;
      artist = cleanName.slice(0, splitAt).trim();
      title = cleanName.slice(splitAt + separatorMatch[0].length).trim();
    }

    return {
      key: path,
      title: title || '未命名曲目',
      artist: artist || 'A little melody for you',
      url: new URL(encodeRepoPath(path), siteRoot).href
    };
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
  }

  function saveState() {
    try {
      localStorage.setItem(CONFIG.storageKey, JSON.stringify({
        track: playlist[currentIndex]?.key || '',
        time: Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
        volumePercent: volumeActualToPercent(audio.volume),
        mode
      }));
    } catch (_) { /* Ignore storage restrictions. */ }
  }

  function setNotice(message, visible = true) {
    ui.notice.textContent = message;
    ui.notice.hidden = !visible || !message;
  }

  function updateRangeFill(input) {
    input.style.setProperty('--range-progress', `${Number(input.value)}%`);
  }

  function updateVolumeUI() {
    const percent = Number(ui.volume.value);
    updateRangeFill(ui.volume);
    ui.volumeValue.textContent = `${percent}%`;
  }

  function updateSeekUI() { updateRangeFill(ui.seek); }

  function renderState() {
    const isPlaying = !audio.paused;
    ui.toggle.classList.toggle('is-playing', isPlaying);
    ui.panel.classList.toggle('is-playing', isPlaying);
    ui.toggle.setAttribute('aria-label', isPlaying ? '打开播放器（正在播放）' : '打开音乐播放器');
    ui.toggle.setAttribute('aria-pressed', String(isPlaying));
    ui.play.innerHTML = isPlaying
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5h3v14H8zM15 5h3v14h-3z"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
    ui.play.setAttribute('aria-label', isPlaying ? '暂停' : '播放');
    ui.status.textContent = isPlaying ? 'NOW PLAYING' : 'READY WHEN YOU ARE';
    ui.mode.textContent = modes[mode];
    ui.mode.setAttribute('aria-label', `当前模式：${modes[mode]}，点击切换`);
    ui.mute.innerHTML = audio.muted || audio.volume === 0
      ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="m17 9 5 6m0-6-5 6"/></svg>'
      : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16 9a4 4 0 0 1 0 6m2-9a7 7 0 0 1 0 12"/></svg>';
  }

  function renderPlaylistSelection() {
    Array.from(ui.list.children).forEach((item) => {
      const active = Number(item.dataset.index) === currentIndex;
      item.classList.toggle('is-active', active);
      item.classList.toggle('is-playing', active && !audio.paused);
      item.setAttribute('aria-pressed', String(active));
    });
  }

  function renderPlaylist() {
    const keyword = ui.search.value.trim().toLocaleLowerCase();
    ui.list.replaceChildren();
    ui.count.textContent = `${playlist.length} 首可选`;
    ui.countCompact.textContent = `${playlist.length} 首`;

    const filtered = playlist
      .map((track, index) => ({ track, index }))
      .filter(({ track }) => `${track.title} ${track.artist}`.toLocaleLowerCase().includes(keyword));

    if (!playlist.length) {
      const empty = document.createElement('div');
      empty.className = 'music-library-empty';
      empty.textContent = '曲库还没有歌曲。把音频文件放进网站根目录的 music/ 文件夹即可。';
      ui.list.appendChild(empty);
      return;
    }
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'music-library-empty';
      empty.textContent = '没有找到匹配的歌曲，换个关键词试试。';
      ui.list.appendChild(empty);
      return;
    }

    filtered.forEach(({ track, index }) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'music-track';
      card.dataset.index = String(index);
      card.setAttribute('aria-label', `播放 ${track.title}`);
      card.setAttribute('aria-pressed', String(index === currentIndex));

      const art = document.createElement('span');
      art.className = 'music-track-art';
      art.setAttribute('aria-hidden', 'true');
      art.textContent = '♫';

      const meta = document.createElement('span');
      meta.className = 'music-track-meta';
      const title = document.createElement('span');
      title.className = 'music-track-title';
      title.textContent = track.title;
      const artist = document.createElement('span');
      artist.className = 'music-track-artist';
      artist.textContent = track.artist;
      meta.append(title, artist);

      const indicator = document.createElement('span');
      indicator.className = 'music-track-eq';
      indicator.setAttribute('aria-hidden', 'true');
      indicator.innerHTML = '<i></i><i></i><i></i>';
      card.append(art, meta, indicator);
      card.addEventListener('click', () => selectTrack(index, true));
      ui.list.appendChild(card);
    });
    renderPlaylistSelection();
  }

  function selectTrack(index, shouldPlay = false) {
    if (!playlist.length) return;
    currentIndex = (index + playlist.length) % playlist.length;
    savedTime = 0;
    restoringTime = false;
    audio.src = playlist[currentIndex].url;
    audio.load();
    ui.title.textContent = playlist[currentIndex].title;
    ui.artist.textContent = playlist[currentIndex].artist;
    ui.current.textContent = '0:00';
    ui.duration.textContent = '0:00';
    ui.seek.value = '0';
    updateSeekUI();
    renderPlaylistSelection();
    saveState();
    if (shouldPlay) playAudio();
  }

  async function playAudio() {
    openPanel();
    if (!playlist.length) {
      setNotice('曲库还没有可播放的歌曲。请先把音频文件上传到仓库根目录的 music/ 文件夹。', true);
      ui.library.hidden = false;
      ui.libraryToggle.setAttribute('aria-expanded', 'true');
      return;
    }
    if (!audio.src) selectTrack(currentIndex, false);
    try {
      await audio.play();
      setNotice('', false);
    } catch (error) {
      setNotice('浏览器没有允许播放，请再点一次播放按钮。', true);
    }
    renderState();
    renderPlaylistSelection();
  }

  function pauseAudio() {
    audio.pause();
    renderState();
    renderPlaylistSelection();
    saveState();
  }

  function togglePlayback() {
    if (audio.paused) playAudio();
    else pauseAudio();
  }

  function nextTrack() {
    if (!playlist.length) return;
    if (mode === 2 && playlist.length > 1) {
      let nextIndex = currentIndex;
      while (nextIndex === currentIndex) nextIndex = Math.floor(Math.random() * playlist.length);
      selectTrack(nextIndex, true);
      return;
    }
    if (playlist.length === 1) {
      audio.currentTime = 0;
      playAudio();
      return;
    }
    selectTrack((currentIndex + 1) % playlist.length, true);
  }

  function previousTrack() {
    if (!playlist.length) return;
    if (audio.currentTime > 3) { audio.currentTime = 0; return; }
    selectTrack((currentIndex - 1 + playlist.length) % playlist.length, true);
  }

  function openPanel() {
    if (!ui.panel.hidden) return;
    ui.panel.hidden = false;
    requestAnimationFrame(() => ui.panel.classList.add('is-open'));
    ui.toggle.setAttribute('aria-expanded', 'true');
  }

  function closePanel() {
    ui.panel.classList.remove('is-open');
    ui.panel.hidden = true;
    ui.toggle.setAttribute('aria-expanded', 'false');
  }

  function readCachedFiles() {
    try {
      const cached = JSON.parse(localStorage.getItem(CONFIG.listCacheKey) || 'null');
      if (!cached || !Array.isArray(cached.files)) return null;
      if (Date.now() - cached.savedAt > CONFIG.listCacheTtl) return null;
      return cached.files;
    } catch (_) { return null; }
  }

  function cacheFiles(files) {
    try { localStorage.setItem(CONFIG.listCacheKey, JSON.stringify({ savedAt: Date.now(), files })); }
    catch (_) { /* Ignore quota/private-mode storage errors. */ }
  }

  async function requestMusicDirectory(force = false) {
    if (listRequest) listRequest.abort();
    listRequest = new AbortController();
    const cachedFiles = readCachedFiles();
    if (!force && cachedFiles) return cachedFiles;

    const response = await fetch(contentsApi, {
      method: 'GET',
      cache: 'no-store',
      signal: listRequest.signal,
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' }
    });

    if (response.status === 404) {
      const error = new Error('MUSIC_DIRECTORY_NOT_FOUND');
      error.code = 'MUSIC_DIRECTORY_NOT_FOUND';
      throw error;
    }
    if (response.status === 403 || response.status === 429) {
      const error = new Error('GITHUB_API_RATE_LIMIT');
      error.code = 'GITHUB_API_RATE_LIMIT';
      throw error;
    }
    if (!response.ok) throw new Error(`GitHub API HTTP ${response.status}`);

    const data = await response.json();
    if (!Array.isArray(data)) throw new Error('音乐目录返回的数据格式不正确');
    const files = data
      .filter((entry) => entry.type === 'file' && CONFIG.supportedAudio.test(entry.name || ''))
      .filter((entry) => Number(entry.size || 0) <= 100 * 1024 * 1024)
      .map((entry) => ({ name: entry.name, path: entry.path, type: entry.type, size: entry.size }))
      .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true, sensitivity: 'base' }));
    cacheFiles(files);
    return files;
  }

  async function loadPlaylist(force = false) {
    ui.refresh.disabled = true;
    setNotice('正在读取 music 文件夹…', true);
    try {
      let files;
      try {
        files = await requestMusicDirectory(force);
      } catch (error) {
        const staleCache = (() => {
          try {
            const cached = JSON.parse(localStorage.getItem(CONFIG.listCacheKey) || 'null');
            return cached && Array.isArray(cached.files) ? cached.files : null;
          } catch (_) { return null; }
        })();
        if (staleCache && staleCache.length) {
          files = staleCache;
          setNotice('暂时无法刷新曲库，正在使用上次读取的歌曲。', true);
        } else throw error;
      }

      const nextPlaylist = files.map(makeTrack).filter(Boolean);
      const previousKey = playlist[currentIndex]?.key || saved.track || '';
      playlist = nextPlaylist;
      const restoredIndex = playlist.findIndex((track) => track.key === previousKey);
      currentIndex = restoredIndex >= 0 ? restoredIndex : 0;

      if (!playlist.length) {
        ui.title.textContent = '曲库还没有歌曲';
        ui.artist.textContent = 'Add music to the music folder';
        ui.count.textContent = '0 首可选';
        ui.countCompact.textContent = '0 首';
        ui.list.replaceChildren();
        setNotice('music 文件夹目前是空的。把音频文件放进网站根目录的 music/ 文件夹，提交后点右上角刷新。', true);
        audio.removeAttribute('src');
        renderState();
        renderPlaylist();
        return;
      }

      ui.title.textContent = playlist[currentIndex].title;
      ui.artist.textContent = playlist[currentIndex].artist;
      ui.count.textContent = `${playlist.length} 首可选`;
      ui.countCompact.textContent = `${playlist.length} 首`;
      renderPlaylist();

      const activeTrack = playlist[currentIndex];
      if (!audio.src || audio.src !== activeTrack.url) {
        savedTime = restoredIndex >= 0 ? Math.max(0, Number(saved.time) || 0) : 0;
        restoringTime = savedTime > 0;
        audio.src = activeTrack.url;
        audio.load();
      }
      setNotice('', false);
      saveState();
    } catch (error) {
      if (error.name !== 'AbortError') {
        console.warn('[music-player] music folder unavailable:', error);
        ui.list.replaceChildren();
        ui.count.textContent = '暂不可用';
        ui.countCompact.textContent = '暂不可用';
        if (error.code === 'MUSIC_DIRECTORY_NOT_FOUND') {
          setNotice('还没有找到 music 文件夹。请先在仓库根目录创建 music/，再上传歌曲。', true);
        } else if (error.code === 'GITHUB_API_RATE_LIMIT') {
          setNotice('GitHub 暂时限制了曲库读取请求，请稍后再刷新。', true);
        } else {
          setNotice('读取 music 文件夹失败，请检查仓库是否公开，以及目录是否已提交到 main。', true);
        }
      }
    } finally {
      ui.refresh.disabled = false;
      listRequest = null;
      renderState();
    }
  }

  ui.toggle.addEventListener('click', () => {
    if (ui.panel.hidden) {
      openPanel();
      if (!audio.paused) return;
      if (playlist.length) playAudio();
      else {
        ui.library.hidden = false;
        ui.libraryToggle.setAttribute('aria-expanded', 'true');
      }
      return;
    }
    togglePlayback();
  });
  ui.close.addEventListener('click', closePanel);
  ui.refresh.addEventListener('click', () => loadPlaylist(true));
  ui.libraryToggle.addEventListener('click', () => {
    const willOpen = ui.library.hidden;
    ui.library.hidden = !willOpen;
    ui.libraryToggle.setAttribute('aria-expanded', String(willOpen));
    if (willOpen) ui.search.focus({ preventScroll: true });
  });
  ui.search.addEventListener('input', renderPlaylist);
  ui.list.addEventListener('click', (event) => {
    const card = event.target.closest('.music-track');
    if (!card) return;
    const index = Number(card.dataset.index);
    if (Number.isInteger(index)) selectTrack(index, true);
  });
  ui.play.addEventListener('click', togglePlayback);
  ui.prev.addEventListener('click', previousTrack);
  ui.next.addEventListener('click', nextTrack);
  ui.mode.addEventListener('click', () => {
    mode = (mode + 1) % modes.length;
    renderState();
    saveState();
  });

  ui.volume.addEventListener('input', () => {
    const percent = Number(ui.volume.value);
    audio.volume = volumePercentToActual(percent);
    audio.muted = percent === 0;
    if (audio.volume > 0) previousVolume = audio.volume;
    updateVolumeUI();
    renderState();
    saveState();
  });
  ui.mute.addEventListener('click', () => {
    if (audio.muted || audio.volume === 0) {
      audio.muted = false;
      audio.volume = previousVolume || volumePercentToActual(CONFIG.defaultVolumePercent);
      ui.volume.value = String(volumeActualToPercent(audio.volume));
    } else {
      previousVolume = audio.volume;
      audio.muted = true;
    }
    updateVolumeUI();
    renderState();
    saveState();
  });
  ui.seek.addEventListener('input', () => {
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      audio.currentTime = (Number(ui.seek.value) / 1000) * audio.duration;
    }
    updateSeekUI();
  });

  audio.addEventListener('loadedmetadata', () => {
    ui.duration.textContent = formatTime(audio.duration);
    if (restoringTime && savedTime > 0 && savedTime < audio.duration) audio.currentTime = savedTime;
    restoringTime = false;
  });
  audio.addEventListener('timeupdate', () => {
    ui.current.textContent = formatTime(audio.currentTime);
    if (Number.isFinite(audio.duration) && audio.duration > 0) {
      ui.seek.value = String(Math.round((audio.currentTime / audio.duration) * 1000));
      updateSeekUI();
    }
    saveState();
  });
  audio.addEventListener('play', () => { renderState(); renderPlaylistSelection(); });
  audio.addEventListener('pause', () => { renderState(); renderPlaylistSelection(); saveState(); });
  audio.addEventListener('ended', () => {
    if (mode === 1 || playlist.length === 1) {
      audio.currentTime = 0;
      playAudio();
    } else nextTrack();
  });
  audio.addEventListener('error', () => {
    setNotice('这首音乐暂时无法播放，请确认音频文件已提交到 music/，或尝试下一首。', true);
  });

  document.addEventListener('click', (event) => {
    if (!ui.panel.hidden && !event.target.closest('#musicToggle') && !event.target.closest('#musicPanel')) closePanel();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !ui.panel.hidden) closePanel();
  });
  window.addEventListener('pagehide', saveState);

  updateVolumeUI();
  updateSeekUI();
  renderState();
  loadPlaylist(false);
})();
