import { kv, createClient } from '@vercel/kv';

const db = process.env.UPSTASH_REDIS_REST_URL ? createClient({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
}) : kv;

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const { name, score } = req.body;
        
        if (!name || typeof score !== 'number') {
            return res.status(400).json({ error: 'Invalid input' });
        }

        // Sanitize name (max 8 chars, uppercase)
        const cleanName = String(name).substring(0, 8).toUpperCase().trim();

        // Check if player already has a higher score
        const existingScore = await db.zscore('leaderboard', cleanName);
        
        if (existingScore === null || score > existingScore) {
            // Add or update score in sorted set
            await db.zadd('leaderboard', { score: score, member: cleanName });
        }

        return res.status(200).json({ success: true, name: cleanName, score });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
