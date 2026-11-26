#!/usr/bin/env python3
"""Extract Blackbox catalog tables from a phpMyAdmin SQL dump into JSON."""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

TABLES = {
    "bx_s_catalogo": "catalogo",
    "bx_s_catalogo_archivos": "archivos",
    "bx_s_catalogo_categorias": "categorias",
    "bx_s_catalogo_tipos": "tipos",
}

INSERT_RE = re.compile(
    r"INSERT INTO `(?P<table>bx_s_catalogo(?:_archivos|_categorias|_tipos)?)`\s*"
    r"\((?P<cols>[^)]+)\)\s*VALUES\s*",
    re.IGNORECASE,
)


def parse_columns(cols_blob: str) -> list[str]:
    return [c.strip().strip("`") for c in cols_blob.split(",")]


def split_value_tuples(values_blob: str) -> list[str]:
    """Split `(...),(...);` into individual tuple strings (without outer parens)."""
    tuples: list[str] = []
    i = 0
    n = len(values_blob)
    while i < n:
        while i < n and values_blob[i] in " \t\r\n,":
            i += 1
        if i >= n or values_blob[i] == ";":
            break
        if values_blob[i] != "(":
            # unexpected — skip char
            i += 1
            continue
        i += 1  # skip '('
        start = i
        depth = 1
        in_str = False
        escape = False
        while i < n and depth > 0:
            ch = values_blob[i]
            if in_str:
                if escape:
                    escape = False
                elif ch == "\\":
                    escape = True
                elif ch == "'":
                    in_str = False
            else:
                if ch == "'":
                    in_str = True
                elif ch == "(":
                    depth += 1
                elif ch == ")":
                    depth -= 1
                    if depth == 0:
                        tuples.append(values_blob[start:i])
                        i += 1
                        break
            i += 1
    return tuples


def parse_mysql_value(token: str):
    token = token.strip()
    if token.upper() == "NULL":
        return None
    if token.startswith("'") and token.endswith("'"):
        inner = token[1:-1]
        # MySQL string unescape
        out = []
        escape = False
        for ch in inner:
            if escape:
                mapping = {
                    "0": "\0",
                    "n": "\n",
                    "r": "\r",
                    "t": "\t",
                    "Z": "\x1a",
                    "\\": "\\",
                    "'": "'",
                    '"': '"',
                }
                out.append(mapping.get(ch, ch))
                escape = False
            elif ch == "\\":
                escape = True
            else:
                out.append(ch)
        return "".join(out)
    # number
    if re.fullmatch(r"-?\d+", token):
        return int(token)
    if re.fullmatch(r"-?\d+\.\d+", token):
        return float(token)
    return token


def split_row_values(tuple_body: str) -> list:
    values = []
    i = 0
    n = len(tuple_body)
    while i < n:
        while i < n and tuple_body[i] in " \t\r\n":
            i += 1
        if i >= n:
            break
        if tuple_body[i] == "'":
            # string
            i += 1
            buf = ["'"]
            escape = False
            while i < n:
                ch = tuple_body[i]
                buf.append(ch)
                if escape:
                    escape = False
                elif ch == "\\":
                    escape = True
                elif ch == "'":
                    i += 1
                    break
                i += 1
            values.append(parse_mysql_value("".join(buf)))
        else:
            # null / number / bare
            j = i
            while j < n and tuple_body[j] != ",":
                j += 1
            values.append(parse_mysql_value(tuple_body[i:j]))
            i = j
        # skip comma
        while i < n and tuple_body[i] in " \t\r\n":
            i += 1
        if i < n and tuple_body[i] == ",":
            i += 1
    return values


def extract_tables(sql_path: Path) -> dict[str, list[dict]]:
    text = sql_path.read_text(encoding="utf-8", errors="replace")
    out = {key: [] for key in TABLES.values()}

    for match in INSERT_RE.finditer(text):
        table = match.group("table")
        if table not in TABLES:
            continue
        cols = parse_columns(match.group("cols"))
        # values run until the terminating ');' of the statement — find next ';'
        # that is not inside a string after VALUES
        start = match.end()
        i = start
        n = len(text)
        in_str = False
        escape = False
        while i < n:
            ch = text[i]
            if in_str:
                if escape:
                    escape = False
                elif ch == "\\":
                    escape = True
                elif ch == "'":
                    in_str = False
            else:
                if ch == "'":
                    in_str = True
                elif ch == ";":
                    break
            i += 1
        values_blob = text[start:i]
        for tup in split_value_tuples(values_blob):
            vals = split_row_values(tup)
            if len(vals) != len(cols):
                # skip malformed
                continue
            row = dict(zip(cols, vals))
            out[TABLES[table]].append(row)

    return out


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("sql_path", type=Path)
    parser.add_argument("-o", "--out", type=Path, required=True)
    args = parser.parse_args()

    data = extract_tables(args.sql_path)
    args.out.parent.mkdir(parents=True, exist_ok=True)
    args.out.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(
        json.dumps(
            {k: len(v) for k, v in data.items()},
            ensure_ascii=False,
        )
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
