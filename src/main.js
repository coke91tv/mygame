const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
let width, height;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}
window.addEventListener('resize', resize);
resize();

// Game State
let player;
let bullets = [];
let enemies = [];
let effects = new Effects(); // Initialize here so gameLoop doesn't crash on load
let score = 0;
let keys = {};
let gameState = 'START'; // START, PLAYING, UPGRADE, GAMEOVER
let enemySpawnTimer = 0;
let timeScale = 1.0; 
let slowMoTimer = 0;
let globalDifficultyMultiplier = 1.0;
let lastBossScore = 0;

// Mobile joystick state
const joystick = { active: false, id: null, startX: 0, startY: 0, dx: 0, dy: 0 };

let xpNeeded = 500;

// UI Elements
const uiHealthFill = document.getElementById('player-health-fill');
const uiScore = document.getElementById('score');
const uiLevel = document.getElementById('level');
const uiBurstWarning = document.getElementById('burst-warning');
const uiGameOver = document.getElementById('game-over');
const uiGameOverReason = document.getElementById('game-over-reason');
const uiFinalScore = document.getElementById('final-score');

// Mobile Controls UI
const uiMobileControls = document.getElementById('mobile-controls');
const uiTopBar = document.getElementById('top-bar');
const restartBtn = document.getElementById('restart-btn');

const uiStartMenu = document.getElementById('start-menu');
const diffButtons = document.querySelectorAll('.diff-btn');

const uiUpgradeMenu = document.getElementById('upgrade-menu');
const uiUpgradeCards = document.getElementById('upgrade-cards');

const uiXpFill = document.getElementById('xp-bar-fill');
const uiXpLabel = document.getElementById('xp-label');

// Start Menu Binding
diffButtons.forEach(btn => {
    btn.addEventListener('click', (e) => {
        globalDifficultyMultiplier = parseFloat(e.target.dataset.diff);
        uiStartMenu.classList.add('hidden');
        uiTopBar.classList.remove('hidden');
        initGame();
        gameState = 'PLAYING';
    });
});

function initGame() {
    player = new Player(width / 2, height - 100);
    player.xp = 0;
    player.level = 1;
    xpNeeded = 500;
    
    bullets = [];
    enemies = [];
    effects = new Effects();
    score = 0;
    lastBossScore = 0;
    
    timeScale = 1.0;
    slowMoTimer = 0;
    keys = {};
    
    uiGameOver.classList.add('hidden');
    uiUpgradeMenu.classList.add('hidden');
    restartBtn.blur();
    updateUI();
}

window.addEventListener('keydown', (e) => {
    if (e.code === 'Space') e.preventDefault();
    keys[e.key] = true;
    
    if (e.code === 'Space' && gameState === 'PLAYING') {
        player.switchPolarity();
    }
    
    if ((e.code === 'KeyP' || e.code === 'Escape') && (gameState === 'PLAYING' || gameState === 'PAUSED')) {
        togglePause();
    }
});

window.addEventListener('keyup', (e) => {
    keys[e.key] = false;
});

// Mobile Touch Handling (Visible Controls)
const joystickZone = document.getElementById('joystick-zone');
const joystickStick = document.getElementById('joystick-stick');
const btnSwitch = document.getElementById('btn-switch-polarity');

if (joystickZone && btnSwitch) {
    joystickZone.addEventListener('touchstart', (e) => {
        if (gameState !== 'PLAYING') return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
            const touch = e.changedTouches[i];
            if (!joystick.active) {
                joystick.active = true;
                joystick.id = touch.identifier;
                joystick.startX = touch.clientX;
                joystick.startY = touch.clientY;
                joystick.dx = 0;
                joystick.dy = 0;
            }
        }
    }, { passive: false });

    joystickZone.addEventListener('touchmove', (e) => {
        if (!joystick.active) return;
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
            const touch = e.changedTouches[i];
            if (touch.identifier === joystick.id) {
                const deltaX = touch.clientX - joystick.startX;
                const deltaY = touch.clientY - joystick.startY;
                const dist = Math.hypot(deltaX, deltaY);
                const maxRadius = 40; 
                
                // Visual update for stick
                const visualDist = Math.min(dist, maxRadius);
                const angle = Math.atan2(deltaY, deltaX);
                const stickX = Math.cos(angle) * visualDist;
                const stickY = Math.sin(angle) * visualDist;
                joystickStick.style.transform = `translate(${stickX}px, ${stickY}px)`;
                
                if (dist > 0) {
                    const normalizedDist = visualDist / maxRadius;
                    joystick.dx = (deltaX / dist) * normalizedDist;
                    joystick.dy = (deltaY / dist) * normalizedDist;
                } else {
                    joystick.dx = 0;
                    joystick.dy = 0;
                }
            }
        }
    }, { passive: false });

    function endJoystick(e) {
        for (let i = 0; i < e.changedTouches.length; i++) {
            if (e.changedTouches[i].identifier === joystick.id) {
                joystick.active = false;
                joystick.dx = 0;
                joystick.dy = 0;
                joystick.id = null;
                joystickStick.style.transform = `translate(0px, 0px)`;
            }
        }
    }

    joystickZone.addEventListener('touchend', endJoystick);
    joystickZone.addEventListener('touchcancel', endJoystick);

    // Switch Polarity Button
    btnSwitch.addEventListener('touchstart', (e) => {
        if (gameState !== 'PLAYING') return;
        e.preventDefault();
        player.switchPolarity();
    }, { passive: false });
}

