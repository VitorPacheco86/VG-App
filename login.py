import sqlite3
import DB
import secrets
import hashlib

con = sqlite3.connect("database.db")
cur = con.cursor()

def login(nome, senha):
    usuario_id = DB.verificacao_usuario(nome, senha)

    # verificação de teste 
    if usuario_id is None:
        print("usuario não existe")

    token = secrets.token_urlsafe(32)
    token_hash = hashlib.sha256(
        token.encode()
    ).hexdigest()

    if usuario_id:
        cur.execute("UPDATE Usuarios_logados SET token_hash = ? WHERE id = ?", (token_hash, usuario_id))
        con.commit()

        return {
            "status": "sucesso",
            "usuario": nome,
            "session_token": token,
            "usuario_id": usuario_id
        }

    
    else:
        print("Usuario não existe")

        return{
            "status": "erro_login",
            "mensagem": "Credenciais invalidas"
        }