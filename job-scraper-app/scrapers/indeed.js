const axios = require("axios");
const cheerio = require("cheerio");
const { HEADERS, REQUEST_TIMEOUT } = require("./config");

/**
 * Scrape Indeed Nigeria (ng.indeed.com) for keyword, last 7 days.
 */
async function scrapeIndeed(keyword) {
    const jobs = [];
    const url =
        `https://ng.indeed.com/jobs?q=${encodeURIComponent(keyword)}` +
        `&fromage=7&sort=date&limit=20`;

    console.log(`  🔍 Indeed NG: searching "${keyword}"`);

    try {
        const { data } = await axios.get(url, {
            headers: HEADERS,
            timeout: REQUEST_TIMEOUT,
        });

        const $ = cheerio.load(data);

        $("div.job_seen_beacon, div.jobsearch-ResultsList > div").each((_, el) => {
            const card = $(el);
            const titleEl = card.find("h2.jobTitle a, a.jcs-JobTitle").first();
            const companyEl = card.find("span[data-testid='company-name'], span.companyName").first();
            const locationEl = card.find("div[data-testid='text-location'], div.companyLocation").first();
            const dateEl = card.find("span.date, span[data-testid='myJobsStateDate']").first();

            const title = titleEl.text().trim();
            const href = titleEl.attr("href") || "";
            const link = href.startsWith("http") ? href : `https://ng.indeed.com${href}`;

            if (!title) return;

            jobs.push({
                title: title || "(untitled)",
                company: companyEl.text().trim(),
                location: locationEl.text().trim(),
                date_posted: dateEl.text().trim(),
                url: link,
                source: "Indeed Nigeria",
                snippet: "",
            });
        });
    } catch (err) {
        console.warn(`  ⚠ Indeed Nigeria failed for "${keyword}":`, err.message);
    }

    console.log(`  ✓ Indeed Nigeria → ${jobs.length} results`);
    return jobs;
}

module.exports = { scrapeIndeed };