// Restart Game
document.getElementById('restart-btn').addEventListener('click', () => {
    document.getElementById('game-over').classList.add('hidden');
    
    // Reset submission form
    const btn = document.getElementById('submit-score-btn');
    const nameInput = document.getElementById('player-name');
    if (btn && nameInput) {
        btn.textContent = '上传成绩';
        btn.disabled = false;
        btn.style.borderColor = '#d100ff';
        btn.style.color = '#d100ff';
        nameInput.disabled = false;
        nameInput.value = '';
    }

    gameState = 'PLAYING';
    initGame();
});

// --- LEADERBOARD API LOGIC ---
async function fetchLeaderboard() {
    const list = document.getElementById('leaderboard-list');
    if (!list) return;
    list.innerHTML = '<li>数据同步中...</li>';
    try {
        const res = await fetch('/api/get-leaderboard');
        if (!res.ok) throw new Error('Network error');
        const data = await res.json();
        
        list.innerHTML = '';
        if (data.leaderboard && data.leaderboard.length > 0) {
            data.leaderboard.forEach((entry, index) => {
                const li = document.createElement('li');
                li.innerHTML = `<span>#${index + 1} ${entry.name}</span> <span style="color: #d100ff">${entry.score}</span>`;
                list.appendChild(li);
            });
        } else {
            list.innerHTML = '<li>暂无排名数据</li>';
        }
    } catch (e) {
        console.error('Failed to fetch leaderboard', e);
        list.innerHTML = '<li style="color: #ff3333">脱机模式 (未能连接 Vercel)</li>';
    }
}

async function submitScore() {
    const nameInput = document.getElementById('player-name');
    const name = nameInput.value.trim().toUpperCase();
    if (!name) return;

    const btn = document.getElementById('submit-score-btn');
    btn.disabled = true;
    btn.textContent = '上传中...';

    try {
        const res = await fetch('/api/submit-score', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name, score: Math.floor(score) })
        });
        
        if (res.ok) {
            btn.textContent = '成绩已记录!';
            btn.style.borderColor = '#00ffff';
            btn.style.color = '#00ffff';
            nameInput.disabled = true;
            fetchLeaderboard(); 
        } else {
            throw new Error('Server returned an error');
        }
    } catch (e) {
        console.error(e);
        btn.textContent = '连接失败, 点击重试';
        btn.disabled = false;
    }
}

const submitBtn = document.getElementById('submit-score-btn');
if (submitBtn) {
    submitBtn.addEventListener('click', submitScore);
}

// Fetch leaderboard on initial load
fetchLeaderboard();

// Upgrade System
const UPGRADE_POOL = [
    {
        id: 'weapon', icon: '🔫', title: '武器进化', desc: '增加弹道数量和火力覆盖范围。',
        apply: (p) => { p.weaponLevel = Math.min(3, p.weaponLevel + 1); }
    },
    {
        id: 'speed', icon: '⚡', title: '引擎过载', desc: '永久提升飞船的基础移动速度。',
        apply: (p) => { p.bonusSpeed += 1.5; }
    },
    {
        id: 'pierce', icon: '🌀', title: '穿甲弹', desc: '提升子弹穿透敌人的数量 (+1)。',
        apply: (p) => { p.pierceCount++; }
    },
    {
        id: 'firerate', icon: '⏱️', title: '急速射击', desc: '大幅度降低开火间隔，倾泻弹幕。',
        apply: (p) => { p.fireRateModifier += 0.2; }
    },
    {
        id: 'damage', icon: '💥', title: '聚能打击', desc: '大幅提升子弹的基础伤害 (+5)。',
        apply: (p) => { p.bonusDamage += 5; }
    },
    {
        id: 'shield', icon: '🛡️', title: '极性护盾', desc: '增加1个独立护盾(可自动恢复)，抵挡致命过载或伤害。',
        apply: (p) => { p.shields.push({ active: true, regenTimer: 0 }); }
    },
    {
        id: 'vampire', icon: '🦇', title: '核心吸血', desc: '攻击敌人可让您的核心稳定度缓慢恢复至 50% 的安全值。',
        apply: (p) => { p.vampireLevel++; }
    }
];

