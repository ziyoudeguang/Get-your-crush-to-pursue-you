(() => {
  'use strict';

  const $ = (selector) => document.querySelector(selector);
  const toast = $('#toast');
  let toastTimer;

  function showToast(message) {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2300);
  }

  // A playful ritual animation. It is intentionally just an animation, not a promise.
  const ritualButton = $('#ritualButton');
  const ritualProgress = $('#ritualProgress');
  const progressBar = $('#progressBar');
  const ritualStatus = $('#ritualStatus');
  const ritualResult = $('#ritualResult');
  const closeRitual = $('#closeRitual');
  // Three steps the visitor completes by hand.
  const ritualAction = $('#ritualAction');
  const TAPS = 8;
  let stage = 0;
  let taps = 0;

  function setStage(status, label, percent) {
    ritualStatus.textContent = status;
    ritualAction.textContent = label;
    progressBar.style.width = `${percent}%`;
  }

  // Counts down with the button locked, then calls done().
  function countdown(seconds, label, done) {
    ritualAction.disabled = true;
    ritualAction.textContent = `${label} ${seconds}`;
    if (seconds <= 0) {
      ritualAction.disabled = false;
      done();
      return;
    }
    window.setTimeout(() => countdown(seconds - 1, label, done), 1000);
  }

  ritualButton?.addEventListener('click', () => {
    stage = 1;
    taps = 0;
    ritualButton.hidden = true;
    ritualResult.hidden = true;
    ritualProgress.hidden = false;
    setStage(`第 1 步：轻点 ${TAPS} 下，收集一点勇气`, `♡ 收集勇气 0/${TAPS}`, 0);
    ritualAction.focus();
  });

  ritualAction?.addEventListener('click', () => {
    if (stage === 1) {
      taps += 1;
      setStage(ritualStatus.textContent, `♡ 收集勇气 ${taps}/${TAPS}`, (taps / TAPS) * 33);
      if (taps < TAPS) return;
      stage = 2;
      ritualStatus.textContent = '第 2 步：闭上眼，在心里默念 TA 的名字';
      countdown(6, '默念中…', () => {
        stage = 3;
        setStage('默念好了吗？', '我想好了 ♡', 66);
        ritualAction.focus();
      });
    } else if (stage === 3) {
      stage = 4;
      setStage('第 3 步：亲手把心愿送出去', '送出心愿 ✦', 75);
    } else if (stage === 4) {
      stage = 5;
      setStage('心愿正在飞向宇宙…', '', 100);
      countdown(4, '飞行中…', () => {
        ritualProgress.hidden = true;
        ritualButton.hidden = false;
        ritualResult.hidden = false;
        ritualResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }
  });

  closeRitual?.addEventListener('click', () => { ritualResult.hidden = true; });

  // Random gentle notes. No fortune is presented as a real prediction.
  const fortunes = [
    { zh: '你不必成为谁的理想型，<br>你只需要自在地做自己。', en: "You don't need to be everyone's dream. Just be beautifully yourself.", label: '做自己就很好' },
    { zh: '今天适合说一句真诚的问候，<br>不必把结果想得太远。', en: 'Today is a lovely day for a sincere hello. Let the rest unfold.', label: '勇敢一点点' },
    { zh: '喜欢可以很轻，<br>尊重和舒服却一直很重要。', en: 'Affection can be gentle. Respect and comfort always matter.', label: '温柔而坚定' },
    { zh: '别忘了，你也值得被认真倾听，<br>被好好回应。', en: 'You deserve to be heard, appreciated, and met with care.', label: '值得被珍惜' },
    { zh: '一段好关系不是猜谜，<br>而是两个人都愿意靠近。', en: 'A good connection is not a guessing game. Both people choose to show up.', label: '双向的心意' },
    { zh: '如果今天没有特别的事发生，<br>那就把今天过成喜欢的样子。', en: 'If nothing magical happens today, make the day yours anyway.', label: '平凡也闪光' },
    { zh: '先好好照顾自己的心情，<br>再把喜欢分享给世界。', en: 'Take care of your own heart first, then share your kindness with the world.', label: '先爱惜自己' },
    { zh: '不需要急着得到答案，<br>真诚会让你更靠近真实。', en: 'You do not need an answer right away. Honesty brings you closer to what is real.', label: '慢慢来就好' }
  ];
  // Extra notes from a text file join the built-in ones. If the file cannot be
  // loaded, the built-in list above still works on its own.
  const escapeHtml = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  fetch('assets/data/fortunes.txt')
    .then((response) => (response.ok ? response.text() : ''))
    .then((text) => {
      text.split(/\r?\n/).forEach((line) => {
        if (line.trim().startsWith('#')) return;
        const [zh, en, label] = line.split('|').map((part) => part.trim());
        if (!zh || !en || !label) return;
        fortunes.push({ zh: zh.split('/').map(escapeHtml).join('<br>'), en, label });
      });
    })
    .catch(() => {});

  const drawFortune = $('#drawFortune');
  const fortuneCard = $('#fortuneCard');
  let lastFortune = -1;

  drawFortune?.addEventListener('click', () => {
    let next = Math.floor(Math.random() * fortunes.length);
    if (fortunes.length > 1 && next === lastFortune) next = (next + 1) % fortunes.length;
    lastFortune = next;
    const fortune = fortunes[next];
    $('#fortuneText').innerHTML = fortune.zh;
    $('#fortuneEnglish').textContent = fortune.en;
    $('#fortuneLabel').textContent = fortune.label;
    $('#fortuneNumber').textContent = `NO. ${String(next + 1).padStart(3, '0')}`;
    fortuneCard?.classList.remove('is-shuffling');
    // Restart the small card animation without requiring layout-specific code elsewhere.
    void fortuneCard?.offsetWidth;
    fortuneCard?.classList.add('is-shuffling');
  });

  // Local-only message generator. Nothing is transmitted or stored.
  const messages = {
    gentle: {
      zh: '嗨，今天突然想起你。希望你今天有好心情，也希望我们能多一点了解彼此的机会。',
      en: 'Hey, you crossed my mind today. Hope your day is lovely — maybe we could get to know each other a little better.'
    },
    brave: {
      zh: '有件小事想告诉你：和你聊天总让我觉得很开心。如果你也愿意，我们可以找个时间一起散散步。',
      en: "There's something I'd like to tell you: I really enjoy talking with you. If you'd like, maybe we could go for a walk sometime."
    },
    sweet: {
      zh: '你身上有一种很特别的光。不是想给你压力，只是想认真地说一句：认识你是一件很开心的事。',
      en: 'There is something lovely about the way you are. No pressure — I just wanted to say that getting to know you has made me happy.'
    },
    casual: {
      zh: '最近发现一家感觉不错的小店，突然想问问你有没有兴趣一起去？不方便也完全没关系。',
      en: "I found a place that looks pretty nice and thought I'd ask if you'd like to check it out together sometime. No worries at all if not."
    }
  };

  let currentLetter = { to: 'Someone special', zh: messages.gentle.zh, en: messages.gentle.en };
  const generateLetter = $('#generateLetter');
  const crushName = $('#crushName');
  const messageMood = $('#messageMood');

  const customMessage = $('#customMessage');

  function renderLetter() {
    const name = crushName?.value.trim().slice(0, 24) || 'Someone special';
    const message = messages[messageMood?.value] || messages.gentle;
    const own = customMessage?.value.trim();
    // The person's own words replace the preset, including its English line.
    currentLetter = own ? { to: name, zh: own, en: '' } : { to: name, zh: message.zh, en: message.en };
    $('#paperTo').textContent = `To: ${name}`;
    $('#paperMessage').textContent = currentLetter.zh;
    $('#paperMessageEnglish').textContent = currentLetter.en;
    $('#copyStatus').textContent = '';
  }

  // Keep the preview (and what gets copied) in step with the form.
  crushName?.addEventListener('input', renderLetter);
  messageMood?.addEventListener('change', renderLetter);
  customMessage?.addEventListener('input', renderLetter);
  generateLetter?.addEventListener('click', () => {
    renderLetter();
    showToast('小纸条已经写好啦 ♡');
  });

  // Draft lives in sessionStorage: survives a refresh, gone once the tab is closed.
  const DRAFT_KEY = 'crush-note-draft';
  const fields = [crushName, messageMood, customMessage];

  function saveDraft() {
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(fields.map((field) => field.value)));
    } catch (error) { /* Storage blocked: the page still works, without drafts. */ }
  }

  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT_KEY));
    if (Array.isArray(draft)) {
      fields.forEach((field, i) => { if (typeof draft[i] === 'string') field.value = draft[i]; });
      renderLetter();
    }
  } catch (error) { /* No readable draft. */ }

  fields.forEach((field) => field?.addEventListener('input', saveDraft));
  messageMood?.addEventListener('change', saveDraft);

  const copyLetter = $('#copyLetter');
  copyLetter?.addEventListener('click', async () => {
    const text = `To: ${currentLetter.to}\n\n${currentLetter.zh}${currentLetter.en ? `\n\n${currentLetter.en}` : ''}`;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const helper = document.createElement('textarea');
        helper.value = text;
        helper.setAttribute('readonly', '');
        helper.style.position = 'absolute';
        helper.style.left = '-9999px';
        document.body.appendChild(helper);
        helper.select();
        const copied = document.execCommand('copy');
        helper.remove();
        if (!copied) throw new Error('Clipboard unavailable');
      }
      $('#copyStatus').textContent = '已复制，可以把温柔送出去了。';
      showToast('复制成功，愿这份心意被温柔接住。');
    } catch (error) {
      $('#copyStatus').textContent = '浏览器暂不允许自动复制，请手动选中纸条内容。';
      showToast('暂时无法自动复制，请手动复制。');
    }
  });

  // A tiny hidden surprise: click the small brand heart five times.
  const brandMark = $('.brand-mark');
  let heartTaps = 0;
  let heartTapTimer;
  brandMark?.addEventListener('click', (event) => {
    event.preventDefault();
    heartTaps += 1;
    window.clearTimeout(heartTapTimer);
    heartTapTimer = window.setTimeout(() => { heartTaps = 0; }, 1600);
    if (heartTaps >= 5) {
      heartTaps = 0;
      showToast('隐藏彩蛋：愿你被真诚喜欢，也一直自在做自己。✧');
    }
  });
})();
