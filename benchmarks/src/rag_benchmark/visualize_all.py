"""
Enhanced visualization for all benchmark results.

Generates plots for:
  - Standard benchmark (precision/recall/F1 at K, latency)
  - Latency breakdown (stacked bar, pipeline stages)
  - Ablation study (chunking comparison, cache impact, domain analysis)
"""
import json
import pandas as pd
import matplotlib.pyplot as plt
import matplotlib.ticker as mticker
import seaborn as sns
import numpy as np
from pathlib import Path

OUTPUT_DIR = Path("results/plots")


def setup_style():
    """Configure consistent plot styling."""
    sns.set_theme(style="whitegrid", font_scale=1.1)
    plt.rcParams["figure.dpi"] = 150
    plt.rcParams["savefig.dpi"] = 300
    plt.rcParams["savefig.bbox"] = "tight"
    plt.rcParams["font.family"] = "sans-serif"


def plot_standard_benchmark():
    """Generate plots from the standard benchmark results."""
    results_path = Path("results/results.json")
    if not results_path.exists():
        print("No standard benchmark results found, skipping.")
        return

    with open(results_path) as f:
        data = json.load(f)
    df = pd.DataFrame(data)

    # Color palette for systems
    palette = {"Infex": "#2563eb", "Morphik": "#7c3aed", "Ragie": "#059669"}

    # 1. Metrics at K
    for metric in ["precision", "recall", "f1"]:
        fig, ax = plt.subplots(figsize=(10, 6))
        sns.lineplot(data=df, x="k", y=metric, hue="system", marker="o", linewidth=2.5, palette=palette, ax=ax)
        ax.set_title(f"{metric.upper() if metric == 'f1' else metric.capitalize()} @ K", fontsize=16, fontweight="bold")
        ax.set_xlabel("K", fontsize=13)
        ax.set_ylabel(metric.upper() if metric == "f1" else metric.capitalize(), fontsize=13)
        ax.set_xticks([1, 3, 5, 10])
        ax.set_ylim(0, 1.05)
        ax.legend(title="System", fontsize=11)
        fig.savefig(OUTPUT_DIR / f"{metric}_at_k.png")
        plt.close()
        print(f"  ✓ {metric}_at_k.png")

    # 2. Latency distribution
    df_latency = df[["system", "query", "latency_ms"]].drop_duplicates()

    fig, axes = plt.subplots(1, 2, figsize=(16, 6))

    # Box plot
    sns.boxplot(data=df_latency, x="system", y="latency_ms", palette=palette, ax=axes[0])
    axes[0].set_title("Latency Distribution", fontsize=14, fontweight="bold")
    axes[0].set_ylabel("Latency (ms)")

    # Bar chart (average)
    avg_latency = df_latency.groupby("system")["latency_ms"].mean().reset_index()
    bars = sns.barplot(data=avg_latency, x="system", y="latency_ms", palette=palette, ax=axes[1])
    axes[1].set_title("Average Retrieval Latency", fontsize=14, fontweight="bold")
    axes[1].set_ylabel("Latency (ms)")
    for i, v in enumerate(avg_latency["latency_ms"]):
        axes[1].text(i, v + max(avg_latency["latency_ms"]) * 0.02, f"{v:.0f}ms", ha="center", fontsize=11, fontweight="bold")

    fig.tight_layout()
    fig.savefig(OUTPUT_DIR / "latency_comparison.png")
    plt.close()
    print("  ✓ latency_comparison.png")

    # 3. Radar chart — system comparison at K=5
    k5 = df[df["k"] == 5]
    systems = k5["system"].unique()
    metrics_list = ["precision", "recall", "f1"]

    fig, ax = plt.subplots(figsize=(8, 8), subplot_kw=dict(polar=True))
    angles = np.linspace(0, 2 * np.pi, len(metrics_list), endpoint=False).tolist()
    angles += angles[:1]

    for system in systems:
        sys_data = k5[k5["system"] == system]
        values = [sys_data[m].mean() for m in metrics_list]
        values += values[:1]
        color = palette.get(system, "#888888")
        ax.plot(angles, values, "o-", linewidth=2, label=system, color=color)
        ax.fill(angles, values, alpha=0.15, color=color)

    ax.set_xticks(angles[:-1])
    ax.set_xticklabels([m.upper() if m == "f1" else m.capitalize() for m in metrics_list], fontsize=12)
    ax.set_ylim(0, 1.1)
    ax.set_title("System Comparison @ K=5", fontsize=14, fontweight="bold", y=1.08)
    ax.legend(loc="upper right", bbox_to_anchor=(1.3, 1.1))
    fig.savefig(OUTPUT_DIR / "radar_comparison_k5.png")
    plt.close()
    print("  ✓ radar_comparison_k5.png")