function triggerUpgradeMenu() {
    gameState = 'UPGRADE';
    uiUpgradeMenu.classList.remove('hidden');
    keys = {}; // clear inputs
    
    // Pick 3 unique upgrades
    let pool = [...UPGRADE_POOL];
    if (player.weaponLevel >= 3) pool = pool.filter(u => u.id !== 'weapon');
    
    // Shuffle and pick 3
    pool.sort(() => 0.5 - Math.random());
    const choices = pool.slice(0, 3);
    
    uiUpgradeCards.innerHTML = '';
    choices.forEach(choice => {
        const card = document.createElement('div');
        card.className = 'upgrade-card';
        card.innerHTML = `
            <div class="card-icon">${choice.icon}</div>
            <div class="card-title">${choice.title}</div>
            <div class="card-desc">${choice.desc}</div>
        `;
        card.addEventListener('click', () => {
            choice.apply(player);
            uiUpgradeMenu.classList.add('hidden');
            gameState = 'PLAYING';
            effects.createShockwave(player.x, player.y, '#00ffff'); // visually indicate upgrade taken
        });
        uiUpgradeCards.appendChild(card);
    });
}

function spawnEnemy() {
    // Check if boss is alive
    const isBossAlive = enemies.some(e => e.type === 'boss');
    
    // Boss spawn logic
    if (score - lastBossScore >= 15000 && !isBossAlive) {
        lastBossScore = score; // Sync to current score to guarantee a gap phase
        const dynamicDiff = globalDifficultyMultiplier * (1.0 + (score / 10000));
        
        // CLEAR THE STAGE: Destroy all normal enemies instantly for a 1v1 duel
        for (let i = 0; i < enemies.length; i++) {
            let e = enemies[i];
            effects.createExplosion(e.x, e.y, e.isBlackAttr ? '#d100ff' : '#ffffff', e.isBlackAttr, 15);
        }
        enemies.length = 0; 
        
        enemies.push(new Enemy(width / 2, -100, Math.random() > 0.5, 'boss', dynamicDiff));
        
        effects.createFloatingText(width / 2, height / 2, "警告：高能首领接近！", "#ff3333");
        return; // Don't spawn normal enemies this frame
    }

    if (isBossAlive) return; // Halt normal spawns during boss fight

    const baseInterval = Math.max(30, 90 - (score / 300)); // Slower spawn scaling
    const spawnChance = Math.min(0.08, 0.02 + (score / 100000));
    
    enemySpawnTimer++;
    if (enemySpawnTimer > baseInterval && Math.random() < spawnChance) {
        enemySpawnTimer = 0;
        const x = Math.random() * (width - 40) + 20;
        const isBlackAttr = Math.random() > 0.5;
        
        // Type distribution based on score
        let type = 'basic';
        const r = Math.random();
        if (score > 10000 && r > 0.8) type = 'pulse';
        else if (score > 5000 && r > 0.6) type = 'tracker';
        else if (score > 2000 && r > 0.4) type = 'shielded';

        const dynamicDiff = globalDifficultyMultiplier * (1.0 + (score / 10000));
        enemies.push(new Enemy(x, -30, isBlackAttr, type, dynamicDiff));
    }
}

function triggerPerfectParry(x, y, isBlackAttr) {
    const color = isBlackAttr ? '#d100ff' : '#ffffff';
    effects.createShockwave(x, y, color);
    effects.triggerShake(15);
    score += 500; 
    player.xp += 500;
    
    timeScale = 0.2;
    slowMoTimer = 60; 

    const parryRadius = 300;
    for (let i = bullets.length - 1; i >= 0; i--) {
        if (bullets[i].isEnemy) {
            const dist = Math.hypot(bullets[i].x - player.x, bullets[i].y - player.y);
            if (dist < parryRadius) {
                effects.createExplosion(bullets[i].x, bullets[i].y, color, isBlackAttr, 5);
                bullets.splice(i, 1);
            }
        }
    }
}

