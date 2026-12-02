import asyncio
import json
import websockets
import cadastro
import login
import integracao_pluggy as Pluggy
import sqlite3
import hashlib

con = sqlite3.connect("database.db")
cur = con.cursor()

nome = ""
password = ""
plugID = ""
resposta = None
token_hash = None
usuario_id = None

def buscar_usuartio_token(token):
    if not token:
        return None

    token_hash_js = hashlib.sha256(token.encode()).hexdigest()

    with sqlite3.connect("database.db") as con:
        cur = con.cursor()

        cur.execute("SELECT id, usuario FROM Usuarios_logados WHERE token_hash = ?", (token_hash_js, ))
        resultado_token = cur.fetchone()
    return resultado_token

async def servidor(websocket, controlador):
    global nome, password, resposta, usuario_id, token_hash

    print("cliente conectado")

    # novo usuarioId
    contexto = {
        "usuario_id": None
    }    

    async for mesagem in websocket:
        dados = json.loads(mesagem)
        tipo = dados["tipo"]

        if tipo == "cadastro":
            resposta = cadastro.cadastrar(dados["nome"], dados["senha"])
            # usuario id global
            if resposta.get("status") == "sucesso_cadastro":
                usuario_id = resposta["usuario_id"]
                token_hash = resposta["token_hash"]
                contexto["usuario_id"] = usuario_id
            
        # ---------------------- LOGIN -------------------------
        if tipo == "login":
            resposta = login.login(dados["nome"], dados["senha"])

            if resposta.get("status") == "sucesso_login":
                contexto["usuario_id"] = resposta.get("usuario_id")

            await websocket.send(
                json.dumps(resposta, ensure_ascii=False)
            )
            

        # ---------------------------- CONNECT TOKEN -----------------------
        elif tipo == "gerar_connect_token":
            usuario_id = contexto.get("usuario_id")
            if usuario_id is None:
                resposta = {
                    "status": "erro_connect_token",
                    "mensagem": "faça login primeiro"
                }
            else:
                try:
                    token_pluggy = await asyncio.to_thread(
                        Pluggy.gerar_connect_token,
                        usuario_id
                    )
                    resposta = {
                        "status": "connect_token",
                        "connectToken": token_pluggy
                    }
                    print("token gerado")
                except Exception as erro:
                    print("Erro pluggy", erro)

                    resposta = {
                        "status": "erro_connect_token",
                        "mensagem": "não foi possivel conectar pluggy"
                    }

        # -------------------------------- SALVAR ITEM PLUGGY -----------------------
        elif tipo == "salvar_item_pluggy":
            usuario_id = contexto.get("usuario_id")
            if usuario_id == None:
                resposta = {
                    "status": "erro_item",
                    "mensagem": "Faça login primeiro"
                }
            else:
                cur.execute("UPDATE Usuarios_logados SET plugID = ? WHERE id = ?", (dados["item_id"], usuario_id))

                con.commit()
                resposta = {"status": "item_salvo"}
                print("item salvo, usuario:", usuario_id)

        # ------------------------ AUTENTICAR DASHBOARD -------------------
        if tipo == "autenticar_dashboard":
            token = dados.get("session_token")

            usuario = await asyncio.to_thread(
                buscar_usuartio_token,
                token
            )

            if usuario:
                contexto["usuario_id"] = usuario[0]

                resposta = {
                    "status": "dashboard_autenticado",
                    "usuario": usuario[1]
                }
                print("dashboard autenticado para:", usuario[1])
            else:
                contexto["usuario_id"] = None
                resposta = {
                    "status": "erro_autenticacao",
                    "mensagem": "sessão invalida"
                }

        # dados do main
        elif tipo == "obter_dados_dashboard":
            if contexto["usuario_id"] is None:

                resposta = {
                    "status": "erro_autenticacao"
                }
            else:

                resposta_main = await controlador(dados, contexto)

                

            if resposta_main is not None:
                await websocket.send(
                    json.dumps(resposta_main, ensure_ascii=False)
                )
            continue

        await websocket.send(
            json.dumps(resposta, ensure_ascii=False)
        )
        continue

def pegar_dados():
    return nome, password

async def iniciar_servidor(controlador):

    async def hanlder(websocket):
        await servidor(websocket, controlador)
    async with websockets.serve(
        hanlder,
        "localhost",
        8765
    ):
        print("Servidor iniciado")
                
        await asyncio.Future()
