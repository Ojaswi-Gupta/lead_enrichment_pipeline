import os
import requests
from typing import Dict, Any

NOTION_TOKEN = os.getenv("NOTION_API_KEY", "")
NOTION_DB_ID = os.getenv("NOTION_DATABASE_ID", "")
HEADERS = {
    "Authorization": f"Bearer {NOTION_TOKEN}",
    "Content-Type": "application/json",
    "Notion-Version": "2022-06-28"
}

def sync_to_notion(lead: Any) -> Dict[str, str]:
    """
    Syncs an enriched lead to a Notion database, applying deduplication logic.
    Returns a dict with status and external CRM ID.
    """
    if not NOTION_TOKEN or not NOTION_DB_ID:
        # Mocking the sync if no tokens are provided to prevent pipeline failure
        return {"status": "skipped", "reason": "No Notion credentials configured."}

    # 1. Deduplication Check
    # Query the Notion DB to see if a lead with this company name or email domain already exists.
    query_url = f"https://api.notion.com/v1/databases/{NOTION_DB_ID}/query"
    
    # We check by Company Name as the primary deduplication key for this example
    query_payload = {
        "filter": {
            "property": "Domain",
            "url": {
                "equals": lead.email_domain or lead.company_name or ""
            }
        }
    }
    
    try:
        query_res = requests.post(query_url, json=query_payload, headers=HEADERS)
        query_res.raise_for_status()
        results = query_res.json().get("results", [])
        
        # Helper to ensure all items are strings before joining
        def safe_join(items):
            if not items:
                return ""
            return ", ".join([str(i.get('title') or i.get('signal') or i) if isinstance(i, dict) else str(i) for i in items])
            
        # Build the payload mapping Lead fields to Notion properties
        properties = {
            "Company": {"title": [{"text": {"content": lead.company_name or ""}}]},
            "Domain": {"url": lead.email_domain or ""},
            "ICP Score": {"number": lead.icp_score or 0},
            "Tech Stack": {"rich_text": [{"text": {"content": safe_join(lead.tech_stack)}}]},
            "Buying Signals": {"rich_text": [{"text": {"content": safe_join(lead.buying_signals)}}]},
            "Draft 1 (Direct)": {"rich_text": [{"text": {"content": lead.outreach_draft_1 or ""}}]},
        }
        
        if len(results) > 0:
            # 2. Update existing record (Deduplication / Upsert)
            existing_page_id = results[0]["id"]
            update_url = f"https://api.notion.com/v1/pages/{existing_page_id}"
            update_res = requests.patch(update_url, json={"properties": properties}, headers=HEADERS)
            update_res.raise_for_status()
            return {"status": "synced", "crm_id": existing_page_id, "action": "updated"}
        else:
            # 3. Create new record
            create_url = "https://api.notion.com/v1/pages"
            create_payload = {
                "parent": {"database_id": NOTION_DB_ID},
                "properties": properties
            }
            create_res = requests.post(create_url, json=create_payload, headers=HEADERS)
            create_res.raise_for_status()
            return {"status": "synced", "crm_id": create_res.json()["id"], "action": "created"}
            
    except Exception as e:
        return {"status": "failed", "reason": str(e)}