function checkCollisions() {
    for (let i = bullets.length - 1; i >= 0; i--) {
        let b = bullets[i];
        let bulletRemoved = false;

        if (b.isEnemy) {
            const dx = player.x - b.x;
            const dy = player.y - b.y;
            const rSum = player.radius + b.radius;
            
            if (Math.abs(dx) > rSum || Math.abs(dy) > rSum) continue;
            
            if (dx*dx + dy*dy < rSum*rSum) {
                const hitResult = player.takeHit(b.damage, b.isBlackAttr, b.isRed);
                if (hitResult === "immune") continue;
                
                if (hitResult === "parry") {
                    triggerPerfectParry(player.x, player.y, b.isBlackAttr);
                    effects.createFloatingText(player.x, player.y - 20, "PARRY!", "#ffff00");
                } else if (hitResult === "hit") {
                    effects.triggerShake(5);
                    effects.createExplosion(b.x, b.y, b.isBlackAttr ? '#d100ff' : '#ffffff', b.isBlackAttr, 5);
                    
                    if (player.shields.some(s => s.active) || (b.isBlackAttr === player.isBlackAttr)) {
                        // Shield block or Healing
                        effects.createFloatingText(player.x, player.y - 20, `+${Math.floor(b.damage)}`, "#00ff00");
                    } else {
                        // Damage
                        effects.createFloatingText(player.x, player.y - 20, `-${Math.floor(b.damage)}`, "#ff3333");
                    }
                }
                
                bullets.splice(i, 1);
                continue;
            }
        } else {
            for (let j = enemies.length - 1; j >= 0; j--) {
                let e = enemies[j];
                
                // If piercing, check if already hit
                if (b.hitEnemies.has(e)) continue;

                const dx = e.x - b.x;
                const dy = e.y - b.y;
                const rSum = e.radius + b.radius;
                
                if (Math.abs(dx) > rSum || Math.abs(dy) > rSum) continue;

                if (dx*dx + dy*dy < rSum*rSum) {
                    const killed = e.takeHit(b.damage, b.isBlackAttr);
                    
                    b.hitEnemies.add(e);
                    if (b.hitEnemies.size > b.pierceLimit) {
                        bulletRemoved = true;
                    }

                    effects.createExplosion(b.x, b.y, b.isBlackAttr ? '#d100ff' : '#ffffff', b.isBlackAttr, 5);
                    effects.createFloatingText(e.x, e.y, Math.floor(b.damage * 1.5), b.isBlackAttr === e.isBlackAttr ? "#00ff00" : "#ff3333");
                    
                    // Vampirism logic
                    if (player.vampireLevel > 0) {
                        const healAmount = player.vampireLevel * 0.2; // Nerfed from 0.8
                        if (player.health > 50) {
                            player.health = Math.max(50, player.health - healAmount);
                        } else if (player.health < 50) {
                            player.health = Math.min(50, player.health + healAmount);
                        }
                    }

                    if (killed) {
                        effects.triggerShake(8);
                        effects.createExplosion(e.x, e.y, e.isBlackAttr ? '#d100ff' : '#ffffff', e.isBlackAttr, 30);
                        score += e.points;
                        player.xp += e.points;
                        enemies.splice(j, 1);
                    }
                    
                    if (bulletRemoved) break;
                }
            }
            if (bulletRemoved) bullets.splice(i, 1);
        }
    }

    for (let j = enemies.length - 1; j >= 0; j--) {
        let e = enemies[j];
        const dx = e.x - player.x;
        const dy = e.y - player.y;
        const rSum = e.radius + player.radius;
        
        if (Math.abs(dx) > rSum || Math.abs(dy) > rSum) continue;
        
        if (dx*dx + dy*dy < rSum*rSum) {
            const hitResult = player.takeHit(20, e.isBlackAttr);
            if (hitResult !== "immune") {
                effects.triggerShake(15);
                effects.createExplosion(e.x, e.y, e.isBlackAttr ? '#d100ff' : '#ffffff', e.isBlackAttr, 30);
                if (e.type !== 'boss') {
                    e.markedForDeletion = true;
                }
            }
        }
    }
}

