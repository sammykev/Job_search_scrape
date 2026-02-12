"""
Zoho / BPA Job Scraper — Nigeria & Africa Focus
=================================================
Scrapes multiple job listing sources for Zoho ecosystem expert and
Business Process Automation Specialist positions in Nigeria / Africa,
posted in the last 7 days. Results are printed to the console and saved to CSV.

Sources:
  - DuckDuckGo Search (web search with Nigeria region)
  - Indeed Nigeria (ng.indeed.com)
  - Jobberman (Nigeria's largest job board)
  - LinkedIn (filtered to Nigeria)
  - RemoteOK API (free JSON API)
  - Arbeitnow API (free JSON API)

Usage:
    pip install -r requirements.txt
    python zoho_job_scraper.py
"""

import csv
import json
import os
import re
import sys

# Ensure UTF-8 output on Windows (box-drawing chars, emojis)
if sys.stdout.encoding != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")
if sys.stderr.encoding != "utf-8":
    sys.stderr.reconfigure(encoding="utf-8")
import time
import logging
from datetime import datetime, timedelta, timezone
from urllib.parse import quote_plus, urljoin, urlparse

import requests
from bs4 import BeautifulSoup
from dateutil import parser as date_parser

# ──────────────────────────────────────────────
# Configuration
# ──────────────────────────────────────────────

SEARCH_KEYWORDS = [
    "Zoho ecosystem expert",
    "Business Process Automation Specialist",
]

# ── Location / Region ──
LOCATION_REGION = "Nigeria"  # appended to search queries
AFRICAN_COUNTRIES = [
    "nigeria", "ghana", "kenya", "south africa", "egypt",
    "rwanda", "tanzania", "uganda", "ethiopia", "senegal",
    "cameroon", "africa", "lagos", "nairobi", "accra",
    "johannesburg", "cape town", "cairo", "kigali", "abuja",
    "remote",  # include remote jobs too
]

DAYS_LOOKBACK = 7
OUTPUT_CSV = "zoho_jobs_results.csv"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/120.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "en-US,en;q=0.9",
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
}

REQUEST_TIMEOUT = 15  # seconds
DELAY_BETWEEN_REQUESTS = 2  # seconds – be polite

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s  %(levelname)-8s  %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger(__name__)

# ──────────────────────────────────────────────
# Helpers
# ──────────────────────────────────────────────

CUTOFF_DATE = datetime.now(timezone.utc) - timedelta(days=DAYS_LOOKBACK)


def is_recent(date_str: str | None) -> bool:
    """Return True if *date_str* parses to a date within the lookback window."""
    if not date_str:
        return False
    try:
        dt = date_parser.parse(date_str, fuzzy=True)
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt >= CUTOFF_DATE
    except (ValueError, OverflowError):
        return False


def clean_text(text: str | None) -> str:
    """Collapse whitespace and strip."""
    if not text:
        return ""
    return re.sub(r"\s+", " ", text).strip()


def deduplicate_jobs(jobs: list[dict]) -> list[dict]:
    """Remove duplicates based on (normalised title, normalised company)."""
    seen: set[tuple[str, str]] = set()
    unique: list[dict] = []
    for job in jobs:
        key = (
            job.get("title", "").lower().strip(),
            job.get("company", "").lower().strip(),
        )
        if key not in seen:
            seen.add(key)
            unique.append(job)
    return unique


# ──────────────────────────────────────────────
# Source 1 – DuckDuckGo Search (Nigeria-focused)
# ──────────────────────────────────────────────

from duckduckgo_search import DDGS


def scrape_duckduckgo(keyword: str) -> list[dict]:
    """Search DuckDuckGo for *keyword* jobs in Nigeria, limited to the past week."""
    jobs: list[dict] = []
    query = f"{keyword} jobs {LOCATION_REGION}"
    log.info("Searching DuckDuckGo for: %s", query)

    try:
        with DDGS() as ddgs:
            results = ddgs.text(query, timelimit="w", region="ng-en", max_results=30)

            for r in results:
                jobs.append({
                    "title": r.get("title", ""),
                    "company": "",
                    "location": LOCATION_REGION,
                    "date_posted": "Recent",
                    "url": r.get("href", ""),
                    "source": "DuckDuckGo",
                    "snippet": r.get("body", ""),
                })
    except Exception as exc:
        log.warning("DuckDuckGo search failed for '%s': %s", keyword, exc)

    log.info("DuckDuckGo     → %d results for '%s'", len(jobs), keyword)
    return jobs


