class Bullet {
    constructor(x, y, vx, vy, isBlackAttr, isEnemy, pierceLimit = 0, bonusDamage = 0) {
        this.x = x;
        this.y = y;
        this.vx = vx;
        this.vy = vy;
        this.isBlackAttr = isBlackAttr;
        this.isEnemy = isEnemy;
        this.pierceLimit = pierceLimit; // 0 means hits 1 enemy, 1 means hits 2 enemies, etc
        this.hitEnemies = new Set(); 
        
        this.isHoming = false;
        this.target = null;
        this.isRed = false; // New Red Bullet type
        this.lifeTimer = 0;
        this.maxLife = 180; // 3 seconds at 60fps
        
        this.radius = 4;
        this.damage = 10 + bonusDamage; 
        this.markedForDeletion = false;
    }

    update(width, height) {
        if (this.isHoming) {
            this.lifeTimer++;
            if (this.lifeTimer >= this.maxLife) {
                this.markedForDeletion = true;
                return;
            }
            
            if (this.target && !this.target.isDead) {
                // Homing steering logic
                const dx = this.target.x - this.x;
                const dy = this.target.y - this.y;
                const dist = Math.hypot(dx, dy);
                if (dist > 0) {
                    const desiredVx = (dx / dist) * 4; // Max speed 4
                    const desiredVy = (dy / dist) * 4;
                    // Steer
                    this.vx += (desiredVx - this.vx) * 0.05;
                    this.vy += (desiredVy - this.vy) * 0.05;
                }
            }
        }

        this.x += this.vx;
        this.y += this.vy;

        // Delete if out of bounds
        if (this.x < -50 || this.x > width + 50 || this.y < -50 || this.y > height + 50) {
            this.markedForDeletion = true;
        }
    }

    draw(ctx) {
        let color = this.isBlackAttr ? '#2e004f' : '#ffffff';
        let glowColor = this.isBlackAttr ? 'rgba(209, 0, 255, 0.4)' : 'rgba(255, 255, 255, 0.4)';

        if (this.isRed) {
            color = '#ff3333';
            glowColor = 'rgba(255, 50, 50, 0.6)';
        }

        // Simulated glow (fast)
        ctx.fillStyle = glowColor;
        ctx.beginPath();
        if (this.isEnemy) {
            ctx.arc(this.x, this.y, this.radius + 3, 0, Math.PI * 2);
        } else {
            ctx.ellipse(this.x, this.y, this.radius + 2, (this.radius * 3) + 2, 0, 0, Math.PI * 2);
        }
        ctx.fill();

        // Core
        ctx.fillStyle = color;
        ctx.beginPath();
        if (this.isEnemy) {
            ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        } else {
            ctx.ellipse(this.x, this.y, this.radius, this.radius * 3, 0, 0, Math.PI * 2);
        }
        ctx.fill();
        // Inner core
        ctx.fillStyle = '#ffffff';
        ctx.shadowBlur = 0;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius - 1, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }
}
