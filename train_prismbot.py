#!/usr/bin/env python3
"""
PrismBot Reasoning Dataset Downloader, Distiller & Fine-Tuning Script
=====================================================================
1. List curated online Hugging Face reasoning datasets:
     python train_prismbot.py --mode list

2. Run offline preprocessing, provenance, dedup & template smoke checks:
     python train_prismbot.py --mode smoke-preprocess

3. Print versioned LoRA merge + MLC WebGPU / ONNX q4 export commands:
     python train_prismbot.py --mode export-plan

4. Build a lightweight browser-ready Dataset Pack (no GPU needed):
     python train_prismbot.py --mode distill-pack --dataset bespoke-stratos --max-samples 300

5. Fine-tune an open-weights reasoning model with QLoRA/LoRA:
     python train_prismbot.py --mode train --dataset bespoke-stratos --base-model deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B
"""

import argparse
from datetime import datetime, timezone
import hashlib
import json
import os
import random
import re
import sys

ALLOWED_LICENSES = frozenset({"Apache-2.0", "MIT", "BSD-3-Clause", "CC-BY-4.0"})

DATASET_CATALOG = {
    "bespoke-stratos": {
        "repo": "bespokelabs/Bespoke-Stratos-17k",
        "config": None,
        "split": "train",
        "size": "17K traces",
        "license": "Apache-2.0",
        "source_url": "https://huggingface.co/datasets/bespokelabs/Bespoke-Stratos-17k",
        "focus": "High-density DeepSeek-R1 distilled <think> traces (math, code, logic)",
    },
    "openthoughts": {
        "repo": "open-thoughts/OpenThoughts-114k",
        "config": "default",
        "split": "train",
        "size": "114K traces",
        "license": "Apache-2.0",
        "source_url": "https://huggingface.co/datasets/open-thoughts/OpenThoughts-114k",
        "focus": "Rigorous synthetic reasoning across math, code, science, and puzzles",
    },
    "openr1-math": {
        "repo": "open-r1/OpenR1-Math-220k",
        "config": "default",
        "split": "train",
        "size": "220K traces",
        "license": "Apache-2.0",
        "source_url": "https://huggingface.co/datasets/open-r1/OpenR1-Math-220k",
        "focus": "Verified mathematical Chain-of-Thought reasoning traces",
    },
    "gsm8k": {
        "repo": "openai/gsm8k",
        "config": "main",
        "split": "train",
        "size": "7.5K problems",
        "license": "MIT",
        "source_url": "https://huggingface.co/datasets/openai/gsm8k",
        "focus": "Multi-step grade-school math word problems with step-by-step solutions",
    },
    "openhermes": {
        "repo": "teknium/OpenHermes-2.5",
        "config": None,
        "split": "train",
        "size": "1M examples",
        "license": "Apache-2.0",
        "source_url": "https://huggingface.co/datasets/teknium/OpenHermes-2.5",
        "focus": "General instruction following, coding, and analytical Q&A",
    },
    "glaive-tools": {
        "repo": "glaiveai/glaive-function-calling-v2",
        "config": None,
        "split": "train",
        "size": "113K examples",
        "license": "Apache-2.0",
        "source_url": "https://huggingface.co/datasets/glaiveai/glaive-function-calling-v2",
        "focus": "Tool calling and multi-step agentic reasoning",
    },
}

ROLE_MAP = {
    "system": "system",
    "human": "user",
    "user": "user",
    "gpt": "assistant",
    "assistant": "assistant",
    "model": "assistant",
}


def validate_dataset_provenance(spec):
    """Enforce explicit dataset provenance and allowed permissive licenses."""
    if not isinstance(spec, dict):
        raise ValueError("Dataset spec must be a dictionary.")
    repo = str(spec.get("repo") or "").strip()
    source_url = str(spec.get("source_url") or "").strip()
    license_id = str(spec.get("license") or "").strip()
    if not repo or not source_url:
        raise ValueError(f"Dataset entry missing required provenance fields (repo={repo!r}, source_url={source_url!r}).")
    if not license_id:
        raise ValueError(f"Dataset '{repo}' is missing an explicit license.")
    if license_id not in ALLOWED_LICENSES:
        raise ValueError(
            f"Dataset '{repo}' license '{license_id}' is not in ALLOWED_LICENSES {sorted(ALLOWED_LICENSES)}."
        )
    return {
        "repo": repo,
        "config": spec.get("config"),
        "split": spec.get("split", "train"),
        "license": license_id,
        "source_url": source_url,
    }


