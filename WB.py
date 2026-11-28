import asyncio
import json
import websockets
import DB
import integracao_pluggy as Pluggy
import sqlite3

con = sqlite3.connect("database.db")
cur = con.cursor()

nome = ""
password = ""
plugID = ""
resposta = {}
server_on = False

async def servidor(websocket):
    global nome, password, resposta

    print("cliente conectado")
    usuario_id = None

    async for mesagem in websocket:
        # PARTE DE CADASTRO DE USUARIO
        dados = json.loads(mesagem)
        tipo = dados["tipo"]
        if tipo == "cadastro":

            novo_id = DB.cadastrar_usuario(dados["nome"], dados["senha"])
            if novo_id:
                usuario_id = novo_id
                resposta = {
                    "status": "sucesso_cadastro",
                    "usuario": dados["nome"]
                }
                print("Usuario cadastrado:", dados["nome"])

        # PARTE DE LOGIN DO USUARIO
        if dados["tipo"] == "login":

            id_encontrado = DB.verificacao_usuario(dados["nome"], dados["senha"])
            if id_encontrado:
                usuario_id = id_encontrado
                print("Usuario:", dados["nome"])

                resposta = {
                    "status": "sucesso",
                    "usuario": dados["nome"]
                }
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

        elif tipo == "autenticar_dashboard":
            
            resposta = {
                "statius": "dashboard_autenticado",
                "usuario": ""
            }

        await websocket.send(json.dumps(resposta))

def pegar_dados():
    return nome, password

async def main():
    async with websockets.serve(
        servidor,
        "localhost",
        8765
    ):
        print("Servidor iniciado")
                
        await asyncio.Future()
asyncio.run(main())
