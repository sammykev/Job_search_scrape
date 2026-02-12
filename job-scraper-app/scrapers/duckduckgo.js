const axios = require("axios");
const cheerio = require("cheerio");
const { HEADERS, REQUEST_TIMEOUT, LOCATION_REGION } = require("./config");

/**
 * Search DuckDuckGo HTML for job listings in Nigeria.
 * Uses the lite version for easier parsing.
 */
async function scrapeDuckDuckGo(keyword) {
    const jobs = [];
    const query = `${keyword} jobs ${LOCATION_REGION}`;
    const url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}&kl=ng-en`;

    console.log(`  🔍 DuckDuckGo: searching "${query}"`);

    try {
        const { data } = await axios.get(url, {
            headers: HEADERS,
            timeout: REQUEST_TIMEOUT,
        });

        const $ = cheerio.load(data);

        $("div.result, div.links_main").each((_, el) => {
            const titleEl = $(el).find("a.result__a, h2 a").first();
            const snippetEl = $(el).find("a.result__snippet, .result__snippet").first();

            const title = titleEl.text().trim();
            const href = titleEl.attr("href") || "";
            const snippet = snippetEl.text().trim();

            if (!title) return;

            jobs.push({
                title,
                company: "",
                location: LOCATION_REGION,
                date_posted: "Recent",
                url: href,
                source: "DuckDuckGo",
                snippet,
            });
        });
    } catch (err) {
        console.warn(`  ⚠ DuckDuckGo failed for "${keyword}":`, err.message);
    }

    console.log(`  ✓ DuckDuckGo → ${jobs.length} results`);
    return jobs;
}

module.exports = { scrapeDuckDuckGo };
