# Lead Enrichment & Qualification Pipeline

This project automates the manual research sales reps perform by autonomously enriching leads, semantically scoring them against an Ideal Customer Profile (ICP), detecting buying signals, and generating personalized outreach email drafts. It consists of a FastAPI backend, a Next.js web application, and a Manifest V3 Chrome Extension.

## 🏗️ Architecture Overview

The system is broken into three main components:
1.  **FastAPI Backend (Python):** Handles the API endpoints, SQLite database (via SQLAlchemy), background enrichment task queues, web scraping (Playwright + Requests), and LLM inference.
2.  **Next.js Frontend (React/TypeScript):** Provides the Leads Dashboard, CSV upload capabilities, and ICP configuration UI. It features a modern, high-contrast Black, Red, and Green theme.
3.  **Chrome Extension (Manifest V3):** Allows a user to instantly scrape lead data directly from a LinkedIn DOM or company website and trigger the enrichment pipeline in real-time, displaying results directly in the extension popup.

## 🧠 Model Choices & Memory Footprint

To satisfy the constraint of running CPU-bound within Railway's free tier memory limits, this pipeline utilizes **Qwen1.5-0.5B-Chat-GGUF** (4-bit quantized).
- **Why Qwen?** At 0.5B parameters, it is exceptionally lightweight while retaining strong instruction-following capabilities.
- **Memory Footprint:** The Q4_K_M quantized GGUF file is roughly **382 MB** on disk and consumes under **500 MB of RAM** when loaded into the `llama.cpp` context. This fits very comfortably inside the 512MB RAM constraints of standard free-tier hosting (like Railway) without OOM crashing.
- **Framework:** `llama-cpp-python` is used to execute the model purely on the CPU.

## 📊 ICP Scoring Formula

The ICP score is out of 100 and relies on genuine semantic reasoning rather than simple keyword matching.
The user configures the ICP (Company Size, Industries, Required Tech, Seniority, Disqualifying Signals). The LLM evaluates the scraped data and assigns the score based on the following weighted formula (handled implicitly by the LLM prompt):
*   **Tech Stack Match (40%):** Does the scraped tech stack match the required tools? 
*   **Company Size & Industry Fit (30%):** Does the company description semantically align with the target industry and size?
*   **Seniority Fit (30%):** Is the contact a decision-maker?
*   **Disqualifiers (Penalty):** If a disqualifying signal (e.g., "Agency") is found, the score is hard-capped below 40.
*   **Strict Missing Data Rule:** If no company news or tech stack is found, the system is strictly instructed to assign a score **<40** to prevent unwarranted high scores for empty data.

## 🕵️ Scraping Approach & Failure Modes

### LinkedIn Scraping
The LinkedIn scraping is executed via the **Chrome Extension**.
*   **Approach:** When the user clicks the extension on a LinkedIn page, a content script (`content.js`) is injected. It uses `document.querySelector` to extract the `h1` (Name) and `.text-body-medium` (Title/Company) from the visible DOM. 
*   **Failure Modes:** LinkedIn frequently changes its DOM class names. If `.text-body-medium` is changed by LinkedIn, the scraper will fail to extract the title and gracefully fallback to an empty string. It does not use the LinkedIn API, avoiding bans and rate limits.

### Company Website Scraping
The backend scrapes the lead's company domain.
*   **Approach:** It spawns a sandboxed subprocess running **Playwright** (headless Chromium). This allows the scraper to wait for JavaScript to render (critical for modern React/Vue sites) before extracting the text content and meta tags to infer the tech stack.
*   **Failure Modes:** Strict bot-protection (like Cloudflare Turnstile) may block Playwright. If Playwright times out or fails, the system gracefully falls back to a standard `requests` + `BeautifulSoup` call to grab static HTML.

## 🔄 CRM Deduplication

The pipeline syncs completed leads to a Notion Database. It queries the Notion API filtering by the `Domain` property. If a match is found, it issues a `PATCH` request to update the existing record (upsert) rather than creating a duplicate. 

## 🚀 Deployment Instructions (Railway)

1. **Backend (Python):**
   * Connect your GitHub repository to Railway.
   * Add a `Procfile` containing: `web: uvicorn main:app --host 0.0.0.0 --port $PORT`
   * Set your `NOTION_API_KEY` and `NOTION_DATABASE_ID` in the Railway environment variables.
2. **Frontend (Next.js):**
   * Deploy the Next.js app on Vercel or Railway. 
   * Ensure `globals.css` and `page.tsx` point the `fetch` calls to your new Railway backend URL instead of `localhost:8000`.
3. **Chrome Extension:**
   * Open `popup.js` in the `extension/` folder and change `API_URL = "http://localhost:8000"` to your live Railway backend URL.
   * Zip the `extension/` folder. Load it into Chrome via `chrome://extensions` -> Developer Mode -> Load Unpacked.
