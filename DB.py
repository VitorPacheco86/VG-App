import sqlite3

con = sqlite3.connect("database.db")
cur = con.cursor()

cadastrado = False
usuario_id_atual = None
# tabela de principal (usuarios)
cur.execute("""CREATE TABLE IF NOT EXISTS Usuarios_logados (
            id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
            usuario TEXT NOT NULL,
            senha TEXT NOT NULL,
            token_hash TEXT,
            plugID TEXT
            )""")

# tabela bancaria (contas pendentes)
cur.execute("""CREATE TABLE IF NOT EXISTS Conta_bancaria (
            id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
            usuario TEXT NOT NULL,
            token_hash TEXT,
            fatura TEXT,
            conta_pagar TEXT,
            )""")

# cur.execute("DROP TABLE Usuarios_logados")
def cadastrar_usuario(nome, password):
    global cadastrado, usuario_id_atual
    cur.execute("SELECT usuario FROM Usuarios_logados WHERE usuario = ?", (nome,))
    resultado = cur.fetchone()
    if resultado:
        print("Usuario encontrado")

    if not resultado:
        cur.execute("""INSERT INTO Usuarios_logados (usuario, senha)
                    VALUES (?, ?)""", (nome, password))
        con.commit()
        
        cadastrado = True
        print("Usuario cadastrado")

        return cur.lastrowid # id do novo usuario
    else:
        print("Usuario já existe")   
        cadastrado = False 

def verificacao_usuario(nome_l, senha_l):
    global cadastrado
    cur.execute("SELECT id FROM Usuarios_logados WHERE usuario = ? AND senha = ?", (nome_l, senha_l))
    resultado = cur.fetchone()

    if resultado:
        print("USUARIO ENCONTRADO")
        cadastrado = True
        return resultado[0]
    else:
        print("USUARIO NÃO ENCONTRADO")
        cadastrado = False
        return None