# ──────────────────────────────────────────────
# Source 2 – Indeed Nigeria
# ──────────────────────────────────────────────

def scrape_indeed(keyword: str) -> list[dict]:
    """Scrape Indeed Nigeria for *keyword*, filtering to the last 7 days."""
    jobs: list[dict] = []
    url = (
        f"https://ng.indeed.com/jobs?q={quote_plus(keyword)}"
        f"&fromage=7&sort=date&limit=20"
    )

    try:
        resp = requests.get(url, headers=HEADERS, timeout=REQUEST_TIMEOUT)
        resp.raise_for_status()
    except requests.RequestException as exc:
        log.warning("Indeed Nigeria failed for '%s': %s", keyword, exc)
        return jobs

    soup = BeautifulSoup(resp.text, "html.parser")

    for card in soup.select("div.job_seen_beacon, div.jobsearch-ResultsList > div"):
        title_el = card.select_one("h2.jobTitle a, a.jcs-JobTitle")
        company_el = card.select_one("span[data-testid='company-name'], span.companyName")
        location_el = card.select_one("div[data-testid='text-location'], div.companyLocation")
        date_el = card.select_one("span.date, span[data-testid='myJobsStateDate']")

        title = clean_text(title_el.get_text() if title_el else "")
        link = ""
        if title_el:
            href = title_el.get("href", "")
            link = urljoin("https://ng.indeed.com", href)

        jobs.append({
            "title": title or "(untitled)",
            "company": clean_text(company_el.get_text() if company_el else ""),
            "location": clean_text(location_el.get_text() if location_el else ""),
            "date_posted": clean_text(date_el.get_text() if date_el else ""),
            "url": link,
            "source": "Indeed Nigeria",
            "snippet": "",
        })

    log.info("Indeed Nigeria  → %d results for '%s'", len(jobs), keyword)
    return jobs


# ──────────────────────────────────────────────
# Source 3 – RemoteOK API
# ──────────────────────────────────────────────

def scrape_remoteok() -> list[dict]:
    """Fetch jobs from RemoteOK's free JSON API and filter for Zoho keywords."""
    jobs: list[dict] = []
    url = "https://remoteok.com/api"

    try:
        resp = requests.get(
            url,
            headers={**HEADERS, "Accept": "application/json"},
            timeout=REQUEST_TIMEOUT,
        )
        resp.raise_for_status()
        data = resp.json()
    except (requests.RequestException, json.JSONDecodeError) as exc:
        log.warning("RemoteOK API failed: %s", exc)
        return jobs

    # First element is metadata, skip it
    listings = data[1:] if len(data) > 1 else data

    kw_pattern = re.compile(
        r"zoho|crm\s+expert|crm\s+consultant|ecosystem\s+expert"
        r"|business\s+process\s+automation|bpa\s+specialist",
        re.IGNORECASE,
    )

    for item in listings:
        text_blob = " ".join([
            item.get("position", ""),
            item.get("company", ""),
            item.get("description", ""),
            " ".join(item.get("tags", [])),
        ])
        if not kw_pattern.search(text_blob):
            continue

        date_str = item.get("date", "")
        if not is_recent(date_str):
            continue

        jobs.append({
            "title": item.get("position", ""),
            "company": item.get("company", ""),
            "location": "Remote",
            "date_posted": date_str,
            "url": item.get("url", f"https://remoteok.com/remote-jobs/{item.get('id', '')}"),
            "source": "RemoteOK",
            "snippet": clean_text(item.get("description", ""))[:200],
        })

    log.info("RemoteOK       → %d Zoho-related results", len(jobs))
    return jobs


# ──────────────────────────────────────────────
# Source 4 – Arbeitnow API
# ──────────────────────────────────────────────

