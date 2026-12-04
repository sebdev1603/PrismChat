#!/usr/bin/env python3
"""
PrismBot Reasoning Dataset Downloader, Distiller & Fine-Tuning Script
=====================================================================
1. List curated online Hugging Face reasoning datasets:
     python train_prismbot.py --mode list

2. Build a lightweight browser-ready Dataset Pack (no GPU needed):
     python train_prismbot.py --mode distill-pack --dataset bespoke-stratos --max-samples 300

3. Fine-tune an open-weights reasoning model with QLoRA/LoRA:
     python train_prismbot.py --mode train --dataset bespoke-stratos --base-model deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B
"""

import argparse
import json
import re
import sys

DATASET_CATALOG = {
    "bespoke-stratos": {
        "repo": "bespokelabs/Bespoke-Stratos-17k",
        "config": None,
        "split": "train",
        "size": "17K traces",
        "focus": "High-density DeepSeek-R1 distilled <think> traces (math, code, logic)",
    },
    "openthoughts": {
        "repo": "open-thoughts/OpenThoughts-114k",
        "config": "default",
        "split": "train",
        "size": "114K traces",
        "focus": "Rigorous synthetic reasoning across math, code, science, and puzzles",
    },
    "openr1-math": {
        "repo": "open-r1/OpenR1-Math-220k",
        "config": "default",
        "split": "train",
        "size": "220K traces",
        "focus": "Verified mathematical Chain-of-Thought reasoning traces",
    },
    "gsm8k": {
        "repo": "openai/gsm8k",
        "config": "main",
        "split": "train",
        "size": "7.5K problems",
        "focus": "Multi-step grade-school math word problems with step-by-step solutions",
    },
    "openhermes": {
        "repo": "teknium/OpenHermes-2.5",
        "config": None,
        "split": "train",
        "size": "1M examples",
        "focus": "General instruction following, coding, and analytical Q&A",
    },
    "glaive-tools": {
        "repo": "glaiveai/glaive-function-calling-v2",
        "config": None,
        "split": "train",
        "size": "113K examples",
        "focus": "Tool calling and multi-step agentic reasoning",
    },
}


def print_catalog():
    print("\nCurated Online Reasoning Datasets for PrismBot:\n")
    for key, meta in DATASET_CATALOG.items():
        print(f"  {key:<18} | {meta['repo']:<38} | {meta['size']:<14} | {meta['focus']}")
    print("\nUsage:")
    print("  python train_prismbot.py --mode distill-pack --dataset bespoke-stratos --max-samples 300")
    print("  python train_prismbot.py --mode train --dataset bespoke-stratos --epochs 1\n")


def extract_q_thought_a(row):
    """Normalize diverse Hugging Face dataset schemas into (q, thought, a)."""
    q = ""
    raw_out = ""

    if isinstance(row.get("conversations"), list) and row["conversations"]:
        for turn in row["conversations"]:
            role = (turn.get("from") or turn.get("role") or "").lower()
            val = (turn.get("value") or turn.get("content") or "").strip()
            if role in ("human", "user") and not q:
                q = val
            elif role in ("gpt", "assistant") and not raw_out:
                raw_out = val
    elif isinstance(row.get("messages"), list) and row["messages"]:
        for turn in row["messages"]:
            role = (turn.get("role") or "").lower()
            val = (turn.get("content") or "").strip()
            if role == "user" and not q:
                q = val
            elif role == "assistant" and not raw_out:
                raw_out = val
    else:
        q = str(row.get("question") or row.get("problem") or row.get("prompt") or row.get("instruction") or "").strip()
        raw_out = str(row.get("solution") or row.get("answer") or row.get("response") or row.get("output") or "").strip()

    if not q or not raw_out:
        return None

    thought = ""
    answer = raw_out
    think_m = re.search(r"<think>([\s\S]*?)</think>", raw_out, flags=re.I)
    if think_m:
        thought = think_m.group(1).strip()
        answer = re.sub(r"<think>[\s\S]*?</think>", "", raw_out, flags=re.I).strip()
    elif "####" in raw_out:
        parts = raw_out.split("####", 1)
        thought = parts[0].strip()
        answer = f"Final Answer: {parts[1].strip()}"

    return {
        "q": q[:600],
        "thought": thought[:1200],
        "a": answer[:1800],
    }


