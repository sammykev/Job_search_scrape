const { scrapeDuckDuckGo } = require("./duckduckgo");
const { scrapeLinkedIn } = require("./linkedin");
const { scrapeIndeed } = require("./indeed");
const { scrapeJobberman } = require("./jobberman");
const { scrapeRemoteOK } = require("./remoteok");
const { scrapeArbeitnow } = require("./arbeitnow");
const { searchWeb } = require("./search");

/**
 * Remove duplicate jobs based on normalised (title, company).
 */
function deduplicateJobs(jobs) {
    const seen = new Set();
    return jobs.filter((job) => {
        const key = `${job.title.toLowerCase().trim()}|||${job.company.toLowerCase().trim()}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
    });
}

/**
 * Run all scrapers for the given *query* (job title) and return
 * a de-duplicated list of jobs.
 *
 * @param {string} query - The job title / search term provided by the user.
 */
async function collectAllJobs(query) {
    const allJobs = [];

    console.log(`\n══════════════════════════════════════════`);
    console.log(`  Scraping "The Internet" for: "${query}"`);
    console.log(`══════════════════════════════════════════`);

    // Run ALL scrapers concurrently for speed
    const results = await Promise.allSettled([
        scrapeLinkedIn(query),
        scrapeRemoteOK(query),
        scrapeArbeitnow(query),
        scrapeJobberman(query),
        scrapeIndeed(query),
        scrapeDuckDuckGo(query),
        searchWeb(query), // New generic web search
    ]);

    for (const result of results) {
        if (result.status === "fulfilled") {
            allJobs.push(...result.value);
        }
    }

    const unique = deduplicateJobs(allJobs);
    console.log(`\n📊 Total raw: ${allJobs.length}  |  After dedup: ${unique.length}`);
    return unique;
}

module.exports = { collectAllJobs };
