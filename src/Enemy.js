class Enemy {
    constructor(x, y, isBlackAttr, type = 'basic', difficulty = 1.0) {
        this.x = x;
        this.y = y;
        this.isBlackAttr = isBlackAttr;
        this.type = type; // 'basic', 'shielded', 'tracker', 'pulse', 'boss'
        this.radius = type === 'boss' ? 100 : (type === 'pulse' ? 30 : 20); // Massive Boss
        this.health = (type === 'boss' ? 8000 : 50) * difficulty;
        this.maxHealth = this.health;
        this.damageMultiplier = difficulty;
        
        // Speed config based on type (NO difficulty multiplier)
        if (this.type === 'tracker') {
            this.vx = 0;
            this.vy = 2.5;
        } else if (this.type === 'pulse') {
            this.vx = (Math.random() - 0.5) * 1;
            this.vy = 0.5; // very slow
        } else if (this.type === 'boss') {
            this.vx = 1.0; // Strafe speed
            this.vy = 0.5; // Intro speed
        } else {
            this.vx = (Math.random() - 0.5) * 2;
            this.vy = Math.random() * 2 + 1.5; 
        }

        this.shootTimer = 0;
        if (this.type === 'boss') this.shootInterval = 90; // 1.5 seconds per shot
        else this.shootInterval = this.type === 'pulse' ? Math.max(40, 120 / difficulty) : Math.max(20, (Math.floor(Math.random() * 60) + 60) / difficulty); 
        
        this.markedForDeletion = false;
        
        // Point values (Doubled for faster early leveling)
        if (this.type === 'boss') this.points = 2000;
        else if (this.type === 'pulse') this.points = 600;
        else if (this.type === 'shielded') this.points = 400;
        else if (this.type === 'tracker') this.points = 300;
        else this.points = 200;
    }

    update(width, height, bullets, player) {
        // Movement logic
        if (this.type === 'boss') {
            // Boss enters from top, stops at y=150
            if (this.y < 150) {
                this.y += 2.0; // Fast intro
                return; // Do not shoot while entering the screen
            } else {
                this.x += this.vx;
                if (this.x < this.radius + 50 || this.x > width - this.radius - 50) {
                    this.vx *= -1; // Bounce off edges
                }
            }
        } else if (this.type === 'tracker' && player && !player.isDead) {
            if (this.x < player.x) this.x += 1.5;
            if (this.x > player.x) this.x -= 1.5;
            this.y += this.vy;
        } else {
            this.x += this.vx;
            this.y += this.vy;
        }

        if (this.type !== 'boss') {
            if (this.x < this.radius || this.x > width - this.radius) {
                this.vx *= -1;
            }
            if (this.y > height + this.radius) {
                this.markedForDeletion = true;
            }
        }

        // Shooting
        this.shootTimer++;
        if (this.shootTimer >= this.shootInterval) {
            this.shootTimer = 0;
            
            const dmg = 8 * this.damageMultiplier;

            if (this.type === 'boss') {
                // Boss ONLY shoots one massive red homing bullet
                const redDmg = 25 * this.damageMultiplier; 
                const homingB = new Bullet(this.x, this.y + this.radius, 0, 2, false, true, 0, redDmg - 10);
                homingB.isHoming = true;
                homingB.isRed = true; 
                homingB.radius = 15; // HUGE
                homingB.target = player;
                bullets.push(homingB);
            } else if (this.type === 'pulse') {
                // Shoot ring of 8 bullets
                for (let angle = 0; angle < Math.PI * 2; angle += Math.PI / 4) {
                    const bx = Math.cos(angle) * 4;
                    const by = Math.sin(angle) * 4;
                    bullets.push(new Bullet(this.x, this.y, bx, by, this.isBlackAttr, true, 0, dmg - 10));
                }
            } else if (this.type !== 'tracker') {
                // Basic and shielded shoot straight down
                bullets.push(new Bullet(this.x, this.y + this.radius, 0, 6, this.isBlackAttr, true, 0, dmg - 10));
            }
        }
    }

    takeHit(amount, isBlackAttr) {
        // Shield logic: only matching color damages the shield (adds or subtracts health effectively, but we'll say it must match color to do ANY damage)
        if (this.type === 'shielded') {
            if (this.isBlackAttr !== isBlackAttr) {
                // Wrong color against shield! Deflected!
                return false; 
            }
        }

        // Normal damage application
        if (this.isBlackAttr === isBlackAttr) {
            this.health += amount * 1.5; 
        } else {
            this.health -= amount * 1.5; 
        }

        if (this.health >= this.maxHealth * 2 || this.health <= 0) {
            this.markedForDeletion = true;
            return true; 
        }
        return false;
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);

        const color = this.isBlackAttr ? '#2e004f' : '#ffffff';
        const glowColor = this.isBlackAttr ? '#d100ff' : '#ffffff';

        // Draw Shield
        if (this.type === 'shielded') {
            ctx.strokeStyle = color;
            ctx.shadowColor = glowColor;
            ctx.shadowBlur = 20;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, this.radius + 10, 0, Math.PI * 2);
            ctx.stroke();
        }

        ctx.fillStyle = color;
        ctx.shadowColor = glowColor;
        ctx.shadowBlur = 15;

        // Draw shape based on type
        ctx.save();
        ctx.beginPath();
        if (this.type === 'boss') {
            // Giant spinning hexagonal boss
            ctx.rotate(Date.now() / 1000); // Slow rotation
            for (let i = 0; i < 8; i++) {
                const angle = i * Math.PI / 4;
                ctx.lineTo(Math.cos(angle) * this.radius, Math.sin(angle) * this.radius);
            }
        } else if (this.type === 'pulse') {
            // Octagon
            for (let i = 0; i < 8; i++) {
                const angle = i * Math.PI / 4;
                ctx.lineTo(Math.cos(angle) * this.radius, Math.sin(angle) * this.radius);
            }
        } else if (this.type === 'tracker') {
            // Downward pointing arrow
            ctx.moveTo(0, this.radius);
            ctx.lineTo(-this.radius, -this.radius);
            ctx.lineTo(0, -this.radius / 2);
            ctx.lineTo(this.radius, -this.radius);
        } else {
            // Diamond for basic/shielded
            ctx.moveTo(0, -this.radius);
            ctx.lineTo(this.radius, 0);
            ctx.lineTo(0, this.radius);
            ctx.lineTo(-this.radius, 0);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();

        ctx.fillStyle = '#ffffff';
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, Math.PI * 2);
        ctx.fill();

        // Health bar
        if (this.type !== 'boss') {
            ctx.translate(0, -this.radius - 15);
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fillRect(-15, 0, 30, 4);
            ctx.fillStyle = color;
            ctx.shadowBlur = 5;
            ctx.shadowColor = glowColor;
            ctx.fillRect(-15, 0, 30 * (this.health / this.maxHealth), 4);

            // Health Text
            ctx.shadowBlur = 0;
            ctx.fillStyle = color;
            ctx.font = '10px Orbitron, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(Math.floor(this.health), 0, -5);
        } else {
            // Boss Health Bar (Huge at the top of enemy)
            ctx.translate(0, -this.radius - 40);
            ctx.fillStyle = 'rgba(255,255,255,0.2)';
            ctx.fillRect(-80, 0, 160, 12);
            ctx.fillStyle = color;
            ctx.shadowBlur = 10;
            ctx.shadowColor = glowColor;
            ctx.fillRect(-80, 0, 160 * (this.health / this.maxHealth), 12);

            ctx.shadowBlur = 0;
            ctx.fillStyle = '#ff3333';
            ctx.font = 'bold 20px Orbitron, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(`首领血量: ${Math.floor(this.health)}`, 0, -10);
        }

        ctx.restore();
    }
}
