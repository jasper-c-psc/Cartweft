"""Convert simple WooCommerce product rows to Cartweft CSV without changing currencies."""
import argparse
import csv
from decimal import Decimal, InvalidOperation

parser = argparse.ArgumentParser()
parser.add_argument("source")
parser.add_argument("output")
args = parser.parse_args()
rows = []
seen = set()
with open(args.source, encoding="utf-8-sig", newline="") as source:
    reader = csv.DictReader(source)
    required = {"SKU", "Name", "Regular price", "Stock", "Type"}
    if not required.issubset(reader.fieldnames or []):
        parser.error("Expected English WooCommerce columns " + ", ".join(sorted(required)))
    for line, item in enumerate(reader, 2):
        sku = (item["SKU"] or "").strip()
        name = (item["Name"] or "").strip()
        try:
            price = Decimal(item["Regular price"] or "")
            stock = int(item["Stock"] or "")
            if not (0 <= price <= 1000000 and price == price.quantize(Decimal(".01")) and 0 <= stock <= 1000000):
                raise ValueError
        except (InvalidOperation, ValueError):
            parser.error(f"Check regular price and stock on row {line}")
        if item["Type"] != "simple" or not sku or sku in seen or not name or len(sku)>60 or len(name)>100:
            parser.error(f"Expected simple product, unique SKU and name on row {line}")
        if item.get("Published","1") != "1":
            parser.error(f"Remove unpublished product on row {line}")
        seen.add(sku)
        image = (item.get("Images") or "").split(",")[0].strip()
        rows.append([sku,name,format(price,".2f"),stock,image if image.startswith("https://") else ""])
if not 1 <= len(rows) <= 1000:
    parser.error("Supply 1–1000 rows at a time")
with open(args.output, "x", encoding="utf-8", newline="") as output:
    writer = csv.writer(output)
    writer.writerow(["sku","name","price","stock","image"])
    writer.writerows(rows)
print(f"Converted {len(rows)} products. Review before importing.")
