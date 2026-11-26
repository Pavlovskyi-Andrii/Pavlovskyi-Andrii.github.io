#!/usr/bin/env python3
"""One-time Garmin Connect login on your own computer.

Prints the token file to paste into the GitHub secret GARMIN_TOKENS, so the daily
workflow never needs your password. Run again if the sync ever stops working.

  pip install "garminconnect>=0.3.2"
  python3 scripts/garmin-login.py
"""
import getpass
import pathlib

from garminconnect import Garmin

store = pathlib.Path("~/.garminconnect").expanduser()
email = input("Garmin email: ").strip()
password = getpass.getpass("Garmin password: ")
api = Garmin(email, password, prompt_mfa=lambda: input("Code from Garmin (MFA): ").strip())
api.login(str(store))

token_file = store / "garmin_tokens.json"
if not token_file.exists():
    raise SystemExit(f"Logged in, but {token_file} was not written. Update the library: pip install -U garminconnect")
print("\nGitHub → repository Settings → Secrets and variables → Actions → New repository secret")
print("Name: GARMIN_TOKENS   Value: everything between the lines\n")
print("-" * 60)
print(token_file.read_text().strip())
print("-" * 60)
print("Treat it like a password: it gives access to your Garmin account.")