def print_catalog():
    print("\nCurated Online Reasoning Datasets for PrismBot:\n")
    for key, meta in DATASET_CATALOG.items():
        print(
            f"  {key:<18} | {meta['repo']:<38} | {meta['license']:<10} | {meta['size']:<14} | {meta['focus']}"
        )
    print("\nUsage:")
    print("  python train_prismbot.py --mode smoke-preprocess")
    print("  python train_prismbot.py --mode export-plan --base-model deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B")
    print("  python train_prismbot.py --mode distill-pack --dataset bespoke-stratos --max-samples 300")
    print("  python train_prismbot.py --mode train --dataset bespoke-stratos --epochs 1\n")


def extract_conversation(row, source_name=""):
    """Normalize diverse dataset schemas into full untruncated multi-turn messages."""
    if not isinstance(row, dict):
        return None

    messages = []
    raw_turns = None
    if isinstance(row.get("conversations"), list) and row["conversations"]:
        raw_turns = row["conversations"]
    elif isinstance(row.get("messages"), list) and row["messages"]:
        raw_turns = row["messages"]

    if raw_turns is not None:
        for turn in raw_turns:
            if not isinstance(turn, dict):
                continue
            raw_role = str(turn.get("from") or turn.get("role") or "").strip().lower()
            role = ROLE_MAP.get(raw_role)
            content = str(turn.get("value") if turn.get("value") is not None else (turn.get("content") or "")).strip()
            if role and content:
                messages.append({"role": role, "content": content})
    else:
        sys_prompt = str(row.get("system") or "").strip()
        q = str(row.get("question") or row.get("problem") or row.get("prompt") or row.get("instruction") or "").strip()
        raw_out = str(row.get("solution") or row.get("answer") or row.get("response") or row.get("output") or "").strip()
        if sys_prompt:
            messages.append({"role": "system", "content": sys_prompt})
        if q:
            messages.append({"role": "user", "content": q})
        if raw_out:
            messages.append({"role": "assistant", "content": raw_out})

    has_user = any(m["role"] == "user" for m in messages)
    has_assistant = any(m["role"] == "assistant" for m in messages)
    if not has_user or not has_assistant:
        return None

    return {
        "messages": messages,
        "source": str(row.get("source") or source_name or "").strip(),
    }


def extract_q_thought_a(row):
    """Extract concise first-turn (q, thought, a) for lightweight browser exemplar packs."""
    conv = extract_conversation(row)
    if not conv:
        return None

    q = ""
    raw_out = ""
    for msg in conv["messages"]:
        if msg["role"] == "user" and not q:
            q = msg["content"]
        elif msg["role"] == "assistant" and q and not raw_out:
            raw_out = msg["content"]
            break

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


