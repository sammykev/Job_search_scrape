const express = require("express");
const path = require("path");
const cors = require("cors");
const { collectAllJobs } = require("./scrapers/index");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

// ── In-memory cache — keyed per query (5-minute TTL) ────────
const queryCache = new Map();
const CACHE_TTL = 5 * 60 * 1000;

function getCached(query) {
    const entry = queryCache.get(query.toLowerCase());
    if (entry && Date.now() - entry.timestamp < CACHE_TTL) return entry.data;
    return null;
}

// ── API Routes ──────────────────────────────────────────────

app.get("/api/jobs", async (req, res) => {
    const query = (req.query.query || "").trim();

    if (!query) {
        return res.status(400).json({
            success: false,
            error: "Please provide a job title to search for.",
        });
    }

    try {
        let jobs;
        const cached = getCached(query);

        if (cached) {
            console.log(`📦 Cache hit for "${query}"`);
            jobs = cached;
        } else {
            console.log(`🔄 Searching the internet for "${query}"...`);
            jobs = await collectAllJobs(query);
            queryCache.set(query.toLowerCase(), { data: jobs, timestamp: Date.now() });
            console.log(`✅ Found ${jobs.length} results for "${query}"`);
        }

        res.json({
            success: true,
            query,
            count: jobs.length,
            cached: !!cached,
            jobs,
        });
    } catch (err) {
        console.error("❌ Search error:", err.message);
        res.status(500).json({
            success: false,
            error: "Search failed. Please try again.",
        });
    }
});

app.post("/api/cache/clear", (req, res) => {
    queryCache.clear();
    res.json({ success: true, message: "Cache cleared" });
});

// ── Start ───────────────────────────────────────────────────
app.listen(PORT, () => {
    console.log(`
╔══════════════════════════════════════════════════════════╗
║     Job Scraper — Search the Internet                   ║
║     Server running at http://localhost:${PORT}              ║
╚══════════════════════════════════════════════════════════╝
  `);
});
