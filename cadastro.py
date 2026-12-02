import sqlite3
import DB
import secrets
import hashlib

# conectando ao database
con = sqlite3.connect("database.db")
cur = con.cursor()

def cadastrar(nome, senha):
    usuario_id = DB.cadastrar_usuario(nome, senha)

    # token de identifificação
    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(token.encode()).hexdigest()
         

    if usuario_id:
        cur.execute("UPDATE Usuarios_logados SET token_hash = ? WHERE id = ?", (token_hash, usuario_id))
        con.commit() # salvar alteração

        resposta = {
            "status": "sucesso_cadastro",
            "usuario": nome,
            "session_token": token,
            "token_hash": token_hash,
            "usuario_id": usuario_id
        }
        return resposta
    else:
        print("Usuario não existe")

    return usuario_id