def canonical_hash(messages):
    """Compute a deterministic SHA-256 fingerprint over whitespace-normalized turns."""
    normalized = [
        {
            "role": str(m.get("role") or "").strip().lower(),
            "content": re.sub(r"\s+", " ", str(m.get("content") or "")).strip(),
        }
        for m in (messages or [])
    ]
    payload = json.dumps(normalized, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def deduplicate_conversations(items):
    """Deduplicate conversations before splitting so duplicates cannot leak across train/eval."""
    seen = set()
    deduped = []
    for item in items:
        messages = item.get("messages") if isinstance(item, dict) else None
        if not messages:
            continue
        digest = canonical_hash(messages)
        if digest in seen:
            continue
        seen.add(digest)
        enriched = dict(item)
        enriched["content_hash"] = digest
        deduped.append(enriched)
    return deduped


def split_train_eval(items, eval_ratio=0.1, seed=42):
    """Deduplicate first, then deterministically split into disjoint train and eval sets."""
    deduped = deduplicate_conversations(items)
    shuffled = list(deduped)
    random.Random(seed).shuffle(shuffled)

    if len(shuffled) >= 2 and eval_ratio > 0:
        eval_count = max(1, min(len(shuffled) - 1, int(round(len(shuffled) * eval_ratio))))
    else:
        eval_count = 0

    eval_items = shuffled[:eval_count]
    train_items = shuffled[eval_count:]

    train_hashes = {item["content_hash"] for item in train_items}
    eval_hashes = {item["content_hash"] for item in eval_items}
    assert train_hashes.isdisjoint(eval_hashes), "Train/eval leakage detected after deduplication."
    return train_items, eval_items


def format_conversation_for_sft(messages, tokenizer):
    """Render chat messages using the target tokenizer's native chat template (fail closed if absent)."""
    if tokenizer is None or not getattr(tokenizer, "chat_template", None) or not hasattr(tokenizer, "apply_chat_template"):
        raise ValueError("Target tokenizer must define 'chat_template' and 'apply_chat_template'; hardcoded delimiters are disallowed.")
    return tokenizer.apply_chat_template(messages, tokenize=False, add_generation_prompt=False)


def run_distill_pack(dataset_key, max_samples, output_path):
    spec = DATASET_CATALOG[dataset_key]
    provenance = validate_dataset_provenance(spec)

    try:
        from datasets import load_dataset
    except ImportError:
        print("Missing 'datasets' package. Install with: pip install -r requirements-train.txt", file=sys.stderr)
        sys.exit(1)

    print(f"Streaming {provenance['repo']} ({provenance['split']}, license={provenance['license']})...")
    ds = load_dataset(provenance["repo"], provenance["config"], split=provenance["split"], streaming=True)

    pack = []
    seen_hashes = set()
    for row in ds:
        item = extract_q_thought_a(row)
        if not item:
            continue
        digest = canonical_hash([
            {"role": "user", "content": item["q"]},
            {"role": "assistant", "content": item["a"]},
        ])
        if digest in seen_hashes:
            continue
        seen_hashes.add(digest)
        item["tags"] = [dataset_key]
        item["source"] = provenance["repo"]
        item["license"] = provenance["license"]
        pack.append(item)
        if len(pack) >= max_samples:
            break

    with open(output_path, "w", encoding="utf-8") as f:
        json.dump(pack, f, ensure_ascii=False, indent=2)

    print(f"Saved {len(pack)} deduplicated reasoning exemplars to {output_path}")
    print("Place prismbot-dataset-pack.json in the PrismChat root folder and PrismBot will load it automatically in the browser.")


def run_train(dataset_key, base_model, output_dir, epochs, max_samples, lr, eval_ratio=0.1, seed=42):
    spec = DATASET_CATALOG[dataset_key]
    provenance = validate_dataset_provenance(spec)

    try:
        import torch
        from datasets import Dataset, load_dataset
        from peft import LoraConfig
        from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig, TrainingArguments
        from trl import SFTTrainer
    except ImportError as exc:
        print(f"Missing training dependency ({exc}). Install with: pip install -r requirements-train.txt", file=sys.stderr)
        sys.exit(1)

    print(f"Loading dataset {provenance['repo']} ({provenance['license']}, up to {max_samples} samples)...")
    ds = load_dataset(provenance["repo"], provenance["config"], split=provenance["split"], streaming=True)

    raw_items = []
    for row in ds:
        item = extract_conversation(row, source_name=provenance["repo"])
        if not item:
            continue
        raw_items.append(item)
        if len(raw_items) >= max_samples:
            break

    train_items, eval_items = split_train_eval(raw_items, eval_ratio=eval_ratio, seed=seed)
    if not train_items:
        raise ValueError("No valid training examples remained after conversation extraction and deduplication.")

    print(f"Loading base model {base_model}...")
    tokenizer = AutoTokenizer.from_pretrained(base_model)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    train_records = [{"text": format_conversation_for_sft(item["messages"], tokenizer)} for item in train_items]
    eval_records = [{"text": format_conversation_for_sft(item["messages"], tokenizer)} for item in eval_items]
    train_ds = Dataset.from_list(train_records)
    eval_ds = Dataset.from_list(eval_records) if eval_records else None

    use_4bit = torch.cuda.is_available()
    bnb_cfg = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_compute_dtype=torch.float16) if use_4bit else None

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
        eval_strategy="epoch" if eval_ds is not None else "no",
        fp16=torch.cuda.is_available(),
    )

    trainer = SFTTrainer(
        model=model,
        train_dataset=train_ds,
        eval_dataset=eval_ds,
        dataset_text_field="text",
        peft_config=lora_cfg,
        args=args,
        max_seq_length=2048,
    )
    trainer.train()
    trainer.save_model(output_dir)
    tokenizer.save_pretrained(output_dir)

    os.makedirs(output_dir, exist_ok=True)
    provenance_manifest = {
        "base_model": base_model,
        "dataset_key": dataset_key,
        "provenance": provenance,
        "counts": {
            "raw_extracted": len(raw_items),
            "train": len(train_items),
            "eval": len(eval_items),
            "train_eval_overlap": 0,
        },
        "eval_ratio": eval_ratio,
        "seed": seed,
        "exported_at": datetime.now(timezone.utc).isoformat(),
    }
    manifest_path = os.path.join(output_dir, "training_provenance.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(provenance_manifest, f, ensure_ascii=False, indent=2)

    print(f"\nTraining complete! Saved LoRA adapter, tokenizer, and provenance manifest to {output_dir}")
    print("Run `python train_prismbot.py --mode export-plan` for MLC WebGPU and ONNX export steps.")


def print_export_plan(base_model, output_dir, mlc_out_dir="./dist/prismbot-mlc-q4f16_1", onnx_out_dir="./dist/prismbot-onnx-q4"):
    merged_dir = f"{output_dir.rstrip('/\\')}-merged"
    steps = {
        "prerequisites": [
            "pip install -r requirements-train.txt",
            "pip install mlc-llm-nightly-cpu optimum[onnxruntime] onnxruntime",
        ],
        "1_merge_lora_adapter": (
            f"python -c \"import torch; from transformers import AutoModelForCausalLM, AutoTokenizer; "
            f"from peft import PeftModel; "
            f"tok = AutoTokenizer.from_pretrained('{output_dir}'); "
            f"base = AutoModelForCausalLM.from_pretrained('{base_model}', torch_dtype=torch.float16, device_map='cpu'); "
            f"merged = PeftModel.from_pretrained(base, '{output_dir}').merge_and_unload(); "
            f"merged.save_pretrained('{merged_dir}'); tok.save_pretrained('{merged_dir}')\""
        ),
        "2_export_mlc_webgpu_q4f16_1": [
            f"mlc_llm convert_weight {merged_dir} --quantization q4f16_1 -o {mlc_out_dir}",
            f"mlc_llm gen_config {merged_dir} --quantization q4f16_1 --conv-template qwen2 --context-window-size 4096 -o {mlc_out_dir}",
            f"mlc_llm compile {mlc_out_dir}/mlc-chat-config.json --device webgpu -o {mlc_out_dir}/model-webgpu.wasm",
        ],
        "3_export_onnx_q4": [
            f"optimum-cli export onnx --model {merged_dir} --task text-generation-with-past {onnx_out_dir}",
            f"python -m onnxruntime.quantization.matmul_4bits_quantizer --input_model {onnx_out_dir}/model.onnx --output_model {onnx_out_dir}/model_q4.onnx --block_size 32",
        ],
    }
    print(json.dumps(steps, indent=2))


def run_smoke_preprocess():
    """Offline reproducible self-test for dataset provenance, multi-turn extraction, dedup, split, and chat formatting."""
    # 1. License & provenance checks
    validated = {k: validate_dataset_provenance(v)["license"] for k, v in DATASET_CATALOG.items()}
    for bad_spec in (
        {"repo": "x/unlicensed", "source_url": "https://example.com"},
        {"repo": "x/gpl", "source_url": "https://example.com", "license": "GPL-3.0"},
        {"repo": "x/prop", "source_url": "https://example.com", "license": "Proprietary"},
    ):
        try:
            validate_dataset_provenance(bad_spec)
            raise AssertionError(f"Expected validate_dataset_provenance to reject {bad_spec}")
        except ValueError:
            pass

    # 2. Multi-turn preservation without lossy character slicing
    long_body = "Step " + ("reasoning-token " * 260)
    assert len(long_body) > 3000
    multi_turn_row = {
        "conversations": [
            {"from": "system", "value": "Be concise and accurate."},
            {"from": "human", "value": "First turn question?"},
            {"from": "gpt", "value": f"<think>{long_body}</think>\nFirst turn answer."},
            {"from": "human", "value": "Second turn follow-up?"},
            {"from": "gpt", "value": "Second turn answer."},
        ]
    }
    extracted = extract_conversation(multi_turn_row, source_name="smoke-fixture")
    assert extracted is not None and len(extracted["messages"]) == 5
    assert [m["role"] for m in extracted["messages"]] == ["system", "user", "assistant", "user", "assistant"]
    assert long_body.strip() in extracted["messages"][2]["content"]

    # 3. Pre-split deduplication (including whitespace variants) & zero train/eval overlap
    duplicate_variant = {
        "messages": [
            {"role": "system", "content": "Be  concise and   accurate."},
            {"role": "user", "content": "First   turn question?"},
            {"role": "assistant", "content": f"<think>{long_body}</think> First turn answer."},
            {"role": "user", "content": "Second turn follow-up?"},
            {"role": "assistant", "content": "Second turn answer."},
        ]
    }
    synthetic_rows = [multi_turn_row, duplicate_variant] + [
        {"question": f"Problem {i}", "solution": f"Work for {i} #### {i * 2}"}
        for i in range(18)
    ]
    raw_items = [extract_conversation(r, source_name="smoke") for r in synthetic_rows]
    raw_items = [x for x in raw_items if x is not None]
    assert len(raw_items) == 20
    train_items, eval_items = split_train_eval(raw_items, eval_ratio=0.1, seed=42)
    assert len(train_items) + len(eval_items) == 19  # 1 duplicate collapsed before split
    train_hashes = {x["content_hash"] for x in train_items}
    eval_hashes = {x["content_hash"] for x in eval_items}
    assert len(train_hashes & eval_hashes) == 0

    # 4. Template-aware SFT formatting & fail-closed missing chat_template
    class MockTokenizer:
        chat_template = "{% for m in messages %}<|{{ m['role'] }}|>{{ m['content'] }}{% endfor %}"

        def apply_chat_template(self, messages, tokenize=False, add_generation_prompt=False):
            assert tokenize is False and add_generation_prompt is False
            return "\n".join(f"<|{m['role']}|>{m['content']}<|end|>" for m in messages)

    class BrokenTokenizer:
        chat_template = None

    rendered = format_conversation_for_sft(train_items[0]["messages"], MockTokenizer())
    assert "<|user|>" in rendered and "<|assistant|>" in rendered
    try:
        format_conversation_for_sft(train_items[0]["messages"], BrokenTokenizer())
        raise AssertionError("Expected format_conversation_for_sft to fail when chat_template is missing")
    except ValueError:
        pass

    summary = {
        "status": "PASS",
        "catalog_licenses_verified": validated,
        "multi_turn_count": len(extracted["messages"]),
        "max_preserved_chars": max(len(m["content"]) for m in extracted["messages"]),
        "raw_items": len(raw_items),
        "deduped_total": len(train_items) + len(eval_items),
        "train_count": len(train_items),
        "eval_count": len(eval_items),
        "train_eval_overlap": 0,
    }
    print(json.dumps(summary, indent=2))


def main():
    parser = argparse.ArgumentParser(description="PrismBot Reasoning Dataset & Fine-Tuning Tool")
    parser.add_argument(
        "--mode",
        choices=["list", "smoke-preprocess", "export-plan", "distill-pack", "train"],
        default="list",
    )
    parser.add_argument("--dataset", choices=list(DATASET_CATALOG.keys()), default="bespoke-stratos")
    parser.add_argument("--base-model", default="deepseek-ai/DeepSeek-R1-Distill-Qwen-1.5B")
    parser.add_argument("--output", default="prismbot-dataset-pack.json")
    parser.add_argument("--output-dir", default="./prismbot-lora")
    parser.add_argument("--max-samples", type=int, default=300)
    parser.add_argument("--epochs", type=int, default=1)
    parser.add_argument("--lr", type=float, default=2e-4)
    parser.add_argument("--eval-ratio", type=float, default=0.1)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    if args.mode == "list":
        print_catalog()
    elif args.mode == "smoke-preprocess":
        run_smoke_preprocess()
    elif args.mode == "export-plan":
        print_export_plan(args.base_model, args.output_dir)
    elif args.mode == "distill-pack":
        run_distill_pack(args.dataset, args.max_samples, args.output, merge=args.merge)
    elif args.mode == "train":
        run_train(
            args.dataset,
            args.base_model,
            args.output_dir,
            args.epochs,
            args.max_samples,
            args.lr,
            eval_ratio=args.eval_ratio,
            seed=args.seed,
        )


if __name__ == "__main__":
    main()
