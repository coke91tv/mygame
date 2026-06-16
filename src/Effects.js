class Particle {
    constructor(x, y, color, isBlackAttr) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.isBlackAttr = isBlackAttr;
        
        // Random velocity
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 5 + 1;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        
        this.life = 1.0; // 1.0 to 0.0
        this.decay = Math.random() * 0.02 + 0.01;
        this.size = Math.random() * 3 + 1;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.life -= this.decay;
        this.vx *= 0.95; // friction
        this.vy *= 0.95;
    }

    draw(ctx) {
        if (this.life <= 0) return;
        
        ctx.save();
        ctx.globalAlpha = this.life;
        
        ctx.fillStyle = this.color;
        if (this.isBlackAttr) {
            ctx.shadowColor = '#9d00ff';
            ctx.shadowBlur = 10;
        } else {
            ctx.shadowColor = '#ffffff';
            ctx.shadowBlur = 10;
        }

        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

class Shockwave {
    constructor(x, y, color) {
        this.x = x;
        this.y = y;
        this.color = color;
        this.radius = 10;
        this.maxRadius = 300;
        this.speed = 15;
        this.life = 1.0;
        this.decay = 0.05;
    }

    update() {
        this.radius += this.speed;
        this.life -= this.decay;
    }

    draw(ctx) {
        if (this.life <= 0) return;
        ctx.globalAlpha = this.life;
        ctx.strokeStyle = this.color;
        ctx.lineWidth = 10 * this.life;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1.0;
    }
}

class FloatingText {
    constructor(x, y, text, color) {
        this.x = x;
        this.y = y;
        this.text = text;
        this.color = color;
        this.life = 1.0;
        this.vy = -1; // float upwards
    }

    update() {
        this.y += this.vy;
        this.life -= 0.02;
    }

    draw(ctx) {
        if (this.life <= 0) return;
        ctx.globalAlpha = this.life;
        ctx.font = 'bold 16px Orbitron, sans-serif';
        ctx.textAlign = 'center';
        
        // Use stroke for outline instead of expensive shadowBlur
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.strokeText(this.text, this.x, this.y);
        
        ctx.fillStyle = this.color;
        ctx.fillText(this.text, this.x, this.y);
        ctx.globalAlpha = 1.0;
    }
}

class Effects {
    constructor() {
        this.particles = [];
        this.shockwaves = [];
        this.floatingTexts = [];
        this.screenShake = 0;
    }

    createFloatingText(x, y, text, color) {
        this.floatingTexts.push(new FloatingText(x, y + (Math.random() * 10 - 5), text, color));
    }

    createShockwave(x, y, color) {
        this.shockwaves.push(new Shockwave(x, y, color));
    }

    createExplosion(x, y, color, isBlackAttr, count = 20) {
        for (let i = 0; i < count; i++) {
            this.particles.push(new Particle(x, y, color, isBlackAttr));
        }
    }

    triggerShake(intensity = 10) {
        this.screenShake = intensity;
    }

    update() {
        // Update particles
        for (let i = this.particles.length - 1; i >= 0; i--) {
            this.particles[i].update();
            if (this.particles[i].life <= 0) {
                this.particles.splice(i, 1);
            }
        }

        // Dampen screen shake
        if (this.screenShake > 0) {
            this.screenShake *= 0.9;
            if (this.screenShake < 0.5) this.screenShake = 0;
        }

        // Update shockwaves
        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            this.shockwaves[i].update();
            if (this.shockwaves[i].life <= 0) {
                this.shockwaves.splice(i, 1);
            }
        }

        // Update floating texts
        for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
            this.floatingTexts[i].update();
            if (this.floatingTexts[i].life <= 0) {
                this.floatingTexts.splice(i, 1);
            }
        }
    }

    draw(ctx) {
        for (let s of this.shockwaves) s.draw(ctx);
        for (let p of this.particles) p.draw(ctx);
        for (let t of this.floatingTexts) t.draw(ctx);
    }
    
    applyShake(ctx) {
        if (this.screenShake > 0) {
            const dx = (Math.random() - 0.5) * this.screenShake;
            const dy = (Math.random() - 0.5) * this.screenShake;
            ctx.translate(dx, dy);
        }
    }
}
