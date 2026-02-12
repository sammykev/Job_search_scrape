const axios = require("axios");
const { HEADERS, REQUEST_TIMEOUT, DAYS_LOOKBACK } = require("./config");

/**
 * Fetch jobs from Arbeitnow's free JSON API and filter by the user's query.
 *
 * @param {string} query - The job title / search term.
 */
async function scrapeArbeitnow(query) {
    const jobs = [];
    const url = "https://www.arbeitnow.com/api/job-board-api";

    console.log(`  🔍 Arbeitnow: searching "${query}"`);

    try {
        const { data } = await axios.get(url, {
            headers: HEADERS,
            timeout: REQUEST_TIMEOUT,
        });

        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - DAYS_LOOKBACK);

        // Build a pattern from the user's query words
        const queryWords = query.toLowerCase().split(/\s+/).filter(Boolean);

        for (const item of data.data || []) {
            const textBlob = [
                item.title || "",
                item.company_name || "",
                item.description || "",
                ...(item.tags || []),
            ]
                .join(" ")
                .toLowerCase();

            const matches = queryWords.some((word) => textBlob.includes(word));
            if (!matches) continue;

            let dateStr = "";
            if (item.created_at) {
                const dt = new Date(item.created_at * 1000);
                if (dt < cutoff) continue;
                dateStr = dt.toISOString().split("T")[0];
            }

            jobs.push({
                title: item.title || "",
                company: item.company_name || "",
                location: item.location || "",
                date_posted: dateStr,
                url: item.url || "",
                source: "Arbeitnow",
                snippet: (item.description || "").replace(/\s+/g, " ").trim().slice(0, 200),
            });
        }
    } catch (err) {
        console.warn("  ⚠ Arbeitnow API failed:", err.message);
    }

    console.log(`  ✓ Arbeitnow → ${jobs.length} results`);
    return jobs;
}

module.exports = { scrapeArbeitnow };
