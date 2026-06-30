import sys
import json
from playwright.sync_api import sync_playwright

def main():
    if len(sys.argv) < 2:
        print(json.dumps({"status": "error", "error_message": "No URL"}))
        return
        
    url = sys.argv[1]
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            page = browser.new_page()
            page.goto(url, timeout=15000, wait_until="domcontentloaded")
            
            title = page.title()
            
            description = ""
            meta_locator = page.locator('meta[name="description"]')
            if meta_locator.count() > 0:
                description = meta_locator.first.get_attribute("content") or ""
            
            body_locator = page.locator("body")
            if body_locator.count() > 0:
                text_content = body_locator.inner_text().lower()
            else:
                text_content = ""
                
            browser.close()
            
            tech_signals = []
            common_tech = ["react", "vue", "angular", "node", "python", "django", "aws", "azure", "gcp", "docker", "kubernetes", "nextjs", "typescript", "svelte", "ruby"]
            for tech in common_tech:
                if tech in text_content:
                    tech_signals.append(tech)
                    
            print(json.dumps({
                "status": "success",
                "title": title,
                "description": description,
                "tech_stack_signals": list(set(tech_signals))
            }))
    except Exception as e:
        print(json.dumps({"status": "error", "error_message": str(e)}))

if __name__ == "__main__":
    main()
