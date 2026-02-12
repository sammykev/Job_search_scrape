// Shared configuration for all scrapers

const SEARCH_KEYWORDS = [
    "Zoho ecosystem expert",
    "Business Process Automation Specialist",
];

const LOCATION_REGION = "Nigeria";

const AFRICAN_COUNTRIES = [
    "nigeria", "ghana", "kenya", "south africa", "egypt",
    "rwanda", "tanzania", "uganda", "ethiopia", "senegal",
    "cameroon", "africa", "lagos", "nairobi", "accra",
    "johannesburg", "cape town", "cairo", "kigali", "abuja",
    "remote",
];

const HEADERS = {
    "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) " +
        "AppleWebKit/537.36 (KHTML, like Gecko) " +
        "Chrome/120.0.0.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
    Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
};

const REQUEST_TIMEOUT = 15000; // ms
const DAYS_LOOKBACK = 7;

module.exports = {
    SEARCH_KEYWORDS,
    LOCATION_REGION,
    AFRICAN_COUNTRIES,
    HEADERS,
    REQUEST_TIMEOUT,
    DAYS_LOOKBACK,
};
