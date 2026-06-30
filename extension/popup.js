const API_URL = "http://localhost:8000";
let pollInterval;

document.addEventListener("DOMContentLoaded", async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  
  if (!tab || tab.url.startsWith("chrome://")) {
    showError("Cannot run on system pages.");
    return;
  }
  
  // Scrape DOM data
  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: scrapeDOM
  }, (results) => {
    if (results && results[0] && results[0].result) {
      const data = results[0].result;
      document.getElementById("lead-name").value = data.name || "";
      document.getElementById("lead-title").value = data.title || "";
      document.getElementById("lead-company").value = data.company || "";
      document.getElementById("lead-linkedin").value = data.url || "";
    }
  });

  // Handle Submit
  document.getElementById("submit-btn").addEventListener("click", async () => {
    const name = document.getElementById("lead-name").value;
    const title = document.getElementById("lead-title").value;
    const company = document.getElementById("lead-company").value;
    const url = document.getElementById("lead-linkedin").value;
    
    // Split name
    const parts = name.split(" ");
    const firstName = parts[0] || "";
    const lastName = parts.slice(1).join(" ") || "";
    
    // Simple email domain guess if company doesn't have spaces
    let emailDomain = "";
    if (company && !company.includes(" ")) {
        if (company.includes(".")) emailDomain = company;
        else emailDomain = company + ".com";
    }
    
    const payload = {
        first_name: firstName,
        last_name: lastName,
        company_name: company,
        linkedin_url: url,
        email_domain: emailDomain
    };

    showLoading("Sending to pipeline...");
    
    try {
      const res = await fetch(`${API_URL}/api/leads/single`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      
      if (!res.ok) throw new Error("Failed to send lead");
      
      const data = await res.json();
      startPolling(data.lead_id);
    } catch (err) {
      showError(err.message);
      showForm();
    }
  });

  document.getElementById("reset-btn").addEventListener("click", () => {
    clearInterval(pollInterval);
    showForm();
  });
});

// Runs inside the active tab
function scrapeDOM() {
  const data = {
    name: "",
    title: "",
    company: "",
    url: window.location.href
  };
  
  if (window.location.hostname.includes("linkedin.com")) {
    const nameEl = document.querySelector("h1");
    if (nameEl) data.name = nameEl.innerText.trim();
    
    const titleEl = document.querySelector(".text-body-medium");
    if (titleEl) data.title = titleEl.innerText.trim();
    
    if (data.title && data.title.toLowerCase().includes(" at ")) {
      const splitTitle = data.title.split(/ at /i);
      if (splitTitle.length > 1) {
          data.company = splitTitle[splitTitle.length-1].trim();
      }
    }
  } else {
    data.company = window.location.hostname.replace("www.", "");
  }
  return data;
}

function startPolling(leadId) {
  pollInterval = setInterval(async () => {
    try {
      const res = await fetch(`${API_URL}/api/leads/${leadId}`);
      if (!res.ok) return;
      
      const data = await res.json();
      const lead = data.lead;
      
      if (lead.enrichment_status === "completed") {
        clearInterval(pollInterval);
        showResults(lead);
      } else if (lead.enrichment_status === "failed") {
        clearInterval(pollInterval);
        showError("Enrichment failed");
        showForm();
      } else {
        const statusClean = lead.enrichment_status.replace(/_/g, " ");
        document.getElementById("loading-text").innerText = `Processing: ${statusClean}...`;
      }
    } catch(e) {
      console.error(e);
    }
  }, 3000);
}

function showForm() {
  document.getElementById("form-container").style.display = "block";
  document.getElementById("loading-container").style.display = "none";
  document.getElementById("result-container").style.display = "none";
  document.getElementById("status-badge").innerText = "Idle";
  document.getElementById("status-badge").style.color = "var(--text-secondary)";
}

function showLoading(msg) {
  document.getElementById("form-container").style.display = "none";
  document.getElementById("loading-container").style.display = "block";
  document.getElementById("loading-text").innerText = msg;
  document.getElementById("status-badge").innerText = "Working";
  document.getElementById("status-badge").style.color = "var(--accent-primary)";
}

function showResults(lead) {
  document.getElementById("loading-container").style.display = "none";
  document.getElementById("result-container").style.display = "block";
  document.getElementById("status-badge").innerText = "Complete";
  document.getElementById("status-badge").style.color = "var(--success)";
  
  document.getElementById("result-score").innerText = `${lead.icp_score || 0}/100`;
  
  let topSignal = "None";
  if (lead.buying_signals && lead.buying_signals.length > 0) {
      const sig = lead.buying_signals[0];
      topSignal = typeof sig === 'string' ? sig : (sig.title || sig.signal || JSON.stringify(sig));
  }
  document.getElementById("result-signal").innerText = topSignal;
  
  document.getElementById("result-draft").innerText = lead.outreach_draft_1 || "No draft generated.";
}

function showError(msg) {
  const el = document.getElementById("error-msg");
  el.innerText = msg;
  el.style.display = "block";
  setTimeout(() => { el.style.display = "none"; }, 4000);
}
