from dotenv import load_dotenv
import os

load_dotenv()

SERVER_URL = os.getenv("SERVER_URL")
ALLOWED_HOSTS = os.getenv("ALLOWED_HOSTS", "*").split(",")