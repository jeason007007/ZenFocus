// 计时器设置与状态
let MODES = {
    work: 25 * 60,
    short: 5 * 60,
    long: 15 * 60
};

let currentMode = 'work';
let timeLeft = MODES.work;
let timerId = null;
let isRunning = false;
let tasks = [];
let autoStart = false;

// DOM 元素引用
const timerDisplay = document.getElementById('timer');
const modeLabel = document.getElementById('mode-label');
const startBtn = document.getElementById('start-btn');
const resetBtn = document.getElementById('reset-btn');
const modeBtns = document.querySelectorAll('.mode-btn');

const settingsToggle = document.getElementById('settings-toggle');
const settingsModal = document.getElementById('settings-modal');
const closeModal = document.getElementById('close-modal');
const saveSettings = document.getElementById('save-settings');
const workInput = document.getElementById('work-time');
const shortInput = document.getElementById('short-time');
const longInput = document.getElementById('long-time');

const addTaskBtn = document.getElementById('add-task-btn');
const autoStartToggle = document.getElementById('auto-start-toggle');
const taskInputContainer = document.querySelector('.task-input-container');
const newTaskInput = document.getElementById('new-task-input');
const submitTaskBtn = document.getElementById('submit-task');
const taskList = document.getElementById('task-list');

// --- 数据持久化逻辑 ---

// --- 进阶特性：沉浸式体验 ---

let ambientNode = null;
let currentTheme = 'glass';
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

/**
 * 切换视觉主题
 */
function switchTheme() {
    const themes = ['glass', 'dark', 'zen'];
    let index = themes.indexOf(currentTheme);
    currentTheme = themes[(index + 1) % themes.length];

    // 移除所有主题类并添加新主题
    themes.forEach(t => document.body.classList.remove(`theme-${t}`));
    document.body.classList.add(`theme-${currentTheme}`);
    localStorage.setItem('zenfocus_theme', currentTheme);
}

/**
 * 生成白噪音
 */
function createWhiteNoise() {
    const bufferSize = 2 * audioCtx.sampleRate;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const output = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
    }

    const whiteNoise = audioCtx.createBufferSource();
    whiteNoise.buffer = buffer;
    whiteNoise.loop = true;

    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.15, audioCtx.currentTime); // 提高音量

    whiteNoise.connect(gain);
    gain.connect(audioCtx.destination);

    return { source: whiteNoise, gain: gain };
}

/**
 * 生成模拟雨声 (低通过滤的白噪音)
 */
function createRainNoise() {
    const noise = createWhiteNoise();
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(400, audioCtx.currentTime);

    noise.source.disconnect();
    noise.source.connect(filter);
    filter.connect(noise.gain);

    return noise;
}

/**
 * 生成深度专注音 (低频脉冲 + 粉红噪音感)
 */
function createFocusNoise() {
    const noise = createWhiteNoise();
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(150, audioCtx.currentTime); // 更低沉的频率

    noise.source.disconnect();
    noise.source.connect(filter);
    filter.connect(noise.gain);

    return noise;
}

function stopAmbient() {
    if (ambientNode) {
        ambientNode.source.stop();
        ambientNode = null;
    }
}

function startAmbient(type) {
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    stopAmbient();
    if (type === 'white') ambientNode = createWhiteNoise();
    if (type === 'rain') ambientNode = createRainNoise();
    if (type === 'focus') ambientNode = createFocusNoise();
    if (ambientNode) ambientNode.source.start();
}

// UI 绑定与数据加载
const ambientBtn = document.getElementById('ambient-btn');
const soundOptions = document.getElementById('sound-options');
const themeBtn = document.getElementById('theme-btn');

ambientBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const isHidden = soundOptions.style.display === 'none';
    soundOptions.style.display = isHidden ? 'flex' : 'none';
});

document.addEventListener('click', () => {
    if (audioCtx.state === 'suspended') {
        audioCtx.resume();
    }
    soundOptions.style.display = 'none';
});

