from ._imports import *

@app.get("/payees", status_code=200, response_model=list[PayeeView])
@catch("Failed to get payees")
def get_payees(current_user:Users=Depends(get_current_user)):
    result = exec(
        statement="""
            SELECT *
            FROM [usr].[v_Payee]
            WHERE [idUsers] = :idUsers
            ORDER BY [PayeeName]
        """,
        database="ldr",
        parameters={"idUsers": current_user.idUsers}
    )
    return [PayeeView(**row) for row in result]
