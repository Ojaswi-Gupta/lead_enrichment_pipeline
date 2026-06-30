import requests
from bs4 import BeautifulSoup
import urllib.parse

from playwright.sync_api import sync_playwright

def _scrape_company_website_fallback(url: str) -> dict:
    """Fallback method using standard requests if Playwright fails."""
    try:
        headers = {
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.114 Safari/537.36"
        }
        
        response = requests.get(url, headers=headers, timeout=10)
        response.raise_for_status()
        
        soup = BeautifulSoup(response.text, 'html.parser')
        
        title = soup.title.string if soup.title else ""
        meta_desc = soup.find("meta", attrs={"name": "description"})
        description = meta_desc["content"] if meta_desc else ""
        
        text_content = soup.get_text().lower()
        tech_signals = []
        common_tech = ["react", "vue", "angular", "node", "python", "django", "aws", "azure", "gcp", "docker", "kubernetes", "nextjs", "typescript"]
        for tech in common_tech:
            if tech in text_content:
                tech_signals.append(tech)
                
        return {
            "status": "success",
            "title": title,
            "description": description,
            "tech_stack_signals": list(set(tech_signals))
        }
    except Exception as e:
        return {"status": "error", "error_message": str(e)}

import subprocess
import json
import os

def scrape_company_website(domain: str) -> dict:
    if not domain:
        return {"error": "No domain provided"}
    
    url = domain if domain.startswith("http") else f"https://{domain}"
        
    try:
        script_path = os.path.join(os.path.dirname(__file__), "playwright_scraper.py")
        result = subprocess.run(
            ["python3", script_path, url],
            capture_output=True,
            text=True,
            timeout=25
        )
        if result.returncode == 0 and result.stdout:
            data = json.loads(result.stdout)
            if data.get("status") == "success":
                return data
            else:
                print(f"Playwright script error: {data.get('error_message')}")
    except Exception as e:
        print(f"Playwright subprocess failed: {e}")
        
    print(f"Falling back to requests for {url}...")
    return _scrape_company_website_fallback(url)

def scrape_google_news(company_name: str) -> dict:
    """
    Scrapes Google News RSS feed for recent mentions of the company.
    """
    if not company_name:
        return {"status": "error", "error_message": "No company name provided"}
        
    try:
        query = urllib.parse.quote(f'"{company_name}"')
        url = f"https://news.google.com/rss/search?q={query}&hl=en-US&gl=US&ceid=US:en"
        
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36"
        }
        
        response = requests.get(url, headers=headers, timeout=10)
        response.raise_for_status()
        
        # Parse XML RSS feed
        soup = BeautifulSoup(response.content, features="xml")
        items = soup.findAll('item')
        
        news_mentions = []
        for item in items[:3]: # Get top 3 news items
            title = item.title.text if item.title else ""
            pub_date = item.pubDate.text if item.pubDate else ""
            news_mentions.append(f"{title} ({pub_date})")
            
        return {
            "status": "success",
            "news": news_mentions
        }
    except Exception as e:
        return {"status": "error", "error_message": str(e)}

def scrape_linkedin_profile(url_or_slug: str) -> dict:
    """
    Attempts to scrape a LinkedIn public profile.
    This will frequently fail on datacenter IPs without paid proxies. 
    Graceful degradation is expected.
    """
    if not url_or_slug:
        return {"status": "error", "error_message": "No URL provided"}
        
    url = url_or_slug if "linkedin.com" in url_or_slug else f"https://www.linkedin.com/in/{url_or_slug}"
    if not url.startswith("http"):
        url = f"https://{url}"

    try:
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.5",
        }
        
        response = requests.get(url, headers=headers, timeout=10)
        
        # LinkedIn returns 999 or 403 when blocking automated requests
        if response.status_code in [999, 403, 429]:
            return {"status": "blocked", "error_message": f"LinkedIn blocked the request (HTTP {response.status_code})."}
            
        response.raise_for_status()
        
        soup = BeautifulSoup(response.text, 'html.parser')
        
        # Public profiles usually have some basic meta tags we can extract
        title = soup.title.string if soup.title else ""
        
        # Note: Heavy DOM extraction here is brittle without a real browser (Puppeteer) 
        # and residential proxies, but we attempt basic metadata extraction.
        meta_desc = soup.find("meta", attrs={"name": "description"})
        description = meta_desc["content"] if meta_desc else ""
        
        return {
            "status": "success",
            "title": title,
            "description": description
        }
    except Exception as e:
        return {"status": "error", "error_message": str(e)}
