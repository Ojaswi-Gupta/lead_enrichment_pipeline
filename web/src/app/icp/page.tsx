"use client";

import React, { useState, useEffect } from "react";
import { Settings, Save, ArrowLeft, CheckCircle, AlertCircle } from "lucide-react";

export default function ICPConfig() {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  
  const [config, setConfig] = useState({
    target_company_size_range: "50-200",
    target_industries: "SaaS, Fintech",
    required_tech_stack: "react, aws, node",
    min_seniority_level: "Director",
    disqualifying_signals: "agency, consultancy",
    product_description: "An AI-powered lead enrichment tool that automatically finds and qualifies sales prospects.",
    value_proposition: "Save sales reps 15 hours a week by automating manual research and CRM data entry."
  });

  // Load existing ICP config from backend
  useEffect(() => {
    const loadConfig = async () => {
      try {
        const res = await fetch("http://localhost:8000/api/icp");
        if (res.ok) {
          const data = await res.json();
          if (data.config) {
            setConfig(data.config);
          }
        }
      } catch (err) {
        console.error("Failed to load ICP config", err);
      }
    };
    loadConfig();
  }, []);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setConfig({ ...config, [e.target.name]: e.target.value });
    setSaved(false);
    setError("");
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    
    try {
      const res = await fetch("http://localhost:8000/api/icp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      });
      
      if (!res.ok) {
        throw new Error("Failed to save configuration");
      }
      
      setSaved(true);
      setTimeout(() => setSaved(false), 3000); // Clear message after 3 seconds
    } catch (err: any) {
      console.error("Save Error:", err);
      setError(err.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="animate-fade-in" style={{ padding: "40px 20px", maxWidth: "800px", margin: "0 auto" }}>
      <a href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', color: 'var(--text-secondary)', marginBottom: '20px' }}>
        <ArrowLeft size={16} /> Back to Dashboard
      </a>
      
      <header style={{ marginBottom: "40px", display: 'flex', alignItems: 'center', gap: '12px' }}>
        <Settings size={32} color="var(--accent-primary)" />
        <div>
          <h1 className="page-title heading-gradient" style={{ fontSize: '2rem', marginBottom: '0' }}>ICP Configuration</h1>
          <p className="page-subtitle" style={{ marginBottom: '0' }}>Define your Ideal Customer Profile to automatically score incoming leads.</p>
        </div>
      </header>

      <form onSubmit={handleSave}>
        <section className="glass-panel" style={{ padding: "30px", marginBottom: "30px" }}>
          <h2 style={{ fontSize: '1.2rem', marginBottom: '20px', color: 'var(--accent-primary)' }}>Company Criteria</h2>
          
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>Target Company Size (Employees)</label>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>E.g. &quot;50-200&quot; or &quot;Enterprise&quot;</p>
            <input type="text" name="target_company_size_range" className="input-field" value={config.target_company_size_range} onChange={handleChange} />
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>Target Industries (Comma separated)</label>
            <input type="text" name="target_industries" className="input-field" value={config.target_industries} onChange={handleChange} />
          </div>
          
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>Disqualifying Signals (Comma separated)</label>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>If a lead matches these, they will be given a low score.</p>
            <input type="text" name="disqualifying_signals" className="input-field" value={config.disqualifying_signals} onChange={handleChange} />
          </div>
        </section>
        
        <section className="glass-panel" style={{ padding: "30px", marginBottom: "30px" }}>
          <h2 style={{ fontSize: '1.2rem', marginBottom: '20px', color: 'var(--accent-primary)' }}>Contact & Tech Criteria</h2>
          
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>Minimum Seniority Level</label>
            <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginBottom: '8px' }}>E.g. &quot;Director or above&quot;. Semantic scoring will match &quot;Head of&quot; to Director.</p>
            <input type="text" name="min_seniority_level" className="input-field" value={config.min_seniority_level} onChange={handleChange} />
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>Required Tech Stack (Comma separated)</label>
            <input type="text" name="required_tech_stack" className="input-field" value={config.required_tech_stack} onChange={handleChange} />
          </div>
        </section>

        <section className="glass-panel" style={{ padding: "30px", marginBottom: "30px" }}>
          <h2 style={{ fontSize: '1.2rem', marginBottom: '20px', color: 'var(--accent-primary)' }}>Product & Outreach Context</h2>
          
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>Product Description</label>
            <textarea name="product_description" className="input-field" rows={3} value={config.product_description} onChange={handleChange} />
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '500' }}>Value Proposition</label>
            <textarea name="value_proposition" className="input-field" rows={3} value={config.value_proposition} onChange={handleChange} />
          </div>
        </section>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
          <button type="submit" className="btn-primary" disabled={saving} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Save size={18} /> {saving ? "Saving..." : "Save Configuration"}
          </button>
          
          {saved && <span className="animate-fade-in" style={{ color: 'var(--success)', display: 'flex', alignItems: 'center', gap: '6px' }}><CheckCircle size={16} /> Saved Successfully</span>}
          {error && <span className="animate-fade-in" style={{ color: 'var(--error)', display: 'flex', alignItems: 'center', gap: '6px' }}><AlertCircle size={16} /> {error}</span>}
        </div>
      </form>
    </main>
  );
}
