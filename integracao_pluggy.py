import uuid
import requests
import time
from pathlib import Path
from dotenv import dotenv_values

URL = "https://api.pluggy.ai"

config = dotenv_values(Path(__file__).resolve().parent / ".env")

CLIENT_ID = config.get("PLUGGY_CLIENT_ID")
CLIENT_SECRET = config.get("PLUGGY_CLIENT_SECRET")

# Cache da API Key
api_key_cache = None
api_key_expira = 0


def obter_api_key():
    global api_key_cache, api_key_expira

    # Reutiliza a chave enquanto ela estiver válida
    if api_key_cache and time.monotonic() < api_key_expira:
        return api_key_cache

    if not CLIENT_ID or not CLIENT_SECRET:
        raise ValueError("Credenciais da Pluggy não encontradas no .env")

    try:
        uuid.UUID(CLIENT_ID)
    except ValueError:
        raise ValueError(
            f"PLUGGY_CLIENT_ID NÃO É UM UUID VALIDO "
            f"(tamnho {len(CLIENT_ID)}, esperado 36)"
        )

    resposta = requests.post(
        f"{URL}/auth",
        json={
            "clientId": CLIENT_ID,
            "clientSecret": CLIENT_SECRET
        },
        timeout=20
    )

    if not resposta.ok:
        print("Erro Pluggy:", resposta.status_code, resposta.text)
    resposta.raise_for_status()

    api_key_cache = resposta.json()["apiKey"]

    # A chave da API dura 2 horas.
    # Vamos renová-la após 1h50.
    api_key_expira = time.monotonic() + (110 * 60)

    return api_key_cache


def gerar_connect_token(usuario_id):

    api_key = obter_api_key()
    # depois do servidor da pluggy ter caido
    for tentativa in range(3):
        try:
            resposta = requests.post(
                f"{URL}/connect_token",
                headers={
                    "X-API-KEY": api_key
                },
                json={
                    "options": {
                        "clientUserId": str(usuario_id)
                    }
                },
                timeout=(10, 45)
            )

            if resposta.status_code in (502, 503, 504):
                if tentativa < 2:
                    time.sleep(2 * tentativa)
                    continue

            resposta.raise_for_status()

            dados = resposta.json()

            return dados["accessToken"]
        except (
            requests.exceptions.Timeout,
            requests.exceptions.ConnectionError
        ):
            if tentativa == 2:
                raise
            time.sleep(2 ** tentativa)

def obter_contas(item_id, api_key, tipo=None):
    parametro = {
        "itemId": item_id
    }
    if tipo:
        parametro["type"] = tipo

    resposta = requests.get(
        "https://api.pluggy.ai/accounts",
        headers={
            "X-API-KEY": api_key
        },
        params=parametro,
        timeout=20
    )
    resposta.raise_for_status()
    return resposta.json()

