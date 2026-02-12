const axios = require("axios");

const UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const TIMEOUT = 20000;

// Public SearXNG instances with JSON API support
const SEARXNG_INSTANCES = [
    "https://search.sapti.me",
    "https://searx.tiekoetter.com",
    "https://search.bus-hit.me",
    "https://searxng.site",
    "https://search.rhscz.eu",
    "https://s.mble.dk",
];

/**
 * Search the internet for job postings using SearXNG (meta-search engine).
 * Tries multiple public instances for reliability.
 *
 * @param {string} query - The job title / search term from the user.
 */
async function searchWeb(query) {
    const searchQuery = `${query} jobs hiring`;
    console.log(`  🔍 Searching the web for: "${searchQuery}"`);

    // Try instances until one works
    for (const instance of SEARXNG_INSTANCES) {
        try {
            const results = await searchSearXNG(instance, searchQuery);
            if (results.length > 0) {
                console.log(`  ✓ ${instance} → ${results.length} results`);
                return results;
            }
        } catch (err) {
            console.log(`  ⚠ ${instance} failed: ${err.message}`);
        }
    }

    console.log("  ⚠ All SearXNG instances failed, trying DuckDuckGo fallback...");
    // Fallback: DuckDuckGo POST
    try {
        const results = await searchDDG(searchQuery);
        if (results.length > 0) return results;
    } catch (err) {
        console.log(`  ⚠ DDG fallback failed: ${err.message}`);
    }

    console.log("  ✓ Found 0 results from all search engines");
    return [];
}

/**
 * Query a SearXNG instance's JSON API.
 */
async function searchSearXNG(baseUrl, query) {
    const url = `${baseUrl}/search`;

    const { data } = await axios.get(url, {
        params: {
            q: query,
            format: "json",
            categories: "general",
            language: "en",
            pageno: 1,
        },
        headers: {
            "User-Agent": UA,
            Accept: "application/json",
        },
        timeout: TIMEOUT,
    });

    const results = data.results || [];

    return results.map((r) => {
        let source = "";
        try {
            source = new URL(r.url).hostname.replace(/^www\./, "");
        } catch {
            source = r.engine || "Web";
        }

        return {
            title: r.title || "",
            url: r.url || "",
            snippet: (r.content || "").replace(/\s+/g, " ").trim(),
            source,
            company: extractCompany(r.title || "", r.content || ""),
            location: extractLocation(r.content || ""),
            date_posted: r.publishedDate || "",
        };
    });
}

/**
 * DuckDuckGo HTML POST fallback.
 */
async function searchDDG(query) {
    const cheerio = require("cheerio");
    const jobs = [];

    const { data } = await axios.post(
        "https://html.duckduckgo.com/html/",
        `q=${encodeURIComponent(query)}`,
        {
            headers: {
                "User-Agent": UA,
                "Content-Type": "application/x-www-form-urlencoded",
                Accept: "text/html",
                Referer: "https://html.duckduckgo.com/",
                Origin: "https://html.duckduckgo.com",
            },
            timeout: TIMEOUT,
        }
    );

    const $ = cheerio.load(data);

    $(".result").each((i, el) => {
        const titleEl = $(el).find(".result__a");
        const snippetEl = $(el).find(".result__snippet");

        const title = titleEl.text().trim();
        let link = titleEl.attr("href") || "";
        const snippet = snippetEl.text().trim();

        if (!title || !link) return;
        if (link.startsWith("//")) link = "https:" + link;

        if (link.includes("uddg=")) {
            try {
                link = decodeURIComponent(new URL(link).searchParams.get("uddg") || link);
            } catch { /* keep original */ }
        }

        let source = "";
        try {
            source = new URL(link).hostname.replace(/^www\./, "");
        } catch {
            source = "Web";
        }

        jobs.push({
            title,
            url: link,
            snippet,
            source,
            company: extractCompany(title, snippet),
            location: extractLocation(snippet),
            date_posted: "",
        });
    });

    return jobs;
}

function extractCompany(title, snippet) {
    const atMatch = title.match(/\bat\s+(.+?)(?:\s*[-–|,]|$)/i);
    if (atMatch) return atMatch[1].trim();
    const dashMatch = title.match(/[-–|]\s*(.+?)$/);
    if (dashMatch) return dashMatch[1].trim();
    return "";
}

function extractLocation(snippet) {
    const locMatch = (snippet || "").match(
        /\b(Lagos|Abuja|Port Harcourt|Ibadan|Kano|Accra|Nairobi|Cape Town|Johannesburg|Nigeria|Kenya|Ghana|South Africa|Remote|Hybrid|On-?site)\b/i
    );
    return locMatch ? locMatch[0] : "";
}

module.exports = { searchWeb };