soundOptions.querySelectorAll('button').forEach(btn => {
    btn.addEventListener('click', () => {
        const soundType = btn.dataset.sound;
        startAmbient(soundType);
        soundOptions.querySelectorAll('button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
    });
});

themeBtn.addEventListener('click', switchTheme);

/**
 * 从 LocalStorage 加载数据
 */
function loadData() {
    const savedModes = localStorage.getItem('zenfocus_modes');
    if (savedModes) MODES = JSON.parse(savedModes);

    const savedAuto = localStorage.getItem('zenfocus_auto_start');
    if (savedAuto) {
        autoStart = savedAuto === 'true';
        autoStartToggle.checked = autoStart;
    }

    const savedTasks = localStorage.getItem('zenfocus_tasks');
    if (savedTasks) {
        tasks = JSON.parse(savedTasks);
        tasks.forEach(task => renderTask(task));
    }

    const savedTheme = localStorage.getItem('zenfocus_theme');
    if (savedTheme) {
        currentTheme = savedTheme;
        document.body.classList.add(`theme-${currentTheme}`);
    } else {
        document.body.classList.add('theme-glass');
    }

    const savedStats = localStorage.getItem('zenfocus_stats');
    if (savedStats) {
        const loadedStats = JSON.parse(savedStats);
        if (loadedStats.today === new Date().toDateString()) {
            stats = loadedStats;
            streak = loadedStats.streak || 0;
        } else {
            stats.sessionsTotal = loadedStats.sessionsTotal;
            streak = 0;
        }
    }
    updateStatsUI();
    updateStreakUI();

    timeLeft = MODES[currentMode];
    updateDisplay();
}

/**
 * 将设置保存到 LocalStorage
 */
function saveSettingsData() {
    localStorage.setItem('zenfocus_modes', JSON.stringify(MODES));
}

/**
 * 将任务保存到 LocalStorage
 */
function saveTasksData() {
    localStorage.setItem('zenfocus_tasks', JSON.stringify(tasks));
}

// --- 计时器逻辑 ---

function formatTime(seconds) {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

function updateDisplay() {
    const formatted = formatTime(timeLeft);
    timerDisplay.textContent = formatted;
    document.title = `${formatted} - ZenFocus`;
    updateProgressRing();
}

function switchMode(newMode) {
    if (currentMode === newMode) return;
    pauseTimer();

    // 切换模式前确认当前状态
    currentMode = newMode;
    timeLeft = MODES[newMode];

    document.body.className = `mode-${newMode}`;
    modeBtns.forEach(btn => {
        btn.classList.toggle('active', btn.dataset.mode === newMode);
    });

    const labels = { work: '专注于当下', short: '小憩一会', long: '深度休息' };
    modeLabel.textContent = labels[newMode];

    updateDisplay();
}

// 统计数据
let stats = {
    today: new Date().toDateString(),
    sessionsToday: 0,
    timeToday: 0, // 分钟
    sessionsTotal: 0,
    history: [] // 储存最近的专注历史记录
};

// 状态变量升级
let streak = 0;

// DOM 元素引用升级
const timerProgress = document.getElementById('timer-progress');
const streakCounter = document.getElementById('streak-counter');
const streakValue = document.getElementById('streak-value');

// 统计相关 DOM
const statsToggle = document.getElementById('stats-toggle');
const statsModal = document.getElementById('stats-modal');
const closeStats = document.getElementById('close-stats');
const sessionsTodayEl = document.getElementById('sessions-today');
const timeTodayEl = document.getElementById('time-today');
const sessionsTotalEl = document.getElementById('sessions-total');
const historyList = document.getElementById('history-list');

/**
 * 更新 SVG 进度环
 */
function updateProgressRing() {
    const totalTime = MODES[currentMode];
    const percentage = (timeLeft / totalTime);
    const offset = 282.7 * (1 - percentage);
    timerProgress.style.strokeDashoffset = offset;
}

/**
 * 更新连胜显示
 */
function updateStreakUI() {
    if (streak > 0) {
        streakCounter.style.display = 'flex';
        streakValue.textContent = streak;
    } else {
        streakCounter.style.display = 'none';
    }
}

/**
 * 触发礼花效果
 */
function spawnConfetti() {
    const colors = ['#FF6B6B', '#48DBFB', '#1DD1A1', '#FF9F43', '#Feca57'];
    for (let i = 0; i < 50; i++) {
        const confetti = document.createElement('div');
        confetti.className = 'confetti';
        confetti.style.left = Math.random() * 100 + 'vw';
        confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        confetti.style.width = Math.random() * 8 + 4 + 'px';
        confetti.style.height = confetti.style.width;
        confetti.style.animationDelay = Math.random() * 2 + 's';
        document.body.appendChild(confetti);
        setTimeout(() => confetti.remove(), 5000);
    }
}

/**
 * 更新统计数据
 */
function recordSession() {
    const todayStr = new Date().toDateString();
    const now = new Date();
    const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

    if (stats.today !== todayStr) {
        stats.today = todayStr;
        stats.sessionsToday = 0;
        stats.timeToday = 0;
        streak = 0;
    }

    if (currentMode === 'work') {
        stats.sessionsToday++;
        stats.sessionsTotal++;
        stats.timeToday += Math.round(MODES.work / 60);
        streak++;

        // 记录历史
        stats.history.unshift({
            time: timeStr,
            type: '专注',
            duration: Math.round(MODES.work / 60)
        });
        // 只保留最近 20 条
        if (stats.history.length > 20) stats.history.pop();

        spawnConfetti();
        updateStreakUI();
    }

    saveStatsData();
    updateStatsUI();
}

function saveStatsData() {
    localStorage.setItem('zenfocus_stats', JSON.stringify({ ...stats, streak })); // 保存连胜数据
}

function updateStatsUI() {
    sessionsTodayEl.textContent = stats.sessionsToday;
    timeTodayEl.textContent = stats.timeToday;
    sessionsTotalEl.textContent = stats.sessionsTotal;

    // 渲染历史列表
    historyList.innerHTML = stats.history.map(item => `
        <div class="history-item">
            <span class="history-time">${item.time}</span>
            <span class="history-type">${item.type}</span>
            <span class="history-duration">${item.duration}分钟</span>
        </div>
    `).join('');
}

// 统计模态框逻辑
statsToggle.addEventListener('click', () => {
    updateStatsUI();
    statsModal.classList.add('active');
});

closeStats.addEventListener('click', () => {
    statsModal.classList.remove('active');
});

/**
 * 发送桌面通知
 */
function sendNotification(title, body) {
    if (Notification.permission === 'granted') {
        new Notification(title, { body, icon: 'https://cdn-icons-png.flaticon.com/512/2523/2523035.png' });
    }
}

/**
 * 处理计时器结束后的自动跳转
 */
function handleSessionComplete() {
    playCompleteSound();

    let nextTip = '';
    if (currentMode === 'work') {
        recordSession();
        nextTip = '专注完成！开始短休。';
        sendNotification('专注完成！', '太棒了，现在可以进行短休。');
        switchMode('short');
    } else {
        nextTip = '休息结束，开始下一个专注周期。';
        sendNotification('休息结束', '准备好开始下一个专注周期了吗？');
        switchMode('work');
    }

    if (autoStart) {
        setTimeout(startTimer, 1500); // 稍微延迟一下给用户反馈
    } else {
        pauseTimer();
        setTimeout(() => alert(nextTip), 100);
    }
}

const QUOTES = [
    "每一次克制，都是对灵魂的深耕。",
    "专注于当下，是通往未来的唯一路径。",
    "不要等待机会，而要创造机会。",
    "极简不仅是视觉，更是心灵的秩序。",
    "宁静致远，专注则明。",
    "唯有内心安静，才能听见智慧的声音。",
    "流水不争先，争的是滔滔不绝。",
    "所有伟大的事业，都源于片刻的专注。"
];

const quoteText = document.getElementById('quote-text');
const fullscreenBtn = document.getElementById('fullscreen-btn');

/**
 * 随机更新励志语录
 */
function updateQuote() {
    const quote = QUOTES[Math.floor(Math.random() * QUOTES.length)];
    quoteText.parentElement.classList.remove('quote-fade');
    void quoteText.offsetWidth; // 触发重绘以运行动画
    quoteText.textContent = quote;
    quoteText.parentElement.classList.add('quote-fade');
}

/**
 * 切换全屏专注模式
 */
function toggleFullscreen() {
    if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => {
            console.error(`Error attempting to enable full-screen mode: ${err.message}`);
        });
    } else {
        if (document.exitFullscreen) {
            document.exitFullscreen();
        }
    }
}