def scrape_arbeitnow() -> list[dict]:
    """Fetch jobs from Arbeitnow's free JSON API and filter for Zoho keywords."""
    jobs: list[dict] = []
    url = "https://www.arbeitnow.com/api/job-board-api"

    try:
        resp = requests.get(url, headers=HEADERS, timeout=REQUEST_TIMEOUT)
        resp.raise_for_status()
        data = resp.json()
    except (requests.RequestException, json.JSONDecodeError) as exc:
        log.warning("Arbeitnow API failed: %s", exc)
        return jobs

    kw_pattern = re.compile(
        r"zoho|crm\s+expert|crm\s+consultant|ecosystem\s+expert"
        r"|business\s+process\s+automation|bpa\s+specialist",
        re.IGNORECASE,
    )

    for item in data.get("data", []):
        text_blob = " ".join([
            item.get("title", ""),
            item.get("company_name", ""),
            item.get("description", ""),
            " ".join(item.get("tags", [])),
        ])
        if not kw_pattern.search(text_blob):
            continue

        # Arbeitnow uses epoch timestamps
        created = item.get("created_at")
        if created:
            try:
                dt = datetime.fromtimestamp(created, tz=timezone.utc)
                if dt < CUTOFF_DATE:
                    continue
                date_str = dt.strftime("%Y-%m-%d")
            except (OSError, ValueError):
                date_str = ""
        else:
            date_str = ""

        jobs.append({
            "title": item.get("title", ""),
            "company": item.get("company_name", ""),
            "location": item.get("location", ""),
            "date_posted": date_str,
            "url": item.get("url", ""),
            "source": "Arbeitnow",
            "snippet": clean_text(item.get("description", ""))[:200],
        })

    log.info("Arbeitnow      → %d Zoho-related results", len(jobs))
    return jobs


# ──────────────────────────────────────────────
# Source 5 – LinkedIn (Nigeria-focused, no login)
# ──────────────────────────────────────────────

def scrape_linkedin(keyword: str) -> list[dict]:
    """
    Scrape LinkedIn's public job search page filtered to Nigeria.
    f_TPR=r604800 = past 7 days.  location=Nigeria.
    """
    jobs: list[dict] = []
    url = (
        f"https://www.linkedin.com/jobs/search/"
        f"?keywords={quote_plus(keyword)}"
        f"&location={quote_plus(LOCATION_REGION)}"
        f"&f_TPR=r604800&sortBy=DD&position=1&pageNum=0"
    )

    try:
        resp = requests.get(url, headers=HEADERS, timeout=REQUEST_TIMEOUT)
        resp.raise_for_status()
    except requests.RequestException as exc:
        log.warning("LinkedIn failed for '%s': %s", keyword, exc)
        return jobs

    soup = BeautifulSoup(resp.text, "html.parser")

    for card in soup.select("div.base-card, li.result-card, div.job-search-card"):
        title_el = card.select_one("h3.base-search-card__title, span.sr-only")
        company_el = card.select_one("h4.base-search-card__subtitle, a.hidden-nested-link")
        location_el = card.select_one("span.job-search-card__location")
        link_el = card.select_one("a.base-card__full-link, a[href*='/jobs/view/']")
        date_el = card.select_one("time")

        title = clean_text(title_el.get_text() if title_el else "")
        link = link_el["href"] if link_el and link_el.get("href") else ""
        date_text = date_el.get("datetime", "") if date_el else ""

        if not title:
            continue

        jobs.append({
            "title": title,
            "company": clean_text(company_el.get_text() if company_el else ""),
            "location": clean_text(location_el.get_text() if location_el else ""),
            "date_posted": date_text,
            "url": link,
            "source": "LinkedIn",
            "snippet": "",
        })

    log.info("LinkedIn       → %d results for '%s'", len(jobs), keyword)
    return jobs


# ──────────────────────────────────────────────
# Source 6 – Jobberman (Nigeria)
# ──────────────────────────────────────────────

def scrape_jobberman(keyword: str) -> list[dict]:
    """Scrape Jobberman.com (Nigeria's largest job board) for *keyword*."""
    jobs: list[dict] = []
    url = f"https://www.jobberman.com/jobs?q={quote_plus(keyword)}&datePosted=7"

    try:
        resp = requests.get(url, headers=HEADERS, timeout=REQUEST_TIMEOUT)
        resp.raise_for_status()
    except requests.RequestException as exc:
        log.warning("Jobberman failed for '%s': %s", keyword, exc)
        return jobs

    soup = BeautifulSoup(resp.text, "html.parser")

    for card in soup.select("div.job-card, article.mx-5, div[data-cy='job-card']"):
        title_el = card.select_one("h2 a, p.text-lg a, a[data-cy='job-title']")
        company_el = card.select_one("p.text-sm, span.text-loading-hide, p[data-cy='company-name']")
        location_el = card.select_one("span.job-location, address, span[data-cy='job-location']")
        date_el = card.select_one("time, span.text-grey-300")

        title = clean_text(title_el.get_text() if title_el else "")
        link = ""
        if title_el and title_el.get("href"):
            link = urljoin("https://www.jobberman.com", title_el["href"])

        if not title:
            continue

        jobs.append({
            "title": title,
            "company": clean_text(company_el.get_text() if company_el else ""),
            "location": clean_text(location_el.get_text() if location_el else "Nigeria"),
            "date_posted": clean_text(date_el.get_text() if date_el else ""),
            "url": link,
            "source": "Jobberman",
            "snippet": "",
        })

    log.info("Jobberman      → %d results for '%s'", len(jobs), keyword)
    return jobs


