import { kv, createClient } from '@vercel/kv';

const db = process.env.UPSTASH_REDIS_REST_URL ? createClient({
    url: process.env.UPSTASH_REDIS_REST_URL,
    token: process.env.UPSTASH_REDIS_REST_TOKEN,
}) : kv;

export default async function handler(req, res) {
    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        // Fetch top 10 scores from the 'leaderboard' sorted set
        const topScores = await db.zrange('leaderboard', 0, 9, { rev: true, withScores: true });
        
        const leaderboard = [];
        if (topScores && topScores.length > 0) {
            // @vercel/kv typically returns an array of objects when withScores is true
            if (typeof topScores[0] === 'object') {
                for (const item of topScores) {
                    leaderboard.push({ name: item.member, score: item.score });
                }
            } else {
                // Fallback if it returns alternating array [member, score, member, score]
                for (let i = 0; i < topScores.length; i += 2) {
                    leaderboard.push({ name: topScores[i], score: topScores[i + 1] });
                }
            }
        }

        return res.status(200).json({ leaderboard });
    } catch (error) {
        console.error(error);
        return res.status(500).json({ error: 'Internal Server Error' });
    }
}