def plot_latency_breakdown():
    """Generate plots from the latency breakdown results."""
    results_path = Path("results/latency_breakdown.json")
    if not results_path.exists():
        print("No latency breakdown results found, skipping.")
        return

    with open(results_path) as f:
        data = json.load(f)

    # Stacked bar — pipeline stages
    stages = ["embedding", "vector_search", "db_overhead_inferred_ms"]
    stage_labels = ["Query Embedding", "Vector Search (HNSW)", "DB Lookup + Assembly"]
    values = [
        data.get("embedding", {}).get("mean_ms", 0),
        data.get("vector_search", {}).get("mean_ms", 0),
        data.get("db_overhead_inferred_ms", 0),
    ]
    colors = ["#3b82f6", "#8b5cf6", "#f59e0b"]

    fig, axes = plt.subplots(1, 2, figsize=(16, 6))

    # Stacked horizontal bar
    left = 0
    for label, val, color in zip(stage_labels, values, colors):
        axes[0].barh(0, val, left=left, height=0.5, color=color, label=f"{label} ({val:.0f}ms)")
        if val > 5:
            axes[0].text(left + val / 2, 0, f"{val:.0f}ms", ha="center", va="center", fontsize=10, fontweight="bold", color="white")
        left += val

    axes[0].set_xlim(0, left * 1.1)
    axes[0].set_yticks([])
    axes[0].set_xlabel("Time (ms)", fontsize=12)
    axes[0].set_title("Query Pipeline — Latency Breakdown", fontsize=14, fontweight="bold")
    axes[0].legend(loc="upper right", fontsize=10)

    # Cold vs cached comparison
    cold_mean = data.get("e2e_cold", {}).get("mean_ms", 0)
    cached_mean = data.get("e2e_cached", {}).get("mean_ms", 0)

    bars = axes[1].bar(["Cold (No Cache)", "Warm (Cached)"], [cold_mean, cached_mean], color=["#ef4444", "#22c55e"], width=0.5)
    axes[1].set_ylabel("Latency (ms)", fontsize=12)
    axes[1].set_title("Cache Impact on Query Latency", fontsize=14, fontweight="bold")
    for bar, val in zip(bars, [cold_mean, cached_mean]):
        axes[1].text(bar.get_x() + bar.get_width() / 2, val + max(cold_mean, cached_mean) * 0.02, f"{val:.0f}ms", ha="center", fontsize=12, fontweight="bold")

    if cold_mean > 0:
        speedup = cold_mean / cached_mean if cached_mean > 0 else float("inf")
        axes[1].text(0.5, max(cold_mean, cached_mean) * 0.85, f"{speedup:.1f}× speedup", ha="center", fontsize=13, fontweight="bold", color="#16a34a", transform=axes[1].get_xaxis_transform())

    fig.tight_layout()
    fig.savefig(OUTPUT_DIR / "latency_breakdown.png")
    plt.close()
    print("  ✓ latency_breakdown.png")

    # Ingestion throughput
    ingest = data.get("ingestion", {})
    if ingest and "documents" in ingest:
        docs = [d for d in ingest["documents"] if d.get("status") == "completed"]
        if docs:
            fig, ax = plt.subplots(figsize=(10, 6))
            names = [d["file"] for d in docs]
            upload_times = [d["upload_ms"] for d in docs]
            process_times = [d["processing_ms"] for d in docs]

            x = np.arange(len(names))
            ax.bar(x, upload_times, 0.6, label="Upload", color="#3b82f6")
            ax.bar(x, process_times, 0.6, bottom=upload_times, label="Processing", color="#f59e0b")

            ax.set_xticks(x)
            ax.set_xticklabels(names, rotation=45, ha="right", fontsize=9)
            ax.set_ylabel("Time (ms)")
            ax.set_title("Ingestion Time per Document", fontsize=14, fontweight="bold")
            ax.legend()

            fig.tight_layout()
            fig.savefig(OUTPUT_DIR / "ingestion_throughput.png")
            plt.close()
            print("  ✓ ingestion_throughput.png")