# ──────────────────────────────────────────────
# Orchestrator
# ──────────────────────────────────────────────

def collect_all_jobs() -> list[dict]:
    """Run all scrapers and return a de-duplicated list of jobs."""
    all_jobs: list[dict] = []

    # ── API sources (keyword-agnostic, filtered internally) ──
    log.info("=" * 60)
    log.info("Fetching from API sources …")
    log.info("=" * 60)
    all_jobs.extend(scrape_remoteok())
    time.sleep(DELAY_BETWEEN_REQUESTS)
    all_jobs.extend(scrape_arbeitnow())
    time.sleep(DELAY_BETWEEN_REQUESTS)

    # ── Web-scraping sources (per keyword) ──
    primary_keywords = SEARCH_KEYWORDS

    for keyword in primary_keywords:
        log.info("=" * 60)
        log.info("Searching: %s (Nigeria / Africa)", keyword)
        log.info("=" * 60)

        all_jobs.extend(scrape_duckduckgo(keyword))
        time.sleep(DELAY_BETWEEN_REQUESTS)

        all_jobs.extend(scrape_indeed(keyword))
        time.sleep(DELAY_BETWEEN_REQUESTS)

        all_jobs.extend(scrape_linkedin(keyword))
        time.sleep(DELAY_BETWEEN_REQUESTS)

        all_jobs.extend(scrape_jobberman(keyword))
        time.sleep(DELAY_BETWEEN_REQUESTS)

    # Deduplicate
    unique = deduplicate_jobs(all_jobs)
    log.info("Total raw: %d  |  After dedup: %d", len(all_jobs), len(unique))
    return unique


# ──────────────────────────────────────────────
# Output
# ──────────────────────────────────────────────

def print_results(jobs: list[dict]) -> None:
    """Pretty-print results to the console."""
    if not jobs:
        print("\n⚠  No matching jobs found in Nigeria / Africa in the last 7 days.")
        return

    print(f"\n{'=' * 100}")
    print(f"  🔍  Found {len(jobs)} Job(s) in Nigeria / Africa  —  Last 7 days")
    print(f"{'=' * 100}\n")

    for i, job in enumerate(jobs, 1):
        print(f"  [{i}]  {job['title']}")
        if job["company"]:
            print(f"       🏢  {job['company']}")
        if job["location"]:
            print(f"       📍  {job['location']}")
        if job["date_posted"]:
            print(f"       📅  {job['date_posted']}")
        print(f"       🌐  {job['source']}")
        if job["url"]:
            print(f"       🔗  {job['url']}")
        if job["snippet"]:
            print(f"       📝  {job['snippet'][:120]}…")
        print()


def save_csv(jobs: list[dict], filepath: str) -> None:
    """Export results to a CSV file."""
    fieldnames = ["title", "company", "location", "date_posted", "url", "source", "snippet"]
    with open(filepath, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(jobs)
    log.info("Results saved to: %s", os.path.abspath(filepath))


# ──────────────────────────────────────────────
# Main
# ──────────────────────────────────────────────

def main() -> None:
    print()
    print("╔══════════════════════════════════════════════════════════╗")
    print("║     Job Scraper — Nigeria & Africa Focus                ║")
    print("║     Searching for positions posted in the last 7 days   ║")
    print(f"║     Cutoff date: {CUTOFF_DATE.strftime('%Y-%m-%d %H:%M UTC'):<39} ║")
    print("╚══════════════════════════════════════════════════════════╝")
    print()

    jobs = collect_all_jobs()
    print_results(jobs)

    # Save to CSV
    script_dir = os.path.dirname(os.path.abspath(__file__))
    csv_path = os.path.join(script_dir, OUTPUT_CSV)
    save_csv(jobs, csv_path)

    print(f"\n✅  Done — {len(jobs)} job(s) saved to {csv_path}\n")


if __name__ == "__main__":
    main()