fullscreenBtn.addEventListener('click', toggleFullscreen);

// 在计时开始时更新语录
function startTimer() {
    if (isRunning) return;

    updateQuote(); // 每次开始都换一句鸡汤

    if (Notification.permission === 'default') {
        Notification.requestPermission();
    }
    isRunning = true;
    startBtn.textContent = '暂停';
    startBtn.classList.add('running');

    timerId = setInterval(() => {
        timeLeft--;
        updateDisplay();

        if (timeLeft <= 0) {
            clearInterval(timerId);
            handleSessionComplete();
        }
    }, 1000);
}

function pauseTimer() {
    isRunning = false;
    clearInterval(timerId);
    startBtn.textContent = '开始';
    startBtn.classList.remove('running');
}

function resetTimer() {
    pauseTimer();
    timeLeft = MODES[currentMode];
    updateDisplay();
}

/**
 * 使用 Web Audio API 生成提示音
 */
function playCompleteSound() {
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const oscillator = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioCtx.destination);

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(880, audioCtx.currentTime); // A5
    oscillator.frequency.exponentialRampToValueAtTime(440, audioCtx.currentTime + 0.5); // A4

    gainNode.gain.setValueAtTime(0.1, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);

    oscillator.start();
    oscillator.stop(audioCtx.currentTime + 0.5);
}

