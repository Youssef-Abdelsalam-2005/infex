import json
import random
from pathlib import Path
from faker import Faker

fake = Faker()
Faker.seed(42)
random.seed(42)

DATA_DIR = Path("data")
DOCS_DIR = DATA_DIR / "documents"
GT_FILE = DATA_DIR / "ground_truth.json"

# We will create pairs of documents that are very similar but have specific differences
DOC_GROUPS = [
    {
        "domain": "policy",
        "base_title": "Remote Work Policy",
        "variants": [
            ("2023", "doc_policy_2023", {"days_allowed": "2 days", "core_hours": "10am-4pm"}),
            ("2024", "doc_policy_2024", {"days_allowed": "3 days", "core_hours": "9am-3pm"}),
        ]
    },
    {
        "domain": "product",
        "base_title": "SmartHome Hub User Manual",
        "variants": [
            ("Model X", "doc_manual_model_x", {"battery": "AA", "range": "30ft", "reset": "hold 5s"}),
            ("Model Y", "doc_manual_model_y", {"battery": "Li-ion", "range": "50ft", "reset": "hold 10s"}),
        ]
    },
    {
        "domain": "financial",
        "base_title": "Quarterly Report",
        "variants": [
            ("Q1 2024", "doc_finance_q1_2024", {"revenue": "$1.2M", "growth": "5%", "focus": "expansion"}),
            ("Q2 2024", "doc_finance_q2_2024", {"revenue": "$1.4M", "growth": "8%", "focus": "consolidation"}),
        ]
    },
    {
        "domain": "medical",
        "base_title": "Drug Protocol",
        "variants": [
            ("Drug A", "doc_drug_a", {"dosage": "50mg", "frequency": "daily", "side_effect": "drowsiness"}),
            ("Drug B", "doc_drug_b", {"dosage": "100mg", "frequency": "weekly", "side_effect": "nausea"}),
        ]
    }
]

def generate_confusable_docs():
    all_queries = []
    
    for group in DOC_GROUPS:
        base_title = group["base_title"]
        domain = group["domain"]
        
        # Generate shared content structure (10-15 sections)
        sections = []
        for _ in range(12):
            sections.append({
                "header": fake.sentence(nb_words=4).rstrip('.'),
                "content": "\n\n".join([fake.paragraph(nb_sentences=8) for _ in range(3)])
            })
            
        # For each variant, we create a document using shared content + specific facts
        for variant_name, doc_id, facts in group["variants"]:
            doc_content = [f"# {base_title} - {variant_name}\n"]
            
            # Place facts in random sections
            fact_locations = random.sample(range(len(sections)), len(facts))
            fact_keys = list(facts.keys())
            
            for i, section in enumerate(sections):
                header = section["header"]
                text = section["content"]
                
                # If this section is chosen for a fact
                if i in fact_locations:
                    # Which fact?
                    fact_key = fact_keys.pop()
                    fact_value = facts[fact_key]
                    
                    # Create the needle sentence
                    if domain == "policy":
                        if fact_key == "days_allowed":
                            needle = f"Employees are permitted to work remotely for {fact_value} per week."
                            query = f"How many remote days are allowed in the {variant_name} policy?"
                        elif fact_key == "core_hours":
                            needle = f"Core working hours are defined as {fact_value}."
                            query = f"What are the core working hours in the {variant_name} policy?"
                    elif domain == "product":
                        if fact_key == "battery":
                            needle = f"This device is powered by {fact_value} batteries."
                            query = f"What battery does {base_title} {variant_name} use?"
                        elif fact_key == "range":
                            needle = f"The effective operating range is up to {fact_value}."
                            query = f"What is the range of {base_title} {variant_name}?"
                        elif fact_key == "reset":
                            needle = f"To reset the device, press and hold the button for {fact_value}."
                            query = f"How do you reset {base_title} {variant_name}?"
                    elif domain == "financial":
                        if fact_key == "revenue":
                            needle = f"Total revenue for the quarter was {fact_value}."
                            query = f"What was the revenue in {variant_name}?"
                        elif fact_key == "growth":
                            needle = f"Year-over-year growth stands at {fact_value}."
                            query = f"What was the growth rate in {variant_name}?"
                        elif fact_key == "focus":
                            needle = f"The primary strategic focus remains on {fact_value}."
                            query = f"What was the strategic focus in {variant_name}?"
                    elif domain == "medical":
                        if fact_key == "dosage":
                            needle = f"The recommended dosage is {fact_value}."
                            query = f"What is the dosage for {variant_name}?"
                        elif fact_key == "frequency":
                            needle = f"Administer the medication {fact_value}."
                            query = f"How often should {variant_name} be taken?"
                        elif fact_key == "side_effect":
                            needle = f"Common side effects include {fact_value}."
                            query = f"What is a side effect of {variant_name}?"
                    
                    # Insert needle
                    words = text.split()
                    insert_pos = random.randint(0, len(words))
                    words.insert(insert_pos, f"\n\n{needle}\n\n")
                    text = " ".join(words)
                    
                    # Add query
                    all_queries.append({
                        "query": query,
                        "relevant_docs": [doc_id],
                        "relevant_sections": [header]
                    })
                
                doc_content.append(f"## {header}\n\n{text}\n")
            
            # Write document
            with open(DOCS_DIR / f"{doc_id}.txt", "w") as f:
                f.write("\n".join(doc_content))
                
    return all_queries

def main():
    if not DATA_DIR.exists():
        DATA_DIR.mkdir()
    # Clean up old docs
    if DOCS_DIR.exists():
        for f in DOCS_DIR.glob("*.txt"):
            f.unlink()
    else:
        DOCS_DIR.mkdir()
        
    print("Generating confusable documents...")
    queries = generate_confusable_docs()
    
    with open(GT_FILE, "w") as f:
        json.dump({"queries": queries}, f, indent=2)
        
    print(f"Generated {len(queries)} queries across {len(list(DOCS_DIR.glob('*.txt')))} documents.")

if __name__ == "__main__":
    main()
