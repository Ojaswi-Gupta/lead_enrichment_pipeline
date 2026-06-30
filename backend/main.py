from fastapi import FastAPI, UploadFile, File, Depends, BackgroundTasks, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from pydantic import BaseModel
import pandas as pd
import io
import json

from database import engine, Base, get_db
import models
from scraper import scrape_company_website, scrape_google_news, scrape_linkedin_profile

# Create database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(title="Lead Enrichment API")

# Enable CORS for Next.js frontend and Chrome Extension
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Allow all origins for the Chrome Extension
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class SingleLeadRequest(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    company_name: str | None = None
    email_domain: str | None = None
    linkedin_url: str | None = None


def enrich_lead_background_task(lead_id: int, db: Session):
    """
    Background task to process a single lead. 
    Hits company website, Google News, and LinkedIn.
    """
    lead = db.query(models.Lead).filter(models.Lead.id == lead_id).first()
    if not lead:
        return
        
    lead.enrichment_status = "scraping_website"
    db.commit()
    
    domain = lead.email_domain
    if not domain and lead.company_name:
        domain = f"{lead.company_name.lower().replace(' ', '')}.com"
        
    confidence = {"tech_stack": "low", "recent_news": "low", "company_size": "low"}
    news_agg = []
    
    # 1. Company Website
    if domain:
        scrape_results = scrape_company_website(domain)
        if scrape_results.get("status") == "success":
            lead.tech_stack = scrape_results.get("tech_stack_signals", [])
            news_agg.append(f"Website Description: {scrape_results.get('description', '')}")
            confidence["tech_stack"] = "medium"
    
    # 2. Google News
    lead.enrichment_status = "scraping_news"
    db.commit()
    
    if lead.company_name:
        news_results = scrape_google_news(lead.company_name)
        if news_results.get("status") == "success":
            news_agg.extend(news_results.get("news", []))
            confidence["recent_news"] = "high"
            
    # 3. LinkedIn Profile (Graceful failure)
    lead.enrichment_status = "scraping_linkedin"
    db.commit()
    
    if lead.linkedin_url:
        li_results = scrape_linkedin_profile(lead.linkedin_url)
        if li_results.get("status") == "success":
            # If we succeed without API/proxies, it's a huge win
            news_agg.append(f"LinkedIn Headline: {li_results.get('title', '')}")
        elif li_results.get("status") == "blocked":
            # Graceful degradation
            news_agg.append("LinkedIn Scrape Blocked (Graceful Fallback).")
            
    # 4. LLM Semantic Scoring
    lead.enrichment_status = "scoring"
    db.commit()
    
    try:
        from llm import generate_semantic_score, detect_buying_signals, generate_outreach_drafts
        
        # Get the first ICP config (or default if none exists)
        icp_config_obj = db.query(models.ICPConfig).first()
        icp_config = {
            "target_company_size_range": icp_config_obj.target_company_size_range if icp_config_obj else "50-200",
            "target_industries": icp_config_obj.target_industries if icp_config_obj else "SaaS, Fintech",
            "required_tech_stack": icp_config_obj.required_tech_stack if icp_config_obj else "react, aws",
            "min_seniority_level": icp_config_obj.min_seniority_level if icp_config_obj else "Director",
            "product_description": icp_config_obj.product_description if icp_config_obj else "AI Enrichment Tool",
            "value_proposition": icp_config_obj.value_proposition if icp_config_obj else "Save 15 hours a week"
        }
        
        lead_data = {
            "company_name": lead.company_name,
            "tech_stack": lead.tech_stack,
            "recent_news": "\\n".join(news_agg)
        }
        
        score_result = generate_semantic_score(lead_data, icp_config)
        lead.icp_score = float(score_result.get("score", 0))
        lead.icp_breakdown = score_result
        
        # Day 3: Buying Signals and Outreach Drafts
        lead.enrichment_status = "detecting_signals"
        db.commit()
        lead.buying_signals = detect_buying_signals(lead_data)
        
        lead.enrichment_status = "generating_drafts"
        db.commit()
        drafts = generate_outreach_drafts(lead_data, icp_config)
        lead.outreach_draft_1 = drafts.get("draft_1_direct", "")
        lead.outreach_draft_2 = drafts.get("draft_2_consultative", "")
        
        # Day 3: CRM Sync
        lead.enrichment_status = "syncing_crm"
        db.commit()
        
        from crm import sync_to_notion
        sync_res = sync_to_notion(lead)
        lead.crm_sync_status = sync_res.get("status", "failed")
        lead.crm_id = sync_res.get("crm_id", None)
        
    except Exception as e:
        print(f"Error during LLM processing: {e}")
        lead.icp_score = 0
        lead.icp_breakdown = {"error": str(e)}

    # Finalize
    lead.recent_news = "\\n".join(news_agg)
    lead.confidence_scores = confidence
    lead.enrichment_status = "completed"
    db.commit()

@app.post("/api/upload-csv")
async def upload_csv(background_tasks: BackgroundTasks, file: UploadFile = File(...), db: Session = Depends(get_db)):
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="Only CSV files are allowed.")
    
    try:
        contents = await file.read()
        df = pd.read_csv(io.BytesIO(contents))
        
        # Expected columns (case insensitive, roughly): First Name, Last Name, Company, Email Domain, LinkedIn
        # We will try to map common columns.
        cols = {c.lower(): c for c in df.columns}
        
        leads_created = 0
        
        for _, row in df.iterrows():
            # Basic mapping
            first_name = row.get(cols.get("first name", cols.get("firstname", "")), None)
            last_name = row.get(cols.get("last name", cols.get("lastname", "")), None)
            company_name = row.get(cols.get("company", cols.get("company name", "")), None)
            email_domain = row.get(cols.get("email domain", cols.get("domain", "")), None)
            linkedin_url = row.get(cols.get("linkedin", cols.get("linkedin url", "")), None)
            
            # Skip empty rows
            if pd.isna(company_name) and pd.isna(email_domain):
                continue
                
            lead = models.Lead(
                first_name=str(first_name) if not pd.isna(first_name) else None,
                last_name=str(last_name) if not pd.isna(last_name) else None,
                company_name=str(company_name) if not pd.isna(company_name) else None,
                email_domain=str(email_domain) if not pd.isna(email_domain) else None,
                linkedin_url=str(linkedin_url) if not pd.isna(linkedin_url) else None,
                enrichment_status="pending"
            )
            db.add(lead)
            db.commit()
            db.refresh(lead)
            
            # Queue enrichment
            background_tasks.add_task(enrich_lead_background_task, lead.id, db)
            leads_created += 1
            
        return {"status": "success", "message": f"{leads_created} leads uploaded and queued for enrichment."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing CSV: {str(e)}")

@app.post("/api/leads/single")
def upload_single_lead(request: SingleLeadRequest, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    try:
        lead = models.Lead(
            first_name=request.first_name,
            last_name=request.last_name,
            company_name=request.company_name,
            email_domain=request.email_domain,
            linkedin_url=request.linkedin_url,
            enrichment_status="pending"
        )
        db.add(lead)
        db.commit()
        db.refresh(lead)
        
        background_tasks.add_task(enrich_lead_background_task, lead.id, db)
        return {"status": "success", "lead_id": lead.id, "message": "Lead queued for enrichment."}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Error processing lead: {str(e)}")

@app.get("/api/leads/{lead_id}")
def get_single_lead(lead_id: int, db: Session = Depends(get_db)):
    lead = db.query(models.Lead).filter(models.Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    return {"lead": lead}

@app.get("/api/leads")
def get_leads(db: Session = Depends(get_db)):
    leads = db.query(models.Lead).order_by(models.Lead.id.desc()).all()
    return {"leads": leads}

@app.get("/api/icp")
def get_icp(db: Session = Depends(get_db)):
    config = db.query(models.ICPConfig).first()
    if not config:
        return {"config": None}
    return {"config": {
        "target_company_size_range": config.target_company_size_range or "50-200",
        "target_industries": config.target_industries or "SaaS, Fintech",
        "required_tech_stack": config.required_tech_stack or "react, aws",
        "min_seniority_level": config.min_seniority_level or "Director",
        "disqualifying_signals": config.disqualifying_signals or "",
        "product_description": config.product_description or "",
        "value_proposition": config.value_proposition or ""
    }}

@app.post("/api/icp")
async def save_icp(request: dict, db: Session = Depends(get_db)):
    config = db.query(models.ICPConfig).first()
    if not config:
        config = models.ICPConfig()
        db.add(config)
    
    config.target_company_size_range = request.get("target_company_size_range", "50-200")
    config.target_industries = request.get("target_industries", "SaaS, Fintech")
    config.required_tech_stack = request.get("required_tech_stack", "react, aws")
    config.min_seniority_level = request.get("min_seniority_level", "Director")
    config.disqualifying_signals = request.get("disqualifying_signals", "")
    config.product_description = request.get("product_description", "")
    config.value_proposition = request.get("value_proposition", "")
    
    db.commit()
    return {"status": "success", "message": "ICP configuration saved."}

@app.delete("/api/leads")
def delete_all_leads(db: Session = Depends(get_db)):
    db.query(models.Lead).delete()
    db.commit()
    return {"status": "success", "message": "All leads deleted."}
