import asyncio
import json
import websockets
import DB
import integracao_pluggy as Pluggy
import sqlite3
import secrets
import hashlib

con = sqlite3.connect("database.db")
cur = con.cursor()

nome = ""
password = ""
plugID = ""
resposta = None
server_on = False
usuario_id = None

async def servidor(websocket, controlador):
    global nome, password, resposta, usuario_id

    print("cliente conectado")

    # encaminhar mensagens para o main
    contexto = {
        "usuario_id": None
    }    

    async for mesagem in websocket:
        # user token
        def user_token():
            token = secrets.token_urlsafe(32)
            token_hash = hashlib.sha256(token.encode()).hexdigest()

            return token_hash
        User_hash_token = user_token()

        # configuração de
        dados = json.loads(mesagem)
        tipo = dados["tipo"]

        # dados do main
        if tipo == "obter_dados_dashboard":
            resposta_main = await controlador(dados, contexto)

            if resposta_main is not None:
                await websocket.send(
                    json.dumps(resposta_main, ensure_ascii=False)
                )
            continue
            
        # PARTE DE CADASTRO DE USUARIO
        if tipo == "cadastro":
            novo_id = DB.cadastrar_usuario(dados["nome"], dados["senha"])
            if novo_id:
                usuario_id = novo_id
                cur.execute("UPDATE Usuarios_logados SET token_hash = ? WHERE id = ?", (User_hash_token, usuario_id))
                con.commit()

                resposta = {
                    "status": "sucesso_cadastro",
                    "usuario": dados["nome"]
                }
                print("Usuario cadastrado:", dados["nome"])

        # PARTE DE LOGIN DO USUARIO
        if dados["tipo"] == "login":
            id_encontrado = DB.verificacao_usuario(dados["nome"], dados["senha"], User_hash_token)
            if id_encontrado:
                usuario_id = id_encontrado
                print("Usuario:", dados["nome"])


                resposta = {
                    "status": "sucesso",
                    "usuario": dados["nome"]
                }
                return usuario_id
        # gerar connect token
        elif tipo == "gerar_connect_token":
            if usuario_id is None:
                resposta = {
                    "status": "erro_connect_token",
                    "mensagem": "Faça login primeiro"
                }
            else: 
                try:
                    token = await asyncio.to_thread(
                        Pluggy.gerar_connect_token,
                        usuario_id
                    )
                    resposta = {
                        "status": "connect_token",
                        "connectToken": token
                    }

                    print("Connect Token gerado!")

                except Exception as erro:
                    print("Erro ao gerar Connect Token:", erro)

                    resposta = {
                        "status": "erro_connect_token",
                        "mensagem": "Não foi possível gerar o Connect Token."
                    }
        # salvar id
        elif tipo == "salvar_item_pluggy":
            if usuario_id == None:
                resposta = {
                    "status": "erro_item",
                    "mensagem": "Faça login primeiro"
                }
            else:
                cur.execute(
                    "UPDATE Usuarios_logados SET plugID = ? WHERE id = ?", (dados["item_id"], usuario_id)
                )
                con.commit()
                resposta = {"status": "item_salvo"}
                print("item salvo, usuario:", usuario_id)

        # consultar dados do usurario por id
        def autenticacao(ID):
            cur.execute("SELECT usuario FROM Usuarios_logados WHERE id = ?", (ID, ))
            resultado = cur.fetchone()

            return resultado

        
        # sistema focado para o dashboard (1 = autenticação)
        if tipo == "autenticar_dashboard":
            Autenticacao_Usuario = autenticacao(usuario_id)
            if Autenticacao_Usuario:
                print("autenticar dashboard = ok")
                resposta = {
                    "status": "dashboard_autenticado",
                    "usuario": Autenticacao_Usuario[0]
                }
            else:
                resposta = {
                    "status": "erro_autenticacao",
                    "mensagem": "Usuário não encontrado"
                }

        if resposta is not None:
            await websocket.send(
                json.dumps(resposta, ensure_ascii=False)
            )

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