// --- 任务清单逻辑 ---

function addTask() {
    const text = newTaskInput.value.trim();
    if (text) {
        const task = { id: Date.now(), text, completed: false };
        tasks.push(task);
        renderTask(task);
        saveTasksData();
        newTaskInput.value = '';
        taskInputContainer.style.display = 'none';
    }
}

function renderTask(task) {
    const li = document.createElement('li');
    li.className = `task-item ${task.completed ? 'completed' : ''}`;
    li.dataset.id = task.id;
    li.innerHTML = `
        <input type="checkbox" ${task.completed ? 'checked' : ''}>
        <span>${task.text}</span>
        <button class="delete-task">&times;</button>
    `;

    const checkbox = li.querySelector('input');
    checkbox.addEventListener('change', () => {
        task.completed = checkbox.checked;
        li.classList.toggle('completed', task.completed);
        saveTasksData();
    });

    const deleteBtn = li.querySelector('.delete-task');
    deleteBtn.addEventListener('click', () => {
        tasks = tasks.filter(t => t.id !== task.id);
        saveTasksData();
        li.style.opacity = '0';
        li.style.transform = 'translateY(5px)';
        setTimeout(() => li.remove(), 300);
    });

    taskList.appendChild(li);
}

// --- 事件监听 ---

startBtn.addEventListener('click', () => isRunning ? pauseTimer() : startTimer());
resetBtn.addEventListener('click', resetTimer);

modeBtns.forEach(btn => {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode));
});

settingsToggle.addEventListener('click', () => {
    settingsModal.classList.add('active');
    workInput.value = MODES.work / 60;
    shortInput.value = MODES.short / 60;
    longInput.value = MODES.long / 60;
});

closeModal.addEventListener('click', () => settingsModal.classList.remove('active'));
saveSettings.addEventListener('click', () => {
    MODES.work = parseInt(workInput.value) * 60;
    MODES.short = parseInt(shortInput.value) * 60;
    MODES.long = parseInt(longInput.value) * 60;
    autoStart = autoStartToggle.checked;

    localStorage.setItem('zenfocus_auto_start', autoStart);
    saveSettingsData();
    resetTimer();
    settingsModal.classList.remove('active');
});

addTaskBtn.addEventListener('click', () => {
    const isHidden = taskInputContainer.style.display === 'none';
    taskInputContainer.style.display = isHidden ? 'flex' : 'none';
    if (isHidden) newTaskInput.focus();
});

submitTaskBtn.addEventListener('click', addTask);
newTaskInput.addEventListener('keypress', (e) => e.key === 'Enter' && addTask());

// 初始化加载
loadData();
