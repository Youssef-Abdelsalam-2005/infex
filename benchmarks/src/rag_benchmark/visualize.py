import json
import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns
from pathlib import Path

def main():
    results_path = Path("results/results.json")
    if not results_path.exists():
        print("Results file not found.")
        return

    with open(results_path) as f:
        data = json.load(f)

    df = pd.DataFrame(data)
    
    # Setup style
    sns.set_theme(style="whitegrid")
    output_dir = Path("results/plots")
    output_dir.mkdir(exist_ok=True)

    # 1. Metrics vs K
    metrics = ["precision", "recall", "f1"]
    
    for metric in metrics:
        plt.figure(figsize=(10, 6))
        sns.lineplot(data=df, x="k", y=metric, hue="system", marker="o", linewidth=2.5)
        plt.title(f"{metric.capitalize()} @ K", fontsize=16)
        plt.xlabel("K", fontsize=12)
        plt.ylabel(metric.capitalize(), fontsize=12)
        plt.xticks([1, 3, 5, 10])
        plt.ylim(0, 1.1)
        plt.legend(title="System")
        plt.savefig(output_dir / f"{metric}_at_k.png", dpi=300)
        plt.close()
        print(f"Generated {metric}_at_k.png")

    # 2. Latency Boxplot
    plt.figure(figsize=(8, 6))
    # Filter for K=1 just to get one latency point per query per system (latency is same for all K)
    # Actually latency might vary slightly per call if we called retrieve multiple times, 
    # but in our script we called retrieve once and saved result for all K. 
    # Let's drop duplicates to get unique query executions.
    df_latency = df[["system", "query", "latency_ms"]].drop_duplicates()
    
    sns.boxplot(data=df_latency, x="system", y="latency_ms", palette="Set2")
    plt.title("Retrieval Latency Distribution", fontsize=16)
    plt.ylabel("Latency (ms)", fontsize=12)
    plt.savefig(output_dir / "latency_boxplot.png", dpi=300)
    plt.close()
    print("Generated latency_boxplot.png")

    # 3. Latency Bar Chart (Average)
    avg_latency = df_latency.groupby("system")["latency_ms"].mean().reset_index()
    plt.figure(figsize=(8, 6))
    sns.barplot(data=avg_latency, x="system", y="latency_ms", palette="Set2")
    plt.title("Average Retrieval Latency", fontsize=16)
    plt.ylabel("Latency (ms)", fontsize=12)
    # Add labels
    for i, v in enumerate(avg_latency["latency_ms"]):
        plt.text(i, v + 50, f"{v:.1f} ms", ha='center', fontsize=11)
    
    plt.savefig(output_dir / "latency_bar.png", dpi=300)
    plt.close()
    print("Generated latency_bar.png")

if __name__ == "__main__":
    main()


