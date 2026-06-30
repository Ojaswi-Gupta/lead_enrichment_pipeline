"use client";

import React, { useState, useEffect } from "react";
import { UploadCloud, FileText, CheckCircle, AlertCircle, Clock, Settings } from "lucide-react";
import Papa from "papaparse";

export default function Home() {
  const [leads, setLeads] = useState<any[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const fetchLeads = async () => {
    try {
      const res = await fetch("http://localhost:8000/api/leads");
      if (res.ok) {
        const data = await res.json();
        setLeads(data.leads || []);
      }
    } catch (err) {
      console.error("Failed to fetch leads", err);
    }
  };

  useEffect(() => {
    fetchLeads();
    const interval = setInterval(fetchLeads, 5000);
    return () => clearInterval(interval);
  }, []);

  const handleFileUpload = async () => {
    if (!selectedFile) return;
    setError("");
    setSuccessMsg("");
    setUploading(true);
    
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      
      const res = await fetch("http://localhost:8000/api/upload-csv", {
        method: "POST",
        body: formData,
      });
      
      if (!res.ok) {
        let errMsg = "Upload failed";
        try {
          const data = await res.json();
          errMsg = data.detail || errMsg;
        } catch(e) {}
        throw new Error(errMsg);
      }
      
      const data = await res.json();
      setSuccessMsg(data.message);
      // Clear the selected file so the upload button goes away and shows the drag-and-drop again
      setSelectedFile(null);
      fetchLeads();
    } catch (err: any) {
      console.error("Upload error:", err);
      setError(err.message || "Failed to upload file");
    } finally {
      setUploading(false);
    }
  };

  const [selectedLead, setSelectedLead] = useState<any>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      if (!file.name.endsWith(".csv")) {
          setError("Please select a valid CSV file.");
          setSelectedFile(null);
      } else {
          setError("");
          setSuccessMsg("");
          setSelectedFile(file);
      }
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (!file.name.endsWith(".csv")) {
          setError("Please select a valid CSV file.");
          setSelectedFile(null);
      } else {
          setError("");
          setSuccessMsg("");
          setSelectedFile(file);
      }
    }
  };

  // Helper: safely render a buying signal item (could be string or object)
  const renderSignal = (sig: any): string => {
    if (typeof sig === 'string') return sig;
    if (typeof sig === 'object' && sig !== null) {
      // Handle {title, date, source} or {signal} or any other object shape
      return sig.title || sig.signal || sig.text || JSON.stringify(sig);
    }
    return String(sig);
  };

  // Helper: safely split recent_news which uses literal \\n in the DB
  const renderNewsList = (news: string) => {
    if (!news) return null;
    // The backend stores news joined with literal backslash-n characters
    const items = news.split(/\\n|\n/).filter((item: string) => item.trim() !== '');
    return items;
  };

  return (
    <>
      {/* Modal */}
      {selectedLead && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.8)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setSelectedLead(null)}>
          <div className="glass-panel" style={{ width: '90%', maxWidth: '800px', maxHeight: '90vh', overflowY: 'auto', padding: '30px', position: 'relative' }} onClick={e => e.stopPropagation()}>
            <button onClick={() => setSelectedLead(null)} style={{ position: 'absolute', top: '20px', right: '20px', background: 'transparent', border: 'none', color: 'var(--text-primary)', cursor: 'pointer', fontSize: '1.2rem' }}>✕</button>
            <h2 className="heading-gradient" style={{ marginBottom: '5px' }}>{selectedLead.company_name || "Unknown Company"}</h2>
            <p style={{ color: 'var(--text-secondary)', marginBottom: '20px' }}>{selectedLead.email_domain}</p>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '30px' }}>
              {/* Qualification Card */}
              <div className="glass-card" style={{ padding: '20px' }}>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '15px', color: 'var(--accent-primary)' }}>Qualification</h3>
                <p><strong>ICP Score:</strong> <span style={{ fontSize: '1.2rem', fontWeight: 'bold' }}>{selectedLead.icp_score || 0}/100</span></p>
                <p style={{ marginTop: '10px' }}><strong>Buying Signals:</strong></p>
                <ul style={{ paddingLeft: '20px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                  {selectedLead.buying_signals && selectedLead.buying_signals.length > 0 
                    ? selectedLead.buying_signals.map((sig: any, i: number) => <li key={i}>{renderSignal(sig)}</li>)
                    : <li>No strong signals detected.</li>
                  }
                </ul>
                <p style={{ marginTop: '10px' }}><strong>CRM Sync:</strong> <span style={{ textTransform: 'capitalize' }}>{selectedLead.crm_sync_status}</span></p>
              </div>

              {/* Scraped Context Card */}
              <div className="glass-card" style={{ padding: '20px' }}>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '15px', color: 'var(--accent-primary)' }}>Scraped Context</h3>
                <p><strong>Status:</strong> {selectedLead.enrichment_status.replace(/_/g, ' ')}</p>
                <p><strong>Tech Stack:</strong> {selectedLead.tech_stack && selectedLead.tech_stack.length > 0 ? selectedLead.tech_stack.join(', ') : 'None detected'}</p>
              </div>
            </div>

            {/* Recent News - Separate Section */}
            <div className="glass-card" style={{ padding: '20px', marginBottom: '30px' }}>
              <h3 style={{ fontSize: '1.1rem', marginBottom: '15px', color: 'var(--accent-primary)' }}>Recent News & Context</h3>
              {(() => {
                const newsItems = renderNewsList(selectedLead.recent_news);
                if (newsItems && newsItems.length > 0) {
                  return (
                    <ul style={{ paddingLeft: '15px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {newsItems.map((newsItem: string, idx: number) => (
                        <li key={idx} style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', lineHeight: '1.5' }}>{newsItem}</li>
                      ))}
                    </ul>
                  );
                }
                return <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>No recent news found.</p>;
              })()}
            </div>
            
            {/* Outreach Draft 1 */}
            {selectedLead.outreach_draft_1 && (
              <div className="glass-card" style={{ padding: '20px', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '15px', color: 'var(--accent-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  Outreach Draft 1 (Direct)
                  <button onClick={() => navigator.clipboard.writeText(selectedLead.outreach_draft_1)} className="btn-secondary" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>📋 Copy</button>
                </h3>
                <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.9rem', color: 'var(--text-secondary)', background: 'rgba(0,0,0,0.2)', padding: '15px', borderRadius: '8px', margin: 0 }}>
                  {selectedLead.outreach_draft_1}
                </pre>
              </div>
            )}
            
            {/* Outreach Draft 2 */}
            {selectedLead.outreach_draft_2 && (
              <div className="glass-card" style={{ padding: '20px', marginBottom: '20px' }}>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '15px', color: 'var(--accent-primary)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  Outreach Draft 2 (Consultative)
                  <button onClick={() => navigator.clipboard.writeText(selectedLead.outreach_draft_2)} className="btn-secondary" style={{ padding: '4px 10px', fontSize: '0.75rem' }}>📋 Copy</button>
                </h3>
                <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: '0.9rem', color: 'var(--text-secondary)', background: 'rgba(0,0,0,0.2)', padding: '15px', borderRadius: '8px', margin: 0 }}>
                  {selectedLead.outreach_draft_2}
                </pre>
              </div>
            )}
            
            {/* Full Data Payload */}
            <div className="glass-card" style={{ padding: '20px' }}>
              <h3 style={{ fontSize: '1.1rem', marginBottom: '15px' }}>Full Data Payload</h3>
              <pre style={{ background: 'rgba(0,0,0,0.3)', padding: '15px', borderRadius: '8px', overflowX: 'auto', fontSize: '0.8rem', color: 'var(--text-secondary)', margin: 0 }}>
                {JSON.stringify(selectedLead, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )}

    <main className="animate-fade-in" style={{ padding: "40px 20px", maxWidth: "1200px", margin: "0 auto" }}>
      
      <header style={{ marginBottom: "40px", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", position: "relative" }}>
        <h1 className="page-title heading-gradient">Lead Enrichment Pipeline</h1>
        <p className="page-subtitle">Upload your raw leads, and we'll automatically enrich, score, and qualify them.</p>
        
        <div style={{ position: "absolute", right: 0, top: 0 }}>
          <a href="/icp" className="btn-secondary" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Settings size={18} /> Configure ICP
          </a>
        </div>
      </header>

      <section className="glass-panel" style={{ padding: "40px", marginBottom: "40px", textAlign: "center" }}>
        <div 
          onDragOver={(e) => { e.preventDefault(); setDragActive(true); }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          style={{
            border: `2px dashed ${dragActive ? 'var(--accent-primary)' : 'var(--border-color)'}`,
            borderRadius: "12px",
            padding: "40px 20px",
            background: dragActive ? 'rgba(220, 38, 38, 0.05)' : 'transparent',
            transition: 'all 0.2s',
            cursor: 'pointer'
          }}
          onClick={() => document.getElementById('csv-upload')?.click()}
        >
          <UploadCloud size={48} color="var(--accent-primary)" style={{ margin: "0 auto 16px" }} />
          <h3 style={{ fontSize: "1.2rem", marginBottom: "8px" }}>Drag & Drop your CSV file here</h3>
          <p style={{ color: "var(--text-secondary)", marginBottom: "24px", fontWeight: selectedFile ? "bold" : "normal" }}>
            {selectedFile ? `Selected: ${selectedFile.name}` : "or click to browse from your computer"}
          </p>
          
          <input 
            type="file" 
            id="csv-upload" 
            accept=".csv" 
            style={{ display: "none" }} 
            onChange={handleChange}
          />
        </div>
        
        {selectedFile && !uploading && (
           <div style={{ marginTop: '20px' }}>
              <button className="btn-primary" onClick={handleFileUpload}>
                Start Enrichment Pipeline
              </button>
           </div>
        )}
        
        {uploading && (
           <div style={{ marginTop: '20px' }}>
              <button className="btn-primary" disabled>
                Uploading...
              </button>
           </div>
        )}
        
        {error && (
          <div style={{ marginTop: "20px", color: "var(--error)", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
            <AlertCircle size={18} /> <span>{error}</span>
          </div>
        )}
        {successMsg && (
          <div style={{ marginTop: "20px", color: "var(--success)", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px" }}>
            <CheckCircle size={18} /> <span>{successMsg}</span>
          </div>
        )}
      </section>

      <section>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "20px" }}>
          <h2>Recent Leads</h2>
          <span style={{ color: "var(--text-secondary)", fontSize: "0.9rem" }}>Auto-refreshing every 5s</span>
        </div>
        
        <div className="glass-panel" style={{ overflow: "hidden" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left" }}>
            <thead style={{ background: "rgba(255, 255, 255, 0.05)", borderBottom: "1px solid var(--border-color)" }}>
              <tr>
                <th style={{ padding: "16px 20px", fontWeight: "500", color: "var(--text-secondary)" }}>Company</th>
                <th style={{ padding: "16px 20px", fontWeight: "500", color: "var(--text-secondary)" }}>Domain</th>
                <th style={{ padding: "16px 20px", fontWeight: "500", color: "var(--text-secondary)" }}>Status</th>
                <th style={{ padding: "16px 20px", fontWeight: "500", color: "var(--text-secondary)" }}>Tech Stack</th>
                <th style={{ padding: "16px 20px", fontWeight: "500", color: "var(--text-secondary)" }}>Score</th>
                <th style={{ padding: "16px 20px", fontWeight: "500", color: "var(--text-secondary)" }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {leads.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ padding: "40px", textAlign: "center", color: "var(--text-secondary)" }}>
                    <FileText size={32} style={{ margin: "0 auto 12px", opacity: 0.5 }} />
                    <p>No leads found. Upload a CSV to get started.</p>
                  </td>
                </tr>
              ) : (
                leads.map((lead) => (
                  <tr key={lead.id} style={{ borderBottom: "1px solid var(--border-color)" }}>
                    <td style={{ padding: "16px 20px" }}>{lead.company_name || "Unknown"}</td>
                    <td style={{ padding: "16px 20px", color: "var(--accent-primary)" }}>{lead.email_domain || "-"}</td>
                    <td style={{ padding: "16px 20px" }}>
                      <span style={{ 
                        display: "inline-flex", 
                        alignItems: "center", 
                        gap: "6px",
                        padding: "4px 10px", 
                        borderRadius: "20px", 
                        fontSize: "0.8rem",
                        background: lead.enrichment_status === 'completed' ? 'rgba(16, 185, 129, 0.1)' : 
                                    lead.enrichment_status === 'failed' ? 'rgba(239, 68, 68, 0.1)' : 'rgba(99, 102, 241, 0.1)',
                        color: lead.enrichment_status === 'completed' ? 'var(--success)' : 
                               lead.enrichment_status === 'failed' ? 'var(--error)' : 'var(--accent-primary)'
                      }}>
                        {lead.enrichment_status === 'pending' || lead.enrichment_status.includes('scraping') ? <Clock size={14} className="animate-pulse" /> : 
                         lead.enrichment_status === 'completed' ? <CheckCircle size={14} /> : <AlertCircle size={14} />}
                        {lead.enrichment_status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                        {lead.tech_stack && lead.tech_stack.length > 0 ? (
                          lead.tech_stack.map((tech: string, i: number) => (
                            <span key={i} style={{ background: "rgba(255,255,255,0.1)", padding: "2px 8px", borderRadius: "4px", fontSize: "0.75rem" }}>
                              {tech}
                            </span>
                          ))
                        ) : "-"}
                      </div>
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      {lead.enrichment_status === 'completed' ? (
                        <span style={{ 
                          fontWeight: 'bold', 
                          color: (lead.icp_score || 0) >= 70 ? 'var(--success)' : 
                                 (lead.icp_score || 0) >= 40 ? '#f59e0b' : 'var(--error)',
                          fontSize: '0.95rem'
                        }}>
                          {lead.icp_score || 0}
                        </span>
                      ) : '-'}
                    </td>
                    <td style={{ padding: "16px 20px" }}>
                      <button 
                        className="btn-secondary" 
                        style={{ padding: "6px 12px", fontSize: "0.8rem" }}
                        onClick={() => setSelectedLead(lead)}
                      >
                        View Details
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </main>
    </>
  );
}
