def calculate_metrics(retrieved_ids: list[str], relevant_ids: list[str], k: int) -> dict[str, float]:
    """
    Calculate Precision@K, Recall@K, and F1@K.
    
    Args:
        retrieved_ids: List of document IDs retrieved, ordered by score.
        relevant_ids: List of ground truth relevant document IDs.
        k: The cutoff rank.
        
    Returns:
        Dictionary with precision, recall, f1 keys.
    """
    # Slice to top K
    top_k_retrieved = retrieved_ids[:k]
    
    # Calculate intersection
    relevant_set = set(relevant_ids)
    retrieved_set = set(top_k_retrieved)
    
    intersection = len(retrieved_set.intersection(relevant_set))
    
    # Precision@K
    # If k=0, avoid division by zero (though k should be >= 1)
    precision = intersection / k if k > 0 else 0.0
    
    # Recall@K
    total_relevant = len(relevant_set)
    recall = intersection / total_relevant if total_relevant > 0 else 0.0
    
    # F1@K
    if precision + recall > 0:
        f1 = 2 * (precision * recall) / (precision + recall)
    else:
        f1 = 0.0
        
    return {
        "precision": precision,
        "recall": recall,
        "f1": f1
    }

