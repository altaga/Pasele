FROM python:3.12-slim

WORKDIR /app

COPY bounties/local/gateway/requirements.txt /app/requirements.txt
COPY bounties/local/gateway/app.py /app/app.py
RUN pip install --no-cache-dir -r /app/requirements.txt

# Bounty lambda sources are bind-mounted at runtime via BOUNTY_ROOT.
ENV PYTHONUNBUFFERED=1
EXPOSE 8080

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8080"]
