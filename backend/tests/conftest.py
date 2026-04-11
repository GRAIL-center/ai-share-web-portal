import sys
from pathlib import Path

# Add backend root so "app" is importable
backend = Path(__file__).resolve().parent.parent
if str(backend) not in sys.path:
    sys.path.insert(0, str(backend))