def plot_ablation():
    """Generate plots from the ablation study results."""
    results_path = Path("results/ablation_results.json")
    if not results_path.exists():
        print("No ablation results found, skipping.")
        return

    with open(results_path) as f:
        data = json.load(f)

    summaries = data.get("summaries", [])
    if not summaries:
        return

    # ─── Chunking strategy comparison ───
    chunking_summaries = [s for s in summaries if s["label"].startswith("Chunking:")]
    if chunking_summaries:
        fig, axes = plt.subplots(1, 3, figsize=(18, 5))
        palette_chunking = {"fixed": "#ef4444", "recursive": "#3b82f6", "semantic": "#22c55e"}

        for idx, metric in enumerate(["avg_precision", "avg_recall", "avg_f1"]):
            for s in chunking_summaries:
                strategy = s["label"].replace("Chunking: ", "")
                ks = sorted(s["by_k"].keys(), key=int)
                vals = [s["by_k"][k][metric] for k in ks]
                color = palette_chunking.get(strategy, "#888")
                axes[idx].plot([int(k) for k in ks], vals, "o-", linewidth=2, label=strategy.capitalize(), color=color)

            metric_name = metric.replace("avg_", "").upper() if "f1" in metric else metric.replace("avg_", "").capitalize()
            axes[idx].set_title(f"{metric_name} @ K", fontsize=13, fontweight="bold")
            axes[idx].set_xlabel("K")
            axes[idx].set_ylabel(metric_name)
            axes[idx].set_ylim(0, 1.05)
            axes[idx].legend()

        fig.suptitle("Chunking Strategy Comparison", fontsize=15, fontweight="bold")
        fig.tight_layout()
        fig.savefig(OUTPUT_DIR / "ablation_chunking.png")
        plt.close()
        print("  ✓ ablation_chunking.png")

    # ─── Cache impact ───
    cache_summaries = [s for s in summaries if s["label"].startswith("Cache:")]
    if len(cache_summaries) >= 2:
        fig, ax = plt.subplots(figsize=(8, 5))
        colors = {"OFF (cold)": "#ef4444", "ON (warm)": "#22c55e"}
        x = np.arange(2)
        width = 0.35

        for i, s in enumerate(cache_summaries):
            label = s["label"].replace("Cache: ", "")
            mean_lat = s["overall_latency"]["mean_ms"]
            ax.bar(i, mean_lat, width=0.5, color=colors.get(label, "#888"), label=s["label"])
            ax.text(i, mean_lat + 2, f"{mean_lat:.0f}ms", ha="center", fontsize=12, fontweight="bold")

        ax.set_xticks(range(len(cache_summaries)))
        ax.set_xticklabels([s["label"] for s in cache_summaries])
        ax.set_ylabel("Avg Latency (ms)")
        ax.set_title("Cache Impact on Latency", fontsize=14, fontweight="bold")
        fig.tight_layout()
        fig.savefig(OUTPUT_DIR / "ablation_cache.png")
        plt.close()
        print("  ✓ ablation_cache.png")

    # ─── Domain analysis ───
    domain_summaries = [s for s in summaries if s["label"].startswith("Domain:")]
    if domain_summaries:
        fig, ax = plt.subplots(figsize=(10, 6))
        domains = [s["label"].replace("Domain: ", "") for s in domain_summaries]
        # F1 at K=5 for each domain
        f1_values = []
        for s in domain_summaries:
            k5 = s["by_k"].get(5, s["by_k"].get("5", {}))
            f1_values.append(k5.get("avg_f1", 0))

        palette_domain = ["#3b82f6", "#f59e0b", "#22c55e", "#ef4444", "#8b5cf6"]
        bars = ax.bar(domains, f1_values, color=palette_domain[:len(domains)], width=0.5)
        ax.set_ylabel("F1 @ K=5")
        ax.set_title("Accuracy by Document Domain", fontsize=14, fontweight="bold")
        ax.set_ylim(0, 1.1)

        for bar, val in zip(bars, f1_values):
            ax.text(bar.get_x() + bar.get_width() / 2, val + 0.02, f"{val:.2f}", ha="center", fontsize=11, fontweight="bold")

        fig.tight_layout()
        fig.savefig(OUTPUT_DIR / "ablation_domains.png")
        plt.close()
        print("  ✓ ablation_domains.png")


def main():
    setup_style()
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    print("═══ Generating Benchmark Plots ═══\n")

    print("Standard benchmark:")
    plot_standard_benchmark()

    print("\nLatency breakdown:")
    plot_latency_breakdown()

    print("\nAblation study:")
    plot_ablation()

    print(f"\nAll plots saved to {OUTPUT_DIR}/")


if __name__ == "__main__":
    main()
