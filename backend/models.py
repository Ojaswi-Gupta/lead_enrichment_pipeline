from sqlalchemy import Column, Integer, String, Float, Text, Boolean, JSON
from database import Base

class Lead(Base):
    __tablename__ = "leads"

    id = Column(Integer, primary_key=True, index=True)
    # Raw Data
    first_name = Column(String, nullable=True)
    last_name = Column(String, nullable=True)
    company_name = Column(String, nullable=True)
    email_domain = Column(String, nullable=True)
    linkedin_url = Column(String, nullable=True)
    
    # Enriched Profile Fields
    company_size = Column(String, nullable=True)
    tech_stack = Column(JSON, nullable=True) # List of strings
    funding_status = Column(String, nullable=True)
    industry = Column(String, nullable=True)
    sub_industry = Column(String, nullable=True)
    role = Column(String, nullable=True)
    seniority = Column(String, nullable=True)
    recent_news = Column(Text, nullable=True)
    
    # Confidence Scores (JSON dict mapping field -> high/medium/low)
    confidence_scores = Column(JSON, default={})
    
    # Pipeline status
    enrichment_status = Column(String, default="pending") # pending, scraping_website, scraping_linkedin, failed, completed
    
    # Qualification & Output
    icp_score = Column(Float, nullable=True)
    icp_breakdown = Column(JSON, nullable=True)
    buying_signals = Column(JSON, nullable=True)
    
    outreach_draft_1 = Column(Text, nullable=True)
    outreach_draft_2 = Column(Text, nullable=True)
    
    crm_sync_status = Column(String, default="pending") # pending, synced, failed, skipped
    crm_id = Column(String, nullable=True)

class ICPConfig(Base):
    __tablename__ = "icp_configs"

    id = Column(Integer, primary_key=True, index=True)
    target_company_size_range = Column(String, nullable=True) # e.g., "50-200"
    target_industries = Column(JSON, nullable=True) # list of strings
    required_tech_stack = Column(JSON, nullable=True) # list of strings
    min_seniority_level = Column(String, nullable=True) # e.g., "Director"
    disqualifying_signals = Column(JSON, nullable=True) # list of strings
    product_description = Column(Text, nullable=True)
    value_proposition = Column(Text, nullable=True)
