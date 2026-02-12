const axios = require("axios");
const cheerio = require("cheerio");
const { HEADERS, REQUEST_TIMEOUT } = require("./config");

/**
 * Scrape Jobberman.com — Nigeria's largest job board.
 */
async function scrapeJobberman(keyword) {
    const jobs = [];
    const url = `https://www.jobberman.com/jobs?q=${encodeURIComponent(keyword)}&datePosted=7`;

    console.log(`  🔍 Jobberman: searching "${keyword}"`);

    try {
        const { data } = await axios.get(url, {
            headers: HEADERS,
            timeout: REQUEST_TIMEOUT,
        });

        const $ = cheerio.load(data);

        $("div.job-card, article.mx-5, div[data-cy='job-card']").each((_, el) => {
            const card = $(el);
            const titleEl = card.find("h2 a, p.text-lg a, a[data-cy='job-title']").first();
            const companyEl = card.find("p.text-sm, span.text-loading-hide, p[data-cy='company-name']").first();
            const locationEl = card.find("span.job-location, address, span[data-cy='job-location']").first();
            const dateEl = card.find("time, span.text-grey-300").first();

            const title = titleEl.text().trim();
            const href = titleEl.attr("href") || "";
            const link = href.startsWith("http")
                ? href
                : `https://www.jobberman.com${href}`;

            if (!title) return;

            jobs.push({
                title,
                company: companyEl.text().trim(),
                location: locationEl.text().trim() || "Nigeria",
                date_posted: dateEl.text().trim(),
                url: link,
                source: "Jobberman",
                snippet: "",
            });
        });
    } catch (err) {
        console.warn(`  ⚠ Jobberman failed for "${keyword}":`, err.message);
    }

    console.log(`  ✓ Jobberman → ${jobs.length} results`);
    return jobs;
}

module.exports = { scrapeJobberman };
