from huggingface_hub import hf_hub_download
import os
import re

# Disable Metal on Apple Silicon to prevent segfaults in background threads
os.environ["GGML_METAL"] = "0"
os.environ["LLAMA_NO_METAL"] = "1"

from llama_cpp import Llama
import json

# Railway memory constraints: 500MB RAM.
MODEL_REPO = "Qwen/Qwen1.5-0.5B-Chat-GGUF"
MODEL_FILE = "qwen1_5-0_5b-chat-q4_k_m.gguf"

_llm_instance = None

def get_llm():
    global _llm_instance
    if _llm_instance is None:
        print("Downloading/Loading LLM into memory...")
        model_path = hf_hub_download(repo_id=MODEL_REPO, filename=MODEL_FILE, cache_dir="./model_cache")
        _llm_instance = Llama(
            model_path=model_path,
            n_ctx=2048,        # Increased for longer drafts
            n_threads=2,
            n_batch=8,
            n_gpu_layers=0     # CPU only
        )
        print("LLM Loaded successfully.")
    return _llm_instance

def _clean_llm_output(raw_text: str) -> str:
    """Strip markdown code fences (```json ... ```) that the LLM loves to wrap around its output."""
    # Remove ```json or ``` markers
    cleaned = re.sub(r'```(?:json)?\s*', '', raw_text)
    cleaned = cleaned.strip()
    return cleaned

def _extract_json_obj(raw_text: str) -> dict | None:
    cleaned = _clean_llm_output(raw_text)
    if "{" in cleaned and "}" in cleaned:
        json_str = cleaned[cleaned.find("{"):cleaned.rfind("}")+1]
        return json.loads(json_str)
    return None

def _extract_json_arr(raw_text: str) -> list | None:
    cleaned = _clean_llm_output(raw_text)
    if "[" in cleaned and "]" in cleaned:
        arr_str = cleaned[cleaned.find("["):cleaned.rfind("]")+1]
        return json.loads(arr_str)
    return None

def generate_semantic_score(lead_data: dict, icp_config: dict) -> dict:
    llm = get_llm()
    
    prompt = f"""<|im_start|>system
You are a sales scoring AI. Score the Lead against the ICP on a scale of 0 to 100.
Return ONLY raw JSON. No markdown, no code fences, no explanation.
Format: {{"score": NUMBER_0_TO_100, "reason": "SHORT STRING"}}

STRICT RULES:
- If the Lead has 'None' for Tech and 'None' for News, the score MUST be below 40. Do not guess. Be extremely critical.
- Only give scores above 70 if there is definitive proof they fit the ICP.

ICP:
Size: {icp_config.get('target_company_size_range', 'Any')}
Industry: {icp_config.get('target_industries', 'Any')}
Tech: {icp_config.get('required_tech_stack', 'Any')}

Lead:
Company: {lead_data.get('company_name', 'Unknown')}
Tech: {', '.join(lead_data.get('tech_stack') or []) or 'None'}
News: {(lead_data.get('recent_news', 'None') or 'None')[:200]}
<|im_end|>
<|im_start|>user
Return the JSON now.<|im_end|>
<|im_start|>assistant
{{"score":"""
    
    response = llm(prompt, max_tokens=80, stop=["<|im_end|>"], temperature=0.1)
    raw_text = '{"score":' + response['choices'][0]['text'].strip()
    
    try:
        result = _extract_json_obj(raw_text)
        if result and "score" in result:
            return result
        return {"score": 50, "reason": "Could not parse LLM output"}
    except Exception as e:
        return {"score": 0, "reason": f"Scoring failed: {str(e)}"}

def detect_buying_signals(lead_data: dict) -> list:
    llm = get_llm()
    prompt = f"""<|im_start|>system
Extract 1-3 buying signals from this lead. Return ONLY a raw JSON array of strings. No markdown.
Company: {lead_data.get('company_name', 'Unknown')}
Tech: {', '.join(lead_data.get('tech_stack') or []) or 'None'}
News: {(lead_data.get('recent_news', 'None') or 'None')[:200]}
<|im_end|>
<|im_start|>user
Return the JSON array now.<|im_end|>
<|im_start|>assistant
["""
    response = llm(prompt, max_tokens=80, stop=["<|im_end|>"], temperature=0.1)
    raw_text = '[' + response['choices'][0]['text'].strip()
    
    try:
        result = _extract_json_arr(raw_text)
        if result:
            # Ensure every item is a plain string (LLM sometimes returns objects)
            return [
                item if isinstance(item, str) else 
                (item.get('title') or item.get('signal') or item.get('text') or str(item))
                if isinstance(item, dict) else str(item)
                for item in result
            ]
        return []
    except Exception:
        return []

def generate_outreach_drafts(lead_data: dict, icp_config: dict) -> dict:
    llm = get_llm()
    company = lead_data.get('company_name', 'the company')
    tech = ', '.join(lead_data.get('tech_stack') or []) or 'various technologies'
    news = (lead_data.get('recent_news', '') or '')[:150]
    product = icp_config.get('product_description', 'our product')
    value = icp_config.get('value_proposition', 'save time and increase efficiency')
    
    # Generate Draft 1 directly as text (not JSON) to avoid template parroting
    prompt1 = f"""<|im_start|>system
Write a short, direct cold sales email (3-4 sentences) to {company}.
They use {tech}. Recent news: {news}
Our product: {product}. Value: {value}.
Write ONLY the email with a subject line. No explanation.
<|im_end|>
<|im_start|>user
Write the email now.<|im_end|>
<|im_start|>assistant
Subject:"""
    
    resp1 = llm(prompt1, max_tokens=200, stop=["<|im_end|>"], temperature=0.4)
    draft1 = "Subject:" + resp1['choices'][0]['text'].strip()
    
    # Generate Draft 2
    prompt2 = f"""<|im_start|>system
Write a consultative cold email (4-5 sentences) to {company} referencing their recent news.
News: {news}
Our product: {product}. Value: {value}.
Write ONLY the email with a subject line. No explanation.
<|im_end|>
<|im_start|>user
Write the email now.<|im_end|>
<|im_start|>assistant
Subject:"""
    
    resp2 = llm(prompt2, max_tokens=200, stop=["<|im_end|>"], temperature=0.4)
    draft2 = "Subject:" + resp2['choices'][0]['text'].strip()
    
    # Only return fallback if the output is suspiciously short
    if len(draft1) < 30:
        draft1 = f"Subject: Helping {company} save time\n\nHi,\n\nI noticed {company} is growing fast. Our {product} can help you {value}.\n\nWould love to chat for 15 minutes.\n\nBest regards"
    if len(draft2) < 30:
        draft2 = f"Subject: Quick thought on {company}'s growth\n\nHi,\n\nI saw the recent news about {company}. Given your trajectory, I think our {product} could be a great fit to help you {value}.\n\nHappy to share a quick demo if you're interested.\n\nBest regards"
    
    return {"draft_1_direct": draft1, "draft_2_consultative": draft2}
