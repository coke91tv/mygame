class Player {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        
        // Base stats
        this.baseSpeed = 6;
        this.bonusSpeed = 0;
        this.fireRateModifier = 1.0;
        this.weaponLevel = 1;
        this.pierceCount = 0;
        this.bonusDamage = 0;
        
        this.shields = []; // Array of { active: true, regenTimer: 0 }
        this.shieldRegenInterval = 600; // 10 seconds at 60fps
        
        this.vampireLevel = 0;
        this.invulnTimer = 0; // I-frames

        this.isBlackAttr = false;
        
        this.health = 50; 
        this.radius = 15;
        this.shootTimer = 0;
        
        this.isDead = false;
        this.deathReason = ""; 
        
        this.edgeBurstActive = false;
        this.lastSwitchTime = 0;
        this.parryWindowMs = 200; 
    }

    get speed() {
        return this.baseSpeed + this.bonusSpeed;
    }

    switchPolarity() {
        this.isBlackAttr = !this.isBlackAttr;
        this.lastSwitchTime = Date.now();
    }

    update(keys, width, height, bullets, joystick) {
        if (this.isDead) return;

        let dx = 0;
        let dy = 0;

        if (keys['w'] || keys['ArrowUp']) dy -= this.speed;
        if (keys['s'] || keys['ArrowDown']) dy += this.speed;
        if (keys['a'] || keys['ArrowLeft']) dx -= this.speed;
        if (keys['d'] || keys['ArrowRight']) dx += this.speed;

        if (joystick && joystick.active) {
            dx += joystick.dx * this.speed;
            dy += joystick.dy * this.speed;
        }

        this.x += dx;
        this.y += dy;

        this.x = Math.max(this.radius, Math.min(width - this.radius, this.x));
        this.y = Math.max(this.radius, Math.min(height - this.radius, this.y));

        this.edgeBurstActive = (this.health >= 85 || this.health <= 15);

        // Independent Shield Regen Logic
        for (let s of this.shields) {
            if (!s.active) {
                s.regenTimer++;
                if (s.regenTimer >= this.shieldRegenInterval) {
                    s.active = true;
                    s.regenTimer = 0;
                }
            }
        }

        if (this.invulnTimer > 0) this.invulnTimer--;

        this.shootTimer++;
        
        let baseInterval = Math.max(5, 15 - this.weaponLevel * 2);
        baseInterval = Math.floor(baseInterval / this.fireRateModifier);
        const currentInterval = this.edgeBurstActive ? Math.max(3, Math.floor(8 / this.fireRateModifier)) : baseInterval;

        if (this.shootTimer >= currentInterval) {
            this.shootTimer = 0;
            
            const p = this.pierceCount;

            bullets.push(new Bullet(this.x - 8, this.y - this.radius, 0, -15, this.isBlackAttr, false, p, this.bonusDamage));
            bullets.push(new Bullet(this.x + 8, this.y - this.radius, 0, -15, this.isBlackAttr, false, p, this.bonusDamage));
            
            if (this.weaponLevel >= 2 || this.edgeBurstActive) {
                bullets.push(new Bullet(this.x - 12, this.y - this.radius, -3, -14, this.isBlackAttr, false, p, this.bonusDamage));
                bullets.push(new Bullet(this.x + 12, this.y - this.radius, 3, -14, this.isBlackAttr, false, p, this.bonusDamage));
            }
            
            if (this.weaponLevel >= 3 || this.edgeBurstActive) {
                bullets.push(new Bullet(this.x - 16, this.y - this.radius, -6, -13, this.isBlackAttr, false, p, this.bonusDamage));
                bullets.push(new Bullet(this.x + 16, this.y - this.radius, 6, -13, this.isBlackAttr, false, p, this.bonusDamage));
            }
        }
    }

    takeHit(amount, isBlackAttr, isRed = false) {
        if (this.isDead) return false;
        if (this.invulnTimer > 0) return "immune";

        if (isRed) {
            // Red bullets always damage! They push your core away from 50 (towards 0 or 100)
            const activeShield = this.shields.find(s => s.active);
            if (activeShield) {
                activeShield.active = false;
                activeShield.regenTimer = 0;
                this.invulnTimer = 30; 
                return "hit"; 
            } else {
                if (this.health >= 50) this.health += amount; // Push to Overload
                else this.health -= amount; // Push to Depletion
                this.invulnTimer = 30; 
                return "hit";
            }
        }

        // Parrying logic (switch color at exact moment)
        if (this.parryTimer > 0 && this.isBlackAttr === isBlackAttr) {
            return "parry"; 
        }

        // Damage calculation
        if (this.isBlackAttr === isBlackAttr) {
            this.health += amount; // heal
        } else {
            // Take damage
            const activeShield = this.shields.find(s => s.active);
            if (activeShield) {
                activeShield.active = false;
                activeShield.regenTimer = 0;
                this.invulnTimer = 30; // 0.5s i-frames
                return "hit"; // Blocked
            } else {
                this.health -= amount;
                this.invulnTimer = 30; // 0.5s i-frames
            }
        }

        // Check death
        if (this.health >= 100) {
            const activeShield = this.shields.find(s => s.active);
            if (activeShield) {
                this.health = 80; // Save from overload
                activeShield.active = false;
                activeShield.regenTimer = 0;
            } else {
                this.health = 100;
                this.isDead = true;
                this.deathReason = "核心过载 (达到 100%)";
            }
        } else if (this.health <= 0) {
            const activeShield = this.shields.find(s => s.active);
            if (activeShield) {
                this.health = 20; // Save from depletion
                activeShield.active = false;
                activeShield.regenTimer = 0;
            } else {
                this.health = 0;
                this.isDead = true;
                this.deathReason = "核心枯竭 (达到 0%)";
            }
        }
        
        return "hit";
    }

    draw(ctx) {
        if (this.isDead) return;

        ctx.save();
        ctx.translate(this.x, this.y);

        if (this.invulnTimer > 0 && Math.floor(Date.now() / 50) % 2 === 0) {
            ctx.globalAlpha = 0.5; // Flicker effect when invulnerable
        }

        // Draw Independent Shields
        for (let i = 0; i < this.shields.length; i++) {
            const s = this.shields[i];
            const radiusOffset = 15 + i * 6; // Concentric circles
            
            ctx.lineWidth = 3;
            if (s.active) {
                ctx.strokeStyle = '#00ffff';
                ctx.shadowColor = '#00ffff';
                ctx.shadowBlur = 10;
                ctx.beginPath();
                ctx.arc(0, 0, this.radius + radiusOffset, 0, Math.PI * 2);
                ctx.stroke();
            } else {
                const progress = s.regenTimer / this.shieldRegenInterval;
                ctx.strokeStyle = `rgba(0, 255, 255, 0.3)`;
                ctx.shadowBlur = 0;
                ctx.beginPath();
                ctx.arc(0, 0, this.radius + radiusOffset, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * progress));
                ctx.stroke();
            }
        }

        // Changed Black Color to Deep Violet for visibility
        const color = this.isBlackAttr ? '#2e004f' : '#ffffff';
        const glowColor = this.edgeBurstActive ? '#ff3333' : (this.isBlackAttr ? '#d100ff' : '#ffffff');

        ctx.fillStyle = color;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = this.edgeBurstActive ? 30 : 15;

        ctx.beginPath();
        ctx.moveTo(0, -this.radius - 5);
        ctx.lineTo(this.radius + 5, this.radius);
        ctx.lineTo(-this.radius - 5, this.radius);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(0, 0, 5, 0, Math.PI * 2);
        ctx.fill();

        // Draw Health Text
        ctx.fillStyle = this.isBlackAttr ? '#d100ff' : '#00ffff';
        ctx.font = '12px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`${Math.floor(this.health)}%`, 0, this.radius + 15);

        ctx.restore();
    }
}