function updateUI() {
    if (gameState === 'START') return;

    uiScore.innerText = `分数: ${score}`;
    uiLevel.innerText = `等级: ${player.level} | 武器: ${player.weaponLevel}`;

    // XP Bar
    const xpPercent = Math.min(100, (player.xp / xpNeeded) * 100);
    uiXpFill.style.width = `${xpPercent}%`;
    uiXpLabel.innerText = `经验: ${player.xp} / ${xpNeeded}`;

    if (player.edgeBurstActive) {
        uiBurstWarning.classList.remove('hidden');
    } else {
        uiBurstWarning.classList.add('hidden');
    }

    uiHealthFill.style.width = `${player.health}%`;
    
    if (player.isBlackAttr) {
        uiHealthFill.style.background = '#2e004f';
        uiHealthFill.style.boxShadow = '0 0 15px #d100ff';
    } else {
        uiHealthFill.style.background = '#ffffff';
        uiHealthFill.style.boxShadow = '0 0 15px #ffffff';
    }

    if (player.health >= 85 || player.health <= 15) {
        uiHealthFill.style.background = '#ff3333'; 
        uiHealthFill.style.boxShadow = '0 0 30px #ff3333';
    }

    const currentIsMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    if (currentIsMobile && uiMobileControls) {
        if (gameState === 'PLAYING') {
            uiMobileControls.classList.remove('hidden');
        } else {
            uiMobileControls.classList.add('hidden');
        }
    } else if (uiMobileControls) {
        uiMobileControls.classList.add('hidden');
    }
}

function gameLoop() {
    ctx.fillStyle = `rgba(26, 28, 35, 1)`; 
    ctx.fillRect(0, 0, width, height);
    
    ctx.save();
    effects.applyShake(ctx);

    if (gameState === 'START') {
        effects.update();
        effects.draw(ctx);
        ctx.restore();
        requestAnimationFrame(gameLoop);
        return;
    }

    if (slowMoTimer > 0) {
        slowMoTimer--;
        if (slowMoTimer <= 0) timeScale = 1.0;
    }

    if (gameState === 'PLAYING') {
        const shouldUpdate = timeScale === 1.0 || (Math.random() < timeScale);
        
        if (shouldUpdate) {
            player.update(keys, width, height, bullets, joystick);
            spawnEnemy();

            for (let i = enemies.length - 1; i >= 0; i--) {
                enemies[i].update(width, height, bullets, player);
                if (enemies[i].markedForDeletion) enemies.splice(i, 1);
            }

            for (let i = bullets.length - 1; i >= 0; i--) {
                bullets[i].update(width, height);
                const b = bullets[i];
                if (b.markedForDeletion) {
                    if (b.isHoming && b.lifeTimer >= b.maxLife) {
                        effects.createExplosion(b.x, b.y, '#ff3333', false, 15);
                    }
                    bullets.splice(i, 1);
                }
            }

            checkCollisions();
            effects.update();

            // Check level up!
            if (player.xp >= xpNeeded) {
                player.xp -= xpNeeded;
                xpNeeded = Math.floor(xpNeeded * 1.2 + 100); // Faster curve
                player.level++;
                triggerUpgradeMenu();
            }
        }

        if (player.isDead) {
            gameState = 'GAMEOVER';
            effects.triggerShake(20);
            effects.createExplosion(player.x, player.y, player.isBlackAttr ? '#d100ff' : '#ffffff', player.isBlackAttr, 50);
            
            uiGameOverReason.innerText = player.deathReason;
            uiFinalScore.innerText = score;
            uiGameOver.classList.remove('hidden');
        }
    } else if (gameState === 'UPGRADE' || gameState === 'GAMEOVER') {
        effects.update();
    }

    for (let e of enemies) e.draw(ctx);
    for (let b of bullets) b.draw(ctx);
    if (!player.isDead && gameState !== 'START') player.draw(ctx);
    effects.draw(ctx);

    ctx.restore();
    updateUI();

    requestAnimationFrame(gameLoop);
}

// Start immediately loops, waiting for user to click difficulty
gameLoop();

// Pause Logic
const uiPauseMenu = document.getElementById('pause-menu');
const btnPause = document.getElementById('pause-btn');
const btnResume = document.getElementById('resume-btn');

function handlePauseClick(e) {
    if (e && e.type === 'touchstart') e.preventDefault();
    togglePause();
}

btnPause.addEventListener('click', handlePauseClick);
btnPause.addEventListener('touchstart', handlePauseClick, {passive: false});

btnResume.addEventListener('click', handlePauseClick);
btnResume.addEventListener('touchstart', handlePauseClick, {passive: false});

function togglePause() {
    if (gameState === 'PLAYING') {
        gameState = 'PAUSED';
        uiPauseMenu.classList.remove('hidden');
    } else if (gameState === 'PAUSED') {
        gameState = 'PLAYING';
        uiPauseMenu.classList.add('hidden');
    }
}
