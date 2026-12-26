"""Build a word frequency list from a folder of Japanese .txt files.

Usage: wordlist.py <text_folder> <out.csv> [--mode A|B|C]
"""

import argparse
import csv
from collections import Counter
from pathlib import Path

from sudachipy import Dictionary, SplitMode

SKIP_POS = {"助詞", "助動詞", "補助記号", "空白", "記号", "接尾辞", "接頭辞"}
MODES = {"A": SplitMode.A, "B": SplitMode.B, "C": SplitMode.C}


def to_hiragana(text: str) -> str:
    return "".join(chr(ord(c) - 0x60) if "ァ" <= c <= "ヶ" else c for c in text)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("text_folder", type=Path)
    parser.add_argument("out_csv", type=Path)
    parser.add_argument("--mode", choices=MODES, default="C")
    args = parser.parse_args()

    tokenizer = Dictionary().tokenizer(mode=MODES[args.mode])
    counts: Counter[tuple[str, str]] = Counter()
    names: set[tuple[str, str]] = set()

    for path in sorted(args.text_folder.glob("*.txt")):
        for line in path.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            for m in tokenizer.tokenize(line):
                pos = m.part_of_speech()
                if pos[0] in SKIP_POS or pos[1] == "数詞":
                    continue
                key = (m.dictionary_form(), pos[0])
                counts[key] += 1
                if pos[1] == "固有名詞":
                    names.add(key)

    total = sum(counts.values())
    running = 0
    marks = {80: None, 90: None, 95: None}
    with args.out_csv.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["rank", "word", "reading_guess", "pos", "name", "count", "coverage_pct"])
        for rank, ((word, pos), count) in enumerate(counts.most_common(), 1):
            running += count
            coverage = 100 * running / total
            for mark in marks:
                if marks[mark] is None and coverage >= mark:
                    marks[mark] = rank
            # a guess: Sudachi reads 私 as わたくし and 言う as ゆう, so check against a dictionary
            reading = to_hiragana("".join(t.reading_form() for t in tokenizer.tokenize(word)))
            writer.writerow([rank, word, reading, pos, "yes" if (word, pos) in names else "", count, f"{coverage:.1f}"])

    print(f"{len(counts)} different words, {total} uses")
    for mark, rank in marks.items():
        print(f"{mark}% of uses covered by the top {rank} words")


if __name__ == "__main__":
    main()
