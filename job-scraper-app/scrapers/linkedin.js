const axios = require("axios");
const cheerio = require("cheerio");
const { HEADERS, REQUEST_TIMEOUT, LOCATION_REGION } = require("./config");

/**
 * Scrape LinkedIn's public job search page filtered to Nigeria.
 * f_TPR=r604800 = past 7 days.
 */
async function scrapeLinkedIn(keyword) {
    const jobs = [];
    const url =
        `https://www.linkedin.com/jobs/search/` +
        `?keywords=${encodeURIComponent(keyword)}` +
        `&location=${encodeURIComponent(LOCATION_REGION)}` +
        `&f_TPR=r604800&sortBy=DD&position=1&pageNum=0`;

    console.log(`  🔍 LinkedIn: searching "${keyword}"`);

    try {
        const { data } = await axios.get(url, {
            headers: HEADERS,
            timeout: REQUEST_TIMEOUT,
        });

        const $ = cheerio.load(data);

        $("div.base-card, li.result-card, div.job-search-card").each((_, el) => {
            const card = $(el);
            const titleEl = card.find("h3.base-search-card__title, span.sr-only").first();
            const companyEl = card.find("h4.base-search-card__subtitle, a.hidden-nested-link").first();
            const locationEl = card.find("span.job-search-card__location").first();
            const linkEl = card.find("a.base-card__full-link, a[href*='/jobs/view/']").first();
            const dateEl = card.find("time").first();

            const title = titleEl.text().trim();
            const link = linkEl.attr("href") || "";
            const datePosted = dateEl.attr("datetime") || "";

            if (!title) return;

            jobs.push({
                title,
                company: companyEl.text().trim(),
                location: locationEl.text().trim(),
                date_posted: datePosted,
                url: link,
                source: "LinkedIn",
                snippet: "",
            });
        });
    } catch (err) {
        console.warn(`  ⚠ LinkedIn failed for "${keyword}":`, err.message);
    }

    console.log(`  ✓ LinkedIn → ${jobs.length} results`);
    return jobs;
}

module.exports = { scrapeLinkedIn };
