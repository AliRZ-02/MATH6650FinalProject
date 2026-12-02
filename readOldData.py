
from pathlib import Path
import pandas as pd

# Get the folder containing this Python script
folder = Path(__file__).parent

# Define input and output paths
parquet_file = folder / "statcast_2025.parquet"
csv_file = folder / "statcast_2025.csv.gz"

# Read Parquet file
print("Reading Parquet file...")
df = pd.read_parquet(parquet_file, engine="pyarrow")

# Convert and save as compressed CSV
print("Converting to compressed CSV...")
df.to_csv(csv_file, index=False, compression="gzip")

print("Conversion complete!")
print(f"Rows: {len(df):,}")
print(f"Columns: {len(df.columns):,}")
print(f"Saved to: {csv_file}")
