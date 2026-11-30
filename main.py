import WB
import DB
import integracao_pluggy as pluggy
import asyncio
import json
import sqlite3
import requests

# banco de daos
con = sqlite3.connect("database.db")
cur = con.cursor()

# variaveis globais
usuario_id = None

# decode do WB
def processamento_dados():
    global usuario_id


    usuario_id = WB.usuario_id

    if usuario_id is None:
        print("Nenhum usuário autenticado!")
        return
    
    # busca ID da conexão pluggy
    cur.execute("SELECT token_hash FROM Usuarios_logados WHERE id = ?", (usuario_id, ))
    resultado_token = cur.fetchone()
    resultado_token = resultado_token[0]


    # integração pluggy (TOKEN)
    def pluggy_account():
        if resultado_token is None:
            print("Usuario não cadastrou uma conta bancaria")
            return

        # requisição do token da pluggy
        cur.execute("SELECT plugID FROM Usuarios_logados WHERE id = ? AND token_hash = ?", (usuario_id, resultado_token))
        plug_token = cur.fetchone()

        # transforma a tupla numa string
        plug_token = plug_token[0]

        # api key
        api_key = pluggy.obter_api_key()

        # coletar informações da conta bancaria
        contas = pluggy.obter_contas(plug_token, api_key)
        print(contas)

        return contas
    pluggy_account()

# CRIAÇÃO DAS PONTES
async def processar_mensagem(dados, context):
    tipo = dados.get("tipo")

    if tipo == "obter_dados_dashboard":
        contas = processamento_dados()

        return {
            "status": "dashboard_dados",
            "dados": {
                "resumo": {},
                "contas": [
                    {
                        "id": None,
                        "nome": "Conta corrente",
                        "banco": None,
                        "saldo": None,
                        "tipo": None,
                        "numero": None,
                        "moeda": None
                    }
                ]
            }
        }

# inicialização do servidor
async def main():
    await WB.iniciar_servidor(processar_mensagem)

if __name__ == "__main__":
    asyncio.run(main())