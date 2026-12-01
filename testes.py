import sqlite3
import DB
import secrets
import hashlib
import integracao_pluggy as pluggy


con = sqlite3.connect("database.db")
cur = con.cursor()

# cur.execute("SELECT usuario, senha, plugID FROM Usuarios_logados WHERE id = ?", (1, ))
# resultado = cur.fetchone()

# if resultado:
#     usuario, senha, plugid = resultado

#     print(usuario)

# def user_token():
#     token = secrets.token_urlsafe(32)
#     token_hash = hashlib.sha256(token.encode()).hexdigest()
#     return token_hash
# token = user_token()
# print(token)

# TESTES COM A PLUGGY
cur.execute("SELECT plugID FROM Usuarios_logados WHERE id = ?", (1, ))
resultado = cur.fetchone()
resultado = resultado[0]

api = pluggy.obter_api_key()
contas = pluggy.obter_contas(resultado, api, "BANK")

for conta in contas["results"]:
    # print("Nome:", conta.get("name"))
    # print("titular", conta.get("owner"))
    # print("saldo:", conta.get("balance"))
    # print("moeda:", conta.get("currencyCode"))
    print(conta)