const axios = require("axios");
const { HEADERS, REQUEST_TIMEOUT, DAYS_LOOKBACK } = require("./config");

/**
 * Fetch jobs from RemoteOK's free JSON API and filter by the user's query.
 *
 * @param {string} query - The job title / search term.
 */
async function scrapeRemoteOK(query) {
    const jobs = [];
    const url = "https://remoteok.com/api";

    console.log(`  🔍 RemoteOK: searching "${query}"`);

    try {
        const { data } = await axios.get(url, {
            headers: { ...HEADERS, Accept: "application/json" },
            timeout: REQUEST_TIMEOUT,
        });

        const listings = Array.isArray(data) && data.length > 1 ? data.slice(1) : data;
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - DAYS_LOOKBACK);

        // Build a pattern from the user's query words
        const queryWords = query.toLowerCase().split(/\s+/).filter(Boolean);

        for (const item of listings) {
            const textBlob = [
                item.position || "",
                item.company || "",
                item.description || "",
                ...(item.tags || []),
            ]
                .join(" ")
                .toLowerCase();

            // Match if ANY query word appears in the listing
            const matches = queryWords.some((word) => textBlob.includes(word));
            if (!matches) continue;

            const posted = item.date ? new Date(item.date) : null;
            if (posted && posted < cutoff) continue;

            jobs.push({
                title: item.position || "",
                company: item.company || "",
                location: "Remote",
                date_posted: item.date || "",
                url: item.url || `https://remoteok.com/remote-jobs/${item.id || ""}`,
                source: "RemoteOK",
                snippet: (item.description || "").replace(/\s+/g, " ").trim().slice(0, 200),
            });
        }
    } catch (err) {
        console.warn("  ⚠ RemoteOK API failed:", err.message);
    }

    console.log(`  ✓ RemoteOK → ${jobs.length} results`);
    return jobs;
}

module.exports = { scrapeRemoteOK };
