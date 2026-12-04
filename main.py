import WB
import cadastro
import integracao_pluggy as pluggy
import asyncio
import login
import sqlite3
import secrets
import hashlib


# variaveis globais
user_banco = False 
    
# decode do WB
def processamento_dados(usuario_id):
    if usuario_id is None:
        print("Nenhum usuário autenticado!")
        return {
            "banco_conectado": False,
            "contas": []
        }
    
    # busca ID da conexão pluggy
    with sqlite3.connect("database.db") as con:
        cur = con.cursor()

        cur.execute("SELECT plugID FROM Usuarios_logados WHERE id = ?", (usuario_id, ))
        resultado_token = cur.fetchone()

    if resultado_token is None or resultado_token[0] is None:
        return {
            "banco_conectado": False,
            "contas": []
        }


    # integração pluggy (TOKEN)
    if resultado_token is None or resultado_token[0] is None:
        print("Usuario não conectou um banco")

        return {
            "banco_conectado": False,
            "contas": []
        }

    # dupla demoniaca (pluggy token e api)
    plug_token = resultado_token[0]
    api_key = pluggy.obter_api_key()


    # coletar informações da conta bancaria
    contas = pluggy.obter_contas(plug_token, api_key, "BANK")
    lista_contas = contas.get("results", [])

    transacoes = pluggy.obter_historico_transacoes(
        plug_token, api_key
    )

    return {
        "banco_conectado": True,
        "contas": lista_contas,
        "transacoes": transacoes
    }


# CRIAÇÃO DAS PONTES
async def processar_mensagem(dados, context):
    tipo = dados.get("tipo")

    usuario_id = context.get("usuario_id")

    if tipo == "obter_dados_dashboard":

        if usuario_id is None:
            return {
                "status": "erro_autenticacao"
            }

        try:
            # processa info sem bloquear o wb
            resultado = await asyncio.to_thread(
                processamento_dados,
                usuario_id
            )
            # organizar as contas para o javascript
            contas_formatadas = []

            for conta in resultado["contas"]:
                contas_formatadas.append({
                    "id": conta.get("id"),
                    "nome": conta.get("name"),
                    "banco": None,
                    "saldo": conta.get("balance"),
                    "tipo": conta.get("subtype"),
                    "numero": conta.get("number"),
                    "moeda": conta.get("currencyCode")
                })
            saldo_total = sum(
                float(conta.get("saldo") or 0)
                for conta in contas_formatadas
            )

            resposta = {
                "status": "dashboard_dados",
                "banco_conectado": resultado["banco_conectado"],

                "dados": {
                    "resumo": {
                        "saldo_total": saldo_total,
                        "entradas_mes": 0,
                        "saidas_mes": 0,
                        "total_investido": 0
                    },
                    "contas": contas_formatadas,
                    "transacoes": resultado["transacoes"],
                    "despesas_categoria": [],
                    "fluxo_mensal": [],
                    "investimentos": [],
                    "contas_pagar": []                    
                }
            }

            return resposta
        except Exception as erro:
            print("Erro ao processar dashboard", erro)

            return {
                "status": "erro_dashboard",
                "mensagem": "Não foi possivel carregar os dados"
            }

# inicialização do servidor
async def main():
    await WB.iniciar_servidor(processar_mensagem)

if __name__ == "__main__":
    asyncio.run(main())