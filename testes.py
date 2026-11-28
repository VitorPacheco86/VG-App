import sqlite3
import DB
import secrets
import hashlib

# con = sqlite3.connect("database.db")
# cur = con.cursor()

# cur.execute("SELECT usuario, senha, plugID FROM Usuarios_logados WHERE id = ?", (1, ))
# resultado = cur.fetchone()

# if resultado:
#     usuario, senha, plugid = resultado

#     print(usuario)

def user_token():
    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode()).hexdigest()
    return token_hash
token = user_token()
print(token)