def run_distill_pack(dataset_key, max_samples, output_path, merge=False):
    try:
        from datasets import load_dataset
    except ImportError:
        print("Missing 'datasets' package. Install with: pip install -r requirements-train.txt", file=sys.stderr)
        sys.exit(1)

    keys = list(DATASET_CATALOG.keys()) if dataset_key == "all" else [dataset_key]
    per_ds = max(10, max_samples // len(keys))
    pack = []
    seen_q = set()

    if merge:
        try:
            with open(output_path, "r", encoding="utf-8") as existing_f:
                existing = json.load(existing_f)
                if isinstance(existing, list):
                    for item in existing:
                        if isinstance(item, dict) and item.get("q"):
                            pack.append(item)
                            seen_q.add(item["q"].strip().lower())
        except Exception:
            pass

    for k in keys:
        spec = DATASET_CATALOG[k]
        print(f"Streaming {spec['repo']} ({spec['split']})...")
        ds = load_dataset(spec["repo"], spec["config"], split=spec["split"], streaming=True)
        added = 0
        for row in ds:
            item = extract_q_thought_a(row)
            if not item:
                continue
            q_norm = item["q"].strip().lower()
            if q_norm in seen_q:
                continue
            seen_q.add(q_norm)
            item["tags"] = [k]
            pack.append(item)
            added += 1
            if added >= per_ds:
                break

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(pack, f, ensure_ascii=False, indent=2)

    print(f"Saved {len(pack)} reasoning exemplars to {output_path}")
    print("Place prismbot-dataset-pack.json in the PrismChat root folder and PrismBot will load it automatically in the browser.")


def run_train(dataset_key, base_model, output_dir, epochs, max_samples, lr):
    try:
        import torch
        from datasets import load_dataset
        from peft import LoraConfig
        from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig, TrainingArguments
        from trl import SFTTrainer
    except ImportError as exc:
        print(f"Missing training dependency ({exc}). Install with: pip install -r requirements-train.txt", file=sys.stderr)
        sys.exit(1)

    spec = DATASET_CATALOG[dataset_key]
    print(f"Loading dataset {spec['repo']} (up to {max_samples} samples)...")
    ds = load_dataset(spec["repo"], spec["config"], split=spec["split"], streaming=True)

    records = []
    for row in ds:
        item = extract_q_thought_a(row)
        if not item:
            continue
        formatted = f"<|user|>\n{item['q']}\n<|assistant|>\n"
        if item["thought"]:
            formatted += f"<think>\n{item['thought']}\n</think>\n"
        formatted += item["a"]
        records.append({"text": formatted})
        if len(records) >= max_samples:
            break

    from datasets import Dataset
    train_ds = Dataset.from_list(records)

    print(f"Loading base model {base_model}...")
    use_4bit = torch.cuda.is_available()
    bnb_cfg = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_compute_dtype=torch.float16) if use_4bit else None

    tokenizer = AutoTokenizer.from_pretrained(base_model)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    model = AutoModelForCausalLM.from_pretrained(
        base_model,
        quantization_config=bnb_cfg,
        device_map="auto" if torch.cuda.is_available() else None,
    )

    lora_cfg = LoraConfig(
        r=16,
        lora_alpha=32,
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
    )

    args = TrainingArguments(
        output_dir=output_dir,
        num_train_epochs=epochs,
        per_device_train_batch_size=2,
        gradient_accumulation_steps=4,
        learning_rate=lr,
        logging_steps=10,
        save_strategy="epoch",
        fp16=torch.cuda.is_available(),
    )

    trainer = SFTTrainer(
        model=model,
        train_dataset=train_ds,
        dataset_text_field="text",
        peft_config=lora_cfg,
        args=args,
        max_seq_length=1024,
    )
    trainer.train()
    trainer.save_model(output_dir)
    tokenizer.save_pretrained(output_dir)

    print(f"\nTraining complete! Saved LoRA adapter & tokenizer to {output_dir}")
    print("Next steps:")
    print("  - Serve locally with vLLM/Ollama and point PRISMBOT_BASE_URL in config.json, OR")
    print("  - Compile to MLC format (q4f16_1-MLC) for direct in-browser WebGPU execution.")


def main():
    parser = argparse.ArgumentParser(description="PrismBot Reasoning Dataset & Fine-Tuning Tool")
    parser.add_argument("--mode", choices=["list", "distill-pack", "train"], default="list")
    parser.add_argument("--dataset", choices=list(DATASET_CATALOG.keys()) + ["all"], default="bespoke-stratos")
    parser.add_argument("--merge", action="store_true", help="Merge new exemplars into existing output pack")
    parser.add_argument("--base-model", default="deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B")
    parser.add_argument("--output", default="prismbot-dataset-pack.json")
    parser.add_argument("--output-dir", default="./prismbot-lora")
    parser.add_argument("--max-samples", type=int, default=300)
    parser.add_argument("--epochs", type=int, default=1)
    parser.add_argument("--lr", type=float, default=2e-4)
    args = parser.parse_args()

    if args.mode == "list":
        print_catalog()
    elif args.mode == "distill-pack":
        run_distill_pack(args.dataset, args.max_samples, args.output, merge=args.merge)
    elif args.mode == "train":
        if args.dataset == "all":
            print("Please pick a single --dataset key for --mode train.", file=sys.stderr)
            sys.exit(1)
        run_train(args.dataset, args.base_model, args.output_dir, args.epochs, args.max_samples, args.lr)


if __name__ == "__main__":
    main()
