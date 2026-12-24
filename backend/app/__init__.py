# Initialization module for the FastAPI app
import os
from dotenv import load_dotenv

# Load environment variables from backend/.env file
_backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_env_path = os.path.join(_backend_dir, ".env")
if os.path.exists(_env_path):
    load_dotenv(_env_path, override=True)
else:
    load_dotenv(override=True)
